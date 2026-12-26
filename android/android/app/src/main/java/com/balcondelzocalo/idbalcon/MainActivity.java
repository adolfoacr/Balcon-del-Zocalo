package com.balcondelzocalo.idbalcon;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(DescargasPlugin.class);
        super.onCreate(savedInstanceState);
        // La app siempre es oscura: la hora y la batería van en blanco aunque el teléfono use el tema claro.
        SystemBarStyle dark = SystemBarStyle.dark(getColor(R.color.carbon));
        EdgeToEdge.enable(this, dark, dark);
    }
}
