import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  BUNDLED_OFFLINE_VOICES,
  type InstalledOfflinePack,
} from "../data/offlineVoices.ts";

export interface OfflineSynthesisResult {
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  engine: "sherpa-onnx" | "device-tts";
}

interface NativeOfflineVoicesPlugin {
  listBundledPacks(): Promise<{
    packs: Array<{
      id: string;
      nameFa: string;
      totalBytes: number;
      bundled: boolean;
      ready: boolean;
    }>;
  }>;
  synthesizeOffline(options: {
    packId: string;
    text: string;
    speed?: number;
  }): Promise<{
    audioBase64: string;
    mimeType: string;
    durationSec: number;
  }>;
  speakWithDeviceTts(options: {
    text: string;
    rate?: number;
  }): Promise<{ spoken: boolean; usedFallbackLocale: boolean }>;
  stopDeviceTts(): Promise<{ stopped: boolean }>;
}

const NativeOfflineVoices =
  registerPlugin<NativeOfflineVoicesPlugin>("OfflineVoices");

export function isNativeOfflineVoicesAvailable(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === "android" &&
    Capacitor.isPluginAvailable("OfflineVoices")
  );
}

export async function listInstalledOfflinePacks(): Promise<
  InstalledOfflinePack[]
> {
  if (isNativeOfflineVoicesAvailable()) {
    try {
      const res = await NativeOfflineVoices.listBundledPacks();
      if (Array.isArray(res?.packs)) {
        return res.packs;
      }
    } catch {
      // Fall through to catalog metadata
    }
  }

  return BUNDLED_OFFLINE_VOICES.map((pack) => ({
    id: pack.id,
    nameFa: pack.nameFa,
    totalBytes: pack.approxSizeMb * 1024 * 1024,
    bundled: pack.bundledInApk,
    ready: false,
  }));
}

/**
 * Generate real Persian WAV audio completely offline using the bundled
 * Sherpa-ONNX Piper model inside the Android APK.
 */
export async function synthesizeWithBundledVoice(params: {
  packId: string;
  text: string;
  speed?: number;
}): Promise<OfflineSynthesisResult> {
  const clean = params.text.trim();
  if (!clean) {
    throw new Error("لطفاً ابتدا متن فارسی را وارد کنید.");
  }

  if (!isNativeOfflineVoicesAvailable()) {
    throw new Error(
      "تولید فایل صوتی آفلاین با مدل‌های داخلی (امیر و ژیرو) داخل نسخه اندروید (APK) اجرا می‌شود. در مرورگر می‌توانید با دکمه پخش آفلاین متن را بشنوید."
    );
  }

  const res = await NativeOfflineVoices.synthesizeOffline({
    packId: params.packId,
    text: clean,
    speed: params.speed ?? 1.0,
  });

  if (!res?.audioBase64) {
    throw new Error("تولید فایل صوتی آفلاین ناموفق بود.");
  }

  return {
    audioBase64: res.audioBase64,
    mimeType: res.mimeType || "audio/wav",
    durationSec: Number(res.durationSec) || 0,
    engine: "sherpa-onnx",
  };
}

export async function speakOfflineWithDeviceTts(
  text: string,
  rate = 1.0
): Promise<{ usedFallbackLocale: boolean }> {
  const clean = text.trim();
  if (!clean) {
    throw new Error("متنی برای خواندن آفلاین وارد نشده است.");
  }

  if (isNativeOfflineVoicesAvailable()) {
    const res = await NativeOfflineVoices.speakWithDeviceTts({
      text: clean,
      rate,
    });
    return { usedFallbackLocale: Boolean(res.usedFallbackLocale) };
  }

  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    throw new Error(
      "موتور گفتار آفلاین در این مرورگر پشتیبانی نمی‌شود."
    );
  }

  return new Promise<{ usedFallbackLocale: boolean }>((resolve, reject) => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    const persianVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith("fa")
    );
    if (persianVoice) {
      utterance.voice = persianVoice;
      utterance.lang = persianVoice.lang;
    } else {
      utterance.lang = "fa-IR";
    }
    utterance.rate = Math.max(0.6, Math.min(1.6, rate));
    utterance.onend = () => resolve({ usedFallbackLocale: !persianVoice });
    utterance.onerror = (ev) => {
      if (ev.error === "canceled" || ev.error === "interrupted") {
        resolve({ usedFallbackLocale: !persianVoice });
        return;
      }
      reject(
        new Error(
          "پخش با موتور آفلاین دستگاه انجام نشد. ممکن است زبان فارسی در تنظیمات گفتار دستگاه فعال نباشد."
        )
      );
    };
    window.speechSynthesis.speak(utterance);
  });
}

export async function stopOfflineDeviceTts(): Promise<void> {
  if (isNativeOfflineVoicesAvailable()) {
    await NativeOfflineVoices.stopDeviceTts();
    return;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
