-- Фаза 2: мастер заказа.
--   * короткий номер заказа (KADR-1001) — для комментария к переводу Kaspi;
--   * описание у стилей;
--   * фото: без HEIC, не больше 5 на героя;
--   * transition_order() — единственный способ сменить статус заказа.

-- ---------------------------------------------------------------------------
-- Номер заказа и описание стиля
-- ---------------------------------------------------------------------------

alter table public.orders
  add column number bigint generated always as identity (start with 1001) unique;

alter table public.styles
  add column description text not null default '';

-- Клиенту новые колонки доступны только на чтение (select на всю таблицу уже выдан).

-- ---------------------------------------------------------------------------
-- Фото: только JPEG/PNG/WEBP (HEIC не принимают AI-сервисы; iPhone сам
-- конвертирует снимок в JPEG, если поле загрузки не разрешает HEIC).
-- ---------------------------------------------------------------------------

update storage.buckets
  set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id = 'hero-photos';

-- Не больше 5 фото на героя — проверка в базе, а не только в интерфейсе:
-- клиент добавляет фото напрямую, минуя наш сервер.
create function public.check_hero_photo_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Блокируем героя, чтобы две параллельные загрузки не обошли лимит.
  perform 1 from public.heroes where id = new.hero_id for update;
  if (select count(*) from public.hero_photos where hero_id = new.hero_id) >= 5 then
    raise exception 'hero_photo_limit' using errcode = 'P0001',
      hint = 'Не больше 5 фото на героя';
  end if;
  return new;
end;
$$;

create trigger hero_photos_limit before insert on public.hero_photos
  for each row execute function public.check_hero_photo_limit();

-- ---------------------------------------------------------------------------
-- Смена статуса заказа
-- ---------------------------------------------------------------------------

-- Разрешённые переходы (SPEC §6):
--   draft → awaiting_payment → paid → scripting → in_production → delivered,
--   cancelled — из любого статуса до delivered.
create function public.order_transition_allowed(
  p_from public.order_status,
  p_to public.order_status
) returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_to = 'cancelled' then p_from not in ('delivered', 'cancelled')
    else (p_from, p_to) in (
      ('draft', 'awaiting_payment'),
      ('awaiting_payment', 'paid'),
      ('paid', 'scripting'),
      ('scripting', 'in_production'),
      ('in_production', 'delivered')
    )
  end;
$$;

-- Что мешает оформить заказ (пустой массив — всё заполнено).
-- Коды разбирает сервер и показывает клиенту понятным текстом.
create function public.order_missing_fields(p_order_id uuid)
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
    missing := missing || 'occasion';
  end if;
  if o.story = '{}'::jsonb then
    missing := missing || 'story';
  end if;
  if not exists (select 1 from public.heroes h where h.order_id = o.id) then
    missing := missing || 'heroes';
  elsif exists (
    select 1 from public.heroes h
    where h.order_id = o.id
      and (select count(*) from public.hero_photos p where p.hero_id = h.id) not between 2 and 5
  ) then
    missing := missing || 'photos';
  end if;
  if o.style_id is null
     or not exists (select 1 from public.styles s where s.id = o.style_id and s.is_active) then
    missing := missing || 'style';
  end if;
  if o.duration_sec is null
     or not exists (select 1 from public.prices pr where pr.duration_sec = o.duration_sec) then
    missing := missing || 'duration';
  end if;
  if o.contact_messenger is null or coalesce(btrim(o.contact_handle), '') = '' then
    missing := missing || 'contacts';
  end if;
  if o.consent_data_at is null then
    missing := missing || 'consent';
  end if;

  return missing;
end;
$$;

-- Единственная точка смены статуса: проверяет переход, при оформлении —
-- полноту заказа, фиксирует цену и email, пишет журнал. Всё в одной транзакции.
-- Вызывать может только сервер (service_role).
create function public.transition_order(
  p_order_id uuid,
  p_to public.order_status,
  p_actor uuid,
  p_comment text default null
) returns public.orders
language plpgsql
-- security definer: функции нужно прочитать email клиента из auth.users.
-- Вызвать её может только service_role (см. grant ниже).
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_from public.order_status;
  v_missing text[];
begin
  -- Блокировка строки: два одновременных запроса не сменят статус дважды.
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  v_from := o.status;

  if not public.order_transition_allowed(v_from, p_to) then
    raise exception 'transition_not_allowed' using errcode = 'P0001',
      detail = format('%s -> %s', v_from, p_to);
  end if;

  if v_from = 'draft' and p_to = 'awaiting_payment' then
    v_missing := public.order_missing_fields(p_order_id);
    if cardinality(v_missing) > 0 then
      raise exception 'order_incomplete' using errcode = 'P0001',
        detail = array_to_string(v_missing, ',');
    end if;

    update public.orders set
      status = p_to,
      -- Цена — из справочника на момент оформления, не из браузера.
      price_kzt = (select pr.price_kzt from public.prices pr where pr.duration_sec = o.duration_sec),
      -- Email — тот, с которым клиент вошёл (подтверждён ссылкой из письма).
      contact_email = (select u.email from auth.users u where u.id = o.user_id)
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

revoke all on function public.order_transition_allowed(public.order_status, public.order_status) from public, anon, authenticated;
revoke all on function public.order_missing_fields(uuid) from public, anon, authenticated;
revoke all on function public.transition_order(uuid, public.order_status, uuid, text) from public, anon, authenticated;
revoke all on function public.check_hero_photo_limit() from public, anon, authenticated;

grant execute on function public.order_transition_allowed(public.order_status, public.order_status) to service_role;
grant execute on function public.order_missing_fields(uuid) to service_role;
grant execute on function public.transition_order(uuid, public.order_status, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Описания стартовых стилей (редактируются в админке, фаза 3)
-- ---------------------------------------------------------------------------

update public.styles set description = 'Тёплая объёмная анимация, как в семейных мультфильмах.'
  where name = 'Pixar-3D анимация';
update public.styles set description = 'Живой кадр, как в кино: свет, глубина, настоящие эмоции.'
  where name = 'Кинематографичный реализм';
