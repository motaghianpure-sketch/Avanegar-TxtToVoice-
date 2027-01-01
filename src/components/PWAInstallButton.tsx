import React, { useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall.ts";

interface PWAInstallButtonProps {
  variant?: "header" | "footer";
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "header",
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android / Desktop one-click install prompt
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === "header"
            ? "inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            : "inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>نصب برنامه</span>
      </button>
    );
  }

  // iOS Safari guide in header, or general install guide in footer
  if (variant === "header" && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          variant === "header"
            ? "inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-950/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            : "inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
        }
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>نصب روی گوشی و دسکتاپ</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h2
                id="install-guide-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-100"
              >
                نصب آوانگار به عنوان برنامه
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="بستن"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-zinc-700 dark:text-zinc-300 leading-6">
              <div>
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                  در آیفون و آیپد (Safari)
                </h3>
                <p>
                  ۱. روی دکمه اشتراک‌گذاری (Share) در نوار پایین مرورگر بزنید.
                  <br />
                  ۲. گزینه «Add to Home Screen» را انتخاب و «Add» را لمس کنید.
                </p>
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                  در اندروید (Chrome)
                </h3>
                <p>
                  ۱. منوی سه‌نقطه گوشه مرورگر را باز کنید.
                  <br />
                  ۲. گزینه «Install app» یا «Add to Home screen» را بزنید تا آوانگار مثل یک اپلیکیشن مستقل بدون نوار مرورگر نصب شود.
                </p>
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                  در کامپیوتر (Chrome / Edge)
                </h3>
                <p>
                  روی آیکون نصب داخل نوار آدرس مرورگر کلیک کنید تا برنامه روی دسکتاپ اضافه شود.
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium text-white bg-zinc-900 dark:bg-blue-600 hover:bg-zinc-800 dark:hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
              >
                متوجه شدم
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
