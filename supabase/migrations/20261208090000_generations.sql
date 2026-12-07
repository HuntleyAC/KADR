-- Фаза 5: генерации Higgsfield (кадры и видео по сценам).
--
-- Путь генерации:
--   proposed     — Claude предложил (generate_keyframe / generate_video), ждёт кнопки админа;
--   rejected     — админ отказался;
--   queued       — админ подтвердил, ждёт места в очереди (лимит одновременных задач);
--   submitting   — сервер отправляет задачу в Higgsfield;
--   in_progress  — Higgsfield принял задачу (job_id), идёт генерация;
--   downloading  — готово, один обработчик скачивает файл в Storage;
--   completed    — файл в Storage, стоимость учтена;
--   failed / nsfw / canceled — Higgsfield не сделал (деньги не списываются).
-- Только сервер (service_role). Клиент и гость не видят ничего.

create table public.generations (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete cascade,
  scene_number    integer not null check (scene_number between 1 and 12),
  kind            text not null check (kind in ('keyframe', 'video')),
  -- Предложение Claude: все варианты одной карточки «Сгенерировать?» — с одним batch_id.
  batch_id        uuid not null,
  model           text not null,
  prompt          text not null,
  params          jsonb not null default '{}'::jsonb,
  -- Видео — из какого кадра.
  source_id       uuid references public.generations (id) on delete set null,
  status          text not null default 'proposed' check (status in (
                    'proposed', 'rejected', 'queued', 'submitting', 'in_progress',
                    'downloading', 'completed', 'failed', 'nsfw', 'canceled')),
  job_id          text unique,
  estimate_usd    numeric(10, 4) not null check (estimate_usd >= 0),
  -- Фактическая стоимость — ставится один раз, при переходе в completed.
  cost_usd        numeric(10, 4),
  file_path       text,
  error           text,
  attempts        integer not null default 0,
  selected        boolean not null default false,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  completed_at    timestamptz
);

create index generations_order_idx on public.generations (order_id, scene_number, kind);
create index generations_status_idx on public.generations (status, created_at);
-- В сцене выбран не больше чем один кадр и одно видео.
create unique index generations_one_selected on public.generations (order_id, scene_number, kind) where selected;

create trigger generations_updated_at before update on public.generations
  for each row execute function public.set_updated_at();

alter table public.generations enable row level security;
revoke all on public.generations from public, anon, authenticated;
grant all on public.generations to service_role;

-- Файлы генераций: {order_id}/{scene}/{generation_id}.jpg|mp4 — закрытый бакет, только сервер.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('generations', 'generations', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Очередь: занять до (p_max_in_flight − уже идущих) задач из queued → submitting.
-- Задачи, зависшие в submitting дольше 2 минут (сервер упал между «занял» и
-- «отправил»), отправляются заново — Higgsfield не создаст дубль: Idempotency-Key = id.
-- ---------------------------------------------------------------------------
create function public.claim_generations_to_submit(p_max_in_flight integer)
returns setof public.generations
language plpgsql
set search_path = ''
as $$
declare
  v_busy integer;
begin
  -- Один «насос» очереди за раз — иначе два параллельных превысили бы лимит.
  perform pg_advisory_xact_lock(hashtext('kadr_generations_queue'));
  -- Заняты: идут у Higgsfield, скачиваются или прямо сейчас отправляются (не зависшие).
  select count(*) into v_busy from public.generations
    where status in ('in_progress', 'downloading')
       or (status = 'submitting' and updated_at >= now() - interval '2 minutes');
  return query
    update public.generations g
      set status = 'submitting', attempts = g.attempts + 1, updated_at = now()
      where g.id in (
        select q.id from public.generations q
        where q.status = 'queued'
           or (q.status = 'submitting' and q.updated_at < now() - interval '2 minutes')
        order by q.created_at
        limit greatest(p_max_in_flight - v_busy, 0)
        for update skip locked
      )
      returning g.*;
end;
$$;

-- Готово у Higgsfield → занять скачивание. Повторный webhook или опрос получит
-- пустой ответ: файл не скачивается и стоимость не считается второй раз.
-- Зависшее скачивание (сервер упал) можно занять снова через 10 минут.
create function public.claim_generation_download(p_job_id text)
returns setof public.generations
language sql
set search_path = ''
as $$
  update public.generations
    set status = 'downloading'
    where job_id = p_job_id
      and (status in ('submitting', 'in_progress')
           or (status = 'downloading' and updated_at < now() - interval '10 minutes'))
    returning *;
$$;

-- Файл в Storage → completed и стоимость. Только из downloading и только один раз.
create function public.complete_generation(p_id uuid, p_file_path text)
returns boolean
language sql
set search_path = ''
as $$
  with done as (
    update public.generations
      set status = 'completed', file_path = p_file_path, cost_usd = estimate_usd,
          completed_at = now(), error = null
      where id = p_id and status = 'downloading'
      returning 1
  )
  select exists (select 1 from done);
$$;

-- Выбрать вариант: снять выбор с остальных того же вида в сцене и выбрать этот.
create function public.select_generation(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  g public.generations;
begin
  select * into g from public.generations where id = p_id for update;
  if not found or g.status <> 'completed' then
    raise exception 'generation_not_ready' using errcode = 'P0001';
  end if;
  update public.generations set selected = false
    where order_id = g.order_id and scene_number = g.scene_number and kind = g.kind and selected and id <> p_id;
  update public.generations set selected = true where id = p_id;
end;
$$;

revoke all on function public.claim_generations_to_submit(integer) from public, anon, authenticated;
revoke all on function public.claim_generation_download(text) from public, anon, authenticated;
revoke all on function public.complete_generation(uuid, text) from public, anon, authenticated;
revoke all on function public.select_generation(uuid) from public, anon, authenticated;
grant execute on function public.claim_generations_to_submit(integer) to service_role;
grant execute on function public.claim_generation_download(text) to service_role;
grant execute on function public.complete_generation(uuid, text) to service_role;
grant execute on function public.select_generation(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Инструменты Claude меняются (фаза 5 добавила генерации). Набор инструментов —
-- часть «подписи» рассуждений, как и системный промпт: при смене набора старые
-- рассуждения из истории убираем (та же отметка thinking_cutoff_id).
-- ---------------------------------------------------------------------------
alter table public.order_ai_state add column tools_version text;

-- Модели Higgsfield по умолчанию (решение 2026-12-07): кадры — Grok Image 2.0,
-- видео — Kling 3.0 Pro 1080p (вариант в Справочниках — Seedance 2.0 720p).
insert into public.settings (key, value) values
  ('higgsfield_video_model', '"kling-3.0-pro"'::jsonb)
on conflict (key) do nothing;
