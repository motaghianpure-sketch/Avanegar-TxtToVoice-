export interface OfflineVoicePack {
  id: string;
  modelName: string;
  nameFa: string;
  gender: "female" | "male";
  genderLabelFa: string;
  styleFa: string;
  descriptionFa: string;
  sampleRateHz: number;
  approxSizeMb: number;
  modelFileName: string;
  configFileName: string;
  relativePath: string; // path relative to VITE_OFFLINE_VOICES_BASE_URL
  linkedVoiceId: string;
  recommendedForFa: string;
}

export interface InstalledOfflinePack {
  id: string;
  nameFa: string;
  modelFileName: string;
  configFileName: string;
  totalBytes: number;
  installedAt: number;
  storage: "android-fs" | "indexeddb";
}

export const OFFLINE_VOICE_PACKS: OfflineVoicePack[] = [
  {
    id: "fa_ir_amir_medium",
    modelName: "fa_IR-amir-medium",
    nameFa: "امیر (مدل آفلاین پایه)",
    gender: "male",
    genderLabelFa: "صدای مرد",
    styleFa: "رسا و متعادل",
    descriptionFa:
      "مدل استاندارد فارسی معیار از خانواده Piper؛ مناسب برای خواندن سریع مقالات، خبرها و متون آموزشی بدون نیاز به اینترنت و بدون مصرف توکن.",
    sampleRateHz: 22050,
    approxSizeMb: 63,
    modelFileName: "fa_IR-amir-medium.onnx",
    configFileName: "fa_IR-amir-medium.onnx.json",
    relativePath: "fa/fa_IR/amir/medium",
    linkedVoiceId: "farhad",
    recommendedForFa: "آموزشی، مطالعه و متون عمومی",
  },
  {
    id: "fa_ir_gyro_medium",
    modelName: "fa_IR-gyro-medium",
    nameFa: "ژیرو (مدل آفلاین شفاف)",
    gender: "male",
    genderLabelFa: "صدای مرد",
    styleFa: "جوان و واضح",
    descriptionFa:
      "مدل سبک و روان با بیان شفاف کلمات فارسی؛ گزینه مناسب برای مرور یادداشت‌ها، پیام‌های روزانه و استفاده آفلاین در موبایل.",
    sampleRateHz: 22050,
    approxSizeMb: 63,
    modelFileName: "fa_IR-gyro-medium.onnx",
    configFileName: "fa_IR-gyro-medium.onnx.json",
    relativePath: "fa/fa_IR/gyro/medium",
    linkedVoiceId: "arash",
    recommendedForFa: "پادکست ساده و یادداشت‌های صوتی",
  },
  {
    id: "fa_ir_ganji_medium",
    modelName: "fa_IR-ganji-medium",
    nameFa: "گنجی (مدل آفلاین گرم)",
    gender: "male",
    genderLabelFa: "صدای مرد",
    styleFa: "گرم و پیوسته",
    descriptionFa:
      "نسخه بهینه‌سازی‌شده روی پایه فارسی امیر با لحن گرم‌تر برای گوش دادن طولانی به کتاب‌ها و متن‌های پیوسته به‌صورت آفلاین.",
    sampleRateHz: 22050,
    approxSizeMb: 63,
    modelFileName: "fa_IR-ganji-medium.onnx",
    configFileName: "fa_IR-ganji-medium.onnx.json",
    relativePath: "fa/fa_IR/ganji/medium",
    linkedVoiceId: "kian",
    recommendedForFa: "کتاب، مقاله و مطالعه طولانی",
  },
  {
    id: "fa_ir_ganji_adabi_medium",
    modelName: "fa_IR-ganji_adabi-medium",
    nameFa: "گنجی ادبی (مدل آفلاین رسمی)",
    gender: "male",
    genderLabelFa: "صدای مرد",
    styleFa: "ادبی و شمرده",
    descriptionFa:
      "تنظیم‌شده برای متن‌های ادبی، رسمی و کتاب‌های فارسی با ریتم شمرده‌تر و خوانایی بالا در حالت بدون اینترنت.",
    sampleRateHz: 22050,
    approxSizeMb: 63,
    modelFileName: "fa_IR-ganji_adabi-medium.onnx",
    configFileName: "fa_IR-ganji_adabi-medium.onnx.json",
    relativePath: "fa/fa_IR/ganji_adabi/medium",
    linkedVoiceId: "sohrab",
    recommendedForFa: "متون ادبی، کتاب و گزارش رسمی",
  },
];

export const DEFAULT_OFFLINE_VOICES_BASE_URL = (
  import.meta.env.VITE_OFFLINE_VOICES_BASE_URL ?? ""
)
  .trim()
  .replace(/\/+$/, "");

const CUSTOM_BASE_URL_KEY = "avanegar_offline_voices_base_url";

export function isValidHttpsBaseUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function loadOfflineVoicesBaseUrl(): string {
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(CUSTOM_BASE_URL_KEY)?.trim();
      if (saved && isValidHttpsBaseUrl(saved)) {
        return saved.replace(/\/+$/, "");
      }
    } catch {
      // Ignore storage errors
    }
  }
  return DEFAULT_OFFLINE_VOICES_BASE_URL;
}

export function saveOfflineVoicesBaseUrl(rawUrl: string): void {
  if (typeof window === "undefined") return;
  try {
    const cleaned = rawUrl.trim().replace(/\/+$/, "");
    if (!cleaned) {
      window.localStorage.removeItem(CUSTOM_BASE_URL_KEY);
    } else if (isValidHttpsBaseUrl(cleaned)) {
      window.localStorage.setItem(CUSTOM_BASE_URL_KEY, cleaned);
    }
  } catch {
    // Ignore storage errors
  }
}

export function buildPackDownloadUrls(
  pack: OfflineVoicePack,
  baseUrl: string
): { modelUrl: string; configUrl: string } | null {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  if (!isValidHttpsBaseUrl(cleanBase)) return null;
  return {
    modelUrl: `${cleanBase}/${pack.relativePath}/${pack.modelFileName}`,
    configUrl: `${cleanBase}/${pack.relativePath}/${pack.configFileName}`,
  };
}

export function formatBytesFa(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "۰ بایت";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toLocaleString("fa-IR", { maximumFractionDigits: 1 })} مگابایت`;
  }
  const kb = bytes / 1024;
  return `${Math.round(kb).toLocaleString("fa-IR")} کیلوبایت`;
}
