"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { goal, trackablePath, type Goal } from "@/lib/analytics";

// Счётчик Яндекс Метрики. Рендерится только в production при заданном NEXT_PUBLIC_YM_ID
// (решает корневой layout). Скрипт грузится с первой разрешённой страницы; переходы
// внутри сайта отправляются как просмотры (hit). Клик по элементу с data-goal — цель.
export function YandexMetrika({ id }: { id: number }) {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!trackablePath(pathname)) return;
    if (!enabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- адрес страницы известен только в браузере
      setEnabled(true);
      last.current = window.location.href;
      return;
    }
    // Переход без перезагрузки: просмотр новой страницы.
    const url = window.location.href;
    if (url === last.current) return;
    const ym = (window as unknown as { ym?: (...a: unknown[]) => void }).ym;
    ym?.(id, "hit", url, { referer: last.current ?? undefined });
    last.current = url;
  }, [pathname, enabled, id]);

  useEffect(() => {
    if (!enabled) return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-goal]");
      if (el?.dataset.goal) goal(el.dataset.goal as Goal);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [enabled]);

  if (!enabled) return null;
  return (
    <Script id="yandex-metrika" strategy="afterInteractive">
      {`(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();for(var j=0;j<document.scripts.length;j++){if(document.scripts[j].src===r){return;}}k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})(window,document,"script","https://mc.yandex.ru/metrika/tag.js","ym");
ym(${id},"init",{clickmap:true,trackLinks:true,accurateTrackBounce:true,webvisor:true});`}
    </Script>
  );
}

// Цель при показе страницы (например, landing_view_couples).
export function GoalOnView({ name }: { name: Goal }) {
  useEffect(() => {
    // Скрипт Метрики мог ещё не загрузиться: очередь ym() появляется сразу, а цель — чуть позже.
    const t = setTimeout(() => goal(name), 1500);
    return () => clearTimeout(t);
  }, [name]);
  return null;
}
