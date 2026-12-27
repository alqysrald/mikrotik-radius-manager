#!/usr/bin/env bash
set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

echo "Starting PostgreSQL..."
service postgresql start || true

echo "Starting FreeRADIUS (1812/1813 UDP)..."
pkill -f freeradius || true
freeradius -l /tmp/freeradius.log &

echo "Starting FastAPI Backend (port 8000)..."
cd "$PROJECT_DIR/backend"
set -a
source "$PROJECT_DIR/.env"
set +a
pkill -f "uvicorn app.main:app" || true
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 > /tmp/backend.log 2>&1 &

echo "Starting Next.js Frontend (port 3000)..."
cd "$PROJECT_DIR/frontend"
pkill -f "next start" || true
npm run start -- -H 0.0.0.0 -p 3000 > /tmp/frontend.log 2>&1 &

echo ""
echo "✅ النظام يعمل الآن!"
echo "   - لوحة التحكم: http://localhost:3000"
echo "   - واجهة الـ API: http://localhost:8000/docs"
echo "   - السجلات: /tmp/freeradius.log | /tmp/backend.log | /tmp/frontend.log"
