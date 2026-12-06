-- ai_messages.content: jsonb → json.
-- jsonb хранит объекты в своём порядке ключей, и прочитанная переписка отличалась
-- бы от отправленной байт в байт (например, input вызова инструмента). Для Claude
-- это изменённая история: кэш промахивается, а блоки рассуждений могут быть отклонены.
-- json хранит текст ровно таким, каким его записали. Нашёл тест tests/chat.test.ts.
alter table public.ai_messages alter column content type json using content::json;
