package ir.avanegar.studio

import android.content.pm.PackageManager
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import ir.cafebazaar.poolakey.Connection
import ir.cafebazaar.poolakey.ConnectionState
import ir.cafebazaar.poolakey.Payment
import ir.cafebazaar.poolakey.config.PaymentConfiguration
import ir.cafebazaar.poolakey.config.SecurityCheck
import ir.cafebazaar.poolakey.request.PurchaseRequest

@CapacitorPlugin(name = "BazaarBilling")
class BazaarBillingPlugin : Plugin() {

    private var payment: Payment? = null
    private var paymentConnection: Connection? = null

    private fun isBazaarInstalled(): Boolean {
        return try {
            context.packageManager.getPackageInfo("com.farsitel.bazaar", 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        }
    }

    private fun ensurePaymentInstance(): Payment? {
        payment?.let { return it }

        val rsaKey = BuildConfig.BAZAAR_RSA_PUBLIC_KEY.trim()
        val securityCheck = if (rsaKey.isNotEmpty()) {
            SecurityCheck.Enable(rsaPublicKey = rsaKey)
        } else if (BuildConfig.DEBUG) {
            SecurityCheck.Disable
        } else {
            return null
        }

        val config = PaymentConfiguration(localSecurityCheck = securityCheck)
        val instance = Payment(context = context.applicationContext, config = config)
        payment = instance
        return instance
    }

    private fun withConnectedPayment(
        call: PluginCall,
        onReady: (Payment) -> Unit
    ) {
        if (!isBazaarInstalled()) {
            call.reject("برنامه کافه بازار روی این گوشی نصب نیست. لطفاً ابتدا کافه بازار را نصب کنید.")
            return
        }

        val instance = ensurePaymentInstance()
        if (instance == null) {
            call.reject("کلید عمومی RSA کافه بازار (BAZAAR_RSA_PUBLIC_KEY) در نسخه انتشار تنظیم نشده است.")
            return
        }

        val currentConnection = paymentConnection
        if (currentConnection != null && currentConnection.getState() is ConnectionState.Connected) {
            onReady(instance)
            return
        }

        try {
            currentConnection?.disconnect()
        } catch (_: Exception) {
            // Safe cleanup before reconnecting
        }

        var handled = false
        paymentConnection = instance.connect {
            connectionSucceed {
                if (!handled) {
                    handled = true
                    onReady(instance)
                }
            }
            connectionFailed { throwable ->
                if (!handled) {
                    handled = true
                    call.reject(
                        throwable.localizedMessage
                            ?: "اتصال به سرویس پرداخت کافه بازار برقرار نشد."
                    )
                }
            }
            disconnected {
                paymentConnection = null
            }
        }
    }

    @PluginMethod
    fun isConnected(call: PluginCall) {
        val ret = JSObject()
        val installed = isBazaarInstalled()
        val connected = paymentConnection?.getState() is ConnectionState.Connected
        ret.put("bazaarInstalled", installed)
        ret.put("connected", installed && connected)
        call.resolve(ret)
    }

    @PluginMethod
    fun purchaseProduct(call: PluginCall) {
        val productId = call.getString("productId")?.trim().orEmpty()
        val payload = call.getString("payload")?.trim().orEmpty()

        if (productId.isEmpty()) {
            call.reject("شناسه محصول (SKU) ارسال نشده است.")
            return
        }

        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("در حال حاضر امکان باز کردن صفحه پرداخت وجود ندارد.")
            return
        }

        currentActivity.runOnUiThread {
            withConnectedPayment(call) { paymentClient ->
                val request = PurchaseRequest(
                    productId = productId,
                    payload = payload,
                    dynamicPriceToken = null
                )

                var settled = false
                paymentClient.purchaseProduct(
                    registry = currentActivity.activityResultRegistry,
                    request = request
                ) {
                    purchaseFlowBegan {
                        // Bazaar billing dialog opened
                    }
                    failedToBeginFlow { throwable ->
                        if (!settled) {
                            settled = true
                            call.reject(
                                throwable.localizedMessage
                                    ?: "شروع پرداخت در کافه بازار ناموفق بود."
                            )
                        }
                    }
                    purchaseSucceed { purchaseEntity ->
                        if (!settled) {
                            settled = true
                            val result = JSObject().apply {
                                put("purchaseToken", purchaseEntity.purchaseToken)
                                put("orderId", purchaseEntity.orderId)
                                put("productId", purchaseEntity.productId)
                                put("developerPayload", purchaseEntity.payload)
                                put("purchaseTime", purchaseEntity.purchaseTime)
                                put("purchaseState", purchaseEntity.purchaseState.name)
                            }
                            call.resolve(result)
                        }
                    }
                    purchaseCanceled {
                        if (!settled) {
                            settled = true
                            call.reject("پرداخت توسط کاربر لغو شد.", "USER_CANCELED")
                        }
                    }
                    purchaseFailed { throwable ->
                        if (!settled) {
                            settled = true
                            call.reject(
                                throwable.localizedMessage
                                    ?: "خطا در انجام پرداخت درون‌برنامه‌ای کافه بازار."
                            )
                        }
                    }
                }
            }
        }
    }

