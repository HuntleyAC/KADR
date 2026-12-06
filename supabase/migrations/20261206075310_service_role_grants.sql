-- Серверу (секретный ключ, роль service_role) нужны полные права на таблицы:
-- он меняет статусы, пишет журнал и оплаты, работает в админке.
-- В новых проектах Supabase эти права больше не выдаются автоматически.
-- RLS для service_role не действует, поэтому проверка «это админ» — в коде (requireAdmin).

grant all on public.styles, public.prices, public.settings, public.orders, public.heroes,
  public.hero_photos, public.order_events, public.payments to service_role;

grant usage, select on all sequences in schema public to service_role;
