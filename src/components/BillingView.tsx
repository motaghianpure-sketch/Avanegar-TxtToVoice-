import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import {
  BILLING_TIERS,
  BILLING_TIER_LIST,
  IS_FREE_EDITION,
  TOKEN_PACKAGES,
  formatMinutesFromTokens,
  formatTomans,
  getPackageById,
  type BillingTierId,
  type TokenPackage,
  type WalletState,
} from "../data/billing.ts";
import {
  consumeBazaarPurchase,
  getBazaarBillingSource,
  getPendingBazaarPurchases,
  isAndroidBazaarBillingAvailable,
  startBazaarPurchase,
} from "../native/bazaarBilling.ts";
import { formatPersianDate } from "../utils/audio.ts";
import { apiFetchJson } from "../utils/api.ts";

interface BillingViewProps {
  wallet: WalletState;
  onVerifiedPurchase: (params: {
    packageId: string;
    titleFa: string;
    tier: BillingTierId;
    tokens: number;
    priceTomans: number;
    reference: string;
  }) => void;
}

export const BillingView: React.FC<BillingViewProps> = ({
  wallet,
  onVerifiedPurchase,
}) => {
  const [selectedTier, setSelectedTier] = useState<BillingTierId>("single");
  const [bazaarStatus, setBazaarStatus] = useState<{
    loaded: boolean;
    configured: boolean;
    packageName: string | null;
  }>({ loaded: false, configured: false, packageName: null });

  const [checkoutPkg, setCheckoutPkg] = useState<TokenPackage | null>(null);
  const [purchaseTokenInput, setPurchaseTokenInput] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState<string | null>(null);
  const bridgeSource = getBazaarBillingSource();
  const hasNativeBilling = isAndroidBazaarBillingAvailable();

  useEffect(() => {
    if (IS_FREE_EDITION) return;
    let active = true;
    apiFetchJson<{ configured?: boolean; packageName?: string | null }>(
      "/api/bazaar/status"
    )
      .then((data) => {
        if (!active) return;
        setBazaarStatus({
          loaded: true,
          configured: Boolean(data?.configured),
          packageName:
            typeof data?.packageName === "string" ? data.packageName : null,
        });
      })
      .catch(() => {
        if (!active) return;
        setBazaarStatus({ loaded: true, configured: false, packageName: null });
      });
    return () => {
      active = false;
    };
  }, []);

  const verifyWithServer = async (
    pkg: TokenPackage,
    token: string,
    consumeAfterVerify = false
  ): Promise<boolean> => {
    setCheckoutError(null);
    setCheckoutSuccess(null);
    setIsVerifying(true);
    try {
      const data = await apiFetchJson<{
        verified?: boolean;
        error?: string;
        packageId: string;
        titleFa: string;
        tier: BillingTierId;
        tokens: number;
        priceTomans: number;
        reference: string;
      }>("/api/bazaar/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: pkg.id,
          purchaseToken: token.trim(),
        }),
      });
      if (!data?.verified) {
        throw new Error(data?.error || "تأیید خرید توسط کافه بازار انجام نشد.");
      }

      onVerifiedPurchase({
        packageId: data.packageId,
        titleFa: data.titleFa,
        tier: data.tier,
        tokens: data.tokens,
        priceTomans: data.priceTomans,
        reference: data.reference,
      });

      // Only consume the Bazaar purchase AFTER server verification succeeds
      if (consumeAfterVerify) {
        try {
          await consumeBazaarPurchase(token.trim());
        } catch {
          // Keep credit granted; recovery flow can consume later if needed
        }
      }

      setCheckoutSuccess(
        `خرید با موفقیت تأیید شد و ${Number(data.tokens).toLocaleString(
          "fa-IR"
        )} توکن به کیف پول شما اضافه گردید.`
      );
      setPurchaseTokenInput("");
      return true;
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "خطا در بررسی رسید خرید کافه بازار."
      );
      return false;
    } finally {
      setIsVerifying(false);
    }
  };

  const handleStartPurchase = async (pkg: TokenPackage) => {
    setCheckoutPkg(pkg);
    setCheckoutError(null);
    setCheckoutSuccess(null);
    setPurchaseTokenInput("");

    // If running inside the Capacitor Android app (Poolakey) or legacy WebView bridge
    if (hasNativeBilling) {
      try {
        setIsVerifying(true);
        const purchase = await startBazaarPurchase(pkg.id);
        await verifyWithServer(pkg, purchase.purchaseToken, true);
      } catch (err) {
        setIsVerifying(false);
        setCheckoutError(
          err instanceof Error
            ? err.message
            : "در ارتباط با برنامه کافه بازار خطایی رخ داد."
        );
      }
    }
  };

  const handleRestorePendingPurchases = async () => {
    if (bridgeSource !== "capacitor") return;
    setRestoreMessage(null);
    setIsRestoring(true);
    try {
      const pending = await getPendingBazaarPurchases();
      if (pending.length === 0) {
        setRestoreMessage("خرید تکمیل‌نشده‌ای در کافه بازار وجود ندارد.");
        return;
      }

      let recoveredCount = 0;
      for (const item of pending) {
        const pkg = getPackageById(item.productId);
        if (!pkg || !item.purchaseToken) continue;
        const ok = await verifyWithServer(pkg, item.purchaseToken, true);
        if (ok) recoveredCount += 1;
      }

      setRestoreMessage(
        recoveredCount > 0
          ? `${recoveredCount.toLocaleString("fa-IR")} خرید تکمیل‌نشده تأیید و به کیف پول اضافه شد.`
          : "هیچ خرید قابل بازیابی تازه‌ای تأیید نشد."
      );
    } catch (err) {
      setRestoreMessage(
        err instanceof Error
          ? err.message
          : "بررسی خریدهای قبلی کافه بازار ناموفق بود."
      );
    } finally {
      setIsRestoring(false);
    }
  };

  if (IS_FREE_EDITION) {
    return (
      <section aria-label="نسخه رایگان" className="space-y-6">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                نسخه رایگان آوانگار فعال است
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl leading-7">
                در این نسخه سیستم پرداخت و محدودیت توکن غیرفعال شده است. می‌توانید از تمامی صداها و امکانات برنامه به‌صورت رایگان و نامحدود استفاده کنید.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs font-semibold text-emerald-800 dark:text-emerald-300 shrink-0 self-start">
              <Check className="w-4 h-4 shrink-0" />
              <span>رایگان و بدون نیاز به پرداخت</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            {BILLING_TIER_LIST.map((tier) => (
              <article
                key={tier.id}
                className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {tier.shortNameFa}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    رایگان
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-6">
                  {tier.descriptionFa}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const tierPackages = TOKEN_PACKAGES.filter((p) => p.tier === selectedTier);

  return (
    <section aria-label="تعرفه و خرید توکن" className="space-y-6">
      {/* Header & Current Wallet Balances */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
              کیف پول و خرید توکن نریشن
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 max-w-2xl leading-7">
              مبنای محاسبه در همه حالت‌ها هر ۱۰ دقیقه فایل صوتی برابر با ۱٬۰۰۰ توکن است. پرداخت بسته‌ها از طریق درگاه پرداخت درون‌برنامه‌ای کافه بازار انجام و روی سرور اعتبارسنجی می‌شود.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
            {bridgeSource === "capacitor" && (
              <button
                type="button"
                onClick={handleRestorePendingPurchases}
                disabled={isRestoring}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isRestoring ? "animate-spin" : ""
                  }`}
                />
                <span>بازیابی خریدهای تکمیل‌نشده</span>
              </button>
            )}
            <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  bazaarStatus.configured
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              />
              <span>
                {!bazaarStatus.loaded
                  ? "در حال بررسی وضعیت درگاه کافه بازار..."
                  : bazaarStatus.configured
                  ? bridgeSource === "capacitor"
                    ? "کتابخانه اندروید کافه بازار و سرور آماده هستند"
                    : "درگاه کافه بازار آماده تأیید خرید است"
                  : "درگاه کافه بازار منتظر تنظیم کلیدهای فروشنده روی سرور"}
              </span>
            </div>
          </div>
        </div>

        {restoreMessage && (
          <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200">
            {restoreMessage}
          </div>
        )}

        {/* 3 Balance Cards */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {BILLING_TIER_LIST.map((tier) => {
            const balance = wallet.balances[tier.id];
            const isSelected = selectedTier === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => setSelectedTier(tier.id)}
                className={`text-right p-4 rounded-xl border transition-colors cursor-pointer ${
                  isSelected
                    ? "border-blue-700 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30"
                    : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 hover:border-zinc-300 dark:hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {tier.shortNameFa}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {formatTomans(tier.pricePer10MinTomans)} / ۱۰ دقیقه
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-2 tabular-nums">
                  <span className="text-2xl font-bold text-zinc-950 dark:text-white">
                    {balance.toLocaleString("fa-IR")}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    توکن باقی‌مانده ({formatMinutesFromTokens(balance)})
                  </span>
                </div>
                <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-5">
                  {tier.descriptionFa}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pricing Table Comparison */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              بسته‌های شارژ {BILLING_TIERS[selectedTier].nameFa}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              نرخ هر ۱٬۰۰۰ توکن (۱۰ دقیقه فایل صوتی):{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                {formatTomans(BILLING_TIERS[selectedTier].pricePer10MinTomans)}
              </span>
            </p>
          </div>

          <div
            role="tablist"
            aria-label="انتخاب نوع بسته"
            className="inline-flex items-center gap-0.5 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg self-start sm:self-auto"
          >
            {BILLING_TIER_LIST.map((tier) => {
              const active = selectedTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTier(tier.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 shadow-xs"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {tier.shortNameFa}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {tierPackages.map((pkg) => (
            <article
              key={pkg.id}
              className={`flex flex-col justify-between p-5 rounded-xl border transition-colors ${
                pkg.popular
                  ? "border-blue-700 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/20"
                  : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {pkg.titleFa}
                  </h3>
                  {pkg.popular && (
                    <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                      پیشنهادی
                    </span>
                  )}
                </div>

                <div className="mt-4 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-2xl font-bold text-zinc-950 dark:text-white">
                    {pkg.priceTomans.toLocaleString("fa-IR")}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    تومان
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                  <span>{pkg.tokens.toLocaleString("fa-IR")} توکن</span>
                  <span aria-hidden="true">·</span>
                  <span>{pkg.minutes.toLocaleString("fa-IR")} دقیقه خروجی صوتی</span>
                </div>

                <div
                  dir="ltr"
                  className="mt-3 text-[11px] font-mono text-zinc-400 dark:text-zinc-500 text-right truncate"
                >
                  SKU: {pkg.id}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleStartPurchase(pkg)}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>پرداخت از کافه بازار</span>
              </button>
            </article>
          ))}
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            گردش توکن و تراکنش‌ها
          </h2>
        </div>

        {wallet.transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            هنوز تراکنشی ثبت نشده است.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[360px] overflow-y-auto">
            {wallet.transactions.map((tx) => {
              const isCredit = tx.tokensDelta >= 0;
              return (
                <div
                  key={tx.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-6 py-3.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                      {tx.descriptionFa}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-zinc-500 dark:text-zinc-400 mt-0.5">
                      <span>{BILLING_TIERS[tx.tier].shortNameFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatPersianDate(tx.createdAt)}</span>
                      {tx.reference && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-mono">
                            #{tx.reference}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 tabular-nums">
                    {tx.amountTomans > 0 && (
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {formatTomans(tx.amountTomans)}
                      </span>
                    )}
                    <span
                      dir="ltr"
                      className={`font-mono font-semibold ${
                        isCredit
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {isCredit ? "+" : ""}
                      {tx.tokensDelta.toLocaleString("en-US")} توکن
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cafe Bazaar Checkout / Verification Modal */}
      {checkoutPkg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bazaar-checkout-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isVerifying) {
              setCheckoutPkg(null);
            }
          }}
        >
          <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h2
                  id="bazaar-checkout-title"
                  className="text-base font-bold text-zinc-900 dark:text-zinc-100"
                >
                  پرداخت درون‌برنامه‌ای کافه بازار
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {checkoutPkg.titleFa} · {formatTomans(checkoutPkg.priceTomans)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPkg(null)}
                aria-label="بستن"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Summary */}
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">بسته انتخابی</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {checkoutPkg.tokens.toLocaleString("fa-IR")} توکن ({checkoutPkg.minutes.toLocaleString("fa-IR")} دقیقه)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">مبلغ قابل پرداخت</span>
                  <span className="font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {formatTomans(checkoutPkg.priceTomans)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">شناسه محصول در کافه بازار</span>
                  <span dir="ltr" className="font-mono text-zinc-700 dark:text-zinc-300">
                    {checkoutPkg.id}
                  </span>
                </div>
              </div>

              {/* Runtime Notice */}
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 leading-6">
                <Smartphone className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0 mt-1" />
                <div>
                  پرداخت مستقیم با اپلیکیشن کافه بازار فقط داخل نسخه اندروید منتشرشده در کافه بازار (متصل به کتابخانه Poolakey) اجرا می‌شود. اگر در حال تست API هستید، رسید خرید (`Purchase Token`) را پایین وارد کنید تا از طریق سرور اعتبارسنجی شود.
                </div>
              </div>

              {!bazaarStatus.configured && (
                <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 leading-6">
                  کلیدهای اتصال فروشنده کافه بازار (`BAZAAR_PACKAGE_NAME`، `BAZAAR_CLIENT_ID`، `BAZAAR_CLIENT_SECRET`، `BAZAAR_REFRESH_TOKEN`) هنوز در تنظیمات Secrets سرور وارد نشده‌اند. تا پیش از تنظیم این مقادیر، تأیید پرداخت واقعی انجام نمی‌شود.
                </div>
              )}

              {/* Manual Purchase Token Verification Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!purchaseTokenInput.trim()) return;
                  verifyWithServer(checkoutPkg, purchaseTokenInput);
                }}
                className="space-y-3"
              >
                <div>
                  <label
                    htmlFor="bazaar-purchase-token"
                    className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    اعتبارسنجی رسید خرید کافه بازار (Purchase Token)
                  </label>
                  <input
                    id="bazaar-purchase-token"
                    dir="ltr"
                    type="text"
                    value={purchaseTokenInput}
                    onChange={(e) => setPurchaseTokenInput(e.target.value)}
                    placeholder="e.g. aBcDeFg123456..."
                    className="w-full px-3 py-2 text-xs font-mono text-zinc-900 dark:text-zinc-100 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-blue-700 dark:focus:border-blue-500"
                  />
                </div>

                {checkoutError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 flex items-start gap-2 text-xs text-red-800 dark:text-red-200 leading-6"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                {checkoutSuccess && (
                  <div
                    role="status"
                    className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200 leading-6"
                  >
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{checkoutSuccess}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutPkg(null)}
                    className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                  >
                    بستن
                  </button>
                  <button
                    type="submit"
                    disabled={isVerifying || !purchaseTokenInput.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 disabled:text-zinc-500 dark:disabled:text-zinc-400 rounded-lg transition-colors cursor-pointer"
                  >
                    {isVerifying && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>استعلام و شارژ توکن</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
