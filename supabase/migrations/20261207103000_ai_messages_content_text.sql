-- ai_messages.content: json → text.
-- Тип json не помог: API Supabase (PostgREST) при записи и чтении всё равно
-- пропускает значение через jsonb и переставляет ключи. Храним строку — ровно
-- тот JSON, что ушёл в Claude API или пришёл из него; сервер разбирает её сам.
-- Проверка: tests/chat.test.ts («переписка только дополняется»).
alter table public.ai_messages alter column content type text using content::text;
