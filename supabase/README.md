# Edge Functions de Cuídalo IA (base propia)

Andrea, 1/ene/2027: Cuídalo IA tiene su base (`cuidalo-ia`, `odtyyqspedrukvbkmisb`). Estas
son sus funciones, adaptadas de las del repo retail: una sola app, el personal del
distribuidor es una copia de la B2B (`b2b_usuarios` con nombre y correo) y la clave del
correo está en el Vault (`_shared/claveCorreo.ts`). Sin JWT: flota-gps, flota-alerta,
flota-resumen-ia, recuperar-clave y canal-b2b.

## Publicación

Se publican solas al unir a `main` un cambio en `supabase/` (workflow
`supabase-funciones.yml`, o a mano con una función). Usa el secreto
`SUPABASE_ACCESS_TOKEN` de este repositorio (lo creó Andrea el 1/ene/2027, sin
permisos de base de datos). `verify_jwt` de cada función va en `supabase/config.toml`.

## Canal con la B2B (`canal-b2b`)

Andrea, 1/ene/2027: la B2B y el CRM siguen juntos en la base interna del distribuidor. Lo
que Cuídalo IA necesita de la B2B (registrar la botella, muestras pendientes, quitar una
botella, facturas del ERP, análisis de aceite, la cuenta ganada, el team y el personal) pasa
por `canal-b2b` y `canal-cuidalo` (de la base interna), con la clave del Vault (`canal_b2b`).
La base lo recoge cada 5 minutos (`canal_recoger`, pg_cron). La app la llama con su sesión;
ella revisa los permisos aquí antes de pedirle nada a la B2B.
