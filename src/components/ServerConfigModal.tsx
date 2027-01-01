import React, { useState } from "react";
import { AlertCircle, Check, Loader2, Server, X } from "lucide-react";
import {
  getApiBaseUrl,
  isValidApiBaseUrl,
  saveApiBaseUrl,
} from "../utils/api.ts";

interface ServerConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (newUrl: string) => void;
}

export const ServerConfigModal: React.FC<ServerConfigModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const [urlInput, setUrlInput] = useState<string>(() => getApiBaseUrl());
  const [isTesting, setIsTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleaned = urlInput.trim().replace(/\/+$/, "");
    if (!isValidApiBaseUrl(cleaned)) {
      setErrorMsg(
        "لطفاً یک آدرس معتبر HTTPS وارد کنید (مثال: https://your-app.run.app)."
      );
      return;
    }

    setIsTesting(true);
    try {
      const res = await fetch(`${cleaned}/api/bazaar/status`, {
        method: "GET",
      });
      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok || !contentType.toLowerCase().includes("application/json")) {
        throw new Error(
          "این آدرس پاسخ معتبر سرور آوانگار را برنگرداند. آدرس منتشرشده برنامه را بررسی کنید."
        );
      }

      saveApiBaseUrl(cleaned);
      setSuccessMsg("اتصال به سرور با موفقیت تأیید و ذخیره شد.");
      onSaved(cleaned);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "برقراری ارتباط با این آدرس ناموفق بود."
      );
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="server-config-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isTesting) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <h2
              id="server-config-title"
              className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
            >
              تنظیم آدرس سرور آوانگار
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-6">
            برای تولید نریشن صوتی، شنیدن نمونه صداها و تأیید پرداخت کافه بازار داخل نسخه اندروید، نشانی HTTPS سرور منتشرشده برنامه را وارد کنید.
          </p>

          <div>
            <label
              htmlFor="api-base-url-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              آدرس سرور (HTTPS)
            </label>
            <input
              id="api-base-url-input"
              dir="ltr"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://your-published-app.run.app"
              className="w-full px-3 py-2 text-xs font-mono text-zinc-900 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-blue-700 dark:focus:border-blue-500"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 flex items-start gap-2 text-xs text-red-800 dark:text-red-200 leading-6"
            >
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200 leading-6"
            >
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            >
              بستن
            </button>
            <button
              type="submit"
              disabled={isTesting || !urlInput.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 disabled:text-zinc-500 dark:disabled:text-zinc-400 rounded-lg transition-colors cursor-pointer"
            >
              {isTesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>بررسی اتصال و ذخیره</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
