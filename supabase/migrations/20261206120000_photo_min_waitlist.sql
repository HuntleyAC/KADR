-- Правки по ручной проверке фазы 2.
--   1. Фото героя: минимум 1 (рекомендуем 2–5 — это подсказка в интерфейсе,
--      не требование). Максимум 5 по-прежнему держит триггер check_hero_photo_limit.
--   2. Лист ожидания: пока заказы закрыты (ORDERS_OPEN=false), гость
--      оставляет email, чтобы узнать об открытии.

create or replace function public.order_missing_fields(p_order_id uuid)
returns text[]
language plpgsql
stable
set search_path = ''
as $$
declare
  o public.orders;
  missing text[] := '{}';
begin
  select * into o from public.orders where id = p_order_id;
  if not found then
    return array['order'];
  end if;

  if o.occasion is null or (o.occasion = 'other' and coalesce(btrim(o.occasion_other), '') = '') then
    missing := array_append(missing, 'occasion');
  end if;
  if o.story = '{}'::jsonb then
    missing := array_append(missing, 'story');
  end if;
  if not exists (select 1 from public.heroes h where h.order_id = o.id) then
    missing := array_append(missing, 'heroes');
  elsif exists (
    select 1 from public.heroes h
    where h.order_id = o.id
      and (select count(*) from public.hero_photos p where p.hero_id = h.id) not between 1 and 5
  ) then
    missing := array_append(missing, 'photos');
  end if;
  if o.style_id is null
     or not exists (select 1 from public.styles s where s.id = o.style_id and s.is_active) then
    missing := array_append(missing, 'style');
  end if;
  if o.duration_sec is null
     or not exists (select 1 from public.prices pr where pr.duration_sec = o.duration_sec) then
    missing := array_append(missing, 'duration');
  end if;
  if o.contact_messenger is null or coalesce(btrim(o.contact_handle), '') = '' then
    missing := array_append(missing, 'contacts');
  end if;
  if o.consent_data_at is null then
    missing := array_append(missing, 'consent');
  end if;

  return missing;
end;
$$;

revoke all on function public.order_missing_fields(uuid) from public, anon, authenticated;
grant execute on function public.order_missing_fields(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Лист ожидания
-- ---------------------------------------------------------------------------
-- Пишет только сервер (server action с проверкой email) секретным ключом;
-- клиентам — ни чтения, ни записи: это чужие адреса.
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique
    check (length(email) <= 254 and email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
grant all on public.waitlist to service_role;
