const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("radius_token");
}

export function setToken(token: string) {
  localStorage.setItem("radius_token", token);
}

export function clearToken() {
  localStorage.removeItem("radius_token");
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    clearToken();
    throw new Error("انتهت الجلسة، يرجى تسجيل الدخول مجدداً");
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "حدث خطأ غير متوقع" }));
    throw new Error(err.detail || "فشل الطلب");
  }

  return res.json();
}
