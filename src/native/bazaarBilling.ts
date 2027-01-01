import { Capacitor, registerPlugin } from "@capacitor/core";

export interface BazaarPurchaseResult {
  purchaseToken: string;
  orderId?: string;
  productId: string;
  developerPayload?: string;
  purchaseTime?: number;
  purchaseState?: string;
}

export interface BazaarPendingPurchasesResult {
  purchases: BazaarPurchaseResult[];
}

export interface BazaarConnectionResult {
  connected: boolean;
  bazaarInstalled: boolean;
}

export interface BazaarBillingPlugin {
  isConnected(): Promise<BazaarConnectionResult>;
  purchaseProduct(options: {
    productId: string;
    payload?: string;
  }): Promise<BazaarPurchaseResult>;
  consumeProduct(options: {
    purchaseToken: string;
  }): Promise<{ consumed: boolean }>;
  getPurchasedProducts(): Promise<BazaarPendingPurchasesResult>;
}

const NativeBazaarBilling =
  registerPlugin<BazaarBillingPlugin>("BazaarBilling");

interface LegacyAndroidBillingBridge {
  purchase?: (
    productId: string
  ) => Promise<{ purchaseToken?: string }> | string;
  consume?: (purchaseToken: string) => Promise<void> | void;
}

declare global {
  interface Window {
    AndroidBilling?: LegacyAndroidBillingBridge;
  }
}

export type BillingBridgeSource = "capacitor" | "webview" | "none";

export function getBazaarBillingSource(): BillingBridgeSource {
  if (
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === "android" &&
    Capacitor.isPluginAvailable("BazaarBilling")
  ) {
    return "capacitor";
  }
  if (
    typeof window !== "undefined" &&
    typeof window.AndroidBilling?.purchase === "function"
  ) {
    return "webview";
  }
  return "none";
}

export function isAndroidBazaarBillingAvailable(): boolean {
  return getBazaarBillingSource() !== "none";
}

export async function checkBazaarConnection(): Promise<BazaarConnectionResult> {
  if (getBazaarBillingSource() !== "capacitor") {
    return {
      connected: false,
      bazaarInstalled: false,
    };
  }
  try {
    return await NativeBazaarBilling.isConnected();
  } catch {
    return {
      connected: false,
      bazaarInstalled: false,
    };
  }
}

export async function startBazaarPurchase(
  productId: string,
  payload?: string
): Promise<BazaarPurchaseResult> {
  const source = getBazaarBillingSource();

  if (source === "capacitor") {
    const result = await NativeBazaarBilling.purchaseProduct({
      productId,
      payload,
    });
    if (!result?.purchaseToken) {
      throw new Error("پرداخت در کافه بازار لغو یا ناتمام ماند.");
    }
    return result;
  }

  if (source === "webview" && window.AndroidBilling?.purchase) {
    const raw = await window.AndroidBilling.purchase(productId);
    const token = typeof raw === "string" ? raw : raw?.purchaseToken ?? "";
    if (!token) {
      throw new Error("پرداخت در کافه بازار لغو یا ناتمام ماند.");
    }
    return {
      purchaseToken: token,
      productId,
    };
  }

  throw new Error(
    "پرداخت مستقیم تنها داخل نسخه اندروید منتشرشده در کافه بازار اجرا می‌شود."
  );
}

/**
 * Consume a verified consumable purchase in Cafe Bazaar so the user can buy
 * the same SKU again later. Always call this ONLY after server-side
 * verification succeeds.
 */
export async function consumeBazaarPurchase(
  purchaseToken: string
): Promise<boolean> {
  const source = getBazaarBillingSource();
  if (!purchaseToken.trim()) return false;

  if (source === "capacitor") {
    const res = await NativeBazaarBilling.consumeProduct({ purchaseToken });
    return Boolean(res?.consumed);
  }

  if (source === "webview" && typeof window.AndroidBilling?.consume === "function") {
    await window.AndroidBilling.consume(purchaseToken);
    return true;
  }

  return false;
}

/**
 * Query unconsumed purchases from Poolakey to recover interrupted transactions
 * where payment succeeded in Bazaar but verification/consumption did not finish.
 */
export async function getPendingBazaarPurchases(): Promise<
  BazaarPurchaseResult[]
> {
  if (getBazaarBillingSource() !== "capacitor") {
    return [];
  }
  const res = await NativeBazaarBilling.getPurchasedProducts();
  return Array.isArray(res?.purchases) ? res.purchases : [];
}
