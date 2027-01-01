export type BillingTierId = "single" | "dialogue" | "custom";

export interface BillingTierInfo {
  id: BillingTierId;
  nameFa: string;
  shortNameFa: string;
  descriptionFa: string;
  pricePer10MinTomans: number;
  pricePerTokenTomans: number;
  tokensPer10Min: number;
}

export interface TokenPackage {
  id: string; // Cafe Bazaar SKU / productId
  tier: BillingTierId;
  titleFa: string;
  tokens: number;
  minutes: number;
  priceTomans: number;
  popular?: boolean;
}

export interface WalletBalances {
  single: number;
  dialogue: number;
  custom: number;
}

export interface WalletTransaction {
  id: string;
  createdAt: number;
  type: "purchase" | "usage" | "bonus";
  tier: BillingTierId;
  tokensDelta: number; // positive for credit, negative for deduction
  amountTomans: number;
  descriptionFa: string;
  reference?: string;
}

export interface WalletState {
  balances: WalletBalances;
  transactions: WalletTransaction[];
}

// Toggle to disable payment/token limits for free releases while keeping Cafe Bazaar code intact
export const IS_FREE_EDITION = true;

export const TOKENS_PER_TEN_MINUTES = 1000;

export const BILLING_TIERS: Record<BillingTierId, BillingTierInfo> = {
  single: {
    id: "single",
    nameFa: "تک‌گوینده (صداهای برنامه)",
    shortNameFa: "تک‌گوینده",
    descriptionFa:
      "تولید نریشن فارسی با ۸ صدای آماده زن و مرد در ۸ لحن مختلف.",
    pricePer10MinTomans: 30000,
    pricePerTokenTomans: 30,
    tokensPer10Min: TOKENS_PER_TEN_MINUTES,
  },
  dialogue: {
    id: "dialogue",
    nameFa: "دو گوینده (گفت‌وگو و پادکست)",
    shortNameFa: "دو گوینده",
    descriptionFa:
      "تولید مکالمه دو نفره طبیعی با صداهای آماده برنامه و مدیریت دیالوگ.",
    pricePer10MinTomans: 50000,
    pricePerTokenTomans: 50,
    tokensPer10Min: TOKENS_PER_TEN_MINUTES,
  },
  custom: {
    id: "custom",
    nameFa: "با صدای اختصاصی خود فرد",
    shortNameFa: "صدای اختصاصی",
    descriptionFa:
      "نریشن تک‌گوینده یا دو نفره با الگوی صوتی ساخته‌شده از صدای ضبط‌شده شما.",
    pricePer10MinTomans: 80000,
    pricePerTokenTomans: 80,
    tokensPer10Min: TOKENS_PER_TEN_MINUTES,
  },
};

export const BILLING_TIER_LIST: BillingTierInfo[] = [
  BILLING_TIERS.single,
  BILLING_TIERS.dialogue,
  BILLING_TIERS.custom,
];

export const TOKEN_PACKAGES: TokenPackage[] = [
  // Single-speaker built-in voices (30,000 Toman / 10 min / 1,000 tokens)
  {
    id: "avanegar_single_1000",
    tier: "single",
    titleFa: "بسته ۱۰ دقیقه‌ای تک‌گوینده",
    tokens: 1000,
    minutes: 10,
    priceTomans: 30000,
  },
  {
    id: "avanegar_single_3000",
    tier: "single",
    titleFa: "بسته ۳۰ دقیقه‌ای تک‌گوینده",
    tokens: 3000,
    minutes: 30,
    priceTomans: 90000,
    popular: true,
  },
  {
    id: "avanegar_single_6000",
    tier: "single",
    titleFa: "بسته ۶۰ دقیقه‌ای تک‌گوینده",
    tokens: 6000,
    minutes: 60,
    priceTomans: 180000,
  },

  // Dual-speaker dialogue built-in voices (50,000 Toman / 10 min / 1,000 tokens)
  {
    id: "avanegar_dialogue_1000",
    tier: "dialogue",
    titleFa: "بسته ۱۰ دقیقه‌ای دو گوینده",
    tokens: 1000,
    minutes: 10,
    priceTomans: 50000,
  },
  {
    id: "avanegar_dialogue_3000",
    tier: "dialogue",
    titleFa: "بسته ۳۰ دقیقه‌ای دو گوینده",
    tokens: 3000,
    minutes: 30,
    priceTomans: 150000,
    popular: true,
  },

  // Custom recorded voice profile (80,000 Toman / 10 min / 1,000 tokens)
  {
    id: "avanegar_custom_1000",
    tier: "custom",
    titleFa: "بسته ۱۰ دقیقه‌ای صدای اختصاصی",
    tokens: 1000,
    minutes: 10,
    priceTomans: 80000,
  },
  {
    id: "avanegar_custom_3000",
    tier: "custom",
    titleFa: "بسته ۳۰ دقیقه‌ای صدای اختصاصی",
    tokens: 3000,
    minutes: 30,
    priceTomans: 240000,
    popular: true,
  },
];

