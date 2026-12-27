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
import java.nio.file.Files;
import java.nio.file.Path;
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
        try {
            Files.write(pending(), Base64.decode(call.getString("data"), Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException error) {
            call.reject("The file could not be prepared", error);
            return;
        }
        // Mientras la persona elige el lugar, Android guarda la llamada entera y cierra la app si pasa de 1 MB.
        call.getData().remove("data");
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

    private Path pending() {
        return getContext().getCacheDir().toPath().resolve("descarga-pendiente");
    }

    @ActivityCallback
    private void onPlaceChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || place == null) {
            pending().toFile().delete();
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        writer.execute(() -> write(call, place));
    }

    private void write(PluginCall call, Uri place) {
        // «wt» vacía el archivo si la persona eligió reemplazar uno: sin la «t», quedarían restos del anterior al final.
        try (OutputStream file = getContext().getContentResolver().openOutputStream(place, "wt")) {
            if (file == null) throw new IOException("The chosen place cannot be written");
            Files.copy(pending(), file);
            call.resolve(new JSObject().put("saved", true));
        } catch (IOException | RuntimeException error) {
            call.reject("The file could not be saved", new Exception(error));
        } finally {
            pending().toFile().delete();
        }
    }

    @Override
    protected void handleOnDestroy() {
        writer.shutdown();
    }
}
