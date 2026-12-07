-- Лимит расходов на заказ — свой для каждой длины ролика (решение после цен Higgsfield,
-- 2026-12-07): 30 с — $10, 60 с — $18, 120 с — $35. Меняется в Справочниках.
-- По умолчанию на сцену: 4 варианта кадра и 2 дубля видео.

insert into public.settings (key, value) values
  ('order_spend_limit_usd_30', '10'::jsonb),
  ('order_spend_limit_usd_60', '18'::jsonb),
  ('order_spend_limit_usd_120', '35'::jsonb)
on conflict (key) do update set value = excluded.value;

delete from public.settings where key = 'order_spend_limit_usd';

update public.settings set value = '4'::jsonb where key = 'default_keyframe_variants';
update public.settings set value = '2'::jsonb where key = 'default_video_takes';
