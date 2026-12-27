# نظام راديوس مانجر للمايكروتيك (MikroTik RADIUS Manager)

نظام متكامل للتحكم الكامل بـ **Hotspot** و **PPPoE** والكروت والمشتركين على **جميع إصدارات راوتر المايكروتيك (RouterOS v5 / v6 / v7+)**.

## المميزات الرئيسية
- **توافق شامل مع جميع إصدارات RouterOS:** يعتمد على بروتوكول FreeRADIUS القياسي + طبقة `MikroTikAdapter` التي تكتشف إصدار RouterOS وتدعم تسجيل الدخول القديم والحديث عبر Binary API (`8728/8729`).
- **تحكم كامل (Hotspot + PPPoE):** إدارة الباقات (السرعة، الوقت، الجيجات، الصلاحية، عدد الأجهزة، IP Pool).
- **نظام الكروت والطباعة:** توليد آلاف الكروت (دفعات Batches) مع ربط الماك التلقائي (MAC Binding)، وتصدير CSV، ومصمم طباعة A4/PDF مباشر.
- **فصل فوري وتعديل السرعة لحظياً:** عبر **RADIUS CoA / Disconnect (UDP 3799)** مع بديل تلقائي عبر RouterOS API.
- **واجهة عربية بالكامل (RTL):** مبنية بـ Next.js و Tailwind CSS.

## التشغيل السريع (Docker)
```bash
cp .env.example .env
# عدّل DOMAIN و SERVER_IP و NEXT_PUBLIC_API_URL في .env
docker compose up -d --build
```
- لوحة التحكم (عبر Caddy HTTPS/HTTP): `https://YOUR_DOMAIN` أو `http://YOUR_SERVER_IP` (بيانات الدخول الافتراضية: `admin` / `admin123`)
- لوحة إدارة WireGuard VPN: `http://YOUR_SERVER_IP:51821`
- توثيق الـ API: `http://YOUR_SERVER_IP:8000/docs`
- منافذ RADIUS: `1812/udp` و `1813/udp` | منفذ WireGuard: `51820/udp`
