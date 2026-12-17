import { metrikaEnabled, ymId } from "@/lib/analytics";
import { YandexMetrika } from "@/components/yandex-metrika";

// Метрика есть только в production и только при заданном NEXT_PUBLIC_YM_ID: в разработке
// и в тестах скрипта на странице нет.
export function MetrikaSlot() {
  if (!metrikaEnabled()) return null;
  return <YandexMetrika id={ymId()!} />;
}
