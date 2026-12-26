// Trazos de 24×24 dibujados para la app.
import { raw } from './dom.js';

const PATHS = {
  inicio: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', recetario: 'M6 3v7a3 3 0 0 0 3 3v8M12 3v7a3 3 0 0 1-3 3M9 3v6M17 21V3c-3 2-4 6-4 10h4',
  comunidad: 'M8.500 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M17 14c3 .5 5 2.500 5 6',
  medio: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 12.500h7M7 16h4', mas: 'M5 12h.01M12 12h.01M19 12h.01', libro: 'M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14',
  lugar: 'M12 21s7-6.500 7-12a7 7 0 1 0-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', cuenta: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.500 3.500-7 8-7s8 2.500 8 7',
  corazon: 'M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500c0 3-2 6.500-9 11.500z', guardar: 'M6 4h12v17l-6-4.500L6 21z', buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
  flecha: 'M5 12h14M13 6l6 6-6 6', atras: 'M19 12H5M11 6l-6 6 6 6', arriba: 'M12 19V5M6 11l6-6 6 6', abajo: 'M12 5v14M6 13l6 6 6-6', cerrar: 'M6 6l12 12M18 6 6 18', candado: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  estrella: 'M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17l-5.300 3 1.100-6-4.400-4.200 6-.8z', lapiz: 'M4 20l1-4L16.500 4.500l3 3L8 19zM14.500 6.500l3 3', copiar: 'M9 9h11v11H9zM5 15H4V4h11v1', ojo: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  oculto: 'M4 4l16 16M9.500 5.500A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.800M6 7.500A18 18 0 0 0 2 12s4 7 10 7c1.500 0 3-.4 4.200-1', basura: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', agregar: 'M12 5v14M5 12h14',
  foto: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.01', campana: 'M6 17V10a6 6 0 0 1 12 0v7l2 2H4zM10 21h4', regalo: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-4-6-1.500C6 7 9 7 12 7zM12 7c2-4 6-4 6-1.500C18 7 15 7 12 7z',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2', alerta: 'M12 4l9 16H3zM12 10v4M12 17h.01', reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', descargar: 'M12 4v11M7 11l5 5 5-5M4 20h16', enviar: 'M4 12 20 4l-5 16-3.500-6.500z',
  deshacer: 'M8 6 4 10l4 4M4 10h10a5 5 0 0 1 0 10h-3', rehacer: 'M16 6l4 4-4 4M20 10H10a5 5 0 0 0 0 10h3', telefono: 'M7 3h10v18H7zM11 18h2', computadora: 'M3 5h18v11H3zM8 20h8M12 16v4', mover: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01', externo: 'M14 4h6v6M20 4 10 14M18 14v6H4V6h6', listo: 'M5 12.500l4.500 4.500L19 7.500', bandera: 'M5 21V4h12l-2 4 2 4H5',
  tienda: 'M5 8h14l1 13H4zM8.500 11V7a3.500 3.500 0 0 1 7 0v4', carrito: 'M2 4h3l2.500 11h10.500l2-8H6M9 20h.01M17 20h.01',
  ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', salir: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
};
export const icon = (name, className = '') => raw(`<svg class="icono ${className}" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name] ?? PATHS.estrella}"/></svg>`);
