# Edge Functions de Cuídalo IA (base propia)

Andrea, 1/ene/2027: Cuídalo IA tiene su base (`cuidalo-ia`, `odtyyqspedrukvbkmisb`). Estas
son sus funciones, adaptadas de las del repo retail: una sola app, el personal del
distribuidor es una copia de la B2B (`b2b_usuarios` con nombre y correo) y la clave del
correo está en el Vault (`_shared/claveCorreo.ts`). Sin JWT: flota-gps, flota-alerta,
flota-resumen-ia y recuperar-clave.

## Publicación

Se publican solas al unir a `main` un cambio en `supabase/` (workflow
`supabase-funciones.yml`, o a mano con una función). Usa el secreto
`SUPABASE_ACCESS_TOKEN` de este repositorio (lo creó Andrea el 1/ene/2027, sin
permisos de base de datos). `verify_jwt` de cada función va en `supabase/config.toml`.
