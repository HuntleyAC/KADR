// Заглушка Claude API для e2e: отвечает в формате стриминга Anthropic (SSE)
// и запоминает запросы. Сайт ходит к ней через ANTHROPIC_BASE_URL
// (см. playwright.config.ts) — настоящий Claude в тестах не вызывается.
//
// Ответы:
//   после результата инструмента           → «Сцены записаны…», end_turn;
//   в сообщении админа есть «[дорого]»      → ответ на 1 млн выходных токенов ($20), end_turn;
//   «[кадр]»                               → generate_keyframe: сцена 1, 2 варианта;
//   «[видео]»                              → generate_video: сцена 1, 1 дубль;
//   иначе                                  → текст + update_scenes на все сцены заказа.
//   GET /__requests — запросы, POST /__reset — очистить.
//
// Подпись блока рассуждений, как у настоящего API, привязана к системному промпту и набору
// инструментов: если в истории есть блок, подписанный с другими, — 400 «bound to a different
// conversation» (так проверяется «Обновить промпт до текущего» и смена инструментов).
import { createHash } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_ANTHROPIC_PORT || 3299);
const requests = [];
let counter = 0;

function sse(res, events) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  for (const e of events) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  res.end();
}

function reply(body) {
  const last = body.messages.at(-1);
  const blocks = Array.isArray(last.content) ? last.content : [{ type: "text", text: String(last.content) }];
  const context = JSON.stringify(body.messages[0]);
  const scenes = Number(context.match(/— (\d+) сцен/)?.[1] ?? 3);
  const hero = context.match(/\\n1\. ([^ ]+) —/)?.[1] ?? "Герой";

  const result = blocks.find((b) => b.type === "tool_result");
  if (result) {
    const said = typeof result.content === "string" ? result.content : JSON.stringify(result.content);
    if (said.includes("Предложено")) return { text: "Предложение ждёт вашей кнопки в карточке.", stop: "end_turn", output: 30 };
    if (result.is_error) return { text: `Не получилось: ${said}`, stop: "end_turn", output: 30 };
    return { text: "Сцены записаны. Посмотрите редактор.", stop: "end_turn", output: 40 };
  }
  const userText = blocks.map((b) => b.text ?? "").join("\n");
  if (userText.includes("[дорого]")) {
    return { text: "Дорогой ответ.", stop: "end_turn", output: 1_000_000 };
  }
  if (userText.includes("[кадр]")) {
    return { text: "Предлагаю кадры первой сцены.", stop: "tool_use", output: 80, toolName: "generate_keyframe", tool: { scene: 1, count: 2 } };
  }
  if (userText.includes("[видео]")) {
    return {
      text: "Предлагаю видео первой сцены.",
      stop: "tool_use",
      output: 80,
      toolName: "generate_video",
      tool: { scene: 1, count: 1, motion_prompt: "slow push-in towards the face" },
    };
  }
  return {
    text: `Предлагаю **сценарий** из ${scenes} сцен.\n\n- первая сцена — знакомство\n- последняя — финал`,
    stop: "tool_use",
    output: 300,
    tool: {
      scenes: Array.from({ length: scenes }, (_, i) => ({
        number: i + 1,
        description: `Сцена ${i + 1}: ${hero} в кадре`,
        prompt: `scene ${i + 1} prompt`,
        voiceover: i === 0 ? "Это история о любви." : "",
        overlay: "",
        heroes: [hero],
      })),
    },
  };
}

const systemHash = (body) =>
  createHash("sha256")
    .update(Array.isArray(body.system) ? body.system.map((b) => b.text).join("\n") : String(body.system ?? ""))
    .update(JSON.stringify(body.tools ?? []))
    .digest("hex")
    .slice(0, 12);

// Первый блок рассуждений, подписанный другим системным промптом.
function boundElsewhere(body) {
  const hash = systemHash(body);
  for (const [i, m] of body.messages.entries()) {
    if (m.role !== "assistant" || !Array.isArray(m.content)) continue;
    for (const [j, b] of m.content.entries()) {
      const signed = b.type === "thinking" && /:([0-9a-f]{12})$/.exec(b.signature ?? "");
      if (signed && signed[1] !== hash) return `messages.${i}.content.${j}`;
    }
  }
  return null;
}

function events(r, cached, hash) {
  counter += 1;
  const list = [
    {
      type: "message_start",
      message: {
        id: `msg_mock_${counter}`,
        type: "message",
        role: "assistant",
        model: "claude-opus-5-5",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 500, output_tokens: 1, cache_creation_input_tokens: cached ? 200 : 3000, cache_read_input_tokens: cached ? 3000 : 0 },
      },
    },
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: `mock-signature-${counter}:${hash}` } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    // Текст кусками — как настоящий стриминг.
    ...r.text.match(/.{1,8}/gsu).map((chunk) => ({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: chunk } })),
    { type: "content_block_stop", index: 1 },
  ];
  if (r.tool) {
    list.push(
      { type: "content_block_start", index: 2, content_block: { type: "tool_use", id: `toolu_mock_${counter}`, name: r.toolName ?? "update_scenes", input: {} } },
      { type: "content_block_delta", index: 2, delta: { type: "input_json_delta", partial_json: JSON.stringify(r.tool) } },
      { type: "content_block_stop", index: 2 },
    );
  }
  list.push(
    { type: "message_delta", delta: { stop_reason: r.stop, stop_sequence: null }, usage: { output_tokens: r.output } },
    { type: "message_stop" },
  );
  return list;
}

createServer((req, res) => {
  if (req.method === "GET" && req.url === "/__health") return res.end("ok");
  if (req.method === "GET" && req.url === "/__requests") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(requests));
  }
  if (req.method === "POST" && req.url === "/__reset") {
    requests.length = 0;
    return res.end("ok");
  }
  if (req.method === "POST" && req.url?.startsWith("/v1/messages")) {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw);
      requests.push(body);
      const bad = boundElsewhere(body);
      if (bad) {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(
          JSON.stringify({
            type: "error",
            error: {
              type: "invalid_request_error",
              message: `${bad}: Invalid \`signature\` in \`thinking\` block. The block is bound to a different conversation. The system prompt differs from the one this block was created with.`,
            },
          }),
        );
      }
      sse(res, events(reply(body), requests.length > 1, systemHash(body)));
    });
    return;
  }
  res.writeHead(404).end();
}).listen(PORT, () => console.log(`mock-anthropic on ${PORT}`));
