"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/content";
import { inputClass } from "@/components/input-class";
import { Markdown } from "@/components/markdown";
import type { ChatEvent } from "@/lib/claude/engine";

type Message = { id: number; role: string; display_text: string | null; created_at: string };

const c = t.admin.chat;

// Чат с Claude: сохранённая переписка (с сервера) + ответ, который печатается сейчас.
// После ответа страница обновляется — сцены, расходы и переписка берутся из базы.
export function Chat({ orderId, messages, enabled }: { orderId: string; messages: Message[]; enabled: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [live, setLive] = useState("");
  const [thinking, setThinking] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function handle(e: ChatEvent) {
    switch (e.type) {
      case "thinking":
        setThinking(true);
        break;
      case "text":
        setThinking(false);
        setLive((s) => s + e.text);
        break;
      case "tool":
        setThinking(false);
        setNotes((n) => [...n, e.ok ? `${c.toolOk}: ${e.summary}` : c.toolFail]);
        // Сцены уже в базе — показать их, не дожидаясь конца ответа.
        startTransition(() => router.refresh());
        break;
      case "limit":
        setError(c.limit(`$${e.spentUsd.toFixed(2)}`, `$${e.limitUsd.toFixed(2)}`));
        break;
      case "error":
        setError(c.errors[e.code] ?? c.errors.internal);
        break;
      case "done":
        break;
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    setPendingText(message);
    setText("");
    setLive("");
    setNotes([]);
    setError(null);
    setThinking(false);
    try {
      const res = await fetch(`/admin/orders/${orderId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: message }),
      });
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) if (line.trim()) handle(JSON.parse(line) as ChatEvent);
      }
    } catch {
      setError(c.errors.network);
    } finally {
      setSending(false);
      setThinking(false);
      // Переписка, сцены и расходы — из базы; временный текст убираем после обновления.
      startTransition(() => {
        router.refresh();
        setPendingText(null);
        setLive("");
      });
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-300 p-5 dark:border-zinc-700" data-testid="chat">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{c.title}</h2>
        <p className="text-sm text-zinc-500">{enabled ? c.lead : c.unavailable}</p>
      </div>

      <ol className="flex max-h-[32rem] flex-col gap-3 overflow-y-auto" data-testid="chat-messages">
        {messages.length === 0 && !pendingText && <li className="text-sm text-zinc-500">{c.empty}</li>}
        {messages.map((m) => (
          <Bubble key={m.id} role={m.role} text={m.display_text ?? ""} />
        ))}
        {pendingText && <Bubble role="user" text={pendingText} testId="chat-pending" />}
        {(live || thinking || (sending && !live)) && (
          <li className="flex flex-col gap-1" data-testid="chat-live">
            <span className="text-xs text-zinc-500">{c.claude}</span>
            {live ? (
              <div className="rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
                <Markdown text={live} />
              </div>
            ) : (
              <p className="text-sm text-zinc-500" role="status">{c.thinking}</p>
            )}
          </li>
        )}
      </ol>

      {notes.map((n, i) => (
        <p key={i} className="text-sm text-green-700 dark:text-green-400" role="status">{n}</p>
      ))}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {enabled && (
        <form ref={formRef} onSubmit={send} className="flex flex-col gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Ctrl/Cmd+Enter — отправить.
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) formRef.current?.requestSubmit();
            }}
            rows={3}
            maxLength={8000}
            placeholder={c.placeholder}
            aria-label={c.placeholder}
            disabled={sending}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="w-fit rounded-lg bg-foreground px-6 py-3 font-medium text-background disabled:opacity-50"
          >
            {sending ? c.sending : c.send}
          </button>
        </form>
      )}
    </section>
  );
}

function Bubble({ role, text, testId }: { role: string; text: string; testId?: string }) {
  const mine = role === "user";
  return (
    <li className={`flex flex-col gap-1 ${mine ? "items-end" : ""}`} data-testid={testId ?? (mine ? "chat-user" : "chat-claude")}>
      <span className="text-xs text-zinc-500">{mine ? c.you : c.claude}</span>
      {mine ? (
        <p className="max-w-[90%] whitespace-pre-wrap rounded-lg bg-foreground px-3 py-2 text-background">{text}</p>
      ) : (
        // Ответы Claude — в Markdown (заголовки, **жирный**, списки, таблицы).
        <div className="max-w-[90%] rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
          <Markdown text={text} />
        </div>
      )}
    </li>
  );
}
