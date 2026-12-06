-- Исправление: `text[] || 'строка'` PostgreSQL разбирает как литерал массива
-- ("malformed array literal"). Добавляем элементы через array_append.
-- Нашли тесты tests/orders.test.ts.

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
      and (select count(*) from public.hero_photos p where p.hero_id = h.id) not between 2 and 5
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
