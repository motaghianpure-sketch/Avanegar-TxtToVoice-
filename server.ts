import "dotenv/config";
import crypto from "crypto";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import {
  buildSpeechStyleDirective,
  getToneById,
  getVoiceById,
  type EngineQuality,
  type ExpressivenessLevel,
  type GeminiVoiceName,
  type SpeakingPace,
  type VoiceProfile,
} from "./src/data/catalog.ts";
import { getPackageById } from "./src/data/billing.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Shared Gemini client for multimodal voice analysis
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated module-scope audioAi client using v1beta as required by Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const MAX_TEXT_LENGTH = 4000;
const MAX_CUSTOM_DIRECTION = 300;
const MAX_DIALOGUE_TURNS = 16;
const MAX_VOICE_SAMPLE_BASE64 = 12 * 1024 * 1024; // ~9MB raw audio

const ALLOWED_GEMINI_VOICES: GeminiVoiceName[] = [
  "Kore",
  "Zephyr",
  "Puck",
  "Charon",
  "Fenrir",
];

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/wav",
  "audio/x-wav",
  "audio/mp3",
  "audio/mpeg",
  "audio/ogg",
  "audio/opus",
  "audio/mp4",
  "audio/m4a",
  "audio/aac",
  "audio/flac",
  "audio/3gpp",
  "audio/amr",
]);

function normalizeAudioMime(mime: unknown): string {
  if (typeof mime !== "string") return "audio/webm";
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base === "audio/x-m4a" || base === "audio/m4a") return "audio/mp4";
  if (base === "audio/x-wav" || base === "audio/wave") return "audio/wav";
  if (base === "audio/x-mp3" || base === "audio/mp3") return "audio/mpeg";
  if (ALLOWED_AUDIO_MIMES.has(base)) return base;
  return "audio/webm";
}

function sanitizeCustomVoice(raw: unknown): VoiceProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const personaPrompt =
    typeof record.personaPrompt === "string"
      ? record.personaPrompt.trim().slice(0, 600)
      : "";
  if (!personaPrompt) return null;

  const geminiVoice = ALLOWED_GEMINI_VOICES.includes(
    record.geminiVoice as GeminiVoiceName
  )
    ? (record.geminiVoice as GeminiVoiceName)
    : record.gender === "male"
    ? "Charon"
    : "Kore";

  const gender = record.gender === "male" ? "male" : "female";
  const nameFa =
    typeof record.nameFa === "string" && record.nameFa.trim()
      ? record.nameFa.trim().slice(0, 40)
      : "صدای سفارشی";

  return {
    id:
      typeof record.id === "string" && record.id.trim()
        ? record.id.trim().slice(0, 64)
        : "custom-voice",
    nameFa,
    gender,
    genderLabelFa: gender === "male" ? "صدای مرد" : "صدای زن",
    geminiVoice,
    prefersStudioEngine: true,
    timbreFa:
      typeof record.timbreFa === "string" && record.timbreFa.trim()
        ? record.timbreFa.trim().slice(0, 50)
        : "طراحی‌شده از نمونه صوتی",
    bestForFa: "نریشن اختصاصی",
    descriptionFa: "",
    personaPrompt,
    previewTextFa:
      typeof record.previewTextFa === "string" && record.previewTextFa.trim()
        ? record.previewTextFa.trim().slice(0, 260)
        : `سلام، من با الگوی صوتی «${nameFa}» آماده خواندن متن‌های فارسی شما هستم.`,
    isCustom: true,
  };
}

// Bounded in-memory cache for voice preview clips (voiceId:toneId -> base64 WAV)
const previewCache = new Map<string, { audioBase64: string; mimeType: string }>();
const MAX_PREVIEW_CACHE = 64;

function setPreviewCache(
  key: string,
  value: { audioBase64: string; mimeType: string }
) {
  if (previewCache.size >= MAX_PREVIEW_CACHE) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey) {
      previewCache.delete(oldestKey);
    }
  }
  previewCache.set(key, value);
}

function isTransientError(err: unknown): boolean {
  const status = getErrorStatus(err);
  return status === 500 || status === 502 || status === 503 || status === 504;
}

function getErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === "number") return record.status;
  if (typeof record.code === "number") return record.code;
  if (
    record.error &&
    typeof record.error === "object" &&
    typeof (record.error as Record<string, unknown>).code === "number"
  ) {
    return (record.error as Record<string, unknown>).code as number;
  }
  return undefined;
}

