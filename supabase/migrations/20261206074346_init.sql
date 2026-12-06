-- Фаза 1: схема заказов, справочники, RLS, Storage.
--
-- Принцип доступа:
--   * клиент (роль authenticated) видит и меняет только свои строки — это делает RLS;
--   * какие КОЛОНКИ клиент вправе менять, задают GRANT'ы: например, статус заказа
--     клиенту не выдан вовсе, поэтому сменить его он не может даже в своём черновике;
--   * админка и смена статусов работают на сервере с секретным ключом (роль service_role),
--     который обходит RLS. Проверка «это админ» — в коде сервера (requireAdmin).

-- ---------------------------------------------------------------------------
-- Типы
-- ---------------------------------------------------------------------------

create type public.order_status as enum (
  'draft', 'awaiting_payment', 'paid', 'scripting', 'in_production', 'delivered', 'cancelled'
);

create type public.occasion as enum ('birthday', 'anniversary', 'wedding', 'family', 'other');

create type public.voiceover as enum ('none', 'ru', 'kk');

create type public.hero_role as enum (
  'me', 'partner', 'child', 'parent', 'grandparent', 'sibling', 'friend', 'pet', 'other'
);

create type public.messenger as enum ('telegram', 'whatsapp');

-- Общий триггер: обновляет updated_at при каждом изменении строки.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Справочники (редактируются в админке, фаза 3)
-- ---------------------------------------------------------------------------

