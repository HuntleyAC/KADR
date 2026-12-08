import { purgeStaleAnonymous } from "@/lib/orders/purge";

export const maxDuration = 300;

// Вызывает Vercel Cron (vercel.json) с заголовком Authorization: Bearer $CRON_SECRET.
// Без CRON_SECRET на сервере — всегда 401.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const result = await purgeStaleAnonymous();
  console.log("purge:", JSON.stringify(result));
  return Response.json(result);
}
