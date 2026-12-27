#!/usr/bin/env bash
set -e

echo "=== [1/5] تحديث الحزم وتثبيت المتطلبات ==="
apt-get update -y
apt-get install -y git curl python3 python3-venv python3-pip gcc libpq-dev \
  postgresql postgresql-contrib freeradius freeradius-postgresql freeradius-utils

# تثبيت Node.js 22 إذا لم يكن مثبتاً
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

echo "=== [2/5] إعداد وتشغيل PostgreSQL ==="
service postgresql start || true
su - postgres -c "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='radius'\" | grep -q 1 || psql -c \"CREATE USER radius WITH PASSWORD 'radius_secret_password_change_me';\""
su - postgres -c "psql -tc \"SELECT 1 FROM pg_database WHERE datname='radius_db'\" | grep -q 1 || psql -c \"CREATE DATABASE radius_db OWNER radius;\""
su - postgres -c "psql -d radius_db -f $PROJECT_DIR/freeradius/schema.sql"
su - postgres -c "psql -d radius_db -c \"GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO radius; GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO radius;\""

echo "=== [3/5] إعداد FreeRADIUS ==="
cat > /etc/freeradius/3.0/mods-available/sql <<'EOF'
sql {
    dialect = "postgresql"
    driver = "rlm_sql_${dialect}"
    server = "127.0.0.1"
    port = 5432
    login = "radius"
    password = "radius_secret_password_change_me"
    radius_db = "radius_db"
    acct_table1 = "radacct"
    acct_table2 = "radacct"
    postauth_table = "radpostauth"
    authcheck_table = "radcheck"
    groupcheck_table = "radgroupcheck"
    authreply_table = "radreply"
    groupreply_table = "radgroupreply"
    usergroup_table = "radusergroup"
    delete_stale_sessions = yes
    read_clients = yes
    client_table = "nas"
    group_attribute = "SQL-Group"
    $INCLUDE ${modconfdir}/${.:name}/main/${dialect}/queries.conf
}
EOF
ln -sf /etc/freeradius/3.0/mods-available/sql /etc/freeradius/3.0/mods-enabled/sql
cp "$PROJECT_DIR/freeradius/raddb/sites-available/default" /etc/freeradius/3.0/sites-enabled/default
sed 's/\$ENV{RADIUS_SECRET}/testing123/g' "$PROJECT_DIR/freeradius/raddb/clients.conf" > /etc/freeradius/3.0/clients.conf

echo "=== [4/5] إعداد Backend (FastAPI) ==="
if [ ! -f "$PROJECT_DIR/.env" ]; then
  cp "$PROJECT_DIR/.env.example" "$PROJECT_DIR/.env"
  sed -i 's/@postgres:5432/@127.0.0.1:5432/g' "$PROJECT_DIR/.env"
fi

cd "$PROJECT_DIR/backend"
python3 -m venv .venv
.venv/bin/pip install --upgrade pip -q
.venv/bin/pip install -r requirements.txt -q

echo "=== [5/5] إعداد Frontend (Next.js) ==="
cd "$PROJECT_DIR/frontend"
npm install
npm run build

echo ""
echo "✅ تم التثبيت بنجاح! لتشغيل النظام في أي وقت نفّذ:"
echo "   bash $PROJECT_DIR/scripts/start-native.sh"