    @PluginMethod
    fun consumeProduct(call: PluginCall) {
        val purchaseToken = call.getString("purchaseToken")?.trim().orEmpty()
        if (purchaseToken.isEmpty()) {
            call.reject("توکن خرید (purchaseToken) ارسال نشده است.")
            return
        }

        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("در حال حاضر امکان ارتباط با کافه بازار وجود ندارد.")
            return
        }

        currentActivity.runOnUiThread {
            withConnectedPayment(call) { paymentClient ->
                var settled = false
                paymentClient.consumeProduct(purchaseToken = purchaseToken) {
                    consumeSucceed {
                        if (!settled) {
                            settled = true
                            val ret = JSObject()
                            ret.put("consumed", true)
                            call.resolve(ret)
                        }
                    }
                    consumeFailed { throwable ->
                        if (!settled) {
                            settled = true
                            call.reject(
                                throwable.localizedMessage
                                    ?: "مصرف توکن خرید در کافه بازار ناموفق بود."
                            )
                        }
                    }
                }
            }
        }
    }

    @PluginMethod
    fun getPurchasedProducts(call: PluginCall) {
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("در حال حاضر امکان بررسی خریدهای قبلی وجود ندارد.")
            return
        }

        currentActivity.runOnUiThread {
            withConnectedPayment(call) { paymentClient ->
                var settled = false
                paymentClient.getPurchasedProducts {
                    querySucceed { purchasedProducts ->
                        if (!settled) {
                            settled = true
                            val list = JSArray()
                            purchasedProducts.forEach { entity ->
                                val item = JSObject().apply {
                                    put("purchaseToken", entity.purchaseToken)
                                    put("orderId", entity.orderId)
                                    put("productId", entity.productId)
                                    put("developerPayload", entity.payload)
                                    put("purchaseTime", entity.purchaseTime)
                                    put("purchaseState", entity.purchaseState.name)
                                }
                                list.put(item)
                            }
                            val ret = JSObject()
                            ret.put("purchases", list)
                            call.resolve(ret)
                        }
                    }
                    queryFailed { throwable ->
                        if (!settled) {
                            settled = true
                            call.reject(
                                throwable.localizedMessage
                                    ?: "دریافت فهرست خریدهای قبلی ناموفق بود."
                            )
                        }
                    }
                }
            }
        }
    }

    override fun handleOnDestroy() {
        try {
            paymentConnection?.disconnect()
        } catch (_: Exception) {
            // Ignore cleanup errors on destroy
        }
        paymentConnection = null
        super.handleOnDestroy()
    }
}
