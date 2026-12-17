// Вебвизор Яндекс Метрики не записывает содержимое и ввод на этих страницах
// (мастер заказа, страницы заказа: имя, телефон, история, фото).
// display: contents — обёртка не влияет на вёрстку.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="ym-hide-content ym-disable-keys contents">{children}</div>;
}
