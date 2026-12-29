export interface NarrationRecord {
  id: string;
  createdAt: number;
  mode: "single" | "dialogue";
  textPreview: string;
  fullText: string;
  turns?: Array<{ speaker: "A" | "B"; text: string }>;
  voiceId: string;
  voiceBId?: string;
  voiceLabelFa: string;
  toneId: string;
  toneLabelFa: string;
  paceLabelFa: string;
  durationSec: number;
  mimeType: string;
  audioBase64: string;
  peaks: number[];
}

export function base64ToBlob(base64: string, mimeType = "audio/wav"): Blob {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function analyzeAudioWaveform(
  base64: string,
  barCount = 72
): Promise<{ durationSec: number; peaks: number[] }> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const arrayBuffer = base64ToArrayBuffer(base64);
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const channelData = audioBuffer.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
      const rawPeaks: number[] = [];

      for (let i = 0; i < barCount; i++) {
        const start = i * blockSize;
        const end = Math.min(channelData.length, start + blockSize);
        let maxVal = 0;
        for (let j = start; j < end; j++) {
          const abs = Math.abs(channelData[j]);
          if (abs > maxVal) maxVal = abs;
        }
        rawPeaks.push(maxVal);
      }

      const maxPeak = Math.max(...rawPeaks, 0.01);
      const normalized = rawPeaks.map((v) =>
        Math.max(0.12, Math.min(1, v / maxPeak))
      );

      return {
        durationSec: audioBuffer.duration,
        peaks: normalized,
      };
    } finally {
      await ctx.close();
    }
  } catch {
    // Graceful fallback if AudioContext cannot decode in restricted environment
    const fallbackPeaks = Array.from({ length: barCount }, (_, i) => {
      const wave = Math.sin(i * 0.45) * 0.35 + Math.cos(i * 0.18) * 0.25 + 0.45;
      return Math.max(0.15, Math.min(0.95, wave));
    });
    return {
      durationSec: 0,
      peaks: fallbackPeaks,
    };
  }
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function estimateReadingSeconds(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (words === 0) return 0;
  // Natural Persian narration is ~125 words/minute (~2.1 words/second)
  return Math.max(1, Math.round(words / 2.1));
}

export function downloadAudioWav(
  base64: string,
  mimeType: string,
  filenameBase: string
) {
  const blob = base64ToBlob(base64, mimeType);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  const safeName = filenameBase.replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, "-");
  anchor.download = `${safeName || "narration"}.wav`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// IndexedDB persistence for local narration archive (supports large WAV blobs reliably)
const DB_NAME = "avanegar_studio_db";
const DB_VERSION = 1;
const STORE_NAME = "narrations";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadArchiveRecords(): Promise<NarrationRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as NarrationRecord[]) || [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveArchiveRecord(record: NarrationRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function deleteArchiveRecord(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors
  }
}

export function formatPersianDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
}
