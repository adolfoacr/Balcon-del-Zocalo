// Lo que comparten los cobros de Stripe y los de Apple: secretos, base de datos, sesión y permisos de origen.
type Json = Record<string, any>;
export type User = { id: string; email: string; email_confirmed_at?: string };

export const env = (name: string): string => (globalThis as any).Deno?.env.get(name) ?? '';

export const database = async (fn: string, args: Json): Promise<any> => {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`database_${fn}: ${text}`);
  return text ? JSON.parse(text) : null;
};

export const signedInUser = async (request: Request): Promise<User | null> => {
  const response = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: request.headers.get('Authorization') ?? '' },
  });
  return response.ok ? await response.json() : null;
};

// Dentro de las apps de iPhone y Android las páginas no vienen de una dirección web, sino de estas.
const PHONE_ORIGINS = ['capacitor://localhost', 'https://localhost'];
export const allowedOrigins = () => env('APP_URL').split(',').map((url) => url.trim()).filter(Boolean);
export const corsHeaders = (origin: string) => ({
  'Access-Control-Allow-Origin': PHONE_ORIGINS.includes(origin) || allowedOrigins().some((url) => new URL(url).origin === origin) ? origin : 'null',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