export function getPackageById(productId: string): TokenPackage | undefined {
  return TOKEN_PACKAGES.find((pkg) => pkg.id === productId);
}

export function resolveBillingTier(params: {
  mode: "single" | "dialogue";
  isCustomVoiceA: boolean;
  isCustomVoiceB: boolean;
}): BillingTierId {
  if (
    params.isCustomVoiceA ||
    (params.mode === "dialogue" && params.isCustomVoiceB)
  ) {
    return "custom";
  }
  return params.mode === "dialogue" ? "dialogue" : "single";
}

export function calculateTokensForSeconds(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  // 10 minutes (600s) = 1,000 tokens
  return Math.max(1, Math.ceil((durationSec / 600) * TOKENS_PER_TEN_MINUTES));
}

export function calculateTomanCost(tokens: number, tier: BillingTierId): number {
  return Math.round(tokens * BILLING_TIERS[tier].pricePerTokenTomans);
}

export function formatMinutesFromTokens(tokens: number): string {
  const mins = tokens / 100;
  if (mins >= 10) {
    return `${Math.round(mins).toLocaleString("fa-IR")} دقیقه`;
  }
  if (mins >= 1) {
    return `${mins.toLocaleString("fa-IR", { maximumFractionDigits: 1 })} دقیقه`;
  }
  const secs = Math.round(mins * 60);
  return `${secs.toLocaleString("fa-IR")} ثانیه`;
}

export function formatTomans(amount: number): string {
  return `${amount.toLocaleString("fa-IR")} تومان`;
}

const WALLET_STORAGE_KEY = "avanegar_wallet_v1";

const DEFAULT_WALLET_STATE: WalletState = {
  balances: {
    single: 150, // ~1.5 min welcome trial
    dialogue: 100, // ~1 min welcome trial
    custom: 80, // ~48 sec welcome trial
  },
  transactions: [
    {
      id: "tx-welcome-single",
      createdAt: Date.now(),
      type: "bonus",
      tier: "single",
      tokensDelta: 150,
      amountTomans: 0,
      descriptionFa: "اعتبار آزمایشی اولیه تک‌گوینده (حدود ۹۰ ثانیه)",
    },
    {
      id: "tx-welcome-dialogue",
      createdAt: Date.now(),
      type: "bonus",
      tier: "dialogue",
      tokensDelta: 100,
      amountTomans: 0,
      descriptionFa: "اعتبار آزمایشی اولیه دو گوینده (حدود ۶۰ ثانیه)",
    },
    {
      id: "tx-welcome-custom",
      createdAt: Date.now(),
      type: "bonus",
      tier: "custom",
      tokensDelta: 80,
      amountTomans: 0,
      descriptionFa: "اعتبار آزمایشی اولیه صدای اختصاصی (حدود ۴۸ ثانیه)",
    },
  ],
};

export function loadWalletState(): WalletState {
  if (typeof window === "undefined") return DEFAULT_WALLET_STATE;
  try {
    const raw = window.localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return DEFAULT_WALLET_STATE;
    const parsed = JSON.parse(raw) as Partial<WalletState>;
    const b = parsed.balances;
    if (
      !b ||
      typeof b.single !== "number" ||
      typeof b.dialogue !== "number" ||
      typeof b.custom !== "number"
    ) {
      return DEFAULT_WALLET_STATE;
    }
    return {
      balances: {
        single: Math.max(0, Math.floor(b.single)),
        dialogue: Math.max(0, Math.floor(b.dialogue)),
        custom: Math.max(0, Math.floor(b.custom)),
      },
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions.slice(0, 100)
        : [],
    };
  } catch {
    return DEFAULT_WALLET_STATE;
  }
}

export function saveWalletState(state: WalletState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}
