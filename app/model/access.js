// Fechas de acceso. En los pagos de Stripe y de Apple, `expires_at` lleva un día de margen (RENEWAL_MARGIN en
// supabase/functions/_compartido) para no cortar el acceso si el aviso de renovación tarda. Los regalos y cortesías no.
const DAY = 86_400_000;
const PAID = ['stripe', 'apple'];

// La fecha que se le muestra a la persona: el día del cobro o del corte, sin el margen y nunca en el pasado,
// porque las compras de prueba de Apple no llevan margen y un acceso pagado puede estar dentro del suyo.
export const accessEnd = ({ source, expires_at: end }, now = Date.now()) => {
  if (!end || !PAID.includes(source)) return end;
  return new Date(Math.max(new Date(end).getTime() - DAY, now)).toISOString();
};
// Lo que guarda el servidor para un periodo pagado que termina en `end`. Lo usa la demostración.
export const withMargin = (end) => new Date(new Date(end).getTime() + DAY).toISOString();
