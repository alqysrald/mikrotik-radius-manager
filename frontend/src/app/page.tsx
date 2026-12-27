"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  CreditCard,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Router,
  Shield,
  Terminal,
  Trash2,
  Unlock,
  Users,
  Wifi,
  Zap,
} from "lucide-react";
import { apiFetch, clearToken, getToken, setToken } from "@/lib/api";

type Tab = "overview" | "routers" | "profiles" | "vouchers" | "sessions" | "print";

export default function HomePage() {
  const [token, setAuthToken] = useState<string | null>(null);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string>("");

  // Data states
  const [stats, setStats] = useState<any>(null);
  const [routers, setRouters] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [scriptModal, setScriptModal] = useState<{ v6: string; v7: string } | null>(null);

  // Forms
  const [routerForm, setRouterForm] = useState({
    name: "الراوتر الرئيسي",
    ip_address: "192.168.88.1",
    api_port: 8728,
    api_username: "admin",
    api_password: "",
    radius_secret: "testing123",
    coa_port: 3799,
    service_mode: "both",
  });

  const [profileForm, setProfileForm] = useState({
    name: "باقة 4 ميجا يومية",
    service_type: "both",
    rate_limit: "2M/4M",
    session_timeout: 86400,
    idle_timeout: 300,
    data_limit_mb: 2048,
    validity_days: 1,
    simultaneous_use: 1,
    ip_pool: "",
    price: 500,
  });

  const [batchForm, setBatchForm] = useState({
    batch_name: "دفعة كروت جديدة",
    profile_id: 0,
    quantity: 20,
    prefix: "NET-",
    code_length: 8,
    code_type: "digits",
    same_password: true,
    service_type: "hotspot",
    bind_mac: true,
  });

  const [singleForm, setSingleForm] = useState({
    username: "",
    password: "",
    profile_id: 0,
    service_type: "pppoe",
    customer_name: "",
    customer_phone: "",
    bind_mac: false,
  });

  const [networkTitle, setNetworkTitle] = useState("شبكة الواي فاي السريعة");
  const [printBatchId, setPrintBatchId] = useState<number | "all">("all");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  useEffect(() => {
    const t = getToken();
    if (t) {
      setAuthToken(t);
    }
  }, []);

  useEffect(() => {
    if (token) {
      loadAll();
    }
  }, [token]);

  async function loadAll() {
    setLoading(true);
    try {
      const [s, r, p, v, b, sess] = await Promise.all([
        apiFetch<any>("/api/dashboard/stats"),
        apiFetch<any[]>("/api/routers"),
        apiFetch<any[]>("/api/profiles"),
        apiFetch<any[]>("/api/vouchers?limit=200"),
        apiFetch<any[]>("/api/vouchers/batches"),
        apiFetch<any[]>("/api/sessions/active"),
      ]);
      setStats(s);
      setRouters(r);
      setProfiles(p);
      setVouchers(v);
      setBatches(b);
      setSessions(sess);
      if (p.length > 0) {
        setBatchForm((prev) => ({ ...prev, profile_id: prev.profile_id || p[0].id }));
        setSingleForm((prev) => ({ ...prev, profile_id: prev.profile_id || p[0].id }));
      }
    } catch (e: any) {
      showToast(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    try {
      const form = new FormData();
      form.append("username", username);
      form.append("password", password);
      const data = await apiFetch<any>("/api/auth/login", {
        method: "POST",
        body: form,
      });
      setToken(data.access_token);
      setAuthToken(data.access_token);
    } catch (err: any) {
      setLoginError(err.message);
    }
  }

  async function handleAddRouter(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/routers", {
        method: "POST",
        body: JSON.stringify(routerForm),
      });
      showToast("تمت إضافة الراوتر ومزامنته مع FreeRADIUS بنجاح");
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleTestRouter(id: number) {
    try {
      const info = await apiFetch<any>(`/api/routers/${id}/test`, { method: "POST" });
      showToast(`متصل بنجاح! الإصدار: ${info.version} (${info.identity})`);
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleShowScript(id: number) {
    const serverIp = window.location.hostname || "192.168.88.10";
    try {
      const data = await apiFetch<{ v6: string; v7: string }>(
        `/api/routers/${id}/setup-script?radius_server_ip=${encodeURIComponent(serverIp)}`
      );
      setScriptModal(data);
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleAddProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/profiles", {
        method: "POST",
        body: JSON.stringify(profileForm),
      });
      showToast("تم إنشاء الباقة ومزامنتها مع FreeRADIUS");
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleGenerateBatch(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<any[]>("/api/vouchers/batches/generate", {
        method: "POST",
        body: JSON.stringify(batchForm),
      });
      showToast(`تم توليد ${created.length} كرت بنجاح!`);
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleCreateSingle(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/vouchers/single", {
        method: "POST",
        body: JSON.stringify(singleForm),
      });
      showToast("تم إنشاء حساب المشترك بنجاح");
      setSingleForm((prev) => ({ ...prev, username: "", password: "", customer_name: "", customer_phone: "" }));
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleKick(s: any) {
    try {
      const res = await apiFetch<any>("/api/sessions/disconnect", {
        method: "POST",
        body: JSON.stringify({
          username: s.username,
          nas_ip: s.nasipaddress,
          acct_session_id: s.acctsessionid,
          service_type: s.framedprotocol === "PPP" ? "pppoe" : "hotspot",
        }),
      });
      showToast(res.message);
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl"
        >
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-blue-600 p-3 text-white">
              <Wifi className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">راديوس مانجر المايكروتيك</h1>
              <p className="text-sm text-slate-500">إدارة شاملة لـ Hotspot و PPPoE (v5 / v6 / v7)</p>
            </div>
          </div>

          {loginError && (
            <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {loginError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">اسم المستخدم</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">كلمة المرور</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white transition hover:bg-blue-700"
            >
              تسجيل الدخول
            </button>
          </div>
        </form>
      </div>
    );
  }

  const printableVouchers =
    printBatchId === "all"
      ? vouchers
      : vouchers.filter((v) => v.batch_id === printBatchId);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="no-print border-b bg-white px-6 py-3 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-600 p-2 text-white">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900">MikroTik RADIUS Manager</h1>
              <p className="text-xs text-slate-500">متوافق مع جميع إصدارات RouterOS (v5 / v6 / v7)</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadAll}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              تحديث
            </button>
            <button
              onClick={() => {
                clearToken();
                setAuthToken(null);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-sm text-red-700 hover:bg-red-100"
            >
              <LogOut className="h-4 w-4" />
              خروج
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="no-print border-b bg-white px-6">
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto py-2">
          {[
            { id: "overview", label: "نظرة عامة", icon: Activity },
            { id: "routers", label: "الراوترات (NAS)", icon: Router },
            { id: "profiles", label: "الباقات والسرعات", icon: Zap },
            { id: "vouchers", label: "الكروت والمشتركين", icon: CreditCard },
            { id: "sessions", label: "المتصلون الآن", icon: Users },
            { id: "print", label: "طباعة الكروت", icon: Printer },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {toast && (
        <div className="no-print fixed bottom-5 left-5 z-50 rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-xl">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-7xl p-6">
        {/* OVERVIEW TAB */}
        {tab === "overview" && stats && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="الراوترات المتصلة" value={stats.routers_count} color="blue" />
            <StatCard title="الباقات النشطة" value={stats.profiles_count} color="indigo" />
            <StatCard title="إجمالي الكروت" value={stats.vouchers_total} color="emerald" />
            <StatCard title="المتصلون الآن" value={stats.active_sessions} color="amber" />
            <StatCard title="كروت غير مستخدمة" value={stats.vouchers_unused} color="slate" />
            <StatCard title="كروت قيد الاستخدام" value={stats.vouchers_active} color="green" />
            <StatCard title="كروت منتهية" value={stats.vouchers_expired} color="red" />
            <StatCard title="إجمالي الترافيك (GB)" value={stats.total_traffic_gb} color="purple" />
          </div>
        )}

        {/* ROUTERS TAB */}
        {tab === "routers" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleAddRouter} className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
                <Plus className="h-5 w-5 text-blue-600" />
                إضافة راوتر مايكروتيك
              </h2>
              <div className="space-y-3 text-sm">
                <input
                  placeholder="اسم الراوتر"
                  value={routerForm.name}
                  onChange={(e) => setRouterForm({ ...routerForm, name: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                  required
                />
                <input
                  placeholder="IP الراوتر (مثال: 192.168.88.1)"
                  value={routerForm.ip_address}
                  onChange={(e) => setRouterForm({ ...routerForm, ip_address: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="منفذ API (8728)"
                    value={routerForm.api_port}
                    onChange={(e) => setRouterForm({ ...routerForm, api_port: Number(e.target.value) })}
                    className="w-full rounded-lg border px-3 py-2"
                  />
                  <input
                    type="number"
                    placeholder="منفذ CoA (3799)"
                    value={routerForm.coa_port}
                    onChange={(e) => setRouterForm({ ...routerForm, coa_port: Number(e.target.value) })}
                    className="w-full rounded-lg border px-3 py-2"
                  />
                </div>
                <input
                  placeholder="اسم مستخدم API"
                  value={routerForm.api_username}
                  onChange={(e) => setRouterForm({ ...routerForm, api_username: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                />
                <input
                  type="password"
                  placeholder="كلمة مرور API"
                  value={routerForm.api_password}
                  onChange={(e) => setRouterForm({ ...routerForm, api_password: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                />
                <input
                  placeholder="RADIUS Secret"
                  value={routerForm.radius_secret}
                  onChange={(e) => setRouterForm({ ...routerForm, radius_secret: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                  required
                />
                <select
                  value={routerForm.service_mode}
                  onChange={(e) => setRouterForm({ ...routerForm, service_mode: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                >
                  <option value="both">Hotspot + PPPoE معاً</option>
                  <option value="hotspot">Hotspot فقط</option>
                  <option value="pppoe">PPPoE فقط</option>
                </select>
                <button className="w-full rounded-lg bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700">
                  حفظ ومزامنة الراوتر
                </button>
              </div>
            </form>

            <div className="lg:col-span-2 rounded-xl border bg-white p-5 shadow-sm overflow-x-auto">
              <h2 className="mb-4 font-bold text-slate-900">الراوترات المسجلة</h2>
              <table className="w-full text-right text-sm">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">الاسم</th>
                    <th className="p-3">IP</th>
                    <th className="p-3">الإصدار</th>
                    <th className="p-3">الوضع</th>
                    <th className="p-3">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {routers.map((r) => (
                    <tr key={r.id} className="border-b">
                      <td className="p-3 font-medium">{r.name}</td>
                      <td className="p-3 font-mono">{r.ip_address}</td>
                      <td className="p-3">{r.routeros_version || "غير مفحوص"}</td>
                      <td className="p-3">{r.service_mode}</td>
                      <td className="p-3 flex gap-2">
                        <button
                          onClick={() => handleTestRouter(r.id)}
                          className="rounded bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700 hover:bg-emerald-100"
                        >
                          فحص الاتصال
                        </button>
                        <button
                          onClick={() => handleShowScript(r.id)}
                          className="flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 text-xs text-blue-700 hover:bg-blue-100"
                        >
                          <Terminal className="h-3.5 w-3.5" />
                          سكربت الربط
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PROFILES TAB */}
        {tab === "profiles" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={handleAddProfile} className="rounded-xl border bg-white p-5 shadow-sm">
              <h2 className="mb-4 font-bold text-slate-900">إنشاء باقة جديدة</h2>
              <div className="space-y-3 text-sm">
                <input
                  placeholder="اسم الباقة"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                  required
                />
                <input
                  placeholder="السرعة (مثال: 2M/10M)"
                  value={profileForm.rate_limit}
                  onChange={(e) => setProfileForm({ ...profileForm, rate_limit: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-slate-500">الصلاحية (أيام)</label>
                    <input
                      type="number"
                      value={profileForm.validity_days}
                      onChange={(e) => setProfileForm({ ...profileForm, validity_days: Number(e.target.value) })}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">الرصيد (MB)</label>
                    <input
                      type="number"
                      value={profileForm.data_limit_mb}
                      onChange={(e) => setProfileForm({ ...profileForm, data_limit_mb: Number(e.target.value) })}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-slate-500">مدة الجلسة (ثانية)</label>
                    <input
                      type="number"
                      value={profileForm.session_timeout}
                      onChange={(e) => setProfileForm({ ...profileForm, session_timeout: Number(e.target.value) })}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">السعر</label>
                    <input
                      type="number"
                      value={profileForm.price}
                      onChange={(e) => setProfileForm({ ...profileForm, price: Number(e.target.value) })}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                </div>
                <button className="w-full rounded-lg bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700">
                  حفظ الباقة
                </button>
              </div>
            </form>

            <div className="lg:col-span-2 rounded-xl border bg-white p-5 shadow-sm overflow-x-auto">
              <h2 className="mb-4 font-bold text-slate-900">الباقات المتاحة</h2>
              <table className="w-full text-right text-sm">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">الاسم</th>
                    <th className="p-3">السرعة</th>
                    <th className="p-3">الصلاحية</th>
                    <th className="p-3">الرصيد</th>
                    <th className="p-3">السعر</th>
                  </tr>
                </thead>
                <tbody>
                  {profiles.map((p) => (
                    <tr key={p.id} className="border-b">
                      <td className="p-3 font-medium">{p.name}</td>
                      <td className="p-3 font-mono">{p.rate_limit}</td>
                      <td className="p-3">{p.validity_days ? `${p.validity_days} يوم` : "مفتوح"}</td>
                      <td className="p-3">{p.data_limit_mb ? `${p.data_limit_mb} MB` : "مفتوح"}</td>
                      <td className="p-3">{p.price}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VOUCHERS & PPPOE TAB */}
        {tab === "vouchers" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={handleGenerateBatch} className="rounded-xl border bg-white p-5 shadow-sm">
                <h2 className="mb-4 font-bold text-slate-900">توليد دفعة كروت (Hotspot / PPPoE)</h2>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <input
                    placeholder="اسم الدفعة"
                    value={batchForm.batch_name}
                    onChange={(e) => setBatchForm({ ...batchForm, batch_name: e.target.value })}
                    className="col-span-2 rounded-lg border px-3 py-2"
                    required
                  />
                  <select
                    value={batchForm.profile_id}
                    onChange={(e) => setBatchForm({ ...batchForm, profile_id: Number(e.target.value) })}
                    className="rounded-lg border px-3 py-2"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="الكمية"
                    value={batchForm.quantity}
                    onChange={(e) => setBatchForm({ ...batchForm, quantity: Number(e.target.value) })}
                    className="rounded-lg border px-3 py-2"
                  />
                  <input
                    placeholder="البادئة (Prefix)"
                    value={batchForm.prefix}
                    onChange={(e) => setBatchForm({ ...batchForm, prefix: e.target.value })}
                    className="rounded-lg border px-3 py-2"
                  />
                  <input
                    type="number"
                    placeholder="طول الكود"
                    value={batchForm.code_length}
                    onChange={(e) => setBatchForm({ ...batchForm, code_length: Number(e.target.value) })}
                    className="rounded-lg border px-3 py-2"
                  />
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={batchForm.bind_mac}
                      onChange={(e) => setBatchForm({ ...batchForm, bind_mac: e.target.checked })}
                    />
                    ربط بالماك (MAC) تلقائياً
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={batchForm.same_password}
                      onChange={(e) => setBatchForm({ ...batchForm, same_password: e.target.checked })}
                    />
                    كود دخول موحد (PIN)
                  </label>
                  <button className="col-span-2 rounded-lg bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700">
                    توليد الكروت الآن
                  </button>
                </div>
              </form>

              <form onSubmit={handleCreateSingle} className="rounded-xl border bg-white p-5 shadow-sm">
                <h2 className="mb-4 font-bold text-slate-900">إضافة مشترك PPPoE / Hotspot فردي</h2>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <input
                    placeholder="اسم المستخدم"
                    value={singleForm.username}
                    onChange={(e) => setSingleForm({ ...singleForm, username: e.target.value })}
                    className="rounded-lg border px-3 py-2"
                    required
                  />
                  <input
                    placeholder="كلمة المرور"
                    value={singleForm.password}
                    onChange={(e) => setSingleForm({ ...singleForm, password: e.target.value })}
                    className="rounded-lg border px-3 py-2"
                    required
                  />
                  <select
                    value={singleForm.profile_id}
                    onChange={(e) => setSingleForm({ ...singleForm, profile_id: Number(e.target.value) })}
                    className="rounded-lg border px-3 py-2"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <select
                    value={singleForm.service_type}
                    onChange={(e) => setSingleForm({ ...singleForm, service_type: e.target.value })}
                    className="rounded-lg border px-3 py-2"
                  >
                    <option value="pppoe">PPPoE</option>
                    <option value="hotspot">Hotspot</option>
                  </select>
                  <input
                    placeholder="اسم العميل"
                    value={singleForm.customer_name}
                    onChange={(e) => setSingleForm({ ...singleForm, customer_name: e.target.value })}
                    className="rounded-lg border px-3 py-2"
                  />
                  <input
                    placeholder="رقم الهاتف"
                    value={singleForm.customer_phone}
                    onChange={(e) => setSingleForm({ ...singleForm, customer_phone: e.target.value })}
                    className="rounded-lg border px-3 py-2"
                  />
                  <button className="col-span-2 rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-700">
                    إضافة المشترك
                  </button>
                </div>
              </form>
            </div>

            <div className="rounded-xl border bg-white p-5 shadow-sm overflow-x-auto">
              <h2 className="mb-4 font-bold text-slate-900">قائمة الكروت والمشتركين ({vouchers.length})</h2>
              <table className="w-full text-right text-sm">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">المستخدم / الكود</th>
                    <th className="p-3">كلمة المرور</th>
                    <th className="p-3">الخدمة</th>
                    <th className="p-3">الحالة</th>
                    <th className="p-3">الماك (MAC)</th>
                    <th className="p-3">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {vouchers.map((v) => (
                    <tr key={v.id} className="border-b">
                      <td className="p-3 font-mono font-semibold">{v.username}</td>
                      <td className="p-3 font-mono">{v.password}</td>
                      <td className="p-3">{v.service_type}</td>
                      <td className="p-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${
                          v.status === "unused" ? "bg-slate-100 text-slate-700" :
                          v.status === "active" ? "bg-emerald-100 text-emerald-700" :
                          "bg-red-100 text-red-700"
                        }`}>
                          {v.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-xs">{v.mac_address || "-"}</td>
                      <td className="p-3 flex gap-2">
                        {v.mac_address && (
                          <button
                            onClick={async () => {
                              await apiFetch(`/api/vouchers/${v.id}/unbind-mac`, { method: "POST" });
                              showToast("تم فك ارتباط الماك");
                              loadAll();
                            }}
                            title="فك الماك"
                            className="rounded bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                          >
                            <Unlock className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            await apiFetch(`/api/vouchers/${v.id}/toggle`, { method: "POST" });
                            loadAll();
                          }}
                          className="rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
                        >
                          {v.status === "disabled" ? "تفعيل" : "تعطيل"}
                        </button>
                        <button
                          onClick={async () => {
                            await apiFetch(`/api/vouchers/${v.id}`, { method: "DELETE" });
                            loadAll();
                          }}
                          className="rounded bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ACTIVE SESSIONS TAB */}
        {tab === "sessions" && (
          <div className="rounded-xl border bg-white p-5 shadow-sm overflow-x-auto">
            <h2 className="mb-4 font-bold text-slate-900">الجلسات النشطة الآن ({sessions.length})</h2>
            <table className="w-full text-right text-sm">
              <thead className="border-b bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">المستخدم</th>
                  <th className="p-3">IP الراوتر</th>
                  <th className="p-3">IP المشترك</th>
                  <th className="p-3">الماك</th>
                  <th className="p-3">مدة الاتصال</th>
                  <th className="p-3">فصل فوري</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.radacctid} className="border-b">
                    <td className="p-3 font-mono font-semibold">{s.username}</td>
                    <td className="p-3 font-mono">{s.nasipaddress}</td>
                    <td className="p-3 font-mono">{s.framedipaddress || "-"}</td>
                    <td className="p-3 font-mono text-xs">{s.callingstationid || "-"}</td>
                    <td className="p-3">{s.acctsessiontime || 0} ثانية</td>
                    <td className="p-3">
                      <button
                        onClick={() => handleKick(s)}
                        className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        فصل (Kick)
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PRINT VOUCHERS TAB */}
        {tab === "print" && (
          <div className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  value={networkTitle}
                  onChange={(e) => setNetworkTitle(e.target.value)}
                  placeholder="اسم الشبكة على الكرت"
                  className="rounded-lg border px-3 py-1.5 text-sm"
                />
                <select
                  value={printBatchId}
                  onChange={(e) =>
                    setPrintBatchId(e.target.value === "all" ? "all" : Number(e.target.value))
                  }
                  className="rounded-lg border px-3 py-1.5 text-sm"
                >
                  <option value="all">جميع الكروت</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Printer className="h-4 w-4" />
                طباعة الكروت (A4 / PDF)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {printableVouchers.map((v) => {
                const prof = profiles.find((p) => p.id === v.profile_id);
                return (
                  <div
                    key={v.id}
                    className="flex flex-col justify-between rounded-lg border-2 border-dashed border-slate-400 bg-white p-3 text-center"
                  >
                    <div className="border-b pb-1 text-xs font-bold text-blue-700">
                      {networkTitle}
                    </div>
                    <div className="my-2">
                      <div className="text-[11px] text-slate-500">كود الدخول</div>
                      <div className="font-mono text-lg font-extrabold tracking-wider text-slate-900">
                        {v.username}
                      </div>
                      {v.password !== v.username && (
                        <div className="font-mono text-xs text-slate-600">
                          المرور: {v.password}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t pt-1 text-[11px] text-slate-600">
                      <span>{prof?.name || "باقة"}</span>
                      <span className="font-bold">{prof?.price || 0}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* RouterOS Setup Script Modal */}
      {scriptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-3 font-bold text-slate-900">سكربت ربط المايكروتيك الجاهز (نسخ ولصق في Terminal)</h3>
            <div className="space-y-4 text-xs">
              <div>
                <div className="mb-1 font-semibold text-blue-700">RouterOS v6 (جميع الإصدارات):</div>
                <pre dir="ltr" className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-emerald-400">
                  {scriptModal.v6}
                </pre>
              </div>
              <div>
                <div className="mb-1 font-semibold text-indigo-700">RouterOS v7+:</div>
                <pre dir="ltr" className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-cyan-400">
                  {scriptModal.v7}
                </pre>
              </div>
            </div>
            <button
              onClick={() => setScriptModal(null)}
              className="mt-4 w-full rounded-lg bg-slate-200 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-300"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ title, value, color }: { title: string; value: any; color: string }) {
  return (
    <div className="rounded-xl border bg-white p-5 shadow-sm">
      <div className="text-sm text-slate-500">{title}</div>
      <div className={`mt-2 text-3xl font-extrabold text-${color}-600`}>{value}</div>
    </div>
  );
}
