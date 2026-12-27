// Configuración pública de la app. Aquí nunca van claves secretas: las de Stripe viven en los secretos de Supabase.
const serviceConfig = JSON.parse(document.getElementById('service-config')?.textContent || '{}');

const nativePlatform = () => { const platform = globalThis.Capacitor?.getPlatform?.(); return platform === 'ios' || platform === 'android' ? platform : 'web'; };
const channel = new URLSearchParams(location.search).get('canal') ?? nativePlatform();

export const config = {
  appName: 'I+D Balcón',
  service: serviceConfig,
  channel,
  demo: serviceConfig.demo === true || new URLSearchParams(location.search).has('demo'),
  // Todo el contenido es gratis. Los QR de descuento se encienden cuando haya una Tienda donde usarlos.
  features: { offers: false },
  address: 'Av. 5 de Mayo 61, Centro Histórico, Ciudad de México',
  // Responsable ante la ley. Mientras falte un dato, los textos legales avisan que son preliminares. No se inventan:
  // los da el restaurante. El correo de contacto se escribe en el panel, en «Libro y marca». `updated` cambia con cada edición de esos textos.
  legal: { company: '', address: '', phone: '', updated: '26 de diciembre de 2026' },
};
// La dirección se toma de donde esté publicada la app: al mudar de alojamiento no hay nada que cambiar.
// Las apps de teléfono traen sus propios archivos, así que llevan anotada la dirección pública (scripts/preparar-app.mjs).
export const appURL = () => serviceConfig.web ?? location.origin + location.pathname;
