-- Фаза 3: админка.
--   1. «Оплачен» — только вместе с записью об оплате. confirm_payment() пишет
--      оплату и меняет статус в одной транзакции: не бывает ни оплаты без
--      статуса, ни статуса без оплаты.
--   2. transition_order() отказывает в переходе в paid, если оплаты нет.

create or replace function public.transition_order(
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

  -- «Оплачен» — только если оплата записана (её пишет confirm_payment).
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


create function public.confirm_payment(
  p_order_id uuid,
  p_amount_kzt integer,
  p_actor uuid,
  p_comment text default null
) returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  -- Блокировка: две одновременные отметки не запишут оплату дважды.
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status <> 'awaiting_payment' then
    raise exception 'transition_not_allowed' using errcode = 'P0001',
      detail = format('%s -> paid', o.status);
  end if;
  if p_amount_kzt is null or p_amount_kzt <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;

  insert into public.payments (order_id, amount_kzt, comment, confirmed_by)
  values (p_order_id, p_amount_kzt, v_comment, p_actor);

  return public.transition_order(p_order_id, 'paid', p_actor, v_comment);
end;
$$;

revoke all on function public.transition_order(uuid, public.order_status, uuid, text) from public, anon, authenticated;
revoke all on function public.confirm_payment(uuid, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.transition_order(uuid, public.order_status, uuid, text) to service_role;
grant execute on function public.confirm_payment(uuid, integer, uuid, text) to service_role;
