-- Заказ без входа по email (анонимная сессия Supabase).
--   1. Контакты в мастере: имя + телефон и/или Telegram, email — по желанию.
--      Старые поля contact_messenger/contact_handle остаются для прежних заказов.
--   2. Личная ссылка на заказ: длинный случайный токен (вернуться с другого устройства).
--   3. Лимиты с одного IP в час (сессии, черновики, фото) — считает сервер.
--   4. Поиск старых анонимных черновиков без контактов и анонимных
--      пользователей без заказов — для ежедневной очистки.
-- Совместимо с уже задеплоенным кодом: права клиентов не сужаются.

alter table public.orders
  add column contact_name text
    check (contact_name is null or char_length(contact_name) between 1 and 80),
  add column contact_phone text
    check (contact_phone is null or contact_phone ~ '^\+7[0-9]{10}$'),
  add column contact_telegram text
    check (contact_telegram is null or contact_telegram ~ '^@[A-Za-z][A-Za-z0-9_]{4,31}$'),
  -- 32 случайных байта (64 hex-символа). Существующие заказы получают свой токен.
  add column access_token text not null unique
    default encode(extensions.gen_random_bytes(32), 'hex');

-- Email теперь может ввести сам клиент — проверяем формат (старые строки не трогаем).
alter table public.orders
  add constraint orders_contact_email_format
    check (contact_email is null or (char_length(contact_email) <= 254 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'))
    not valid;

grant insert (contact_name, contact_phone, contact_telegram),
      update (contact_name, contact_phone, contact_telegram)
  on public.orders to authenticated;

-- ---------------------------------------------------------------------------
-- Что не заполнено: контакты = имя и (телефон или Telegram).
-- Старый вариант (мессенджер + ник) пока тоже засчитывается — им пользуется
-- уже задеплоенный мастер; уберём после выката нового.
-- ---------------------------------------------------------------------------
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
  if not (
    (coalesce(btrim(o.contact_name), '') <> '' and (o.contact_phone is not null or o.contact_telegram is not null))
    or (o.contact_messenger is not null and coalesce(btrim(o.contact_handle), '') <> '')
  ) then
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
-- Оформление: email — подтверждённый адрес входа, а у анонимного клиента —
-- тот, что он ввёл сам (или пусто). Остальное как в 20261206150000.
-- ---------------------------------------------------------------------------
create or replace function public.transition_order(
  p_order_id uuid,
  p_to public.order_status,
  p_actor uuid,
  p_comment text default null
) returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_from public.order_status;
  v_missing text[];
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  v_from := o.status;

  if not public.order_transition_allowed(v_from, p_to) then
    raise exception 'transition_not_allowed' using errcode = 'P0001',
      detail = format('%s -> %s', v_from, p_to);
  end if;

  if p_to = 'paid' and not exists (select 1 from public.payments pm where pm.order_id = p_order_id) then
    raise exception 'payment_required' using errcode = 'P0001';
  end if;

  if v_from = 'draft' and p_to = 'awaiting_payment' then
    v_missing := public.order_missing_fields(p_order_id);
    if cardinality(v_missing) > 0 then
      raise exception 'order_incomplete' using errcode = 'P0001',
        detail = array_to_string(v_missing, ',');
    end if;

    update public.orders set
      status = p_to,
      price_kzt = (select pr.price_kzt from public.prices pr where pr.duration_sec = o.duration_sec),
      contact_email = coalesce(
        (select u.email from auth.users u where u.id = o.user_id and u.email_confirmed_at is not null),
        nullif(btrim(o.contact_email), '')
      )
    where id = p_order_id
    returning * into o;
  else
    update public.orders set
      status = p_to,
      delivered_at = case when p_to = 'delivered' then now() else delivered_at end
    where id = p_order_id
    returning * into o;
  end if;

  insert into public.order_events (order_id, from_status, to_status, actor_id, comment)
  values (p_order_id, v_from, p_to, p_actor, p_comment);

  return o;
end;
$$;

revoke all on function public.transition_order(uuid, public.order_status, uuid, text) from public, anon, authenticated;
grant execute on function public.transition_order(uuid, public.order_status, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Лимиты с одного IP. Храним не адрес, а его SHA-256.
-- ---------------------------------------------------------------------------
create table public.rate_limit_hits (
  id         bigint generated always as identity primary key,
  bucket     text not null,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);
create index rate_limit_hits_lookup on public.rate_limit_hits (bucket, ip_hash, created_at);

alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_hits from public, anon, authenticated;
grant all on public.rate_limit_hits to service_role;

-- true — можно (попытка записана), false — лимит за окно исчерпан.
create function public.rate_limit_take(p_bucket text, p_ip_hash text, p_limit integer, p_window interval)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  -- Две параллельные попытки с одного IP не проскочат лимит вместе.
  perform pg_advisory_xact_lock(hashtext(p_bucket || ':' || p_ip_hash));
  select count(*) into n from public.rate_limit_hits
    where bucket = p_bucket and ip_hash = p_ip_hash and created_at > now() - p_window;
  if n >= p_limit then
    return false;
  end if;
  insert into public.rate_limit_hits (bucket, ip_hash) values (p_bucket, p_ip_hash);
  return true;
end;
$$;

revoke all on function public.rate_limit_take(text, text, integer, interval) from public, anon, authenticated;
grant execute on function public.rate_limit_take(text, text, integer, interval) to service_role;

-- ---------------------------------------------------------------------------
-- Очистка (вызывает сервер по расписанию, см. src/lib/orders/purge.ts)
-- ---------------------------------------------------------------------------

-- Черновики анонимных клиентов без телефона и Telegram старше p_days дней.
create function public.stale_anonymous_drafts(p_days integer default 7)
returns table (order_id uuid, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.user_id
  from public.orders o
  join auth.users u on u.id = o.user_id
  where u.is_anonymous
    and o.status = 'draft'
    and o.contact_phone is null
    and o.contact_telegram is null
    and o.created_at < now() - make_interval(days => p_days)
  order by o.created_at
  limit 500;
$$;

-- Анонимные пользователи без единого заказа старше p_days дней.
create function public.stale_anonymous_users(p_days integer default 7)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users u
  where u.is_anonymous
    and u.created_at < now() - make_interval(days => p_days)
    and not exists (select 1 from public.orders o where o.user_id = u.id)
  order by u.created_at
  limit 500;
$$;

revoke all on function public.stale_anonymous_drafts(integer) from public, anon, authenticated;
revoke all on function public.stale_anonymous_users(integer) from public, anon, authenticated;
grant execute on function public.stale_anonymous_drafts(integer) to service_role;
grant execute on function public.stale_anonymous_users(integer) to service_role;
