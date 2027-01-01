import { Capacitor } from "@capacitor/core";

const API_BASE_STORAGE_KEY = "avanegar_api_base_url";

export class ApiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiConfigError";
  }
}

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isValidApiBaseUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getApiBaseUrl(): string {
  // 1. User-configured URL saved in the app (takes priority for APK flexibility)
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(API_BASE_STORAGE_KEY)?.trim();
      if (saved && isValidApiBaseUrl(saved)) {
        return saved.replace(/\/+$/, "");
      }
    } catch {
      // Ignore storage errors
    }
  }

  // 2. Build-time URL injected via VITE_API_BASE_URL (e.g. GitHub Actions var)
  const envUrl = (import.meta.env.VITE_API_BASE_URL ?? "").trim();
  if (envUrl && isValidApiBaseUrl(envUrl)) {
    return envUrl.replace(/\/+$/, "");
  }

  return "";
}

export function saveApiBaseUrl(rawUrl: string): void {
  if (typeof window === "undefined") return;
  const cleaned = rawUrl.trim().replace(/\/+$/, "");
  try {
    if (!cleaned) {
      window.localStorage.removeItem(API_BASE_STORAGE_KEY);
    } else if (isValidApiBaseUrl(cleaned)) {
      window.localStorage.setItem(API_BASE_STORAGE_KEY, cleaned);
    }
  } catch {
    // Ignore storage errors
  }
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const baseUrl = getApiBaseUrl();

  if (baseUrl) {
    return `${baseUrl}${normalizedPath}`;
  }

  if (isNativeApp()) {
    throw new ApiConfigError(
      "آدرس سرور برنامه هنوز در نسخه اندروید تنظیم نشده است. روی «تنظیم آدرس سرور» بزنید و نشانی HTTPS سرور منتشرشده را وارد کنید."
    );
  }

  return normalizedPath;
}

export async function apiFetchJson<T = unknown>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const url = resolveApiUrl(path);
  let res: Response;

  try {
    res = await fetch(url, init);
  } catch {
    throw new Error(
      isNativeApp()
        ? "ارتباط با سرور برقرار نشد. اینترنت گوشی و آدرس سرور برنامه را بررسی کنید."
        : "ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید."
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  const isJson = contentType.toLowerCase().includes("application/json");

  if (!isJson) {
    if (isNativeApp()) {
      throw new ApiConfigError(
        "نشانی واردشده به سرور API آوانگار متصل نیست. لطفاً آدرس دقیق HTTPS سرور منتشرشده را در بخش «تنظیم آدرس سرور» بررسی کنید."
      );
    }
    throw new Error(
      `پاسخ نامعتبر از سرور دریافت شد (کد ${res.status}). لطفاً دوباره تلاش کنید.`
    );
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error(
      "خواندن پاسخ سرور ناموفق بود. لطفاً دوباره تلاش کنید."
    );
  }

  if (!res.ok) {
    const errMessage =
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : `درخواست با خطا مواجه شد (کد ${res.status}).`;
    throw new Error(errMessage);
  }

  return data as T;
}
