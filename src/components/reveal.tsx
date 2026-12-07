"use client";

import { useEffect, useRef } from "react";

// Блок плавно появляется, когда доходит до экрана. Само появление — в globals.css (.reveal):
// при «уменьшить движение» в системе и без JS блок виден сразу.
export function Reveal({
  children,
  className = "",
  id,
  as: Tag = "div",
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
  as?: "div" | "section";
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref as React.Ref<HTMLDivElement>} id={id} className={`reveal ${className}`}>
      {children}
    </Tag>
  );
}

// Разделитель секций — полоска перфорации киноплёнки.
export function FilmDivider({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`film-perf ${className}`} />;
}
