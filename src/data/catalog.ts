export type VoiceGender = "female" | "male";
export type GeminiVoiceName = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";
export type SpeakingPace = "slow" | "normal" | "fast";
export type ExpressivenessLevel = "subtle" | "balanced" | "expressive";
export type EngineQuality = "standard" | "studio";
export type NarrationMode = "single" | "dialogue";

export interface VoiceProfile {
  id: string;
  nameFa: string;
  gender: VoiceGender;
  genderLabelFa: string;
  geminiVoice: GeminiVoiceName;
  prefersStudioEngine: boolean;
  timbreFa: string;
  bestForFa: string;
  descriptionFa: string;
  personaPrompt: string;
  previewTextFa: string;
  isCustom?: boolean;
  createdAt?: number;
  recommendedPace?: SpeakingPace;
}

export interface TonePreset {
  id: string;
  nameFa: string;
  shortDescFa: string;
  stylePrompt: string;
}

export interface SampleScript {
  id: string;
  labelFa: string;
  recommendedVoiceId: string;
  recommendedToneId: string;
  textFa: string;
}

export interface DialogueSample {
  id: string;
  labelFa: string;
  voiceAId: string;
  voiceBId: string;
  toneId: string;
  turns: Array<{ speaker: "A" | "B"; text: string }>;
}

