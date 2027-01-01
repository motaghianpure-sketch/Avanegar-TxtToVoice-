import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import {
  buildPackDownloadUrls,
  type InstalledOfflinePack,
  type OfflineVoicePack,
} from "../data/offlineVoices.ts";

export interface OfflineDownloadProgress {
  packId: string;
  loadedBytes: number;
  totalBytes: number;
  percent: number; // 0..100
  stage: "model" | "config";
}

interface NativeOfflineVoicesPlugin {
  listInstalledPacks(): Promise<{
    packs: Array<{
      id: string;
      nameFa: string;
      modelFileName: string;
      configFileName: string;
      totalBytes: number;
      installedAt: number;
    }>;
  }>;
  downloadPack(options: {
    packId: string;
    nameFa: string;
    modelUrl: string;
    configUrl: string;
    modelFileName: string;
    configFileName: string;
  }): Promise<{
    id: string;
    totalBytes: number;
    installedAt: number;
  }>;
  deletePack(options: { packId: string }): Promise<{ deleted: boolean }>;
  speakWithDeviceTts(options: {
    text: string;
    rate?: number;
  }): Promise<{ spoken: boolean; usedFallbackLocale: boolean }>;
  stopDeviceTts(): Promise<{ stopped: boolean }>;
  addListener(
    eventName: "downloadProgress",
    listenerFunc: (event: OfflineDownloadProgress) => void
  ): Promise<PluginListenerHandle>;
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

// IndexedDB storage for web/PWA offline voice packs
const DB_NAME = "avanegar_offline_voices_db";
const STORE_NAME = "packs";
const DB_VERSION = 1;

interface StoredIdbPack extends InstalledOfflinePack {
  modelBuffer: ArrayBuffer;
  configText: string;
}

function openPacksDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listInstalledOfflinePacks(): Promise<
  InstalledOfflinePack[]
> {
  if (isNativeOfflineVoicesAvailable()) {
    const res = await NativeOfflineVoices.listInstalledPacks();
    return (res.packs ?? []).map((p) => ({
      ...p,
      storage: "android-fs",
    }));
  }

  if (typeof indexedDB === "undefined") return [];
  const db = await openPacksDb();
  try {
    return await new Promise<InstalledOfflinePack[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as StoredIdbPack[]).map((item) => ({
          id: item.id,
          nameFa: item.nameFa,
          modelFileName: item.modelFileName,
          configFileName: item.configFileName,
          totalBytes: item.totalBytes,
          installedAt: item.installedAt,
          storage: "indexeddb" as const,
        }));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function fetchBufferWithProgress(
  url: string,
  packId: string,
  stage: "model" | "config",
  onProgress?: (p: OfflineDownloadProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(
      `دریافت فایل بسته صدا ناموفق بود (کد ${res.status}). آدرس سرور دانلود را بررسی کنید.`
    );
  }

  const contentLength = Number(res.headers.get("content-length")) || 0;
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onProgress?.({
      packId,
      loadedBytes: buf.byteLength,
      totalBytes: buf.byteLength,
      percent: 100,
      stage,
    });
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      if (onProgress) {
        const percent =
          contentLength > 0
            ? Math.min(99, Math.round((loaded / contentLength) * 100))
            : 0;
        onProgress({
          packId,
          loadedBytes: loaded,
          totalBytes: contentLength,
          percent,
          stage,
        });
      }
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  onProgress?.({
    packId,
    loadedBytes: loaded,
    totalBytes: contentLength || loaded,
    percent: 100,
    stage,
  });

  return combined.buffer;
}

export async function downloadOfflineVoicePack(params: {
  pack: OfflineVoicePack;
  baseUrl: string;
  onProgress?: (p: OfflineDownloadProgress) => void;
  signal?: AbortSignal;
}): Promise<InstalledOfflinePack> {
  const urls = buildPackDownloadUrls(params.pack, params.baseUrl);
  if (!urls) {
    throw new Error(
      "آدرس HTTPS مخزن بسته‌های آفلاین تنظیم نشده است. ابتدا نشانی مخزن را در بخش تنظیمات همین صفحه وارد کنید."
    );
  }

  if (isNativeOfflineVoicesAvailable()) {
    let listener: PluginListenerHandle | null = null;
    try {
      if (params.onProgress) {
        listener = await NativeOfflineVoices.addListener(
          "downloadProgress",
          (ev) => {
            if (ev.packId === params.pack.id) {
              params.onProgress?.(ev);
            }
          }
        );
      }

      const res = await NativeOfflineVoices.downloadPack({
        packId: params.pack.id,
        nameFa: params.pack.nameFa,
        modelUrl: urls.modelUrl,
        configUrl: urls.configUrl,
        modelFileName: params.pack.modelFileName,
        configFileName: params.pack.configFileName,
      });

      return {
        id: res.id,
        nameFa: params.pack.nameFa,
        modelFileName: params.pack.modelFileName,
        configFileName: params.pack.configFileName,
        totalBytes: res.totalBytes,
        installedAt: res.installedAt,
        storage: "android-fs",
      };
    } finally {
      await listener?.remove();
    }
  }

  // Web / PWA: stream real .onnx and .onnx.json into IndexedDB
  const modelBuffer = await fetchBufferWithProgress(
    urls.modelUrl,
    params.pack.id,
    "model",
    params.onProgress,
    params.signal
  );

  const configBuffer = await fetchBufferWithProgress(
    urls.configUrl,
    params.pack.id,
    "config",
    params.onProgress,
    params.signal
  );

  const configText = new TextDecoder("utf-8").decode(configBuffer);
  // Sanity-check that the downloaded config is valid JSON before committing
  try {
    JSON.parse(configText);
  } catch {
    throw new Error("فایل پیکربندی بسته صدا (JSON) معتبر نیست.");
  }

  const record: StoredIdbPack = {
    id: params.pack.id,
    nameFa: params.pack.nameFa,
    modelFileName: params.pack.modelFileName,
    configFileName: params.pack.configFileName,
    totalBytes: modelBuffer.byteLength + configBuffer.byteLength,
    installedAt: Date.now(),
    storage: "indexeddb",
    modelBuffer,
    configText,
  };

  const db = await openPacksDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }

  return {
    id: record.id,
    nameFa: record.nameFa,
    modelFileName: record.modelFileName,
    configFileName: record.configFileName,
    totalBytes: record.totalBytes,
    installedAt: record.installedAt,
    storage: "indexeddb",
  };
}

export async function deleteOfflineVoicePack(packId: string): Promise<void> {
  if (isNativeOfflineVoicesAvailable()) {
    await NativeOfflineVoices.deletePack({ packId });
    return;
  }

  if (typeof indexedDB === "undefined") return;
  const db = await openPacksDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(packId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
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
      "موتور گفتار آفلاین در این مرورگر پشتیبانی نمی‌شود. از نسخه اندروید استفاده کنید."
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
    utterance.onend = () =>
      resolve({ usedFallbackLocale: !persianVoice });
    utterance.onerror = (ev) => {
      if (ev.error === "canceled" || ev.error === "interrupted") {
        resolve({ usedFallbackLocale: !persianVoice });
        return;
      }
      reject(
        new Error(
          "پخش با موتور آفلاین دستگاه انجام نشد. ممکن است بسته زبان فارسی روی دستگاه نصب نباشد."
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