create table public.styles (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  prompt_template text not null default '',
  is_active       boolean not null default true,
  sort            integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Цена зависит только от длины (решение: наценки за стиль пока нет).
create table public.prices (
  duration_sec integer primary key check (duration_sec in (30, 60, 120)),
  price_kzt    integer not null check (price_kzt >= 0),
  updated_at   timestamptz not null default now()
);

-- Настройки «ключ → значение»: реквизиты Kaspi, системный промпт Claude, лимиты и т.п.
create table public.settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create trigger styles_updated_at before update on public.styles
  for each row execute function public.set_updated_at();
create trigger prices_updated_at before update on public.prices
  for each row execute function public.set_updated_at();
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Заказы
-- ---------------------------------------------------------------------------

create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  -- Владелец проставляется автоматически из сессии; клиент задать его не может.
  -- restrict: удалить пользователя с заказами нельзя (заказы — история оплат).
  user_id           uuid not null default auth.uid() references auth.users (id) on delete restrict,
  status            public.order_status not null default 'draft',

  occasion          public.occasion,
  occasion_other    text,
  -- Ответы на наводящие вопросы и свободный рассказ (структуру задаёт мастер, фаза 2).
  story             jsonb not null default '{}'::jsonb,
  style_id          uuid references public.styles (id),
  duration_sec      integer check (duration_sec in (30, 60, 120)),
  voiceover         public.voiceover not null default 'none',
  text_overlay      boolean not null default false,

  contact_email     text,
  contact_messenger public.messenger,
  contact_handle    text,

  -- Обязательное согласие на обработку фото и ПДн (включая передачу AI-сервисам).
  consent_data_at   timestamptz,
  -- Отдельное согласие показывать ролик как пример. По умолчанию — нет.
  consent_showcase  boolean not null default false,

  -- Заполняет сервер: цена фиксируется при оформлении, финал — при доставке.
  price_kzt         integer check (price_kzt >= 0),
  final_video_path  text,
  delivered_at      timestamptz,

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index orders_user_id_idx on public.orders (user_id);
create index orders_status_idx on public.orders (status);

create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.heroes (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  name       text not null,
  age        integer check (age between 0 and 150),
  role       public.hero_role not null,
  sort       integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index heroes_order_id_idx on public.heroes (order_id);

create trigger heroes_updated_at before update on public.heroes
  for each row execute function public.set_updated_at();

create table public.hero_photos (
  id           uuid primary key default gen_random_uuid(),
  hero_id      uuid not null references public.heroes (id) on delete cascade,
  order_id     uuid not null references public.orders (id) on delete cascade,
  -- Путь в бакете hero-photos: {user_id}/{order_id}/{файл}
  storage_path text not null unique,
  created_at   timestamptz not null default now()
);

create index hero_photos_hero_id_idx on public.hero_photos (hero_id);
create index hero_photos_order_id_idx on public.hero_photos (order_id);

-- Журнал смены статусов. Пишет только сервер.
create table public.order_events (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status   public.order_status not null,
  actor_id    uuid references auth.users (id) on delete set null,
  comment     text,
  created_at  timestamptz not null default now()
);

create index order_events_order_id_idx on public.order_events (order_id);

-- Ручное подтверждение оплаты Kaspi. Пишет только сервер.
create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete restrict,
  amount_kzt   integer not null check (amount_kzt > 0),
  comment      text,
  confirmed_by uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index payments_order_id_idx on public.payments (order_id);

-- ---------------------------------------------------------------------------
-- Права на таблицы (GRANT): сначала забираем всё, потом выдаём только нужное.
-- ---------------------------------------------------------------------------

revoke all on public.styles, public.prices, public.settings, public.orders, public.heroes,
  public.hero_photos, public.order_events, public.payments from anon, authenticated;

-- Справочники стилей и цен читают все (нужны на лендинге и в мастере).
grant select on public.styles, public.prices to anon, authenticated;
-- settings клиенту недоступны совсем: сервер сам отдаёт нужное (например, реквизиты Kaspi).

-- Заказ: клиент читает свой, создаёт черновик и правит в нём только «свои» поля.
grant select on public.orders to authenticated;
grant insert (
  occasion, occasion_other, story, style_id, duration_sec, voiceover, text_overlay,
  contact_email, contact_messenger, contact_handle, consent_data_at, consent_showcase
) on public.orders to authenticated;
grant update (
  occasion, occasion_other, story, style_id, duration_sec, voiceover, text_overlay,
  contact_email, contact_messenger, contact_handle, consent_data_at, consent_showcase
) on public.orders to authenticated;
-- Нет прав на: user_id, status, price_kzt, final_video_path, delivered_at. Нет DELETE.

grant select, delete on public.heroes to authenticated;
grant insert (order_id, name, age, role, sort) on public.heroes to authenticated;
grant update (name, age, role, sort) on public.heroes to authenticated;

grant select, delete on public.hero_photos to authenticated;
grant insert (hero_id, order_id, storage_path) on public.hero_photos to authenticated;

grant select on public.order_events, public.payments to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: какие СТРОКИ доступны
-- ---------------------------------------------------------------------------

alter table public.styles       enable row level security;
alter table public.prices       enable row level security;
alter table public.settings     enable row level security;
alter table public.orders       enable row level security;
alter table public.heroes       enable row level security;
alter table public.hero_photos  enable row level security;
alter table public.order_events enable row level security;
alter table public.payments     enable row level security;

create policy "styles: активные видны всем" on public.styles
  for select to anon, authenticated using (is_active);

create policy "prices: видны всем" on public.prices
  for select to anon, authenticated using (true);

-- settings: политик нет → для anon/authenticated строк нет.

create policy "orders: клиент видит свои" on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "orders: клиент создаёт свой черновик" on public.orders
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'draft');

create policy "orders: клиент правит свой черновик" on public.orders
  for update to authenticated
  using (user_id = (select auth.uid()) and status = 'draft')
  with check (user_id = (select auth.uid()) and status = 'draft');

create policy "heroes: клиент видит героев своих заказов" on public.heroes
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = heroes.order_id and o.user_id = (select auth.uid())
  ));

create policy "heroes: клиент добавляет в свой черновик" on public.heroes
  for insert to authenticated
  with check (exists (
    select 1 from public.orders o
    where o.id = heroes.order_id and o.user_id = (select auth.uid()) and o.status = 'draft'
  ));