export const VOICES: VoiceProfile[] = [
  {
    id: "sara",
    nameFa: "سارا",
    gender: "female",
    genderLabelFa: "صدای زن",
    geminiVoice: "Kore",
    prefersStudioEngine: false,
    timbreFa: "رسا و شفاف",
    bestForFa: "مستند، آموزشی و معرفی محصول",
    descriptionFa:
      "صدایی متعادل، شفاف و حرفه‌ای با تلفظ دقیق فارسی معیار؛ انتخابی مطمئن برای نریشن‌های آموزشی، مستند و محتوای سازمانی.",
    personaPrompt:
      "Clear, articulate, warm adult female native Persian narrator with crisp Tehran Persian diction and balanced midrange resonance",
    previewTextFa:
      "سلام، من سارا هستم. می‌توانم متن‌های مستند، آموزشی و معرفی برند شما را با صدایی شفاف و حرفه‌ای روایت کنم.",
  },
  {
    id: "farhad",
    nameFa: "فرهاد",
    gender: "male",
    genderLabelFa: "صدای مرد",
    geminiVoice: "Charon",
    prefersStudioEngine: false,
    timbreFa: "بم و باوقار",
    bestForFa: "مستند تاریخی، خبر و کتاب صوتی",
    descriptionFa:
      "صدایی عمیق، پخته و مطمئن با طنین رادیویی کلاسیک؛ ایده‌آل برای مستندهای تاریخی، گزارش‌های جدی و روایت‌های ماندگار.",
    personaPrompt:
      "Deep, calm, authoritative mature male native Persian narrator with rich broadcast baritone warmth and dignified pacing",
    previewTextFa:
      "درود، من فرهاد هستم. صدای من برای روایت‌های مستند، گزارش‌های جدی و متون ادبی با لحن عمیق و آرامش‌بخش طراحی شده است.",
  },
  {
    id: "negar",
    nameFa: "نگار",
    gender: "female",
    genderLabelFa: "صدای زن",
    geminiVoice: "Zephyr",
    prefersStudioEngine: false,
    timbreFa: "پرانرژی و صمیمی",
    bestForFa: "پادکست، شبکه‌های اجتماعی و تیزر",
    descriptionFa:
      "صدایی جوان، پویا و صمیمی با ریتم زنده؛ مناسب برای پادکست‌های گفتگو محور، ویدیوهای یوتیوب و تیزرهای تبلیغاتی مدرن.",
    personaPrompt:
      "Bright, lively, friendly young adult female native Persian speaker with natural contemporary Tehran cadence and engaging energy",
    previewTextFa:
      "سلام! من نگار هستم. اگر به دنبال صدایی صمیمی، زنده و پرانرژی برای پادکست یا ویدیوهای خود هستید، کنار شما هستم.",
  },
  {
    id: "arash",
    nameFa: "آرش",
    gender: "male",
    genderLabelFa: "صدای مرد",
    geminiVoice: "Puck",
    prefersStudioEngine: false,
    timbreFa: "جوان و محاوره‌ای",
    bestForFa: "پادکست، بررسی فناوری و استوری‌تلینگ",
    descriptionFa:
      "صدایی گرم، طبیعی و خوش‌بیان که حس گفت‌وگوی واقعی را منتقل می‌کند؛ عالی برای تولید محتوای فناوری، روایت روزمره و پادکست.",
    personaPrompt:
      "Warm, charismatic, expressive young adult male native Persian host with natural conversational rhythm and approachable tone",
    previewTextFa:
      "سلام رفقا، من آرش هستم. بیایید متن‌های شما را با لحنی طبیعی، گرم و کاملاً شنیدنی به یک نریشن حرفه‌ای تبدیل کنیم.",
  },
  {
    id: "kian",
    nameFa: "کیان",
    gender: "male",
    genderLabelFa: "صدای مرد",
    geminiVoice: "Fenrir",
    prefersStudioEngine: false,
    timbreFa: "محکم و قاطع",
    bestForFa: "تیزر تبلیغاتی، اطلاع‌رسانی و معرفی کسب‌وکار",
    descriptionFa:
      "صدایی قدرتمند، صریح و متقاعدکننده با بیان پرانرژی؛ مناسب برای تبلیغات ویدیویی، معرفی خدمات و نریشن‌های انگیزشی.",
    personaPrompt:
      "Strong, confident, crisp adult male native Persian voice actor with bold presence, clear articulation, and persuasive studio clarity",
    previewTextFa:
      "سلام، من کیان هستم. با لحنی محکم، روشن و اثرگذار، پیام برند و تیزرهای تبلیغاتی شما را به بهترین شکل منتقل می‌کنم.",
  },
  {
    id: "elham",
    nameFa: "الهام",
    gender: "female",
    genderLabelFa: "صدای زن",
    geminiVoice: "Kore",
    prefersStudioEngine: true,
    timbreFa: "لطیف و شاعرانه",
    bestForFa: "کتاب صوتی، داستان، مراقبه و شعر",
    descriptionFa:
      "صدایی آرام، مخملی و احساسی با مکث‌های طبیعی و تنفس ملایم؛ ساخته‌شده برای رمان، شعر فارسی و تمرین‌های آرامش‌بخشی.",
    personaPrompt:
      "Soft-spoken, velvet-toned, intimate adult female native Persian literary narrator with gentle warmth, poetic phrasing, and tender pauses",
    previewTextFa:
      "سلام، من الهام هستم. واژه‌ها را با آرامش، ظرافت و حسی شاعرانه می‌خوانم تا شنونده در فضای داستان غرق شود.",
  },
  {
    id: "mahsa",
    nameFa: "مهسا",
    gender: "female",
    genderLabelFa: "صدای زن",
    geminiVoice: "Zephyr",
    prefersStudioEngine: true,
    timbreFa: "خبری و مسلط",
    bestForFa: "گزارش خبری، پادکست تحلیلی و رویدادها",
    descriptionFa:
      "صدایی دقیق، جدی و پرانرژی با کنترل تنفس عالی؛ مناسب برای خلاصه اخبار روز، تحلیل‌های اقتصادی و گزارش‌های رسانه‌ای.",
    personaPrompt:
      "Poised, sharp, authoritative adult female native Persian television news anchor with crisp enunciation and disciplined broadcast tempo",
    previewTextFa:
      "با درود، من مهسا هستم. گزارش‌های خبری، تحلیل‌های روز و اطلاعیه‌های رسمی را با تسلط و شفافیت کامل اجرا می‌کنم.",
  },
  {
    id: "sohrab",
    nameFa: "سهراب",
    gender: "male",
    genderLabelFa: "صدای مرد",
    geminiVoice: "Charon",
    prefersStudioEngine: true,
    timbreFa: "حماسی و سینمایی",
    bestForFa: "تریلر، روایت حماسی و داستان‌های دراماتیک",
    descriptionFa:
      "صدایی بسیار عمیق، باشکوه و سینمایی با کشش دراماتیک؛ بی‌رقیب برای معرفی فیلم، مستندهای بزرگ و متون حماسی.",
    personaPrompt:
      "Deep, resonant, cinematic bass-baritone male native Persian voice actor with dramatic gravitas, deliberate pauses, and theatrical authority",
    previewTextFa:
      "درود بر شما، من سهراب هستم. وقتی روایت نیاز به شکوه، عمق و کشش سینمایی دارد، این صدا جان تازه‌ای به تصویر می‌بخشد.",
  },
];

