package com.balcondelzocalo.idbalcon;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Guarda un archivo donde la persona elija. Dentro de una app, Android no descarga los archivos que arma la página.
 * No necesita permisos: el sistema abre su propia ventana de «Guardar» y da acceso solo a ese archivo.
 */
@CapacitorPlugin(name = "Descargas")
public class DescargasPlugin extends Plugin {

    private final ExecutorService writer = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void save(PluginCall call) {
        if (call.getString("name") == null || call.getString("data") == null) {
            call.reject("name and data are required");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        try {
            startActivityForResult(call, intent, "onPlaceChosen");
        } catch (ActivityNotFoundException error) {
            call.reject("No app can save files", error);
        }
    }

    @ActivityCallback
    private void onPlaceChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || place == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        writer.execute(() -> write(call, place));
    }

    private void write(PluginCall call, Uri place) {
        try (OutputStream file = getContext().getContentResolver().openOutputStream(place)) {
            if (file == null) throw new IOException("The chosen place cannot be written");
            file.write(Base64.decode(call.getString("data"), Base64.DEFAULT));
            call.resolve(new JSObject().put("saved", true));
        } catch (IOException | RuntimeException error) {
            call.reject("The file could not be saved", new Exception(error));
        }
    }

    @Override
    protected void handleOnDestroy() {
        writer.shutdown();
    }
}
