// Configuración pública de la app. Aquí nunca van claves secretas: las de Stripe viven en los secretos de Supabase.
const serviceConfig = JSON.parse(document.getElementById('service-config')?.textContent || '{}');

const nativePlatform = () => { const platform = globalThis.Capacitor?.getPlatform?.(); return platform === 'ios' || platform === 'android' ? platform : 'web'; };
const channel = new URLSearchParams(location.search).get('canal') ?? nativePlatform();

export const config = {
  appName: 'I+D Balcón',
  service: serviceConfig,
  channel,
  demo: serviceConfig.demo === true || new URLSearchParams(location.search).has('demo'),
  // En iPhone, Apple exige su propia compra integrada y no admite códigos externos que abran contenido.
  features: { stripe: channel === 'web', offers: channel === 'web', apple: channel === 'ios', plans: channel === 'web' || channel === 'ios' },
  address: 'Av. 5 de Mayo 61, Centro Histórico, Ciudad de México',
};
// La dirección se toma de donde esté publicada la app: al mudar de alojamiento no hay nada que cambiar.
// La app de iPhone trae sus propios archivos, así que lleva anotada la dirección pública (iphone/preparar.mjs).
export const appURL = () => serviceConfig.web ?? location.origin + location.pathname;
