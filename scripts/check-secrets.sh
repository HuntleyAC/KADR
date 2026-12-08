#!/usr/bin/env bash
# Ищет ключи в файлах git.
#   scripts/check-secrets.sh          — проверить то, что сейчас добавлено в коммит (git add)
#   scripts/check-secrets.sh --all    — проверить все файлы репозитория и всю историю коммитов
set -euo pipefail

# Что считаем утечкой:
#  - ключ Anthropic (sk-ant-...)
#  - секретный ключ Supabase (sb_secret_...)
#  - старый service_role-ключ Supabase (JWT, начинается с eyJ...), записанный в переменную
#  - токен Telegram-бота (123456789:AA...)
#  - секрет webhook Higgsfield (whsec_...) и ключ Higgsfield в заголовке «Key id:secret»
#  - любое непустое значение секретной переменной вида ИМЯ=значение
PATTERN='sk-ant-[A-Za-z0-9_-]{10,}|sb_secret_[A-Za-z0-9_-]{10,}|[0-9]{8,10}:AA[A-Za-z0-9_-]{30,}|whsec_[A-Za-z0-9+/=_-]{10,}|Key [A-Za-z0-9_-]{8,}:[A-Za-z0-9_-]{16,}|(ANTHROPIC_API_KEY|TELEGRAM_BOT_TOKEN|HIGGSFIELD_API_KEY|HIGGSFIELD_[A-Z_]*SECRET[A-Z_]*|SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|TURNSTILE_SECRET_KEY|CRON_SECRET)[[:space:]]*[:=][[:space:]]*["'\'']?[A-Za-z0-9_.-]{8,}'

fail=0

if [[ "${1:-}" == "--all" ]]; then
  if git grep -nIE "$PATTERN" -- . ':!package-lock.json'; then fail=1; fi
  if git log -p --all | grep -nE "$PATTERN"; then fail=1; fi
  if git ls-files | grep -E '(^|/)\.env' | grep -v '\.env\.example$'; then
    echo "В репозитории есть .env-файл (см. выше)."; fail=1
  fi
else
  files=$(git diff --cached --name-only --diff-filter=ACMR)
  for f in $files; do
    case "$f" in
      .env.example) ;;
      .env*|*/.env*) echo "В коммит добавлен файл $f — .env-файлы коммитить нельзя."; fail=1; continue ;;
    esac
    if git show ":$f" | grep -nIE "$PATTERN" | sed "s|^|$f:|"; then fail=1; fi
  done
fi

if [[ $fail -ne 0 ]]; then
  echo ""
  echo "СТОП: похоже на секрет. Уберите его из файла (ключи живут только в .env.local)."
  exit 1
fi
echo "Секретов не найдено."
