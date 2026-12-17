"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { parseUtmCookie, pickUtm, UTM_COOKIE, withUtm, type Utm } from "@/lib/utm";

// Кнопка-ссылка, которая несёт UTM-метки дальше (из адреса страницы или cookie kadr_utm).
// Страницы статичные, поэтому метки добавляются в браузере после загрузки.
export function CtaLink({
  href,
  className,
  testId,
  fallbackUtm,
  goal,
  children,
}: {
  // Цель Метрики при клике (см. YandexMetrika: клик по [data-goal]).
  goal?: string;
  href: string;
  // Метки, если посетитель пришёл без своих (например, лендинг партнёров → контакты).
  fallbackUtm?: Utm;
  className?: string;
  testId?: string;
  children: React.ReactNode;
}) {
  const [target, setTarget] = useState(href);
  useEffect(() => {
    const fromUrl = pickUtm(new URLSearchParams(window.location.search));
    const cookie = document.cookie.split("; ").find((c) => c.startsWith(`${UTM_COOKIE}=`));
    const utm = fromUrl ?? parseUtmCookie(cookie?.slice(UTM_COOKIE.length + 1)) ?? fallbackUtm ?? null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- адрес страницы и cookie есть только в браузере
    setTarget(withUtm(href, utm));
  }, [href, fallbackUtm]);
  return (
    <Link href={target} className={className} data-testid={testId} data-goal={goal}>
      {children}
    </Link>
  );
}
