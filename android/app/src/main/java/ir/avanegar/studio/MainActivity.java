package ir.avanegar.studio;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BazaarBillingPlugin.class);
        registerPlugin(OfflineVoicesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
