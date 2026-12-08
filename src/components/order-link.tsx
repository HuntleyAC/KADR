"use client";

import { useState } from "react";
import { t } from "@/content";

// Личная ссылка на заказ с кнопкой «Скопировать».
export function OrderLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="card flex flex-col gap-3 border-accent/50 p-5" data-testid="order-link">
      <h2 className="text-xl font-semibold">{t.order.linkTitle}</h2>
      <p className="text-zinc-400">{t.order.linkLead}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={t.order.linkTitle}
          className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-transparent px-3 py-2 font-mono text-sm"
          data-testid="order-link-url"
        />
        <button
          type="button"
          className="btn btn-secondary shrink-0"
          onClick={async () => {
            await navigator.clipboard?.writeText(url).catch(() => {});
            setCopied(true);
          }}
        >
          {copied ? t.order.linkCopied : t.order.linkCopy}
        </button>
      </div>
    </section>
  );
}
