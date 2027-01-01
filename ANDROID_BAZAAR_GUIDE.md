# راهنمای ساخت APK / AAB و انتشار «آوانگار» در کافه بازار

کتابخانه اندروید **Capacitor 8** و کتابخانه رسمی پرداخت درون‌برنامه‌ای کافه بازار (**Poolakey 2.2.0**) به پروژه اضافه شده‌اند.

## ساختار اضافه‌شده
- `capacitor.config.ts`: پیکربندی پروژه اندروید (`ir.avanegar.studio`)
- `src/native/bazaarBilling.ts`: پل ارتباطی تایپ‌شده بین وب و کتابخانه اندروید کافه بازار (`purchaseProduct`, `consumeProduct`, `getPurchasedProducts`)
- `android/app/src/main/java/ir/avanegar/studio/BazaarBillingPlugin.kt`: پلاگین بومی Kotlin متصل به **Poolakey 2.2.0**
- `android/app/src/main/java/ir/avanegar/studio/MainActivity.java`: ثبت پلاگین پیش از `super.onCreate`
- `android/app/build.gradle`: وابستگی Poolakey و خواندن ایمن `BAZAAR_RSA_PUBLIC_KEY` از `local.properties`
- `android/app/src/main/AndroidManifest.xml`: مجوز ضبط صدا (`RECORD_AUDIO`)، اعلان `<queries>` برای `com.farsitel.bazaar` (اندروید ۱۱+) و اجبار HTTPS (`usesCleartextTraffic="false"`)

## ساخت خودکار فایل APK در GitHub (بدون نیاز به Android Studio)
فایل `.github/workflows/build-android-apk.yml` به پروژه اضافه شده است:
1. پس از انتقال پروژه به GitHub، به تب **Actions** بروید و workflow با نام **Build Android APK** را باز کنید (روی هر Push به شاخه `main`/`master` یا با زدن **Run workflow** به‌صورت دستی اجرا می‌شود).
2. پس از پایان اجرا، از بخش **Artifacts** فایل **`avanegar-debug-apk`** را دانلود و از حالت زیپ خارج کنید تا فایل `app-debug.apk` را روی گوشی نصب نمایید.
3. برای ساخت **نسخه نهایی امضاشده (APK و AAB)** مخصوص انتشار در کافه بازار، در تنظیمات مخزن GitHub (**Settings → Secrets and variables → Actions**) این مقادیر را ثبت کنید:
   - `BAZAAR_RSA_PUBLIC_KEY` (کلید عمومی RSA کافه بازار)
   - `ANDROID_KEYSTORE_BASE64` (فایل keystore تبدیل‌شده به base64)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
   با ثبت این ۵ مقدار، در هر اجرا خروجی امضاشده در artifact با نام **`avanegar-release-bazaar`** آماده دانلود می‌شود.

## مراحل ساخت دستی با Android Studio (اختیاری)
1. پروژه را به **GitHub** منتقل کرده و روی سیستم خود کلون کنید.
2. دستورهای زیر را اجرا کنید:
   ```bash
   npm install
   npm run android:sync
   ```
3. در پوشه `android/local.properties` (که نباید در Git کامیت شود)، کلید عمومی RSA برنامه را از پیشخوان توسعه‌دهندگان کافه بازار اضافه کنید:
   ```properties
   BAZAAR_RSA_PUBLIC_KEY=YOUR_BAZAAR_RSA_PUBLIC_KEY
   ```
4. پروژه را با **Android Studio** باز کنید (`npm run android:open`) و پس از همگام‌سازی Gradle، از منوی **Build → Generate Signed Bundle / APK** خروجی امضاشده **APK** یا **AAB** بگیرید.
5. **مهم درباره سرور API:** چون تولید صدا و تأیید پرداخت روی سرور Express (`/api/*`) انجام می‌شود، در سرور نهایی متغیرهای زیر را تنظیم کنید:
   - `GEMINI_API_KEY`
   - `BAZAAR_PACKAGE_NAME=ir.avanegar.studio`
   - `BAZAAR_CLIENT_ID`
   - `BAZAAR_CLIENT_SECRET`
   - `BAZAAR_REFRESH_TOKEN`
   و برای اینکه نسخه APK مستقیماً با سرور منتشرشده ارتباط بگیرد، می‌توانید در `capacitor.config.ts` آدرس `server.url` را روی دامنه HTTPS سرور خود تنظیم کنید (و در زمان تست محلی از آن بدون این خط استفاده کنید).

## شناسه‌های محصول (SKU) برای ثبت در پیشخوان کافه بازار
همه محصولات را از نوع **مصرفی (Consumable)** تعریف کنید:
- `avanegar_single_1000` — ۳۰٬۰۰۰ تومان (۱٬۰۰۰ توکن / ۱۰ دقیقه تک‌گوینده)
- `avanegar_single_3000` — ۹۰٬۰۰۰ تومان (۳٬۰۰۰ توکن / ۳۰ دقیقه تک‌گوینده)
- `avanegar_single_6000` — ۱۸۰٬۰۰۰ تومان (۶٬۰۰۰ توکن / ۶۰ دقیقه تک‌گوینده)
- `avanegar_dialogue_1000` — ۵۰٬۰۰۰ تومان (۱٬۰۰۰ توکن / ۱۰ دقیقه دو گوینده)
- `avanegar_dialogue_3000` — ۱۵۰٬۰۰۰ تومان (۳٬۰۰۰ توکن / ۳۰ دقیقه دو گوینده)
- `avanegar_custom_1000` — ۸۰٬۰۰۰ تومان (۱٬۰۰۰ توکن / ۱۰ دقیقه صدای اختصاصی)
- `avanegar_custom_3000` — ۲۴۰٬۰۰۰ تومان (۳٬۰۰۰ توکن / ۳۰ دقیقه صدای اختصاصی)

## بسته‌های صدای آفلاین (قابل دانلود)
- پلاگین بومی `android/app/src/main/java/ir/avanegar/studio/OfflineVoicesPlugin.kt` برای دانلود، ذخیره ایمن در حافظه داخلی برنامه، حذف و پخش آفلاین با موتور `TextToSpeech` اندروید به پروژه اضافه و در `MainActivity.java` ثبت شده است.
- ۴ مدل استاندارد فارسی **Piper** تعریف شده‌اند:
  - `fa_IR-amir-medium`
  - `fa_IR-gyro-medium`
  - `fa_IR-ganji-medium`
  - `fa_IR-ganji_adabi-medium`
- برای فعال‌سازی دانلود واقعی، فایل‌های `.onnx` و `.onnx.json` این مدل‌ها را روی سرور یا CDN HTTPS خودتان با ساختار `fa/fa_IR/<name>/medium/` قرار دهید و نشانی پایه آن را در متغیر `VITE_OFFLINE_VOICES_BASE_URL` (یا داخل تنظیمات مخزن در تب **بسته‌های آفلاین**) وارد کنید.
- برای اجرای مستقیم مدل‌های `.onnx` دانلودشده بدون اینترنت (به‌جای موتور TTS سیستم اندروید)، کتابخانه **Sherpa-ONNX Android AAR** را به `android/app/build.gradle` اضافه کرده و فایل‌های ذخیره‌شده در `filesDir/offline_voices/<packId>/` را به آن پاس دهید.

