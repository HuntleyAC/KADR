// Тестовые ключи Cloudflare Turnstile из документации Cloudflare (публичные,
// не секрет): невидимый виджет, проверка всегда проходит.
// https://developers.cloudflare.com/turnstile/troubleshooting/testing/
const dummy = ["1x", "0".repeat(31), "AA"].join("");

export const turnstileTestEnv = {
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000BB",
  TURNSTILE_SECRET_KEY: dummy,
};
