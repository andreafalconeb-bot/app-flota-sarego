// Encabezados CORS compartidos por las Edge Functions que se llaman
// desde el navegador (supabase.functions.invoke) — el proyecto de
// Supabase corre en otro origen que la app (Cloudflare Workers), así que
// el navegador manda un preflight OPTIONS antes del POST real. Sin estos
// encabezados en TODAS las respuestas (incluidas las de error) el
// preflight lo rechaza y el POST nunca sale — eso aparece del lado del
// cliente como "Failed to send a request to the Edge Function", sin
// ningún detalle útil (fue justo lo que pasó acá: la función se
// desplegó bien, pero cada respuesta le faltaba esto).
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
