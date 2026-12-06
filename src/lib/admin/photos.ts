import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// Удаляет фото героев заказа: сначала файлы, затем записи — только о файлах,
// которых в хранилище больше нет. Если хранилище не ответило, записи остаются,
// и удаление можно повторить (кнопка «Удалить фото» в карточке заказа).
// Вызывать только после requireAdmin().
export async function deleteOrderPhotos(orderId: string): Promise<{ deleted: number; left: number }> {
  const admin = createAdminClient();
  const { data: photos, error } = await admin.from("hero_photos").select("id, storage_path").eq("order_id", orderId);
  if (error) throw error;
  if (!photos.length) return { deleted: 0, left: 0 };

  const bucket = admin.storage.from("hero-photos");
  const removed = await bucket.remove(photos.map((p) => p.storage_path));
  if (removed.error) console.error("deleteOrderPhotos: storage remove failed:", removed.error.message);

  // Что осталось в папках заказа ({user}/{order}/…) после удаления.
  const folders = [...new Set(photos.map((p) => p.storage_path.split("/").slice(0, -1).join("/")))];
  const remaining = new Set<string>();
  for (const folder of folders) {
    const { data, error: listError } = await bucket.list(folder, { limit: 1000 });
    if (listError) {
      console.error("deleteOrderPhotos: list failed:", listError.message);
      return { deleted: 0, left: photos.length };
    }
    for (const f of data) remaining.add(`${folder}/${f.name}`);
  }

  const ids = photos.filter((p) => !remaining.has(p.storage_path)).map((p) => p.id);
  if (ids.length) {
    const del = await admin.from("hero_photos").delete().in("id", ids);
    if (del.error) throw del.error;
  }
  return { deleted: ids.length, left: photos.length - ids.length };
}
