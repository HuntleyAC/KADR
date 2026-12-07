-- Снимок промпта на заказ.
--
-- Рассуждения Claude (thinking-блоки) подписаны вместе с системным промптом, с которым
-- они созданы. Если промпт поменять, а старую переписку отправить как есть, API отвечает
-- 400 «bound to a different conversation». Поэтому при первом сообщении в чате заказа
-- сохраняем копию системного промпта и шаблона стиля и дальше работаем только с ней:
-- правка Справочников не трогает заказы, где чат уже начат (и стиль не меняется посреди работы).
--
-- «Обновить промпт до текущего» (админ) меняет снимок и ставит thinking_cutoff_id:
-- у сообщений с id <= отметки рассуждения в историю больше не отправляются. Убираются
-- ВСЕ старые блоки (а не часть) — так API разрешает: удалять можно начальный отрезок.

alter table public.order_ai_state
  add column system_prompt      text,
  add column style_name         text,
  add column style_template     text,
  add column prompt_snapshot_at timestamptz,
  add column thinking_cutoff_id bigint;

-- Снимок для хода чата: если его ещё нет — сохранить переданный (текущие Справочники).
-- Заказ, где переписка началась до этой миграции, промпта не запомнил: берём текущий
-- и сразу отрезаем старые рассуждения — иначе первый же запрос получил бы 400.
-- Вызывается под блокировкой чата.
create function public.ensure_prompt_snapshot(
  p_order_id uuid,
  p_system_prompt text,
  p_style_name text,
  p_style_template text
)
returns table (system_prompt text, style_name text, style_template text, thinking_cutoff_id bigint)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
begin
  insert into public.order_ai_state (order_id) values (p_order_id)
    on conflict (order_id) do nothing;
  update public.order_ai_state s
    set system_prompt = p_system_prompt,
        style_name = p_style_name,
        style_template = p_style_template,
        prompt_snapshot_at = now(),
        thinking_cutoff_id = (select max(m.id) from public.ai_messages m where m.order_id = p_order_id)
    where s.order_id = p_order_id and s.prompt_snapshot_at is null;
  return query
    select s.system_prompt, s.style_name, s.style_template, s.thinking_cutoff_id
    from public.order_ai_state s where s.order_id = p_order_id;
end;
$$;

-- «Обновить промпт до текущего»: если снимок отличается — заменить, отрезать старые
-- рассуждения и записать в журнал. Возвращает true, если снимок изменился.
create function public.refresh_prompt_snapshot(
  p_order_id uuid,
  p_system_prompt text,
  p_style_name text,
  p_style_template text,
  p_actor uuid,
  p_comment text
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  o public.orders;
  s public.order_ai_state;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  insert into public.order_ai_state (order_id) values (p_order_id)
    on conflict (order_id) do nothing;
  select * into s from public.order_ai_state where order_id = p_order_id for update;

  if s.prompt_snapshot_at is not null
     and s.system_prompt is not distinct from p_system_prompt
     and s.style_name is not distinct from p_style_name
     and s.style_template is not distinct from p_style_template then
    return false;
  end if;

  update public.order_ai_state
    set system_prompt = p_system_prompt,
        style_name = p_style_name,
        style_template = p_style_template,
        prompt_snapshot_at = now(),
        thinking_cutoff_id = (select max(m.id) from public.ai_messages m where m.order_id = p_order_id)
    where order_id = p_order_id;

  insert into public.order_events (order_id, from_status, to_status, actor_id, comment)
  values (p_order_id, o.status, o.status, p_actor, p_comment);
  return true;
end;
$$;

revoke all on function public.ensure_prompt_snapshot(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.refresh_prompt_snapshot(uuid, text, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.ensure_prompt_snapshot(uuid, text, text, text) to service_role;
grant execute on function public.refresh_prompt_snapshot(uuid, text, text, text, uuid, text) to service_role;
