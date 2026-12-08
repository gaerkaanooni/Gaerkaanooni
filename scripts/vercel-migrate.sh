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

# Migrations need a session-mode or direct connection. If DIRECT_URL is set
# (Supabase session pooler on port 5432, or the direct host), use it here; the
# app keeps using DATABASE_URL (transaction pooler) at runtime.
if [[ -n "${DIRECT_URL:-}" ]]; then
  echo "==> Using DIRECT_URL for migrations"
  export DATABASE_URL="$DIRECT_URL"
fi

echo "==> Migration status before deploy"
npx prisma migrate status --schema packages/db/prisma/schema.prisma || true
echo "==> Applying pending migrations"
npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
