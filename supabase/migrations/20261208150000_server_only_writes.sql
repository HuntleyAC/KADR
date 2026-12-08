-- Второй шаг заказа без входа (после выката кода из 20261208120000):
--   1. Черновик создаёт только сервер (startOrder: Turnstile + лимит с IP).
--      Клиент больше не вставляет строки в orders напрямую.
--   2. Фото загружаются только по одноразовой ссылке от сервера
--      (preparePhotoUpload: проверка заказа, размера и лимит с IP).
--      Прямой загрузки в бакет у клиента больше нет.
--   3. Строку hero_photos клиент добавляет только для файла, который
--      действительно лежит в его папке (без «фото-пустышек»).
--   4. Контакты = имя и (телефон или Telegram); старый «мессенджер + ник»
--      больше не засчитывается (прежний мастер уже не задеплоен).

drop policy "orders: клиент создаёт свой черновик" on public.orders;
revoke insert on public.orders from authenticated;
revoke insert (
  occasion, occasion_other, story, style_id, duration_sec, voiceover, text_overlay,
  contact_email, contact_messenger, contact_handle, consent_data_at, consent_showcase,
  contact_name, contact_phone, contact_telegram
) on public.orders from authenticated;

drop policy "hero-photos: клиент загружает в свой черновик" on storage.objects;

drop policy "hero_photos: клиент добавляет в свой черновик" on public.hero_photos;
create policy "hero_photos: клиент добавляет в свой черновик" on public.hero_photos
  for insert to authenticated
  with check (
    exists (
      select 1 from public.orders o
      join public.heroes h on h.order_id = o.id
      where o.id = hero_photos.order_id
        and h.id = hero_photos.hero_id
        and o.user_id = (select auth.uid())
        and o.status = 'draft'
    )
    and storage_path like (select auth.uid())::text || '/' || hero_photos.order_id::text || '/%'
    -- Файл уже загружен (по ссылке от сервера) и лежит в папке клиента.
    and exists (
      select 1 from storage.objects so
      where so.bucket_id = 'hero-photos' and so.name = hero_photos.storage_path
    )
  );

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
  if coalesce(btrim(o.contact_name), '') = '' or (o.contact_phone is null and o.contact_telegram is null) then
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
