#!/usr/bin/env bash
# Applies pending Prisma migrations during a Vercel PRODUCTION build, before the
# app is built. The database secret is only readable inside Vercel, so this is
# where migrations run. If a migration fails the build fails and the previous
# deployment keeps serving. Preview and local builds skip this step.
set -euo pipefail

if [[ "${VERCEL_ENV:-}" != "production" ]]; then
  echo "==> Not a production build (VERCEL_ENV=${VERCEL_ENV:-unset}); skipping migrations"
  exit 0
fi
if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "error: production build without DATABASE_URL" >&2
  exit 1
fi

# Migrations need a session-mode or direct connection: through Supabase's
# transaction pooler (port 6543) the migration engine hangs. Use DIRECT_URL when
# it is set; otherwise, for a Supabase pooler address, switch to the session
# port (5432) on the same host. The app keeps DATABASE_URL at runtime.
if [[ -n "${DIRECT_URL:-}" ]]; then
  echo "==> Using DIRECT_URL for migrations"
  export DATABASE_URL="$DIRECT_URL"
elif [[ "$DATABASE_URL" == *"pooler.supabase.com:6543"* ]]; then
  echo "==> Supabase transaction pooler detected; using the session port for migrations"
  MIGRATE_URL="${DATABASE_URL/pooler.supabase.com:6543/pooler.supabase.com:5432}"
  MIGRATE_URL="$(printf '%s' "$MIGRATE_URL" | sed -E 's/([?&])pgbouncer=true&?/\1/; s/([?&])connection_limit=[0-9]+&?/\1/; s/[?&]$//')"
  export DATABASE_URL="$MIGRATE_URL"
fi

# Never let a stuck connection hold the build: fail after three minutes.
run() { if command -v timeout >/dev/null 2>&1; then timeout 180 "$@"; else "$@"; fi; }

echo "==> Migration status before deploy"
run npx prisma migrate status --schema packages/db/prisma/schema.prisma || true
echo "==> Applying pending migrations"
run npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
