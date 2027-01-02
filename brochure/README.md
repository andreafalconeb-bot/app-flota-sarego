# Brochure de cuidaloia.com

`web/public/cuidaloia-brochure.pdf` sale de aquí, con capturas de la app real y una flota
**ficticia** ("Transportes Demo Andina", `demo.mjs`): Playwright abre `web/dist` y responde las
llamadas a Supabase con esos datos (`capturar.mjs`), sin tocar ninguna base ni mostrar datos
de clientes.

1. `cd web && VITE_SUPABASE_URL=https://odtyyqspedrukvbkmisb.supabase.co VITE_SUPABASE_ANON_KEY=… npx vite build`
2. `cd brochure && node lote.mjs` (capturas `*.png`)
3. Recortes `c_*.png` (ver el comando en el historial del PR) y `node pdf.mjs`.

Playwright se importa desde `/opt/node-tools/node_modules/playwright` (el preinstalado de las
sesiones en la nube); en otra máquina, cambia esa ruta. Las capturas no se suben al repo.
