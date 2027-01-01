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
  linkedVoiceId: string;
  recommendedForFa: string;
  bundledInApk: boolean;
  previewTextFa: string;
}

export interface InstalledOfflinePack {
  id: string;
  nameFa: string;
  totalBytes: number;
  bundled: boolean;
  ready: boolean;
}

export const BUNDLED_OFFLINE_VOICES: OfflineVoicePack[] = [
  {
    id: "fa_ir_amir_medium",
    modelName: "fa_IR-amir-medium",
    nameFa: "امیر (آفلاین)",
    gender: "male",
    genderLabelFa: "صدای مرد",
    styleFa: "رسا و متعادل",
    descriptionFa:
      "صدای اصلی و باکیفیت آفلاین فارسی که همراه خود برنامه نصب می‌شود؛ مناسب برای خواندن مقالات، اخبار و متن‌های آموزشی بدون نیاز به اینترنت و بدون مصرف توکن.",
    sampleRateHz: 22050,
    approxSizeMb: 63,
    modelFileName: "model.onnx",
    configFileName: "tokens.txt",
    linkedVoiceId: "farhad",
    recommendedForFa: "آموزشی، مطالعه و متون عمومی",
    bundledInApk: true,
    previewTextFa:
      "سلام، من امیر هستم. این صدا به‌صورت کاملاً آفلاین داخل برنامه قرار دارد و بدون اینترنت کار می‌کند.",
  },
  {
    id: "fa_ir_gyro_medium",
    modelName: "fa_IR-gyro-medium",
    nameFa: "ژیرو (آفلاین)",
    gender: "male",
    genderLabelFa: "صدای مرد",
    styleFa: "جوان و شفاف",
    descriptionFa:
      "صدای دوم آفلاین فارسی با بیان شفاف و روان که داخل خود فایل نصبی برنامه قرار دارد؛ مناسب برای پادکست ساده، کتاب و یادداشت‌های روزانه.",
    sampleRateHz: 22050,
    approxSizeMb: 63,
    modelFileName: "model.onnx",
    configFileName: "tokens.txt",
    linkedVoiceId: "arash",
    recommendedForFa: "پادکست ساده، کتاب و یادداشت",
    bundledInApk: true,
    previewTextFa:
      "درود، من ژیرو هستم. می‌توانم متن‌های فارسی شما را در هر زمان و حتی بدون اتصال به اینترنت بخوانم.",
  },
];

// Keep alias so existing imports continue working cleanly
export const OFFLINE_VOICE_PACKS = BUNDLED_OFFLINE_VOICES;

export function getOfflineVoiceById(id: string): OfflineVoicePack {
  return (
    BUNDLED_OFFLINE_VOICES.find((v) => v.id === id) ?? BUNDLED_OFFLINE_VOICES[0]
  );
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
