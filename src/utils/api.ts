import { Capacitor } from "@capacitor/core";

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getApiBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL ?? "").trim();
  if (!envUrl) return "";
  try {
    const parsed = new URL(envUrl);
    if (parsed.protocol === "https:") {
      return envUrl.replace(/\/+$/, "");
    }
  } catch {
    // Ignore invalid URL
  }
  return "";
}

export function hasCloudServerConfigured(): boolean {
  if (!isNativeApp()) return true;
  return Boolean(getApiBaseUrl());
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const baseUrl = getApiBaseUrl();
  if (baseUrl) {
    return `${baseUrl}${normalizedPath}`;
  }
  return normalizedPath;
}

export async function apiFetchJson<T = unknown>(
  path: string,
  init?: RequestInit
): Promise<T> {
  if (isNativeApp() && !getApiBaseUrl()) {
    throw new Error(
      "سرویس آنلاین ابری روی این نسخه فعال نشده است. همین حالا می‌توانید از ۲ صدای آفلاین داخل برنامه (امیر و ژیرو) بدون نیاز به اینترنت استفاده کنید."
    );
  }

  const url = resolveApiUrl(path);
  let res: Response;

  try {
    res = await fetch(url, init);
  } catch {
    throw new Error(
      "ارتباط با سرویس آنلاین برقرار نشد. اتصال اینترنت را بررسی کنید یا از حالت آفلاین (امیر و ژیرو) استفاده نمایید."
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(
      "پاسخ معتبری از سرویس آنلاین دریافت نشد. می‌توانید از حالت آفلاین برنامه استفاده کنید."
    );
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error("خواندن پاسخ سرور ناموفق بود. لطفاً دوباره تلاش کنید.");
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
