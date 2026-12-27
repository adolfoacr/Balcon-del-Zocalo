#!/usr/bin/env bash
# Instala la app en el Android que esté encendido y la prueba. Uso: tests/android.sh <nivel de API>   (ver .github/workflows/android.yml)
set -euo pipefail
api=$1
app=com.balcondelzocalo.idbalcon
capturas=android/capturas
mkdir -p "$capturas"

foto() { adb exec-out screencap -p > "$capturas/$1.png"; }
abrir() { adb shell am force-stop $app; adb logcat -c; adb shell am start -W -n $app/.MainActivity > /dev/null; sleep "$1"; }
# Android anota por qué terminó cada proceso: cierre propio, falta de memoria, otra app que se actualizó.
por_que_se_cerro() {
  echo '--- Por qué se cerró'; adb shell dumpsys activity exit-info $app | grep -E 'timestamp|reason|description|importance' | head -40
  adb logcat -d -b events | grep -E "am_(kill|proc_died|anr|crash|low_memory)" | grep -E "$app|webview|low_memory" | tail -20
  adb logcat -d | grep -iE "WebViewUpdate|WebViewFactory|lowmemorykiller: Kill|chromium.*(gone|FATAL)|ANR in|Killing .*($app|webview)" | cut -c1-300 | tail -30
}
sigue_abierta() {
  if adb logcat -d -b crash | grep -q "$app"; then adb logcat -d -b crash | tail -60; echo 'La app se cerró sola'; exit 1; fi
  if adb logcat -d | grep "ANR in $app"; then echo 'La app dejó de responder'; exit 1; fi
  adb shell pidof $app > /dev/null || { echo 'La app no está abierta'; por_que_se_cerro || true; exit 1; }
}

echo "Navegador interno: $(adb shell dumpsys webviewupdate | grep -m1 'Current WebView package')"

# Recién encendido, el teléfono virtual va lento y a veces avisa que otra app suya no responde. Lo de esta app se revisa en sigue_abierta.
adb shell settings put global hide_error_dialogs 1

# El navegador interno pide unas letras a los Servicios de Google. En versiones de 2023, como la de este Android 14, deja esa conexión
# abierta, y si los servicios se reinician Android cierra también la app («DEPENDENCY DIED»). Le pasa a cualquier app con navegador
# interno y no se puede evitar desde aquí. Recién encendido el teléfono se reinician casi siempre: se espera a que acaben.
servicios() { adb shell pidof com.google.android.gms.persistent || true; }
antes=; quietos=0
for _ in $(seq 60); do
  ahora=$(servicios); if [ -n "$ahora" ] && [ "$ahora" = "$antes" ]; then quietos=$((quietos + 1)); else quietos=0; fi
  antes=$ahora; [ "$quietos" -ge 12 ] && break; sleep 5
done
echo "Servicios de Google sin reiniciarse: $((quietos * 5)) segundos"

# 1. La versión real, como la de Play Store: abre, no se cierra y muestra lo publicado.
adb install -r "$(find apps -name app-release.apk)"
abrir 25; foto 0-version-real; sigue_abierta
# El navegador interno tarda en decir qué hay en la página: la primera respuesta puede venir vacía.
esperado=$([ "$api" -le 30 ] && echo 'Falta actualizar tu teléfono' || echo 'Recetario')
for _ in $(seq 12); do
  adb shell uiautomator dump /sdcard/ventana.xml > /dev/null 2>&1 || true
  pantalla=$(adb shell cat /sdcard/ventana.xml)
  if grep -q "$esperado" <<< "$pantalla"; then break; fi
  sleep 3
done
adb uninstall $app > /dev/null

# Este Android trae un navegador interno de 2020: debe explicar qué hacer en vez de quedarse en blanco.
if [ "$api" -le 30 ]; then
  grep -q "$esperado" <<< "$pantalla" || { echo "$pantalla" | head -c 3000; exit 1; }
  echo 'Con un navegador interno viejo, la app pide actualizarlo'; exit 0
fi
grep -q "$esperado" <<< "$pantalla" || { echo "$pantalla" | head -c 3000; echo 'No se ve la barra de secciones'; exit 1; }

# 2. La demostración: recorridos completos sin tocar la base.
adb install -r "$(find apps -name app-debug.apk)"
adb logcat -G 16M; adb logcat -c
node --test tests/android.test.mjs || {
  echo '--- Cierres de la app'; adb logcat -d -b crash | tail -80
  por_que_se_cerro || true
  echo '--- Mensajes de la página'; adb logcat -d | grep -E 'Capacitor/Console' | cut -c1-300 | tail -40; exit 1
}
sigue_abierta