create policy "heroes: клиент правит в своём черновике" on public.heroes
  for update to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = heroes.order_id and o.user_id = (select auth.uid()) and o.status = 'draft'
  ));

create policy "heroes: клиент удаляет из своего черновика" on public.heroes
  for delete to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = heroes.order_id and o.user_id = (select auth.uid()) and o.status = 'draft'
  ));

create policy "hero_photos: клиент видит фото своих заказов" on public.hero_photos
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = hero_photos.order_id and o.user_id = (select auth.uid())
  ));

-- Фото можно привязать только к герою того же заказа и только по пути своей папки.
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
  );

create policy "hero_photos: клиент удаляет из своего черновика" on public.hero_photos
  for delete to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = hero_photos.order_id and o.user_id = (select auth.uid()) and o.status = 'draft'
  ));

create policy "order_events: клиент видит журнал своих заказов" on public.order_events
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_events.order_id and o.user_id = (select auth.uid())
  ));

create policy "payments: клиент видит оплаты своих заказов" on public.payments
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = payments.order_id and o.user_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- Storage: все бакеты приватные (доступ к файлам — по подписанным ссылкам)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('hero-photos', 'hero-photos', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  -- Кадры и дубли видео от Higgsfield (фаза 5). Клиенту недоступны.
  ('generations', 'generations', false, null, null),
  -- Готовые ролики. Клиент получает их по подписанной ссылке от сервера (фаза 6).
  ('finals', 'finals', false, null, null);

-- Фото героев: путь {user_id}/{order_id}/{файл}.
-- Загружать можно только в свою папку и только в свой черновик.
create policy "hero-photos: клиент загружает в свой черновик" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'hero-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.orders o
      where o.id::text = (storage.foldername(name))[2]
        and o.user_id = (select auth.uid())
        and o.status = 'draft'
    )
  );

create policy "hero-photos: клиент видит свои" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'hero-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "hero-photos: клиент удаляет из своего черновика" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'hero-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.orders o
      where o.id::text = (storage.foldername(name))[2]
        and o.user_id = (select auth.uid())
        and o.status = 'draft'
    )
  );

-- Для бакетов generations и finals политик нет: клиент к ним доступа не имеет.

-- ---------------------------------------------------------------------------
-- Начальные данные (временные, меняются в админке)
-- ---------------------------------------------------------------------------

insert into public.styles (name, prompt_template, sort) values
  ('Pixar-3D анимация', '', 1),
  ('Кинематографичный реализм', '', 2);

insert into public.prices (duration_sec, price_kzt) values
  (30, 22500),
  (60, 45000),
  (120, 90000);

insert into public.settings (key, value) values
  -- Реквизиты заполняются в админке (фаза 3).
  ('kaspi', '{"recipient": "", "phone": "", "note": ""}'::jsonb),
  -- Курс $ → ₸ для сводки затрат. Пусто, пока не задан в админке.
  ('usd_kzt_rate', 'null'::jsonb),
  ('default_keyframe_variants', '2'::jsonb),
  ('default_video_takes', '2'::jsonb),
  ('order_spend_limit_usd', '25'::jsonb),
  ('turnaround_text', '"5–7 рабочих дней"'::jsonb),
  ('photo_retention_days', '30'::jsonb),
  ('claude_system_prompt', to_jsonb($prompt$Ты — сценарист и режиссёр коротких анимационных фильмов по реальным историям людей.
Твоя задача — превратить историю клиента в фильм из сцен по 10 секунд.
Правила:
- [шаблон структуры сцены — впишет админ]
- [шаблон промпта для стиля — берётся из справочника стилей]
- Озвучка и текст поверх кадра — всегда отдельными полями, не внутри промпта.
- Внешность героев описывай по фото одинаково во всех сценах.
- Дети — только в обычных добрых семейных сценах.
- Не выдумывай факты, которых нет в истории клиента. Если чего-то не хватает — спроси админа.$prompt$::text));
