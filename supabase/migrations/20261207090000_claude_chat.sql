-- Фаза 4: чат с Claude в карточке заказа и редактор сцен.
--   scenes          — сцены по 10 секунд (правит Claude инструментом update_scenes или админ руками);
--   ai_messages     — переписка с Claude: содержимое как в API, токены и стоимость;
--   order_ai_state  — служебное: надбавка к лимиту расходов и блокировка чата
--                     (отдельно от orders: клиент читает свой заказ целиком);
--   claude_prices_usd_per_mtok — тарифы Claude в настройках.
-- Всё — только для сервера (service_role). Клиент и гость не видят ничего.

-- ---------------------------------------------------------------------------
-- Сцены
-- ---------------------------------------------------------------------------

create table public.scenes (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete cascade,
  -- Номер сцены: 1…(длина ролика / 10). 120 секунд — 12 сцен.
  number          integer not null check (number between 1 and 12),
  description     text not null default '',
  prompt          text not null default '',
  voiceover_text  text not null default '',
  overlay_text    text not null default '',
  hero_ids        uuid[] not null default '{}',
  updated_by      text not null check (updated_by in ('claude', 'admin')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (order_id, number)
);

create trigger scenes_updated_at before update on public.scenes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Переписка с Claude
-- ---------------------------------------------------------------------------

create table public.ai_messages (
  id                    bigint generated always as identity primary key,
  order_id              uuid not null references public.orders (id) on delete cascade,
  role                  text not null check (role in ('user', 'assistant')),
  -- Содержимое ровно в том виде, в каком оно ушло в API или пришло из него
  -- (включая блоки рассуждений с подписью и вызовы инструментов).
  -- История только дополняется: изменённую историю Claude отклоняет.
  content               jsonb not null,
  -- Что показать в чате: текст админа или ответ Claude; null — служебная запись
  -- (результат инструмента).
  display_text          text,
  model                 text,
  input_tokens          integer not null default 0,
  output_tokens         integer not null default 0,
  cache_read_tokens     integer not null default 0,
  cache_write_tokens    integer not null default 0,
  -- null — для модели нет тарифа в настройках.
  cost_usd              numeric(12, 6),
  author_id             uuid references auth.users (id) on delete set null,
  created_at            timestamptz not null default now()
);

create index ai_messages_order_id_idx on public.ai_messages (order_id, id);

-- ---------------------------------------------------------------------------
-- Служебное состояние чата
-- ---------------------------------------------------------------------------

create table public.order_ai_state (
  order_id              uuid primary key references public.orders (id) on delete cascade,
  -- Сколько $ админ разрешил сверх базового лимита (кнопка «Продолжить сверх лимита»).
  spend_limit_extra_usd numeric(10, 2) not null default 0 check (spend_limit_extra_usd >= 0),
  -- Пока Claude отвечает — второй запрос по этому заказу не принимаем.
  chat_lock_until       timestamptz,
  updated_at            timestamptz not null default now()
);

create trigger order_ai_state_updated_at before update on public.order_ai_state
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Права: только сервер
-- ---------------------------------------------------------------------------

alter table public.scenes enable row level security;
alter table public.ai_messages enable row level security;
alter table public.order_ai_state enable row level security;

revoke all on public.scenes, public.ai_messages, public.order_ai_state from public, anon, authenticated;
grant all on public.scenes, public.ai_messages, public.order_ai_state to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Блокировка чата: атомарно «занять», если свободно или блокировка просрочена.
-- ---------------------------------------------------------------------------

create function public.acquire_chat_lock(p_order_id uuid, p_seconds integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  insert into public.order_ai_state (order_id) values (p_order_id)
    on conflict (order_id) do nothing;
  update public.order_ai_state
    set chat_lock_until = now() + make_interval(secs => p_seconds)
    where order_id = p_order_id
      and (chat_lock_until is null or chat_lock_until < now())
    returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

create function public.release_chat_lock(p_order_id uuid)
returns void
language sql
set search_path = ''
as $$
  update public.order_ai_state set chat_lock_until = null where order_id = p_order_id;
$$;

-- ---------------------------------------------------------------------------
-- «Продолжить сверх лимита»: надбавка + запись в журнал заказа одной транзакцией.
-- Статус не меняется: в журнале from_status = to_status, причина — в комментарии.
-- ---------------------------------------------------------------------------

create function public.raise_spend_limit(p_order_id uuid, p_extra_usd numeric, p_actor uuid, p_comment text)
returns numeric
language plpgsql
set search_path = ''
as $$
declare
  o public.orders;
  v_extra numeric;
begin
  if p_extra_usd is null or p_extra_usd <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  insert into public.order_ai_state (order_id, spend_limit_extra_usd) values (p_order_id, p_extra_usd)
    on conflict (order_id) do update
      set spend_limit_extra_usd = public.order_ai_state.spend_limit_extra_usd + excluded.spend_limit_extra_usd
    returning spend_limit_extra_usd into v_extra;

  insert into public.order_events (order_id, from_status, to_status, actor_id, comment)
  values (p_order_id, o.status, o.status, p_actor, p_comment);

  return v_extra;
end;
$$;

revoke all on function public.acquire_chat_lock(uuid, integer) from public, anon, authenticated;
revoke all on function public.release_chat_lock(uuid) from public, anon, authenticated;
revoke all on function public.raise_spend_limit(uuid, numeric, uuid, text) from public, anon, authenticated;
grant execute on function public.acquire_chat_lock(uuid, integer) to service_role;
grant execute on function public.release_chat_lock(uuid) to service_role;
grant execute on function public.raise_spend_limit(uuid, numeric, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Тарифы Claude, $ за 1 млн токенов (запись кэша — 5-минутного).
-- Источник: документация Anthropic на 2026-12-07. Модель без тарифа —
-- стоимость не считается, в сводке появится предупреждение.
-- ---------------------------------------------------------------------------

insert into public.settings (key, value) values
  ('claude_prices_usd_per_mtok', '{
    "claude-opus-5-5":   {"input": 4, "output": 20, "cache_read": 0.2, "cache_write": 5},
    "claude-sonnet-5-5": {"input": 2, "output": 10, "cache_read": 0.1, "cache_write": 2.5}
  }'::jsonb)
on conflict (key) do nothing;