function mapGeminiError(err: unknown): { status: number; messageFa: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const status = getErrorStatus(err);

  if (
    status === 403 ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("API_KEY_INVALID") ||
    !process.env.GEMINI_API_KEY
  ) {
    return {
      status: 403,
      messageFa:
        "کلید دسترسی سرویس صوتی تنظیم نشده یا معتبر نیست. لطفاً کلید API را در بخش Settings > Secrets بررسی کنید.",
    };
  }

  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      messageFa:
        "سقف درخواست‌های سرویس صوتی در این لحظه پر شده است. چند لحظه صبر کنید و دوباره تلاش کنید.",
    };
  }

  if (status === 400 || rawMessage.includes("INVALID_ARGUMENT")) {
    return {
      status: 400,
      messageFa:
        "متن یا تنظیمات ارسال‌شده توسط سرویس صوتی پذیرفته نشد. لطفاً متن را بررسی کرده و دوباره امتحان کنید.",
    };
  }

  if (
    rawMessage.includes("TimeoutError") ||
    rawMessage.includes("AbortError") ||
    rawMessage.includes("aborted due to timeout")
  ) {
    return {
      status: 504,
      messageFa:
        "پاسخ سرویس تحلیل صدا بیش از حد طول کشید. لطفاً یک فایل کوتاه‌تر (۵ تا ۱۵ ثانیه) امتحان کنید.",
    };
  }

  return {
    status: 500,
    messageFa:
      "در تولید فایل صوتی خطایی رخ داد. لطفاً چند لحظه بعد دوباره تلاش کنید.",
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries || !isTransientError(err)) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
    }
  }
  throw lastError;
}

function normalizePace(value: unknown): SpeakingPace {
  if (value === "slow" || value === "normal" || value === "fast") return value;
  return "normal";
}

function normalizeIntensity(value: unknown): ExpressivenessLevel {
  if (value === "subtle" || value === "balanced" || value === "expressive") {
    return value;
  }
  return "balanced";
}

function normalizeEngine(value: unknown): EngineQuality {
  return value === "studio" ? "studio" : "standard";
}

async function generateSingleSpeakerAudio(params: {
  text: string;
  voiceId: string;
  customVoice?: VoiceProfile | null;
  toneId: string;
  pace: SpeakingPace;
  intensity: ExpressivenessLevel;
  customDirection?: string;
  engine: EngineQuality;
}): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const voice = params.customVoice ?? getVoiceById(params.voiceId);
  const tone = getToneById(params.toneId);

  const hasVocalCue = /<(breath|laugh|gasp|sigh)>|\|[^|]+\|/.test(params.text);
  const model =
    params.customVoice ||
    params.engine === "studio" ||
    voice.prefersStudioEngine ||
    hasVocalCue
      ? "gemini-3.8-flash-tts"
      : "gemini-3.8-flash-lite-tts";

  const style = buildSpeechStyleDirective({
    voice,
    tone,
    pace: params.pace,
    intensity: params.intensity,
    customDirection: params.customDirection,
  });

  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model,
      input: [
        {
          type: "text",
          text: params.text,
          annotations: [
            {
              type: "speech_metadata",
              style,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            voice: voice.geminiVoice,
          },
        ],
      },
      store: false,
    })
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error("Empty audio output received from Gemini TTS.");
  }

  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || "audio/wav",
    model,
  };
}

