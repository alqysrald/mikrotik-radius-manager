"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  Clock,
  CloudUpload,
  CreditCard,
  Database,
  Download,
  Home,
  Info,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Router,
  Search,
  Send,
  Settings,
  Store,
  Terminal,
  Trash2,
  Unlock,
  Upload,
  User,
  Users,
  Wallet,
  Wifi,
  Zap,
  ChevronLeft,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { apiFetch, clearToken, getToken, setToken } from "@/lib/api";

type Tab =
  | "overview"
  | "routers"
  | "profiles"
  | "vouchers"
  | "subscribers"
  | "resellers"
  | "sessions"
  | "balances"
  | "reports"
  | "settings"
  | "notifications"
  | "about";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function formatBytesToMbps(bytes?: number | null) {
  if (!bytes) return "0 Kbps";
  const kbps = (bytes * 8) / 1000;
  if (kbps >= 1000) return `${(kbps / 1000).toFixed(1)} Mbps`;
  return `${Math.round(kbps)} Kbps`;
}

function formatDuration(sec?: number | null) {
  const s = sec || 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return [h, m, rem].map((v) => String(v).padStart(2, "0")).join(":");
}

export default function HomePage() {
  const [token, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{
    username: string;
    full_name: string;
    role: string;
  } | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [nowClock, setNowClock] = useState<Date>(new Date());

  // Real Backend Data States (No Mock Data)
  const [stats, setStats] = useState<any>(null);
  const [routers, setRouters] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [resellers, setResellers] = useState<any[]>([]);
  const [resellerReport, setResellerReport] = useState<any>(null);
  const [resellerTxs, setResellerTxs] = useState<any[]>([]);
  const [scriptModal, setScriptModal] = useState<{ v6: string; v7: string } | null>(null);

  // Forms
  const [routerForm, setRouterForm] = useState({
    name: "",
    ip_address: "",
    api_port: 8728,
    api_username: "admin",
    api_password: "",
    radius_secret: "testing123",
    coa_port: 3799,
    service_mode: "both",
  });

  const [profileForm, setProfileForm] = useState({
    name: "",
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
    batch_name: "",
    profile_id: 0,
    quantity: 20,
    prefix: "",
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

  const [resellerForm, setResellerForm] = useState({
    username: "",
    full_name: "",
    password: "",
    balance: 0,
    commission_rate: 10,
  });

  const [tgSettings, setTgSettings] = useState({
    telegram_bot_token: "",
    telegram_chat_id: "",
    notify_router_down: true,
    notify_pppoe_expiring: true,
    notify_daily_sales: true,
    hotspot_login_url: "http://hotspot.local/login",
  });

  // Live Traffic WebSocket
  const [trafficRouterId, setTrafficRouterId] = useState<number>(0);
  const [trafficInterface, setTrafficInterface] = useState("ether1");
  const [trafficPoints, setTrafficPoints] = useState<
    { time: string; rx_mbps: number; tx_mbps: number; connected: boolean }[]
  >([]);
  const wsRef = useRef<WebSocket | null>(null);

  const [networkTitle, setNetworkTitle] = useState("MikroTik WiFi");
  const [printBatchId, setPrintBatchId] = useState<number | "all">("all");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4500);
  };

  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const t = getToken();
    if (t) setAuthToken(t);
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  useEffect(() => {
    if (token) loadAll();
  }, [token]);

  async function loadAll() {
    setLoading(true);
    try {
      const [me, s, r, p, v, b, sess, resList, cfg] = await Promise.all([
        apiFetch<any>("/api/auth/me"),
        apiFetch<any>("/api/dashboard/stats"),
        apiFetch<any[]>("/api/routers"),
        apiFetch<any[]>("/api/profiles"),
        apiFetch<any[]>("/api/vouchers?limit=300"),
        apiFetch<any[]>("/api/vouchers/batches"),
        apiFetch<any[]>("/api/sessions/active"),
        apiFetch<any[]>("/api/resellers").catch(() => []),
        apiFetch<any>("/api/settings").catch(() => null),
      ]);
      setCurrentUser(me);
      setStats(s);
      setRouters(r);
      setProfiles(p);
      setVouchers(v);
      setBatches(b);
      setSessions(sess);
      setResellers(resList);
      if (cfg) setTgSettings(cfg);
      if (p.length > 0) {
        setBatchForm((prev) => ({ ...prev, profile_id: prev.profile_id || p[0].id }));
        setSingleForm((prev) => ({ ...prev, profile_id: prev.profile_id || p[0].id }));
      }
      if (r.length > 0) {
        setTrafficRouterId((prev) => prev || r[0].id);
      }
    } catch (e: any) {
      if (e.message?.includes("انتهت الجلسة")) {
        setAuthToken(null);
      }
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
      const data = await apiFetch<any>("/api/auth/login", { method: "POST", body: form });
      setToken(data.access_token);
      setAuthToken(data.access_token);
    } catch (err: any) {
      setLoginError(err.message);
    }
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    if (routers.some((r) => r.name.toLowerCase().includes(q) || r.ip_address.includes(q))) {
      setTab("routers");
    } else if (vouchers.some((v) => v.username.toLowerCase().includes(q) && v.service_type === "pppoe")) {
      setTab("subscribers");
    } else {
      setTab("vouchers");
    }
  }

  async function handleAddRouter(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/routers", { method: "POST", body: JSON.stringify(routerForm) });
      showToast("تمت إضافة الراوتر ومزامنته مع FreeRADIUS بنجاح");
      setRouterForm({
        name: "",
        ip_address: "",
        api_port: 8728,
        api_username: "admin",
        api_password: "",
        radius_secret: "testing123",
        coa_port: 3799,
        service_mode: "both",
      });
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

  async function handleImportUserMan(routerId: number) {
    if (!profiles.length) {
      showToast("يرجى إنشاء باقة أولاً لاستيراد المشتركين إليها");
      return;
    }
    try {
      const res = await apiFetch<any>(
        `/api/routers/${routerId}/import-userman?profile_id=${profiles[0].id}`,
        { method: "POST" }
      );
      showToast(res.message);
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
      await apiFetch("/api/profiles", { method: "POST", body: JSON.stringify(profileForm) });
      showToast("تم إنشاء الباقة ومزامنتها مع FreeRADIUS");
      setProfileForm({
        name: "",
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
      await apiFetch("/api/vouchers/single", { method: "POST", body: JSON.stringify(singleForm) });
      showToast("تم إنشاء حساب المشترك بنجاح");
      setSingleForm((prev) => ({
        ...prev,
        username: "",
        password: "",
        customer_name: "",
        customer_phone: "",
      }));
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleCreateReseller(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/resellers", { method: "POST", body: JSON.stringify(resellerForm) });
      showToast("تمت إضافة الوكيل بنجاح");
      setResellerForm({ username: "", full_name: "", password: "", balance: 0, commission_rate: 10 });
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleTopupReseller(id: number) {
    const val = prompt("أدخل مبلغ الشحن:", "5000");
    if (!val || isNaN(Number(val))) return;
    try {
      await apiFetch(`/api/resellers/${id}/topup`, {
        method: "POST",
        body: JSON.stringify({ amount: Number(val), description: "شحن رصيد من الإدارة" }),
      });
      showToast("تم شحن رصيد الوكيل بنجاح");
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleViewResellerDetails(id: number) {
    try {
      const [rep, txs] = await Promise.all([
        apiFetch<any>(`/api/resellers/${id}/report`),
        apiFetch<any[]>(`/api/resellers/${id}/transactions`),
      ]);
      setResellerReport(rep);
      setResellerTxs(txs);
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify(tgSettings) });
      showToast("تم حفظ الإعدادات بنجاح");
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function downloadBackup() {
    try {
      const res = await fetch(`${API_URL}/api/settings/backup`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("فشل تحميل النسخة الاحتياطية");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "mikrotik_radius_backup.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast("تم تحميل النسخة الاحتياطية بنجاح");
      loadAll();
    } catch (err: any) {
      showToast(err.message);
    }
  }

  async function downloadPdf(layout: "a4" | "thermal") {
    if (printBatchId === "all") {
      showToast("يرجى اختيار دفعة محددة لتصدير ملف PDF");
      return;
    }
    const res = await fetch(
      `${API_URL}/api/vouchers/batches/${printBatchId}/export-pdf?layout=${layout}&network_name=${encodeURIComponent(
        networkTitle
      )}&hotspot_login_url=${encodeURIComponent(tgSettings.hotspot_login_url)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) {
      showToast("فشل تصدير ملف PDF");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vouchers_batch_${printBatchId}_${layout}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function startTrafficStream() {
    if (!trafficRouterId) return;
    if (wsRef.current) wsRef.current.close();
    setTrafficPoints([]);
    const wsBase = API_URL.replace(/^http/, "ws");
    const ws = new WebSocket(
      `${wsBase}/api/sessions/ws/traffic/${trafficRouterId}?interface=${encodeURIComponent(trafficInterface)}`
    );
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      setTrafficPoints((prev) => [...prev.slice(-19), msg]);
    };
    wsRef.current = ws;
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

  // Formatted Arabic Date & Time
  const arabicDate = nowClock.toLocaleDateString("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const arabicTime = nowClock.toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
  });

  // ==========================
  // LOGIN SCREEN (Matching Theme)
  // ==========================
  if (!token) {
    return (
      <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#091d3e]">
        {/* Diagonal MikroTik Accent Stripes */}
        <div className="pointer-events-none absolute -top-24 left-1/4 h-[140%] w-24 -rotate-12 bg-white/5" />
        <div className="pointer-events-none absolute -top-24 left-[28%] h-[140%] w-10 -rotate-12 bg-[#c81d25]/80" />

        <div className="relative z-10 flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="mikrotik-header-bg relative px-6 py-6 text-white">
              <div className="text-2xl font-black italic tracking-tight">MikroTik</div>
              <div className="mt-1 text-lg font-bold">MikroTik RADIUS Manager</div>
              <div className="text-xs text-blue-200">إدارة شاملة لشبكات MikroTik</div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4 p-6">
              {loginError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {loginError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  اسم المستخدم
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="أدخل اسم المستخدم"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#0070d2] focus:bg-white focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  كلمة المرور
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#0070d2] focus:bg-white focus:outline-none"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[#c81d25] py-2.5 text-sm font-bold text-white shadow transition hover:bg-[#a9161d]"
              >
                تسجيل الدخول إلى النظام
              </button>
            </form>
          </div>
        </div>

        <footer className="relative z-10 flex items-center justify-between border-t border-white/10 bg-[#071733] px-6 py-3 text-xs text-slate-300">
          <span>جميع الحقوق محفوظة - MikroTik RADIUS Manager © 2026</span>
          <span>v1.0.0 | Powered by MikroTik &amp; RADIUS</span>
        </footer>
      </div>
    );
  }

  // Filtered data for search
  const filteredVouchers = vouchers.filter((v) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      v.username.toLowerCase().includes(q) ||
      (v.customer_name || "").toLowerCase().includes(q)
    );
  });

  const subscribersList = filteredVouchers.filter((v) => v.service_type === "pppoe");
  const hotspotCardsList = filteredVouchers.filter((v) => v.service_type === "hotspot");
  const printableVouchers =
    printBatchId === "all" ? vouchers : vouchers.filter((v) => v.batch_id === printBatchId);

  const sidebarItems: { id: Tab; label: string; icon: any }[] = [
    { id: "overview", label: "الرئيسية", icon: Home },
    { id: "routers", label: "الراوترات", icon: Router },
    { id: "profiles", label: "الباقات", icon: Database },
    { id: "vouchers", label: "الكروت", icon: CreditCard },
    { id: "subscribers", label: "المشتركين", icon: Users },
    { id: "resellers", label: "الوكلاء ونقاط البيع", icon: Store },
    { id: "sessions", label: "الجلسات النشطة", icon: Activity },
    { id: "balances", label: "الأرصدة والعمولات", icon: Wallet },
    { id: "reports", label: "التقارير", icon: BarChart3 },
    { id: "settings", label: "الإعدادات", icon: Settings },
    { id: "notifications", label: "الإشعارات", icon: Send },
    { id: "about", label: "حول النظام", icon: Info },
  ];

  const health = stats?.system_health || {
    readiness_pct: 100,
    disk_pct: 0,
    cpu_pct: 0,
    memory_pct: 0,
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#eef2f7]">
      {/* TOP HEADER BAR (Matching Screenshot) */}
      <header className="no-print mikrotik-header-bg relative flex h-16 shrink-0 items-center justify-between overflow-hidden px-4 text-white shadow-md">
        {/* Diagonal Accent Stripe */}
        <div className="pointer-events-none absolute top-0 left-[34%] h-full w-8 -skew-x-[25deg] bg-[#c81d25]" />
        <div className="pointer-events-none absolute top-0 left-[32.5%] h-full w-3 -skew-x-[25deg] bg-white" />

        {/* Right: MikroTik Logo + Title */}
        <div className="relative z-10 flex items-center gap-6">
          <div className="flex w-48 items-center justify-center">
            <span className="text-3xl font-black italic tracking-tight text-white">
              MikroTik
            </span>
          </div>
          <div className="hidden sm:block">
            <div className="text-xl font-bold leading-tight tracking-wide">
              MikroTik RADIUS Manager
            </div>
            <div className="text-xs text-blue-200">إدارة شاملة لشبكات MikroTik</div>
          </div>
        </div>

        {/* Left: User, Bell, Gear */}
        <div className="relative z-10 flex items-center gap-4">
          <button
            onClick={() => setTab("settings")}
            title="الإعدادات"
            className="rounded-lg p-1.5 text-white/90 transition hover:bg-white/10"
          >
            <Settings className="h-5 w-5" />
          </button>

          <button
            onClick={() => setTab("notifications")}
            title="الإشعارات"
            className="relative rounded-lg p-1.5 text-white/90 transition hover:bg-white/10"
          >
            <Bell className="h-5 w-5" />
            {(stats?.recent_activities?.length || 0) > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#c81d25] text-[10px] font-bold text-white">
                {stats.recent_activities.length}
              </span>
            )}
          </button>

          <div className="flex items-center gap-2.5 border-r border-white/15 pr-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white/40 bg-white/15">
              <User className="h-5 w-5 text-white" />
            </div>
            <div className="hidden text-right md:block">
              <div className="text-sm font-bold leading-tight">
                {currentUser?.full_name || "المدير"}
              </div>
              <div className="text-[11px] text-blue-200">
                {currentUser?.role === "superadmin" ? "مدير النظام" : "وكيل"}
              </div>
            </div>
            <button
              onClick={() => {
                clearToken();
                setAuthToken(null);
              }}
              title="تسجيل الخروج"
              className="mr-1 rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* BODY: RIGHT SIDEBAR + MAIN CONTENT */}
      <div className="flex flex-1">
        {/* RIGHT SIDEBAR */}
        <aside className="no-print mikrotik-sidebar-bg hidden w-56 shrink-0 flex-col justify-between text-white lg:flex">
          <nav className="space-y-1 p-3">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#c81d25] text-white shadow"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Bottom Sidebar Branding */}
          <div className="border-t border-white/10 p-4 text-center">
            <div className="text-2xl font-black italic text-white">MikroTik</div>
            <div className="mt-0.5 text-[11px] text-blue-200">اتصال أسرع .. إدارة أذكى</div>
            <svg viewBox="0 0 180 50" className="mx-auto mt-3 h-10 w-36 opacity-70">
              <rect x="15" y="20" width="150" height="18" rx="3" fill="#0f172a" stroke="#334155" />
              <circle cx="30" cy="29" r="2" fill="#22c55e" />
              <circle cx="38" cy="29" r="2" fill="#3b82f6" />
              <rect x="55" y="25" width="14" height="8" rx="1" fill="#1e293b" />
              <rect x="74" y="25" width="14" height="8" rx="1" fill="#1e293b" />
              <rect x="93" y="25" width="14" height="8" rx="1" fill="#1e293b" />
              <rect x="112" y="25" width="14" height="8" rx="1" fill="#1e293b" />
              <rect x="131" y="25" width="14" height="8" rx="1" fill="#1e293b" />
            </svg>
          </div>
        </aside>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 overflow-x-hidden p-4 md:p-5">
          {/* Mobile Nav */}
          <div className="no-print mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {sidebarItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold ${
                    active ? "bg-[#c81d25] text-white" : "bg-white text-slate-700 shadow-sm"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Sub-Header: Search Bar + Date/Time Pill */}
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
            <form
              onSubmit={handleSearch}
              className="flex flex-1 min-w-[260px] max-w-2xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن مستخدم أو كرت أو راوتر..."
                className="flex-1 px-4 py-2 text-sm text-slate-700 focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center justify-center bg-[#0070d2] px-4 text-white transition hover:bg-[#005bb5]"
              >
                <Search className="h-4 w-4" />
              </button>
            </form>

            <div className="flex items-center gap-3">
              <button
                onClick={loadAll}
                title="تحديث البيانات"
                className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 shadow-sm hover:bg-slate-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </button>
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs shadow-sm">
                <div className="text-right">
                  <div className="font-bold text-slate-800">{arabicDate}</div>
                  <div className="text-slate-500">الساعة {arabicTime}</div>
                </div>
                <div className="flex flex-col gap-1 text-[#0b2247]">
                  <Calendar className="h-3.5 w-3.5" />
                  <Clock className="h-3.5 w-3.5" />
                </div>
              </div>
            </div>
          </div>

          {/* ================= OVERVIEW TAB ================= */}
          {tab === "overview" && (
            <div className="space-y-5">
              {/* Row 1: 5 Colored KPI Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <KpiCard
                  title="الراوترات المتصلة"
                  value={stats?.routers_online ?? 0}
                  sub={`من أصل ${stats?.routers_count ?? 0}`}
                  gradient="from-[#0078d7] to-[#005bb5]"
                  icon={<Router className="h-9 w-9 text-white/90" />}
                />
                <KpiCard
                  title="المشتركين النشطين"
                  value={stats?.vouchers_active ?? 0}
                  sub={`غير مستخدم: ${stats?.vouchers_unused ?? 0}`}
                  gradient="from-[#2ca02c] to-[#218821]"
                  icon={<Users className="h-9 w-9 text-white/90" />}
                />
                <KpiCard
                  title="الجلسات الحالية"
                  value={stats?.active_sessions ?? 0}
                  sub={`استهلاك: ${stats?.total_traffic_gb ?? 0} GB`}
                  gradient="from-[#f57c00] to-[#e65100]"
                  icon={<Wifi className="h-9 w-9 text-white/90" />}
                />
                <KpiCard
                  title="إجمالي الكروت"
                  value={(stats?.vouchers_total ?? 0).toLocaleString("en-US")}
                  sub={`الباقات: ${stats?.profiles_count ?? 0}`}
                  gradient="from-[#7b1fa2] to-[#4a148c]"
                  icon={<Database className="h-9 w-9 text-white/90" />}
                />
                <KpiCard
                  title="إجمالي الإيرادات"
                  value={(stats?.total_revenue ?? 0).toLocaleString("en-US")}
                  sub="ريال"
                  gradient="from-[#00897b] to-[#00695c]"
                  icon={<Wallet className="h-9 w-9 text-white/90" />}
                />
              </div>

              {/* Row 2: System Health | Main Router Info | Internet Usage Chart */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Card 1: System Health */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Activity className="h-5 w-5 text-[#0b2247]" />
                    <h2 className="font-bold text-[#0b2247]">حالة النظام</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                    <CircularGauge pct={health.readiness_pct} label="جاهزية النظام" color="#f57c00" />
                    <CircularGauge pct={health.disk_pct} label="مساحة القرص" color="#7b1fa2" />
                    <CircularGauge pct={health.cpu_pct} label="استخدام المعالج" color="#0070d2" />
                    <CircularGauge pct={health.memory_pct} label="استخدام الذاكرة" color="#2ca02c" />
                  </div>
                </div>

                {/* Card 2: Main Router Info */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Router className="h-5 w-5 text-[#0b2247]" />
                    <h2 className="font-bold text-[#0b2247]">معلومات الراوتر الرئيسي</h2>
                  </div>
                  {/* MikroTik RB Router Illustration */}
                  <div className="mb-3 flex justify-center">
                    <svg viewBox="0 0 260 65" className="h-16 w-60">
                      <rect x="10" y="18" width="240" height="32" rx="4" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
                      <rect x="18" y="24" width="16" height="10" rx="2" fill="#0f172a" />
                      <circle cx="44" cy="29" r="2.5" fill="#22c55e" />
                      <circle cx="53" cy="29" r="2.5" fill="#3b82f6" />
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                        <rect key={i} x={70 + i * 20} y="25" width="14" height="14" rx="1.5" fill="#e2e8f0" stroke="#475569" />
                      ))}
                    </svg>
                  </div>
                  {stats?.main_router ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between border-b border-slate-50 py-1">
                        <span className="font-bold text-slate-600">الاسم :</span>
                        <span className="font-mono font-semibold text-slate-900">{stats.main_router.name}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-50 py-1">
                        <span className="font-bold text-slate-600">الإصدار :</span>
                        <span className="font-mono text-slate-800">{stats.main_router.version || "-"}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-50 py-1">
                        <span className="font-bold text-slate-600">الموديل :</span>
                        <span className="font-mono text-slate-800">{stats.main_router.board_name || "-"}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-50 py-1">
                        <span className="font-bold text-slate-600">المعالج :</span>
                        <span className="font-mono text-slate-800">{stats.main_router.architecture || "-"}</span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-bold text-slate-600">الوقت المتصل :</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-800">{stats.main_router.uptime || "-"}</span>
                          <span
                            className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              stats.main_router.connected
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {stats.main_router.connected ? "متصل" : "غير مفحوص"}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 text-center text-xs text-slate-500">
                      لا يوجد راوتر مضاف حالياً.{" "}
                      <button onClick={() => setTab("routers")} className="font-bold text-[#0070d2] underline">
                        أضف راوتر الآن
                      </button>
                    </div>
                  )}
                </div>

                {/* Card 3: Internet Usage Chart (Real 7-day data from radacct) */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-5 w-5 text-[#0b2247]" />
                      <h2 className="font-bold text-[#0b2247]">استهلاك الإنترنت</h2>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#0070d2]" /> تحميل
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#e53935]" /> رفع
                      </span>
                    </div>
                  </div>
                  <TrafficAreaChart data={stats?.daily_traffic || []} />
                </div>
              </div>

              {/* Row 3: Quick Shortcuts | Active Sessions Now | Recent Operations */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Quick Shortcuts */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Zap className="h-5 w-5 text-[#0b2247]" />
                    <h2 className="font-bold text-[#0b2247]">الاختصارات السريعة</h2>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <ShortcutBtn
                      label="إضافة كرت"
                      bg="bg-blue-50 text-[#0070d2]"
                      icon={<CreditCard className="h-6 w-6" />}
                      onClick={() => setTab("vouchers")}
                    />
                    <ShortcutBtn
                      label="إضافة باقة"
                      bg="bg-emerald-50 text-[#2ca02c]"
                      icon={<Database className="h-6 w-6" />}
                      onClick={() => setTab("profiles")}
                    />
                    <ShortcutBtn
                      label="تقرير سريع"
                      bg="bg-purple-50 text-[#7b1fa2]"
                      icon={<BarChart3 className="h-6 w-6" />}
                      onClick={() => setTab("reports")}
                    />
                    <ShortcutBtn
                      label="إرسال إشعار"
                      bg="bg-red-50 text-[#c81d25]"
                      icon={<Send className="h-6 w-6" />}
                      onClick={() => setTab("notifications")}
                    />
                    <ShortcutBtn
                      label="إعداد الراوتر"
                      bg="bg-teal-50 text-[#00897b]"
                      icon={<Router className="h-6 w-6" />}
                      onClick={() => setTab("routers")}
                    />
                    <ShortcutBtn
                      label="النسخ الاحتياطي"
                      bg="bg-amber-50 text-[#f57c00]"
                      icon={<CloudUpload className="h-6 w-6" />}
                      onClick={downloadBackup}
                    />
                  </div>
                </div>

                {/* Active Sessions Now */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Users className="h-5 w-5 text-[#0b2247]" />
                    <h2 className="font-bold text-[#0b2247]">الجلسات النشطة الآن</h2>
                  </div>
                  {sessions.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      لا توجد جلسات نشطة حالياً
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-xs">
                        <thead>
                          <tr className="border-b text-slate-500">
                            <th className="py-2">المستخدم</th>
                            <th className="py-2">IP</th>
                            <th className="py-2">التحميل</th>
                            <th className="py-2">الرفع</th>
                            <th className="py-2">المدة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sessions.slice(0, 5).map((s) => (
                            <tr key={s.radacctid} className="border-b border-slate-50">
                              <td className="py-2 font-mono font-bold text-slate-800">
                                <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500" />
                                {s.username}
                              </td>
                              <td className="py-2 font-mono text-slate-600">{s.framedipaddress || "-"}</td>
                              <td className="py-2">{formatBytesToMbps(s.acctoutputoctets)}</td>
                              <td className="py-2">{formatBytesToMbps(s.acctinputoctets)}</td>
                              <td className="py-2 font-mono">{formatDuration(s.acctsessiontime)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="mt-3 text-center">
                    <button
                      onClick={() => setTab("sessions")}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-bold text-[#0070d2] hover:bg-slate-100"
                    >
                      عرض جميع الجلسات <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Recent Operations (Real ActivityLog) */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Clock className="h-5 w-5 text-[#0b2247]" />
                    <h2 className="font-bold text-[#0b2247]">أحدث العمليات</h2>
                  </div>
                  {(stats?.recent_activities?.length || 0) === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      لا توجد عمليات مسجلة بعد
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {stats.recent_activities.map((a: any) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between border-b border-slate-50 pb-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-400">{a.time}</span>
                            <span className="font-medium text-slate-700">{a.description}</span>
                          </div>
                          <span className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                            {a.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= ROUTERS TAB ================= */}
          {tab === "routers" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <form onSubmit={handleAddRouter} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 flex items-center gap-2 font-bold text-[#0b2247]">
                  <Plus className="h-5 w-5 text-[#0070d2]" />
                  إضافة راوتر مايكروتيك
                </h2>
                <div className="space-y-3 text-sm">
                  <input
                    placeholder="اسم الراوتر (مثال: RB4011-Main)"
                    value={routerForm.name}
                    onChange={(e) => setRouterForm({ ...routerForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <input
                    placeholder="IP الراوتر (مثال: 192.168.88.1)"
                    value={routerForm.ip_address}
                    onChange={(e) => setRouterForm({ ...routerForm, ip_address: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      placeholder="API Port (8728)"
                      value={routerForm.api_port}
                      onChange={(e) => setRouterForm({ ...routerForm, api_port: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                    <input
                      type="number"
                      placeholder="CoA Port (3799)"
                      value={routerForm.coa_port}
                      onChange={(e) => setRouterForm({ ...routerForm, coa_port: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <input
                    placeholder="مستخدم API"
                    value={routerForm.api_username}
                    onChange={(e) => setRouterForm({ ...routerForm, api_username: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    type="password"
                    placeholder="كلمة مرور API"
                    value={routerForm.api_password}
                    onChange={(e) => setRouterForm({ ...routerForm, api_password: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    placeholder="RADIUS Secret"
                    value={routerForm.radius_secret}
                    onChange={(e) => setRouterForm({ ...routerForm, radius_secret: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <select
                    value={routerForm.service_mode}
                    onChange={(e) => setRouterForm({ ...routerForm, service_mode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="both">Hotspot + PPPoE معاً</option>
                    <option value="hotspot">Hotspot فقط</option>
                    <option value="pppoe">PPPoE فقط</option>
                  </select>
                  <button className="w-full rounded-lg bg-[#0070d2] py-2 font-bold text-white hover:bg-[#005bb5]">
                    حفظ ومزامنة الراوتر
                  </button>
                </div>
              </form>

              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
                <h2 className="mb-4 font-bold text-[#0b2247]">الراوترات المسجلة ({routers.length})</h2>
                {routers.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">لا توجد راوترات مسجلة بعد</div>
                ) : (
                  <table className="w-full text-right text-sm">
                    <thead className="border-b bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-3">الاسم</th>
                        <th className="p-3">IP</th>
                        <th className="p-3">الإصدار</th>
                        <th className="p-3">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routers.map((r) => (
                        <tr key={r.id} className="border-b border-slate-100">
                          <td className="p-3 font-bold">{r.name}</td>
                          <td className="p-3 font-mono">{r.ip_address}</td>
                          <td className="p-3">{r.routeros_version || "غير مفحوص"}</td>
                          <td className="p-3 flex flex-wrap gap-2">
                            <button
                              onClick={() => handleTestRouter(r.id)}
                              className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              فحص الاتصال
                            </button>
                            <button
                              onClick={() => handleShowScript(r.id)}
                              className="flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0070d2] hover:bg-blue-100"
                            >
                              <Terminal className="h-3.5 w-3.5" />
                              سكربت الربط
                            </button>
                            <button
                              onClick={() => handleImportUserMan(r.id)}
                              className="flex items-center gap-1 rounded bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              استيراد UserMan
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ================= PROFILES TAB ================= */}
          {tab === "profiles" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <form onSubmit={handleAddProfile} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 font-bold text-[#0b2247]">إنشاء باقة جديدة</h2>
                <div className="space-y-3 text-sm">
                  <input
                    placeholder="اسم الباقة (مثال: VIP 1)"
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <input
                    placeholder="السرعة (مثال: 2M/10M)"
                    value={profileForm.rate_limit}
                    onChange={(e) => setProfileForm({ ...profileForm, rate_limit: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-slate-500">الصلاحية (أيام)</label>
                      <input
                        type="number"
                        value={profileForm.validity_days}
                        onChange={(e) => setProfileForm({ ...profileForm, validity_days: Number(e.target.value) })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">الرصيد (MB)</label>
                      <input
                        type="number"
                        value={profileForm.data_limit_mb}
                        onChange={(e) => setProfileForm({ ...profileForm, data_limit_mb: Number(e.target.value) })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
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
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">السعر (ريال)</label>
                      <input
                        type="number"
                        value={profileForm.price}
                        onChange={(e) => setProfileForm({ ...profileForm, price: Number(e.target.value) })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                  </div>
                  <button className="w-full rounded-lg bg-[#0070d2] py-2 font-bold text-white hover:bg-[#005bb5]">
                    حفظ الباقة
                  </button>
                </div>
              </form>

              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
                <h2 className="mb-4 font-bold text-[#0b2247]">الباقات المتاحة ({profiles.length})</h2>
                {profiles.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">لا توجد باقات مضافة بعد</div>
                ) : (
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
                        <tr key={p.id} className="border-b border-slate-100">
                          <td className="p-3 font-bold">{p.name}</td>
                          <td className="p-3 font-mono">{p.rate_limit}</td>
                          <td className="p-3">{p.validity_days ? `${p.validity_days} يوم` : "مفتوح"}</td>
                          <td className="p-3">{p.data_limit_mb ? `${p.data_limit_mb} MB` : "مفتوح"}</td>
                          <td className="p-3 font-semibold">{p.price} ريال</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ================= VOUCHERS TAB ================= */}
          {tab === "vouchers" && (
            <div className="space-y-6">
              <form onSubmit={handleGenerateBatch} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 font-bold text-[#0b2247]">توليد دفعة كروت (Hotspot / PPPoE)</h2>
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    placeholder="اسم الدفعة"
                    value={batchForm.batch_name}
                    onChange={(e) => setBatchForm({ ...batchForm, batch_name: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <select
                    value={batchForm.profile_id}
                    onChange={(e) => setBatchForm({ ...batchForm, profile_id: Number(e.target.value) })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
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
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    placeholder="البادئة (مثال: NET-)"
                    value={batchForm.prefix}
                    onChange={(e) => setBatchForm({ ...batchForm, prefix: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={batchForm.bind_mac}
                      onChange={(e) => setBatchForm({ ...batchForm, bind_mac: e.target.checked })}
                    />
                    ربط بالماك (MAC)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={batchForm.same_password}
                      onChange={(e) => setBatchForm({ ...batchForm, same_password: e.target.checked })}
                    />
                    كود دخول موحد (PIN)
                  </label>
                  <button className="sm:col-span-2 rounded-lg bg-[#0070d2] py-2 font-bold text-white hover:bg-[#005bb5]">
                    توليد الكروت الآن
                  </button>
                </div>
              </form>

              <VouchersTable
                title={`قائمة الكروت (${hotspotCardsList.length})`}
                items={hotspotCardsList}
                onRefresh={loadAll}
                showToast={showToast}
              />
            </div>
          )}

          {/* ================= SUBSCRIBERS TAB (PPPoE & Single) ================= */}
          {tab === "subscribers" && (
            <div className="space-y-6">
              <form onSubmit={handleCreateSingle} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="mb-4 font-bold text-[#0b2247]">إضافة مشترك PPPoE / Hotspot فردي</h2>
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <input
                    placeholder="اسم المستخدم"
                    value={singleForm.username}
                    onChange={(e) => setSingleForm({ ...singleForm, username: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <input
                    placeholder="كلمة المرور"
                    value={singleForm.password}
                    onChange={(e) => setSingleForm({ ...singleForm, password: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                  <select
                    value={singleForm.profile_id}
                    onChange={(e) => setSingleForm({ ...singleForm, profile_id: Number(e.target.value) })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <select
                    value={singleForm.service_type}
                    onChange={(e) => setSingleForm({ ...singleForm, service_type: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="pppoe">PPPoE</option>
                    <option value="hotspot">Hotspot</option>
                  </select>
                  <input
                    placeholder="اسم العميل"
                    value={singleForm.customer_name}
                    onChange={(e) => setSingleForm({ ...singleForm, customer_name: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    placeholder="رقم الهاتف"
                    value={singleForm.customer_phone}
                    onChange={(e) => setSingleForm({ ...singleForm, customer_phone: e.target.value })}
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <button className="lg:col-span-3 rounded-lg bg-[#2ca02c] py-2 font-bold text-white hover:bg-[#218821]">
                    إضافة المشترك
                  </button>
                </div>
              </form>

              <VouchersTable
                title={`مشتركو PPPoE (${subscribersList.length})`}
                items={subscribersList}
                onRefresh={loadAll}
                showToast={showToast}
              />
            </div>
          )}

          {/* ================= RESELLERS & BALANCES TABS ================= */}
          {(tab === "resellers" || tab === "balances") && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {tab === "resellers" && (
                <form onSubmit={handleCreateReseller} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="mb-4 font-bold text-[#0b2247]">إضافة وكيل / نقطة بيع</h2>
                  <div className="space-y-3 text-sm">
                    <input
                      placeholder="اسم المستخدم"
                      value={resellerForm.username}
                      onChange={(e) => setResellerForm({ ...resellerForm, username: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      required
                    />
                    <input
                      placeholder="الاسم الكامل / اسم المحل"
                      value={resellerForm.full_name}
                      onChange={(e) => setResellerForm({ ...resellerForm, full_name: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      required
                    />
                    <input
                      type="password"
                      placeholder="كلمة المرور"
                      value={resellerForm.password}
                      onChange={(e) => setResellerForm({ ...resellerForm, password: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs text-slate-500">الرصيد الافتتاحي</label>
                        <input
                          type="number"
                          value={resellerForm.balance}
                          onChange={(e) => setResellerForm({ ...resellerForm, balance: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-slate-500">نسبة العمولة %</label>
                        <input
                          type="number"
                          value={resellerForm.commission_rate}
                          onChange={(e) => setResellerForm({ ...resellerForm, commission_rate: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                        />
                      </div>
                    </div>
                    <button className="w-full rounded-lg bg-[#0070d2] py-2 font-bold text-white hover:bg-[#005bb5]">
                      إنشاء حساب الوكيل
                    </button>
                  </div>
                </form>
              )}

              <div className={`${tab === "resellers" ? "lg:col-span-2" : "lg:col-span-3"} space-y-5`}>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
                  <h2 className="mb-4 font-bold text-[#0b2247]">الوكلاء والأرصدة والعمولات ({resellers.length})</h2>
                  {resellers.length === 0 ? (
                    <div className="py-10 text-center text-sm text-slate-500">لا يوجد وكلاء مسجلون بعد</div>
                  ) : (
                    <table className="w-full text-right text-sm">
                      <thead className="border-b bg-slate-50 text-slate-600">
                        <tr>
                          <th className="p-3">الوكيل</th>
                          <th className="p-3">المستخدم</th>
                          <th className="p-3">الرصيد</th>
                          <th className="p-3">العمولة %</th>
                          <th className="p-3">إجراءات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resellers.map((r) => (
                          <tr key={r.id} className="border-b border-slate-100">
                            <td className="p-3 font-bold">{r.full_name}</td>
                            <td className="p-3 font-mono">{r.username}</td>
                            <td className="p-3 font-bold text-emerald-700">{r.balance} ريال</td>
                            <td className="p-3">{r.commission_rate}%</td>
                            <td className="p-3 flex gap-2">
                              <button
                                onClick={() => handleTopupReseller(r.id)}
                                className="rounded bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                شحن رصيد
                              </button>
                              <button
                                onClick={() => handleViewResellerDetails(r.id)}
                                className="rounded bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0070d2] hover:bg-blue-100"
                              >
                                الأرباح والحركات
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {resellerReport && (
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                    <h3 className="font-bold text-[#0b2247]">تقرير أرباح الوكيل: {resellerReport.full_name}</h3>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
                      <div className="rounded-lg bg-slate-50 p-3">
                        <div className="text-slate-500">إجمالي الكروت</div>
                        <div className="text-lg font-bold">{resellerReport.total_cards_generated}</div>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-3">
                        <div className="text-slate-500">إجمالي المبيعات</div>
                        <div className="text-lg font-bold">{resellerReport.gross_sales}</div>
                      </div>
                      <div className="rounded-lg bg-emerald-50 p-3">
                        <div className="text-emerald-700">أرباح الوكيل</div>
                        <div className="text-lg font-bold text-emerald-700">{resellerReport.estimated_profit}</div>
                      </div>
                      <div className="rounded-lg bg-blue-50 p-3">
                        <div className="text-[#0070d2]">صافي المستحق</div>
                        <div className="text-lg font-bold text-[#0070d2]">{resellerReport.net_cost}</div>
                      </div>
                    </div>
                    {resellerTxs.length > 0 && (
                      <div className="overflow-x-auto pt-2">
                        <table className="w-full text-right text-xs">
                          <thead className="border-b bg-slate-50">
                            <tr>
                              <th className="p-2">النوع</th>
                              <th className="p-2">المبلغ</th>
                              <th className="p-2">الرصيد بعد</th>
                              <th className="p-2">البيان</th>
                            </tr>
                          </thead>
                          <tbody>
                            {resellerTxs.map((tx) => (
                              <tr key={tx.id} className="border-b">
                                <td className="p-2 font-bold">{tx.tx_type}</td>
                                <td className="p-2">{tx.amount}</td>
                                <td className="p-2">{tx.balance_after}</td>
                                <td className="p-2">{tx.description}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= SESSIONS TAB ================= */}
          {tab === "sessions" && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
              <h2 className="mb-4 font-bold text-[#0b2247]">الجلسات النشطة الآن ({sessions.length})</h2>
              {sessions.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">لا توجد جلسات نشطة حالياً</div>
              ) : (
                <table className="w-full text-right text-sm">
                  <thead className="border-b bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-3">المستخدم</th>
                      <th className="p-3">IP الراوتر</th>
                      <th className="p-3">IP المشترك</th>
                      <th className="p-3">الماك</th>
                      <th className="p-3">المدة</th>
                      <th className="p-3">فصل فوري</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.radacctid} className="border-b border-slate-100">
                        <td className="p-3 font-mono font-bold">{s.username}</td>
                        <td className="p-3 font-mono">{s.nasipaddress}</td>
                        <td className="p-3 font-mono">{s.framedipaddress || "-"}</td>
                        <td className="p-3 font-mono text-xs">{s.callingstationid || "-"}</td>
                        <td className="p-3 font-mono">{formatDuration(s.acctsessiontime)}</td>
                        <td className="p-3">
                          <button
                            onClick={() => handleKick(s)}
                            className="rounded bg-[#c81d25] px-3 py-1 text-xs font-bold text-white hover:bg-[#a9161d]"
                          >
                            فصل (Kick)
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ================= REPORTS TAB (Live Traffic + Print QR PDF) ================= */}
          {tab === "reports" && (
            <div className="space-y-6">
              {/* Live Traffic Card */}
              <div className="no-print rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <h2 className="font-bold text-[#0b2247]">مراقبة الترافيك الحي (WebSocket)</h2>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={trafficRouterId}
                    onChange={(e) => setTrafficRouterId(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {routers.length === 0 && <option value={0}>لا يوجد راوتر</option>}
                    {routers.map((r) => (
                      <option key={r.id} value={r.id}>{r.name} ({r.ip_address})</option>
                    ))}
                  </select>
                  <input
                    value={trafficInterface}
                    onChange={(e) => setTrafficInterface(e.target.value)}
                    placeholder="المنفذ (ether1)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    onClick={startTrafficStream}
                    className="rounded-lg bg-[#0070d2] px-4 py-2 text-sm font-bold text-white hover:bg-[#005bb5]"
                  >
                    بدء البث الحي
                  </button>
                </div>
                {trafficPoints.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {trafficPoints.map((pt, i) => (
                      <div key={i} className="flex items-center gap-3 text-xs">
                        <span className="w-16 font-mono text-slate-500">{pt.time}</span>
                        <span className="w-20 font-bold text-emerald-700">Rx: {pt.rx_mbps}M</span>
                        <span className="w-20 font-bold text-[#0070d2]">Tx: {pt.tx_mbps}M</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Print & QR PDF Section */}
              <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    value={networkTitle}
                    onChange={(e) => setNetworkTitle(e.target.value)}
                    placeholder="اسم الشبكة على الكرت"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <select
                    value={printBatchId}
                    onChange={(e) =>
                      setPrintBatchId(e.target.value === "all" ? "all" : Number(e.target.value))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="all">جميع الكروت</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => downloadPdf("a4")}
                    className="flex items-center gap-1.5 rounded-lg bg-[#2ca02c] px-3 py-2 text-sm font-bold text-white hover:bg-[#218821]"
                  >
                    <Download className="h-4 w-4" />
                    تصدير PDF (A4 + QR)
                  </button>
                  <button
                    onClick={() => downloadPdf("thermal")}
                    className="flex items-center gap-1.5 rounded-lg bg-[#7b1fa2] px-3 py-2 text-sm font-bold text-white hover:bg-[#4a148c]"
                  >
                    <Download className="h-4 w-4" />
                    طابعة حرارية (80mm + QR)
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 rounded-lg bg-[#0070d2] px-3 py-2 text-sm font-bold text-white hover:bg-[#005bb5]"
                  >
                    <Printer className="h-4 w-4" />
                    طباعة مباشرة
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {printableVouchers.map((v) => {
                  const prof = profiles.find((p) => p.id === v.profile_id);
                  return (
                    <div
                      key={v.id}
                      className="flex flex-col justify-between rounded-lg border-2 border-dashed border-slate-400 bg-white p-3 text-center"
                    >
                      <div className="border-b pb-1 text-xs font-bold text-[#0b2247]">{networkTitle}</div>
                      <div className="my-2">
                        <div className="text-[11px] text-slate-500">كود الدخول</div>
                        <div className="font-mono text-lg font-extrabold tracking-wider text-slate-900">
                          {v.username}
                        </div>
                        {v.password !== v.username && (
                          <div className="font-mono text-xs text-slate-600">المرور: {v.password}</div>
                        )}
                      </div>
                      <div className="flex items-center justify-between border-t pt-1 text-[11px] text-slate-600">
                        <span>{prof?.name || "-"}</span>
                        <span className="font-bold">{prof?.price || 0} ريال</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= SETTINGS & NOTIFICATIONS TABS ================= */}
          {(tab === "settings" || tab === "notifications") && (
            <form onSubmit={handleSaveSettings} className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="font-bold text-[#0b2247]">إعدادات الإشعارات (تيليجرام) والهوتسبوت</h2>
              <div className="space-y-3 text-sm">
                <div>
                  <label className="mb-1 block text-slate-600">Telegram Bot Token</label>
                  <input
                    dir="ltr"
                    value={tgSettings.telegram_bot_token}
                    onChange={(e) => setTgSettings({ ...tgSettings, telegram_bot_token: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-600">Telegram Chat ID</label>
                  <input
                    dir="ltr"
                    value={tgSettings.telegram_chat_id}
                    onChange={(e) => setTgSettings({ ...tgSettings, telegram_chat_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-600">رابط صفحة دخول الهوتسبوت (لـ QR Code)</label>
                  <input
                    dir="ltr"
                    value={tgSettings.hotspot_login_url}
                    onChange={(e) => setTgSettings({ ...tgSettings, hotspot_login_url: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div className="flex flex-wrap gap-3 pt-2">
                  <button className="rounded-lg bg-[#0070d2] px-4 py-2 font-bold text-white hover:bg-[#005bb5]">
                    حفظ الإعدادات
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await apiFetch<any>("/api/settings/telegram/test", { method: "POST" });
                        showToast(r.message);
                      } catch (err: any) {
                        showToast(err.message);
                      }
                    }}
                    className="rounded-lg bg-[#2ca02c] px-4 py-2 font-bold text-white hover:bg-[#218821]"
                  >
                    اختبار التليجرام
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await apiFetch<any>("/api/settings/telegram/daily-report", { method: "POST" });
                      showToast(r.ok ? "تم إرسال التقرير اليومي" : "تعذر الإرسال، تحقق من التوكن");
                    }}
                    className="rounded-lg bg-[#7b1fa2] px-4 py-2 font-bold text-white hover:bg-[#4a148c]"
                  >
                    إرسال التقرير اليومي
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* ================= ABOUT TAB ================= */}
          {tab === "about" && (
            <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-[#0b2247] px-4 py-2 text-xl font-black italic text-white">
                  MikroTik
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0b2247]">MikroTik RADIUS Manager v1.0.0</h2>
                  <p className="text-xs text-slate-500">إدارة شاملة لشبكات MikroTik (Hotspot &amp; PPPoE)</p>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-slate-600">
                نظام مركزي متكامل لإدارة الكروت، المشتركين، الوكلاء، الجلسات النشطة، والراوترات عبر بروتوكول FreeRADIUS و RouterOS Binary API على جميع الإصدارات (v5 / v6 / v7+).
              </p>
            </div>
          )}
        </main>
      </div>

      {/* FOOTER BAR (Matching Screenshot) */}
      <footer className="no-print flex flex-wrap items-center justify-between gap-2 bg-[#0b2247] px-6 py-2.5 text-xs text-slate-300">
        <span>جميع الحقوق محفوظة - MikroTik RADIUS Manager © 2026</span>
        <span>v1.0.0 | Powered by MikroTik &amp; RADIUS</span>
      </footer>

      {toast && (
        <div className="no-print fixed bottom-12 left-5 z-50 rounded-xl bg-[#0b2247] px-5 py-3 text-sm font-semibold text-white shadow-2xl border border-white/15">
          {toast}
        </div>
      )}

      {scriptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-3 font-bold text-[#0b2247]">سكربت ربط المايكروتيك الجاهز</h3>
            <div className="space-y-4 text-xs">
              <div>
                <div className="mb-1 font-bold text-[#0070d2]">RouterOS v6:</div>
                <pre dir="ltr" className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-emerald-400">
                  {scriptModal.v6}
                </pre>
              </div>
              <div>
                <div className="mb-1 font-bold text-[#7b1fa2]">RouterOS v7+:</div>
                <pre dir="ltr" className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-cyan-400">
                  {scriptModal.v7}
                </pre>
              </div>
            </div>
            <button
              onClick={() => setScriptModal(null)}
              className="mt-4 w-full rounded-lg bg-slate-200 py-2 text-sm font-bold text-slate-800 hover:bg-slate-300"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= SUB-COMPONENTS ================= */

function KpiCard({
  title,
  value,
  sub,
  gradient,
  icon,
}: {
  title: string;
  value: any;
  sub: string;
  gradient: string;
  icon: React.ReactNode;
}) {
  return (
    <div className={`flex items-center justify-between rounded-xl bg-gradient-to-br ${gradient} p-4 text-white shadow-sm`}>
      <div>
        <div className="text-xs font-semibold text-white/90">{title}</div>
        <div className="mt-1 text-2xl font-extrabold tracking-tight">{value}</div>
        <div className="mt-0.5 text-[11px] text-white/85">{sub}</div>
      </div>
      <div className="opacity-90">{icon}</div>
    </div>
  );
}

function CircularGauge({ pct, label, color }: { pct: number; label: string; color: string }) {
  const r = 28;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, pct)) / 100) * c;
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative h-20 w-20">
        <svg className="h-20 w-20 -rotate-90" viewBox="0 0 72 72">
          <circle cx="36" cy="36" r={r} fill="none" stroke="#e2e8f0" strokeWidth="6" />
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeDasharray={c}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-slate-800">
          {pct}%
        </div>
      </div>
      <div className="mt-1.5 text-xs font-bold text-slate-600">{label}</div>
    </div>
  );
}

function TrafficAreaChart({ data }: { data: { day: string; download_gb: number; upload_gb: number }[] }) {
  const items = data.length ? data : [{ day: "-", download_gb: 0, upload_gb: 0 }];
  const maxVal = Math.max(1, ...items.map((d) => Math.max(d.download_gb, d.upload_gb)));
  const w = 320;
  const h = 130;
  const padX = 16;
  const padY = 14;

  const toPoints = (key: "download_gb" | "upload_gb") =>
    items.map((d, idx) => {
      const x = padX + (items.length === 1 ? (w - 2 * padX) / 2 : (idx * (w - 2 * padX)) / (items.length - 1));
      const y = h - padY - (d[key] / maxVal) * (h - 2 * padY);
      return { x, y, val: d[key] };
    });

  const dlPts = toPoints("download_gb");
  const ulPts = toPoints("upload_gb");
  const dlLine = dlPts.map((p) => `${p.x},${p.y}`).join(" ");
  const ulLine = ulPts.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible">
        {[0.25, 0.5, 0.75, 1].map((f, i) => (
          <line
            key={i}
            x1={padX}
            x2={w - padX}
            y1={h - padY - f * (h - 2 * padY)}
            y2={h - padY - f * (h - 2 * padY)}
            stroke="#f1f5f9"
            strokeWidth="1"
          />
        ))}
        <polyline fill="none" stroke="#0070d2" strokeWidth="2.5" points={dlLine} />
        <polyline fill="none" stroke="#e53935" strokeWidth="2.5" points={ulLine} />
        {dlPts.map((p, i) => (
          <circle key={`dl-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#fff" stroke="#0070d2" strokeWidth="2" />
        ))}
        {ulPts.map((p, i) => (
          <circle key={`ul-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#fff" stroke="#e53935" strokeWidth="2" />
        ))}
      </svg>
      <div className="mt-1 flex justify-between px-2 text-[10px] text-slate-500">
        {items.map((d, i) => (
          <span key={i}>{d.day}</span>
        ))}
      </div>
    </div>
  );
}

function ShortcutBtn({
  label,
  bg,
  icon,
  onClick,
}: {
  label: string;
  bg: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-2 rounded-xl ${bg} p-3 text-center transition hover:scale-[1.03] hover:shadow-sm`}
    >
      {icon}
      <span className="text-xs font-bold text-slate-700">{label}</span>
    </button>
  );
}

function VouchersTable({
  title,
  items,
  onRefresh,
  showToast,
}: {
  title: string;
  items: any[];
  onRefresh: () => void;
  showToast: (m: string) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm overflow-x-auto">
      <h2 className="mb-4 font-bold text-[#0b2247]">{title}</h2>
      {items.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">لا توجد بيانات مطابقة</div>
      ) : (
        <table className="w-full text-right text-sm">
          <thead className="border-b bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3">المستخدم / الكود</th>
              <th className="p-3">كلمة المرور</th>
              <th className="p-3">الحالة</th>
              <th className="p-3">الماك</th>
              <th className="p-3">إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <tr key={v.id} className="border-b border-slate-100">
                <td className="p-3 font-mono font-bold">{v.username}</td>
                <td className="p-3 font-mono">{v.password}</td>
                <td className="p-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      v.status === "unused"
                        ? "bg-slate-100 text-slate-700"
                        : v.status === "active"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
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
                        onRefresh();
                      }}
                      className="rounded bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                    >
                      <Unlock className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/vouchers/${v.id}/toggle`, { method: "POST" });
                      onRefresh();
                    }}
                    className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold hover:bg-slate-200"
                  >
                    {v.status === "disabled" ? "تفعيل" : "تعطيل"}
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/vouchers/${v.id}`, { method: "DELETE" });
                      onRefresh();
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
      )}
    </div>
  );
}