export const TONES: TonePreset[] = [
  {
    id: "documentary",
    nameFa: "مستند و گرم",
    shortDescFa: "ریتم سنجیده، متین و روایت‌محور",
    stylePrompt:
      "Warm, contemplative documentary narration style with measured pacing, thoughtful pauses, and rich storytelling depth",
  },
  {
    id: "news",
    nameFa: "رسمی و خبری",
    shortDescFa: "تلفظ دقیق، جدی و لحن رسانه‌ای",
    stylePrompt:
      "Crisp, objective, authoritative broadcast news anchor delivery with clean articulation and steady professional cadence",
  },
  {
    id: "storytelling",
    nameFa: "داستانی و کتاب صوتی",
    shortDescFa: "پراحساس، لطیف و تصویرساز",
    stylePrompt:
      "Expressive, immersive Persian audiobook narration with subtle emotional dynamics, literary phrasing, and natural dramatic pauses",
  },
  {
    id: "commercial",
    nameFa: "تبلیغاتی و پرانرژی",
    shortDescFa: "پویا، جذاب و متقاعدکننده",
    stylePrompt:
      "Upbeat, vibrant, persuasive commercial voiceover style with bright energy, confident emphasis on key phrases, and modern polish",
  },
  {
    id: "educational",
    nameFa: "آموزشی و شفاف",
    shortDescFa: "روشن، همراه و قابل فهم",
    stylePrompt:
      "Clear, friendly, approachable educational instructor tone with patient pacing and crisp emphasis for easy comprehension",
  },
  {
    id: "podcast",
    nameFa: "پادکستی و صمیمی",
    shortDescFa: "خودمانی، طبیعی و گفت‌وگو محور",
    stylePrompt:
      "Relaxed, authentic conversational Persian podcast host style, natural intonation as if speaking closely to a friend in a studio",
  },
  {
    id: "dramatic",
    nameFa: "حماسی و دراماتیک",
    shortDescFa: "باشکوه، عمیق و سینمایی",
    stylePrompt:
      "Cinematic, intense, epic dramatic narration with heightened gravitas, resonant emphasis, and powerful suspenseful pacing",
  },
  {
    id: "calm",
    nameFa: "آرامش‌بخش و ملایم",
    shortDescFa: "نرم، آهسته و مناسب مراقبه",
    stylePrompt:
      "Soothing, gentle, serene voice with soft dynamics, unhurried breathing pauses, and peaceful meditative warmth",
  },
];

export const PACE_OPTIONS: Array<{
  id: SpeakingPace;
  labelFa: string;
  prompt: string;
}> = [
  {
    id: "slow",
    labelFa: "آهسته",
    prompt: "unhurried, slightly slower speaking rate with clear breathing pauses",
  },
  {
    id: "normal",
    labelFa: "طبیعی",
    prompt: "natural, balanced Persian speaking tempo",
  },
  {
    id: "fast",
    labelFa: "تندتر",
    prompt: "brisk, lively, slightly faster speaking tempo without losing clarity",
  },
];

export const EXPRESSIVENESS_OPTIONS: Array<{
  id: ExpressivenessLevel;
  labelFa: string;
  prompt: string;
}> = [
  {
    id: "subtle",
    labelFa: "ملایم",
    prompt: "restrained, composed emotional subtlety",
  },
  {
    id: "balanced",
    labelFa: "متعادل",
    prompt: "natural, well-balanced vocal inflection",
  },
  {
    id: "expressive",
    labelFa: "پرشور",
    prompt: "richly expressive, dynamic pitch and emotional emphasis",
  },
];

export const SAMPLE_SCRIPTS: SampleScript[] = [
  {
    id: "history-doc",
    labelFa: "مستند تاریخی",
    recommendedVoiceId: "farhad",
    recommendedToneId: "documentary",
    textFa:
      "در دل فلات ایران، جایی که باد قرن‌هاست از میان ستون‌های سنگی می‌گذرد، هنوز می‌توان پژواک تمدنی را شنید که هنر، معماری و اندیشه را به یکدیگر پیوند داد. هر سنگ در این سرزمین، روایتی خاموش از مردمانی دارد که آینده را در دل کویر بنا کردند.",
  },
  {
    id: "ad-promo",
    labelFa: "تیزر تبلیغاتی",
    recommendedVoiceId: "kian",
    recommendedToneId: "commercial",
    textFa:
      "زمان باارزش‌ترین دارایی شماست؛ چرا آن را صرف کارهای تکراری کنید؟ با نسل جدید ابزارهای هوشمند، ایده‌هایتان را تنها در چند ثانیه به واقعیت تبدیل کنید. همین امروز تجربه متفاوتی را آغاز کنید.",
  },
  {
    id: "news-brief",
    labelFa: "بخش خبری",
    recommendedVoiceId: "mahsa",
    recommendedToneId: "news",
    textFa:
      "با سلام و درود. در تازه‌ترین گزارش فناوری امروز، پژوهشگران از پیشرفت چشمگیر سیستم‌های پردازش صوت فارسی خبر دادند. این فناوری جدید امکان تولید نریشن‌های طبیعی با لحن‌های متنوع را در کمترین زمان ممکن فراهم می‌کند.",
  },
  {
    id: "audiobook",
    labelFa: "کتاب صوتی",
    recommendedVoiceId: "elham",
    recommendedToneId: "storytelling",
    textFa:
      "باران آرام به شیشه پنجره می‌کوبید و بوی خاک نم‌خورده در اتاق پیچیده بود. دفترچه قدیمی را باز کرد؛ میان برگ‌های زردشده، نامه‌ای بود که سال‌ها در انتظار خوانده‌شدن مانده بود.",
  },
  {
    id: "podcast-intro",
    labelFa: "شروع پادکست",
    recommendedVoiceId: "arash",
    recommendedToneId: "podcast",
    textFa:
      "سلام و خیلی خوش آمدید به یک قسمت تازه! امروز قرار است درباره موضوعی صحبت کنیم که احتمالاً هر روز با آن سر و کار دارید، اما کمتر به پشت‌پرده جذابش فکر کرده‌اید. پس قهوه یا چای خودتان را آماده کنید و تا پایان همراه ما باشید.",
  },
];

