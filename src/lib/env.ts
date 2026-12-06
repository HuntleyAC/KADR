// Чтение переменных окружения с понятной ошибкой, если переменная не задана.
// Публичные (NEXT_PUBLIC_*) Next.js подставляет при сборке, поэтому они
// записаны явно — динамический process.env[name] для них не сработает в браузере.

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Не задана переменная окружения ${name} (см. .env.example)`);
  return value;
}

export const publicEnv = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabasePublishableKey: () =>
    required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
};