async function generateDialogueAudio(params: {
  turns: Array<{ speaker: "A" | "B"; text: string }>;
  voiceAId: string;
  voiceBId: string;
  customVoiceA?: VoiceProfile | null;
  customVoiceB?: VoiceProfile | null;
  toneId: string;
  pace: SpeakingPace;
  intensity: ExpressivenessLevel;
  customDirection?: string;
}): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const voiceA = params.customVoiceA ?? getVoiceById(params.voiceAId);
  const voiceB = params.customVoiceB ?? getVoiceById(params.voiceBId);
  const tone = getToneById(params.toneId);

  const styleA = buildSpeechStyleDirective({
    voice: voiceA,
    tone,
    pace: params.pace,
    intensity: params.intensity,
    customDirection: params.customDirection,
  });

  const styleB = buildSpeechStyleDirective({
    voice: voiceB,
    tone,
    pace: params.pace,
    intensity: params.intensity,
    customDirection: params.customDirection,
  });

  const inputBlocks = params.turns.map((turn) => {
    const speakerKey = turn.speaker === "A" ? "SpeakerA" : "SpeakerB";
    return {
      type: "text" as const,
      text: `${speakerKey}: ${turn.text}`,
      annotations: [
        {
          type: "speech_metadata" as const,
          speaker: speakerKey,
          style: turn.speaker === "A" ? styleA : styleB,
        },
      ],
    };
  });

  const model = "gemini-3.8-flash-tts";

  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model,
      input: inputBlocks,
      response_format: { type: "audio" },
      generation_config: {
        speech_config: {
          speakers: [
            { speaker: "SpeakerA", voice: voiceA.geminiVoice },
            { speaker: "SpeakerB", voice: voiceB.geminiVoice },
          ],
        },
      } as never,
      store: false,
    })
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error("Empty dialogue audio output received from Gemini TTS.");
  }

  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || "audio/wav",
    model,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  // Allowlist CORS strictly for Capacitor Android WebView origins and optional ALLOWED_ORIGINS
  const extraAllowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const allowedOrigins = new Set<string>([
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
    ...extraAllowedOrigins,
  ]);
  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin.replace(/\/+$/, ""))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Analyze recorded/uploaded user voice sample to build a matching Voice Design persona
  app.post("/api/voice-profile", async (req, res) => {
    try {
      const body = req.body ?? {};
      const audioBase64 =
        typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
      const mimeType = normalizeAudioMime(body.mimeType);

      if (!audioBase64) {
        res.status(400).json({ error: "فایل صوتی نمونه ارسال نشده است." });
        return;
      }

      if (audioBase64.length > MAX_VOICE_SAMPLE_BASE64) {
        res.status(400).json({
          error: "حجم فایل صوتی نمونه نباید بیشتر از ۹ مگابایت باشد.",
        });
        return;
      }

      const interaction = await withRetry(() =>
        ai.interactions.create(
          {
            model: "gemini-3.5-flash-lite",
            system_instruction:
              "You are a professional voice director and acoustic profiler. Listen closely to the provided voice sample and describe its vocal identity so a text-to-speech engine can design a closely matching custom voice persona. Focus on voice characteristics: perceived gender, approximate age register, pitch depth, resonance/timbre (warm, crisp, husky, airy, baritone, bright, calm), speaking cadence/pace, breathiness, articulation clarity, emotional energy, and Persian/regional accent feel if audible. If the audio is silent or has no clear human speech, still return valid JSON noting that no clear speech was heard in summaryFa.",
            input: [
              {
                type: "audio",
                mime_type: mimeType,
                data: audioBase64,
              },
              {
                type: "text",
                text: "Analyze this speaker's voice characteristics and return a JSON voice design profile matching the schema. Pick the single closest base voice from: Kore (warm/balanced female), Zephyr (bright/energetic female), Puck (warm/conversational young male), Charon (deep/calm baritone male), Fenrir (bold/strong crisp male). Write timbreFa, bestForFa, and summaryFa in natural, concise Persian (Farsi). Write personaPrompt in vivid English suitable as a TTS voice design style prompt (include pitch, timbre, warmth, cadence, articulation, and subtle accent cues, without referencing specific people).",
              },
            ],
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  gender: {
                    type: "string",
                    enum: ["female", "male"],
                  },
                  geminiVoice: {
                    type: "string",
                    enum: ["Kore", "Zephyr", "Puck", "Charon", "Fenrir"],
                  },
                  timbreFa: {
                    type: "string",
                    description: "2-4 word Persian timbre label, e.g. گرم و آرام",
                  },
                  bestForFa: {
                    type: "string",
                    description: "Short Persian best use-case description",
                  },
                  recommendedPace: {
                    type: "string",
                    enum: ["slow", "normal", "fast"],
                  },
                  summaryFa: {
                    type: "string",
                    description:
                      "1-2 concise Persian sentences summarizing the speaker's vocal character",
                  },
                  personaPrompt: {
                    type: "string",
                    description:
                      "Detailed English Voice Design description of this speaker's voice characteristics",
                  },
                },
                required: [
                  "gender",
                  "geminiVoice",
                  "timbreFa",
                  "bestForFa",
                  "recommendedPace",
                  "summaryFa",
                  "personaPrompt",
                ],
              },
            },
            store: false,
          },
          { signal: AbortSignal.timeout(45_000) }
        )
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        throw new Error("Empty voice profile response from Gemini.");
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const gender = parsed.gender === "male" ? "male" : "female";
      const geminiVoice = ALLOWED_GEMINI_VOICES.includes(
        parsed.geminiVoice as GeminiVoiceName
      )
        ? (parsed.geminiVoice as GeminiVoiceName)
        : gender === "male"
        ? "Charon"
        : "Kore";

      res.json({
        gender,
        geminiVoice,
        timbreFa:
          typeof parsed.timbreFa === "string" && parsed.timbreFa.trim()
            ? parsed.timbreFa.trim()
            : "گرم و طبیعی",
        bestForFa:
          typeof parsed.bestForFa === "string" && parsed.bestForFa.trim()
            ? parsed.bestForFa.trim()
            : "نریشن اختصاصی و پادکست",
        recommendedPace: normalizePace(parsed.recommendedPace),
        summaryFa:
          typeof parsed.summaryFa === "string" && parsed.summaryFa.trim()
            ? parsed.summaryFa.trim()
            : "ویژگی‌های صوتی شما تحلیل و الگوی متناسب آن آماده شد.",
        personaPrompt:
          typeof parsed.personaPrompt === "string" && parsed.personaPrompt.trim()
            ? parsed.personaPrompt.trim()
            : `${gender} native Persian speaker with natural warm tone and balanced cadence`,
      });
    } catch (err) {
      console.error("[/api/voice-profile] Analysis error:", err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.messageFa });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const body = req.body ?? {};
      const mode = body.mode === "dialogue" ? "dialogue" : "single";
      const toneId = typeof body.toneId === "string" ? body.toneId : "documentary";
      const pace = normalizePace(body.pace);
      const intensity = normalizeIntensity(body.intensity);
      const customDirection =
        typeof body.customDirection === "string"
          ? body.customDirection.slice(0, MAX_CUSTOM_DIRECTION).trim()
          : "";

      if (mode === "single") {
        const rawText = typeof body.text === "string" ? body.text.trim() : "";
        if (!rawText) {
          res.status(400).json({ error: "لطفاً متنی برای تبدیل به گفتار وارد کنید." });
          return;
        }
        if (rawText.length > MAX_TEXT_LENGTH) {
          res.status(400).json({
            error: `طول متن نمی‌تواند بیش از ${MAX_TEXT_LENGTH} کاراکتر باشد. لطفاً از راهنمای تقسیم متن استفاده کنید.`,
          });
          return;
        }

        const voiceId = typeof body.voiceId === "string" ? body.voiceId : "sara";
        const engine = normalizeEngine(body.engine);
        const customVoice = sanitizeCustomVoice(body.customVoice);

        const result = await generateSingleSpeakerAudio({
          text: rawText,
          voiceId,
          customVoice,
          toneId,
          pace,
          intensity,
          customDirection,
          engine,
        });

        res.json(result);
        return;
      }

      // Dialogue mode validation
      const rawTurns = Array.isArray(body.turns) ? body.turns : [];
      const sanitizedTurns: Array<{ speaker: "A" | "B"; text: string }> = [];
      let totalChars = 0;

      for (const item of rawTurns.slice(0, MAX_DIALOGUE_TURNS)) {
        if (!item || typeof item !== "object") continue;
        const speaker = item.speaker === "B" ? "B" : "A";
        const text = typeof item.text === "string" ? item.text.trim() : "";
        if (!text) continue;
        totalChars += text.length;
        sanitizedTurns.push({ speaker, text });
      }

      if (sanitizedTurns.length === 0) {
        res.status(400).json({
          error: "لطفاً حداقل یک دیالوگ برای ساخت گفت‌وگو وارد کنید.",
        });
        return;
      }

      if (totalChars > MAX_TEXT_LENGTH) {
        res.status(400).json({
          error: `مجموع طول دیالوگ‌ها نمی‌تواند بیش از ${MAX_TEXT_LENGTH} کاراکتر باشد. لطفاً از راهنمای تقسیم متن استفاده کنید.`,
        });
        return;
      }

      const voiceAId = typeof body.voiceAId === "string" ? body.voiceAId : "arash";
      const voiceBId = typeof body.voiceBId === "string" ? body.voiceBId : "negar";
      const customVoiceA = sanitizeCustomVoice(body.customVoiceA);
      const customVoiceB = sanitizeCustomVoice(body.customVoiceB);

      const result = await generateDialogueAudio({
        turns: sanitizedTurns,
        voiceAId,
        voiceBId,
        customVoiceA,
        customVoiceB,
        toneId,
        pace,
        intensity,
        customDirection,
      });

      res.json(result);
    } catch (err) {
      console.error("[/api/tts] Generation error:", err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.messageFa });
    }
  });

  app.post("/api/tts/preview", async (req, res) => {
    try {
      const body = req.body ?? {};
      const voiceId = typeof body.voiceId === "string" ? body.voiceId : "sara";
      const toneId = typeof body.toneId === "string" ? body.toneId : "documentary";
      const customVoice = sanitizeCustomVoice(body.customVoice);
      const voice = customVoice ?? getVoiceById(voiceId);
      const tone = getToneById(toneId);
      const cacheKey = customVoice ? null : `${voice.id}:${tone.id}`;

      if (cacheKey) {
        const cached = previewCache.get(cacheKey);
        if (cached) {
          res.json({ ...cached, cached: true });
          return;
        }
      }

      const result = await generateSingleSpeakerAudio({
        text: voice.previewTextFa,
        voiceId: voice.id,
        customVoice,
        toneId: tone.id,
        pace: voice.recommendedPace ?? "normal",
        intensity: "balanced",
        engine: customVoice || voice.prefersStudioEngine ? "studio" : "standard",
      });

      if (cacheKey) {
        setPreviewCache(cacheKey, {
          audioBase64: result.audioBase64,
          mimeType: result.mimeType,
        });
      }

      res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        cached: false,
      });
    } catch (err) {
      console.error("[/api/tts/preview] Preview error:", err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.messageFa });
    }
  });

  // Cafe Bazaar In-App Billing (Pardakht Developer API v2)
  const BAZAAR_API_ORIGIN = "https://pardakht.cafebazaar.ir";
  const PURCHASE_TOKEN_PATTERN = /^[A-Za-z0-9._-]{8,256}$/;
  const redeemedPurchaseHashes = new Set<string>();
  const MAX_REDEEMED_CACHE = 5000;

  let bazaarAccessTokenCache: { token: string; expiresAt: number } | null = null;

  function getBazaarConfig() {
    const packageName = (process.env.BAZAAR_PACKAGE_NAME ?? "").trim();
    const clientId = (process.env.BAZAAR_CLIENT_ID ?? "").trim();
    const clientSecret = (process.env.BAZAAR_CLIENT_SECRET ?? "").trim();
    const refreshToken = (process.env.BAZAAR_REFRESH_TOKEN ?? "").trim();
    const configured = Boolean(
      packageName && clientId && clientSecret && refreshToken
    );
    return { configured, packageName, clientId, clientSecret, refreshToken };
  }

  async function fetchBazaarAccessToken(config: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  }): Promise<string> {
    if (
      bazaarAccessTokenCache &&
      Date.now() < bazaarAccessTokenCache.expiresAt - 60_000
    ) {
      return bazaarAccessTokenCache.token;
    }

    const params = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
    });

    const tokenRes = await fetch(`${BAZAAR_API_ORIGIN}/devapi/v2/auth/token/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    if (!tokenRes.ok) {
      throw new Error(`Cafe Bazaar token refresh failed (${tokenRes.status}).`);
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!tokenData.access_token) {
      throw new Error("Missing access_token from Cafe Bazaar.");
    }

    const ttlMs = (Number(tokenData.expires_in) || 3600) * 1000;
    bazaarAccessTokenCache = {
      token: tokenData.access_token,
      expiresAt: Date.now() + ttlMs,
    };
    return tokenData.access_token;
  }

  app.get("/api/bazaar/status", (_req, res) => {
    const config = getBazaarConfig();
    res.json({
      configured: config.configured,
      packageName: config.configured ? config.packageName : null,
    });
  });

  app.post("/api/bazaar/verify", async (req, res) => {
    try {
      const body = req.body ?? {};
      const productId =
        typeof body.productId === "string" ? body.productId.trim() : "";
      const purchaseToken =
        typeof body.purchaseToken === "string" ? body.purchaseToken.trim() : "";

      const pkg = getPackageById(productId);
      if (!pkg) {
        res.status(400).json({ error: "شناسه بسته خریداری‌شده معتبر نیست." });
        return;
      }

      if (!PURCHASE_TOKEN_PATTERN.test(purchaseToken)) {
        res.status(400).json({
          error: "کد پیگیری (Purchase Token) کافه بازار قالب معتبری ندارد.",
        });
        return;
      }

      const tokenHash = crypto
        .createHash("sha256")
        .update(`${pkg.id}:${purchaseToken}`)
        .digest("hex");

      if (redeemedPurchaseHashes.has(tokenHash)) {
        res.status(409).json({
          error: "این رسید خرید قبلاً بررسی و به کیف پول شما اضافه شده است.",
        });
        return;
      }

      const config = getBazaarConfig();
      if (!config.configured) {
        res.status(503).json({
          error:
            "درگاه کافه بازار هنوز روی سرور پیکربندی نشده است. برای فعال‌سازی پرداخت واقعی، مقادیر BAZAAR_PACKAGE_NAME و BAZAAR_CLIENT_ID و BAZAAR_CLIENT_SECRET و BAZAAR_REFRESH_TOKEN را در تنظیمات Secrets سرور وارد کنید.",
        });
        return;
      }

      const accessToken = await fetchBazaarAccessToken(config);
      const validateUrl = `${BAZAAR_API_ORIGIN}/devapi/v2/validate/${encodeURIComponent(
        config.packageName
      )}/inapp/${encodeURIComponent(pkg.id)}/purchases/${encodeURIComponent(
        purchaseToken
      )}/`;

      const verifyRes = await fetch(validateUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!verifyRes.ok) {
        res.status(verifyRes.status === 404 ? 404 : 400).json({
          error:
            verifyRes.status === 404
              ? "رسیدی با این شناسه در کافه بازار یافت نشد."
              : "تأیید خرید توسط کافه بازار انجام نشد.",
        });
        return;
      }

      const verifyData = (await verifyRes.json()) as {
        purchaseState?: number;
        consumptionState?: number;
        developerPayload?: string;
        purchaseTime?: number;
      };

      // Cafe Bazaar returns purchaseState === 0 for a completed valid purchase (1 = refunded/canceled)
      if (verifyData.purchaseState !== 0) {
        res.status(400).json({
          error: "این تراکنش در کافه بازار تأیید یا تکمیل نشده است.",
        });
        return;
      }

      if (redeemedPurchaseHashes.size >= MAX_REDEEMED_CACHE) {
        const oldest = redeemedPurchaseHashes.values().next().value;
        if (oldest) redeemedPurchaseHashes.delete(oldest);
      }
      redeemedPurchaseHashes.add(tokenHash);

      res.json({
        verified: true,
        packageId: pkg.id,
        titleFa: pkg.titleFa,
        tier: pkg.tier,
        tokens: pkg.tokens,
        minutes: pkg.minutes,
        priceTomans: pkg.priceTomans,
        reference: tokenHash.slice(0, 12).toUpperCase(),
      });
    } catch (err) {
      console.error("[/api/bazaar/verify] Verification error:", err);
      res.status(502).json({
        error: "ارتباط با سرویس تأیید خرید کافه بازار برقرار نشد. دوباره تلاش کنید.",
      });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    process.env.DISABLE_HMR = "true";
    const { createServer: createViteServer } = await import("vite");
    const disableClientWsPlugin = {
      name: "disable-vite-client-ws",
      enforce: "post" as const,
      transform(code: string, id: string) {
        if (
          id.endsWith("/@vite/client") ||
          id.includes("vite/dist/client/client.mjs")
        ) {
          const connectCall = "transport.connect(createHMRHandler(handleMessage));";
          if (!code.includes(connectCall)) {
            return null;
          }
          return {
            code: code
              .replace(connectCall, "/* HMR WebSocket disabled in middleware mode */")
              .replace(
                'else throw new SendBeforeConnectError("send was called before connect");',
                "else return;"
              )
              .replace("wsTransport.send(data);", "/* HMR send disabled */"),
            map: null,
          };
        }
        return null;
      },
    };
    const vite = await createViteServer({
      plugins: [disableClientWsPlugin],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Avanegar Persian TTS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