export const DIALOGUE_SAMPLES: DialogueSample[] = [
  {
    id: "tech-podcast",
    labelFa: "پادکست فناوری",
    voiceAId: "arash",
    voiceBId: "negar",
    toneId: "podcast",
    turns: [
      {
        speaker: "A",
        text: "سلام نگار، خیلی خوش آمدی به این قسمت! امروز می‌خواهیم درباره آینده پادکست و نریشن فارسی صحبت کنیم.",
      },
      {
        speaker: "B",
        text: "سلام آرش و سلام به همه شنونده‌های عزیز! واقعاً موضوع هیجان‌انگیزیه، چون کیفیت صدا در روایت فارسی الان خیلی متحول شده.",
      },
      {
        speaker: "A",
        text: "دقیقاً، مخصوصاً وقتی بشود لحن گوینده را متناسب با فضای مستند، طنز یا آموزشی تنظیم کرد، تجربه شنیداری کاملاً طبیعی می‌شود.",
      },
    ],
  },
  {
    id: "radio-interview",
    labelFa: "گفت‌وگوی رادیویی",
    voiceAId: "sara",
    voiceBId: "farhad",
    toneId: "documentary",
    turns: [
      {
        speaker: "A",
        text: "آقای فرهاد، به نظر شما مهم‌ترین ویژگی یک نریشن ماندگار فارسی چیست؟",
      },
      {
        speaker: "B",
        text: "به باور من، درک درست مکث‌ها و حس متن. صدا زمانی بر دل می‌نشیند که گوینده نه فقط کلمات، بلکه سکوت میان آن‌ها را هم زندگی کند.",
      },
    ],
  },
];

const CUSTOM_VOICES_STORAGE_KEY = "avanegar_custom_voices_v1";

export function loadCustomVoices(): VoiceProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_VOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (v): v is VoiceProfile =>
        v &&
        typeof v.id === "string" &&
        typeof v.nameFa === "string" &&
        typeof v.personaPrompt === "string" &&
        (v.gender === "female" || v.gender === "male")
    );
  } catch {
    return [];
  }
}

export function saveCustomVoices(voices: VoiceProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CUSTOM_VOICES_STORAGE_KEY,
      JSON.stringify(voices)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getVoiceById(
  id: string,
  extraVoices: VoiceProfile[] = []
): VoiceProfile {
  return (
    extraVoices.find((v) => v.id === id) ??
    VOICES.find((v) => v.id === id) ??
    VOICES[0]
  );
}

export function getToneById(id: string): TonePreset {
  return TONES.find((t) => t.id === id) ?? TONES[0];
}

export function buildSpeechStyleDirective(params: {
  voice: VoiceProfile;
  tone: TonePreset;
  pace: SpeakingPace;
  intensity: ExpressivenessLevel;
  customDirection?: string;
}): string {
  const paceObj =
    PACE_OPTIONS.find((p) => p.id === params.pace) ?? PACE_OPTIONS[1];
  const intensityObj =
    EXPRESSIVENESS_OPTIONS.find((e) => e.id === params.intensity) ??
    EXPRESSIVENESS_OPTIONS[1];

  const parts = [
    "Native Persian (Farsi) narration with natural Tehran Persian pronunciation and fluent prosody.",
    `Voice persona: ${params.voice.personaPrompt}.`,
    `Narration tone: ${params.tone.stylePrompt}.`,
    `Speaking pace: ${paceObj.prompt}.`,
    `Emotional delivery: ${intensityObj.prompt}.`,
  ];

  const trimmedCustom = params.customDirection?.trim();
  if (trimmedCustom) {
    parts.push(`Additional director note: ${trimmedCustom}.`);
  }

  return parts.join(" ");
}
