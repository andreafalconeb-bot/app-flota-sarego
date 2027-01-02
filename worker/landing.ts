// Presentación de cuidaloia.com (Andrea, 1/ene/2027; reemplaza la tarjeta del 31/dic/2026).
// Marca CuidaloIA: SaaS independiente de Observabilidad Autónoma de Activos y Mantenimiento
// Predictivo con IA. Páginas: / (landing), /aliados (canales autorizados), /privacidad
// (garantía de datos) y /gracias (respuesta del formulario sin JavaScript).
//
// Regla de honestidad del texto: solo lo que la plataforma hace hoy. Las detecciones son
// reglas técnicas; la IA ordena y redacta el resumen semanal con cifras de la plataforma
// (no calcula ni inventa). Los precios no se publican: se cotizan.

const AÑO = () => new Date().getFullYear()
const PANEL = 'https://cuidaloia.app'
const BROCHURE = '/cuidaloia-brochure.pdf'

const DESCRIPCION =
  'Mantenimiento predictivo con IA para flotas y maquinaria pesada: vida útil de lubricantes, filtros y neumáticos, inventario, tablet de campo sin señal y alertas antes de que el equipo se pare.'

const CSS = `
:root{--tinta:#0B1120;--azul:#0066FF;--azul2:#0047B3;--verde:#00D4B2;--verde2:#009E86;--sol:#FFB020;--coral:#FF5A4E;--claro:#F8FAFC;--gris:#5B6B82;--linea:#E2E8F0;--papel:#fff}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:Inter,"Segoe UI",system-ui,-apple-system,Roboto,sans-serif;color:var(--tinta);background:var(--claro);line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:var(--azul)}img{max-width:100%;height:auto;display:block}
.envolver{max-width:1180px;margin:0 auto;padding:0 24px}
header.barra{position:sticky;top:0;z-index:10;background:rgba(255,255,255,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--linea)}
header.barra .envolver{display:flex;align-items:center;justify-content:space-between;gap:16px;height:66px}
.logo{display:flex;align-items:center;gap:10px;text-decoration:none;font-size:1.25rem;letter-spacing:-.01em;color:var(--tinta)}
.logo b{color:var(--azul);font-weight:800}.logo span{font-weight:600}
nav.menu{display:flex;gap:24px;font-size:.93rem}nav.menu a{text-decoration:none;color:var(--gris);font-weight:500}nav.menu a:hover{color:var(--azul)}
.boton{display:inline-flex;align-items:center;gap:8px;background:var(--azul);color:#fff;font-weight:700;padding:13px 22px;border-radius:999px;text-decoration:none;border:0;font-size:1rem;cursor:pointer;box-shadow:0 6px 18px rgba(0,102,255,.28);transition:transform .15s,box-shadow .15s}
.boton:hover{transform:translateY(-1px);box-shadow:0 10px 24px rgba(0,102,255,.34)}
.boton.sec{background:#fff;color:var(--tinta);box-shadow:none;border:1.5px solid var(--linea)}.boton.sec:hover{border-color:var(--azul);color:var(--azul)}
.boton.chico{padding:8px 16px;font-size:.9rem;box-shadow:none;white-space:nowrap}
.etiqueta{display:inline-block;font-size:.78rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--azul);background:rgba(0,102,255,.08);padding:6px 12px;border-radius:999px;margin-bottom:16px}
section{padding:92px 0}
h1{font-size:clamp(2.3rem,5.4vw,4rem);line-height:1.04;letter-spacing:-.03em;margin:0 0 22px;font-weight:800}
h1 em,h2 em{font-style:normal;background:linear-gradient(90deg,var(--azul),var(--verde2));-webkit-background-clip:text;background-clip:text;color:transparent}
h2{font-size:clamp(1.8rem,3.6vw,2.7rem);line-height:1.1;letter-spacing:-.025em;margin:0 0 14px;font-weight:800}
h3{font-size:1.14rem;margin:0 0 8px}
p.intro{font-size:1.15rem;color:var(--gris);max-width:720px;margin:0 0 34px}
.heroe{padding:84px 0 40px;background:radial-gradient(900px 480px at 85% -5%,rgba(0,212,178,.22),transparent 60%),radial-gradient(900px 520px at 10% 0%,rgba(0,102,255,.16),transparent 60%),var(--claro)}
.heroe .cols{display:grid;grid-template-columns:1.05fr .95fr;gap:48px;align-items:center}@media(max-width:940px){.heroe .cols{grid-template-columns:1fr}}
.heroe .acciones{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:30px}
.chips{display:flex;gap:10px;flex-wrap:wrap}.chip{font-size:.88rem;font-weight:600;padding:7px 13px;border-radius:999px;background:#fff;border:1px solid var(--linea)}
.chip i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px;vertical-align:0}
.marco{background:#fff;border-radius:18px;border:1px solid var(--linea);box-shadow:0 30px 60px -20px rgba(11,17,32,.28);overflow:hidden}
.marco .ventana{display:flex;gap:6px;padding:10px 14px;border-bottom:1px solid var(--linea);background:#f1f5f9}.marco .ventana span{width:10px;height:10px;border-radius:50%;background:#cbd5e1}
.marco .ventana span:nth-child(1){background:var(--coral)}.marco .ventana span:nth-child(2){background:var(--sol)}.marco .ventana span:nth-child(3){background:var(--verde)}
.heroe .pila-img{position:relative}.heroe .telefono{position:absolute;right:-14px;bottom:-60px;width:30%;height:auto;aspect-ratio:520/760;object-fit:cover;object-position:top;border-radius:22px;border:6px solid var(--tinta);box-shadow:0 20px 40px rgba(11,17,32,.35);background:#fff}
@media(max-width:940px){.heroe .telefono{display:none}}
.cifras{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:70px}@media(max-width:760px){.cifras{grid-template-columns:1fr 1fr}}
.cifra{background:#fff;border:1px solid var(--linea);border-radius:14px;padding:18px 20px}.cifra b{display:block;font-size:1.6rem;letter-spacing:-.02em}.cifra span{color:var(--gris);font-size:.92rem}
.cifra:nth-child(1) b{color:var(--azul)}.cifra:nth-child(2) b{color:var(--verde2)}.cifra:nth-child(3) b{color:#D98A00}.cifra:nth-child(4) b{color:var(--coral)}
.rejilla{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(290px,1fr))}
.tarjeta{background:#fff;border:1px solid var(--linea);border-radius:16px;padding:26px}
.tarjeta p{margin:0;color:var(--gris)}
.icono{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;margin-bottom:14px;font-size:1.3rem;color:#fff}
.oscuro{background:var(--tinta);color:var(--claro)}.oscuro p.intro{color:#A9B6CB}.oscuro .etiqueta{color:var(--verde);background:rgba(0,212,178,.12)}
.oscuro .tarjeta{background:#121B31;border-color:#22304d}.oscuro .tarjeta p{color:#A9B6CB}
.galeria{display:grid;gap:26px}
.pantalla{display:grid;grid-template-columns:.8fr 1.2fr;gap:36px;align-items:center}.pantalla:nth-child(even){grid-template-columns:1.2fr .8fr}.pantalla:nth-child(even) .texto{order:2}
@media(max-width:860px){.pantalla,.pantalla:nth-child(even){grid-template-columns:1fr}.pantalla:nth-child(even) .texto{order:0}}
.pantalla .texto h3{font-size:1.45rem;letter-spacing:-.01em}.pantalla .texto p{color:var(--gris)}
.diagrama{background:#fff;border:1px solid var(--linea);border-radius:20px;padding:20px}
.diagrama svg{width:100%;height:auto}
@media (prefers-reduced-motion:reduce){.dg-pulso{display:none}}
@media (max-width:760px){.diagrama{overflow-x:auto;padding:12px}.diagrama svg{min-width:760px}}
table.comparar{width:100%;border-collapse:separate;border-spacing:0;background:#fff;border-radius:16px;overflow:hidden;border:1px solid var(--linea);font-size:.97rem}
table.comparar th,table.comparar td{padding:15px 18px;text-align:left;border-bottom:1px solid var(--linea);vertical-align:top}
table.comparar thead th{background:#f1f5f9;font-size:.88rem;color:var(--gris)}table.comparar thead th:last-child{background:var(--azul);color:#fff}
table.comparar td:first-child{font-weight:700;width:22%}table.comparar td:nth-child(2){color:var(--gris)}table.comparar td:last-child{background:rgba(0,102,255,.035)}
.aviso{border-left:4px solid var(--verde);background:#fff;padding:16px 20px;border-radius:10px;color:var(--gris);font-size:.96rem;border-top:1px solid var(--linea);border-right:1px solid var(--linea);border-bottom:1px solid var(--linea)}
.oscuro .aviso{background:#121B31;border-color:#22304d;border-left-color:var(--verde);color:#A9B6CB}
.dos{display:grid;gap:36px;grid-template-columns:1.1fr .9fr;align-items:start}@media(max-width:860px){.dos{grid-template-columns:1fr}nav.menu{display:none}}
ul.lista{list-style:none;padding:0;margin:0;display:grid;gap:10px}ul.lista li{padding-left:28px;position:relative;color:var(--gris)}ul.lista li::before{content:"✓";position:absolute;left:0;top:0;color:var(--verde2);font-weight:800}
.oscuro ul.lista li{color:#A9B6CB}
.plan h3{font-size:1.35rem}.plan .para{color:var(--gris);font-size:.93rem;margin-bottom:16px}.plan.destacado{border:2px solid var(--azul);box-shadow:0 20px 40px -18px rgba(0,102,255,.4)}
.precio{font-weight:800;color:var(--azul);margin:16px 0 0;font-size:1.1rem}
details{background:#fff;border:1px solid var(--linea);border-radius:12px;padding:16px 20px}details+details{margin-top:10px}
summary{cursor:pointer;font-weight:700;list-style:none}summary::-webkit-details-marker{display:none}summary::after{content:"+";float:right;color:var(--azul);font-size:1.2rem;line-height:1}details[open] summary::after{content:"–"}
details p{color:var(--gris);margin:12px 0 0}
form.demo{display:grid;gap:14px;grid-template-columns:1fr 1fr}form.demo .ancho{grid-column:1/-1}@media(max-width:640px){form.demo{grid-template-columns:1fr}}
label.campo{display:grid;gap:6px;font-size:.88rem;color:var(--gris);font-weight:600}
input,select,textarea{font:inherit;color:var(--tinta);background:#fff;border:1.5px solid var(--linea);border-radius:10px;padding:11px 13px}
input:focus,select:focus,textarea:focus{outline:3px solid rgba(0,102,255,.25);border-color:var(--azul)}textarea{min-height:110px;resize:vertical}
.trampa{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.estado{font-size:.95rem}.estado.ok{color:var(--verde2);font-weight:700}.estado.error{color:#c2410c}
.aliado{display:flex;gap:20px;align-items:flex-start}.aliado .sello{flex:none;width:56px;height:56px;border-radius:14px;background:linear-gradient(135deg,var(--sol),var(--coral));color:#fff;display:grid;place-items:center;font-weight:800}
footer{padding:52px 0 36px;color:#A9B6CB;font-size:.9rem;background:var(--tinta)}footer .logo{color:#fff}footer .cols{display:grid;gap:24px;grid-template-columns:2fr 1fr 1fr 1fr}@media(max-width:760px){footer .cols{grid-template-columns:1fr 1fr}}
footer h4{color:#fff;font-size:.82rem;text-transform:uppercase;letter-spacing:.08em;margin:0 0 12px}footer a{display:block;text-decoration:none;margin:6px 0;color:#A9B6CB}footer a:hover{color:#fff}
.legal{margin-top:32px;padding-top:20px;border-top:1px solid #22304d;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.pagina{padding:72px 0}.pagina h1{font-size:clamp(2rem,4.2vw,3rem)}.pagina h2{font-size:1.5rem;margin-top:40px}.pagina p,.pagina li{color:var(--gris)}
.banda{background:linear-gradient(120deg,var(--azul),#1E7BFF 45%,var(--verde2));color:#fff;border-radius:24px;padding:48px;display:flex;justify-content:space-between;gap:24px;align-items:center;flex-wrap:wrap}
.banda h2{color:#fff}.banda p{color:rgba(255,255,255,.88);margin:0;max-width:620px}.banda .boton{background:#fff;color:var(--azul);box-shadow:none}
`

const LOGO = `<svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="#0066FF" stroke-width="5"/><circle cx="32" cy="32" r="12" fill="none" stroke="#0066FF" stroke-opacity=".45" stroke-width="2.5"/><polyline points="9,32 22,32 27,22 32,42 37,27 40,32 55,32" fill="none" stroke="#00D4B2" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`

// Cómo se conecta (Andrea, 2/ene/2027): la nube al centro; la tablet de campo (Técnico de campo,
// con su contraseña, funciona sin internet) manda lo que se anota; compras (Analista) y gerencia
// (Administrador) reciben lo que les toca. Sin emojis: íconos propios para que se vea igual en todo.
const icono = {
  nube: (c: string) => `<path d="M-14 8h26a9 9 0 0 0 1-18 13 13 0 0 0-25-3 10 10 0 0 0-2 21z" fill="${c}"/>`,
  candado: (c: string) => `<g fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><rect x="-6" y="-1" width="12" height="9" rx="2" fill="${c}" stroke="none"/><path d="M-3.5 -1v-3a3.5 3.5 0 0 1 7 0v3"/></g>`,
  sinRed: (c: string) => `<g fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"><path d="M-9 -2a13 13 0 0 1 18 0"/><path d="M-5.5 2a8 8 0 0 1 11 0"/><circle cx="0" cy="6.5" r="1.6" fill="${c}" stroke="none"/><path d="M-10 -8L10 10"/></g>`,
}
const tarjeta = (x: number, color: string, fondo: string, titulo: string, rol: string, dibujo: string, nota = '') => `<g transform="translate(${x},326)">
  <rect x="-130" y="0" width="260" height="256" rx="20" fill="#fff" filter="url(#dg-sombra)"/>
  <g clip-path="url(#dg-borde)"><rect x="-130" y="0" width="260" height="150" fill="${fondo}"/><rect x="-130" y="0" width="260" height="5" fill="${color}"/></g>
  <rect x="-130" y="0" width="260" height="256" rx="20" fill="none" stroke="#E2E8F0"/>
  ${dibujo}
  <text x="0" y="190" text-anchor="middle" font-size="18" font-weight="800" fill="#0B1120">${titulo}</text>
  <text x="0" y="214" text-anchor="middle" font-size="13.5" fill="#5B6B82">${rol}</text>
  ${nota && `<text x="0" y="238" text-anchor="middle" font-size="12" font-weight="600" fill="#8A5A00">${nota}</text>`}
</g>`
const pantallaLaptop = (color: string, contenido: string) => `<g transform="translate(0,78)">
  <rect x="-78" y="-52" width="156" height="98" rx="8" fill="#0B1120"/><rect x="-71" y="-45" width="142" height="84" rx="4" fill="#fff"/>
  ${contenido}
  <path d="M-96 50h192l-10 10h-172z" fill="#CBD5E1"/><rect x="-16" y="50" width="32" height="3" rx="1.5" fill="#94A3B8"/>
  <rect x="-71" y="-45" width="142" height="12" rx="4" fill="${color}" fill-opacity=".12"/>
</g>`
const COMPRAS = pantallaLaptop('#0066FF', `
  <text x="-62" y="-36" font-size="8" font-weight="700" fill="#0047B3">PRÓXIMOS 30 DÍAS</text>
  <g font-size="8.5" fill="#334155"><text x="-62" y="-16">Mobil Delvac 15W-40</text><text x="-62" y="0">Filtro 1R-1807</text><text x="-62" y="16">Caucho 12.00R24</text></g>
  <g font-size="8.5" font-weight="800" text-anchor="end"><text x="62" y="-16" fill="#0066FF">208 L</text><text x="62" y="0" fill="#0066FF">6 und</text><text x="62" y="16" fill="#E5484D">comprar 2</text></g>
  <rect x="-62" y="24" width="124" height="6" rx="3" fill="#E2E8F0"/><rect x="-62" y="24" width="84" height="6" rx="3" fill="#0066FF"/>`)
const GERENCIA = pantallaLaptop('#00A38A', `
  <text x="-62" y="-36" font-size="8" font-weight="700" fill="#00745F">COSTO POR KM</text>
  <text x="-62" y="-10" font-size="20" font-weight="800" fill="#0B1120">0,42</text><text x="-14" y="-10" font-size="8.5" fill="#5B6B82">US$/km</text>
  <polyline points="-62,28 -40,20 -18,23 4,12 26,15 48,4 62,8" fill="none" stroke="#00A38A" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
  <polygon points="-62,28 -40,20 -18,23 4,12 26,15 48,4 62,8 62,34 -62,34" fill="#00A38A" fill-opacity=".12"/>
  <rect x="26" y="-22" width="36" height="14" rx="7" fill="#FFE8E8"/><text x="44" y="-12" font-size="7.5" font-weight="800" fill="#E5484D" text-anchor="middle">2 alertas</text>`)
const TABLET = `<g transform="translate(0,72)">
  <rect x="-58" y="-60" width="116" height="136" rx="16" fill="#0B1120"/><rect x="-50" y="-52" width="100" height="120" rx="8" fill="#fff"/>
  <text x="-42" y="-38" font-size="7.5" font-weight="700" fill="#8A5A00">IP-101 · EJE 2 DER.</text>
  <circle cx="-20" cy="-10" r="17" fill="none" stroke="#FFE7B0" stroke-width="6"/><circle cx="-20" cy="-10" r="17" fill="none" stroke="#FFB020" stroke-width="6" stroke-dasharray="80 107" transform="rotate(-90 -20 -10)" stroke-linecap="round"/>
  <circle cx="22" cy="-10" r="17" fill="none" stroke="#C8F5EC" stroke-width="6"/><circle cx="22" cy="-10" r="17" fill="none" stroke="#00B89C" stroke-width="6" stroke-dasharray="100 107" transform="rotate(-90 22 -10)" stroke-linecap="round"/>
  <text x="-20" y="-6" text-anchor="middle" font-size="11" font-weight="800" fill="#0B1120">9</text><text x="22" y="-6" text-anchor="middle" font-size="11" font-weight="800" fill="#0B1120">105</text>
  <text x="-20" y="18" text-anchor="middle" font-size="7.5" fill="#5B6B82">mm</text><text x="22" y="18" text-anchor="middle" font-size="7.5" fill="#5B6B82">psi</text>
  <rect x="-40" y="34" width="80" height="22" rx="7" fill="#0066FF"/><text x="0" y="49" text-anchor="middle" font-size="9.5" font-weight="700" fill="#fff">Guardar</text>
</g>`
const chip = (x: number, y: number, w: number, color: string, texto: string) => `<g transform="translate(${x},${y})"><rect x="${-w / 2}" y="-15" width="${w}" height="30" rx="15" fill="#fff" stroke="${color}" stroke-opacity=".45" stroke-width="1.5"/><text x="0" y="5" text-anchor="middle" font-size="13" font-weight="700" fill="${color}">${texto}</text></g>`
const DIAGRAMA = `<svg viewBox="0 0 1000 600" role="img" aria-labelledby="dg-t dg-d">
<title id="dg-t">Cómo se conecta CuidaloIA</title>
<desc id="dg-d">La nube de CuidaloIA arriba, al centro. La tablet del técnico de campo, que funciona sin internet, envía lecturas, presiones, desgastes y la hoja de servicio. La oficina de compras recibe qué comprar y cuándo, contra el inventario. La gerencia ve el costo por km, las alertas y el resumen semanal.</desc>
<defs>
  <linearGradient id="dg-nube" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0066FF"/><stop offset="1" stop-color="#00B89C"/></linearGradient>
  <pattern id="dg-puntos" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#CBD5E1"/></pattern>
  <clipPath id="dg-borde"><rect x="-130" y="0" width="260" height="256" rx="20"/></clipPath>
  <filter id="dg-sombra" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#0B1120" flood-opacity=".10"/></filter>
  <marker id="dg-f-azul" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#0066FF"/></marker>
  <marker id="dg-f-ambar" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#E09400"/></marker>
  <marker id="dg-f-verde" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#00A38A"/></marker>
</defs>
<rect width="1000" height="600" rx="18" fill="url(#dg-puntos)" opacity=".55"/>
<g fill="none" stroke-width="3" stroke-linecap="round">
  <path id="dg-c1" d="M420 168 C420 250, 170 240, 170 314" stroke="#0066FF" stroke-opacity=".75" marker-end="url(#dg-f-azul)"/>
  <path id="dg-c3" d="M580 168 C580 250, 830 240, 830 314" stroke="#00A38A" stroke-opacity=".75" marker-end="url(#dg-f-verde)"/>
  <path id="dg-c2" d="M500 300 L500 176" stroke="#E09400" stroke-opacity=".8" marker-end="url(#dg-f-ambar)"/>
</g>
<g class="dg-pulso">
  <circle r="5" fill="#0066FF"><animateMotion dur="3.2s" begin="0s" repeatCount="indefinite"><mpath href="#dg-c1"/></animateMotion></circle>
  <circle r="5" fill="#00A38A"><animateMotion dur="3.2s" repeatCount="indefinite"><mpath href="#dg-c3"/></animateMotion></circle>
  <circle r="5" fill="#E09400"><animateMotion dur="1.6s" repeatCount="indefinite"><mpath href="#dg-c2"/></animateMotion></circle>
</g>
<g transform="translate(500,100)" filter="url(#dg-sombra)">
  <rect x="-190" y="-66" width="380" height="132" rx="26" fill="url(#dg-nube)"/>
  <circle cx="-128" cy="0" r="38" fill="#fff" fill-opacity=".16"/>
  <g transform="translate(-128,2) scale(1.55)">${icono.nube('#fff')}</g>
  <text x="-72" y="-6" font-size="32" font-weight="800" fill="#fff">CuidaloIA</text>
  <text x="-72" y="24" font-size="14.5" fill="#E6FFFA">Nube · cálculos · alertas · respaldo</text>
</g>
${chip(285, 236, 200, '#0047B3', 'qué comprar y cuándo')}
${chip(715, 236, 250, '#00745F', 'costo por km · alertas · resumen')}
${chip(500, 212, 250, '#8A5A00', 'lecturas · presiones · hoja de servicio')}
${tarjeta(170, '#0066FF', '#F0F6FF', 'Oficina de compras', 'Analista · previsión e inventario', COMPRAS)}
${tarjeta(500, '#FFB020', '#FFF8EB', 'Tablet en el campo', 'Técnico de campo · con su contraseña', TABLET, 'Guarda todo y lo sube al volver la señal')}
${tarjeta(830, '#00A38A', '#ECFBF7', 'Gerencia', 'Administrador · costos y resumen IA', GERENCIA)}
<g transform="translate(500,326)">
  <rect x="-104" y="-16" width="208" height="32" rx="16" fill="#0B1120"/>
  <g transform="translate(-80,0) scale(.8)">${icono.sinRed('#FFB020')}</g>
  <text x="8" y="5" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">Funciona sin internet</text>
</g>
</svg>`

function esqueleto(p: { titulo: string; descripcion: string; ruta: string; cuerpo: string; jsonld?: string; indexar?: boolean }) {
  const url = `https://cuidaloia.com${p.ruta}`
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.titulo}</title>
<meta name="description" content="${p.descripcion}">
${p.indexar === false ? '<meta name="robots" content="noindex">' : ''}
<link rel="icon" href="/isotipo.svg" type="image/svg+xml">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#0066FF">
<meta property="og:type" content="website">
<meta property="og:site_name" content="CuidaloIA">
<meta property="og:locale" content="es_VE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${p.titulo}">
<meta property="og:description" content="${p.descripcion}">
<meta property="og:image" content="https://cuidaloia.com/compartir.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${p.jsonld ?? ''}
<style>${CSS}</style>
</head>
<body>
<header class="barra"><div class="envolver">
  <a class="logo" href="/" aria-label="CuidaloIA, inicio">${LOGO}<span>Cuidalo<b>IA</b></span></a>
  <nav class="menu" aria-label="Secciones">
    <a href="/#pantallas">La plataforma</a><a href="/#como-se-conecta">Cómo se conecta</a><a href="/#comparativa">Comparativa</a><a href="/#implementacion">Implementación</a><a href="/#planes">Planes</a><a href="/aliados">Aliados</a><a href="/#faq">Preguntas</a>
  </nav>
  <div style="display:flex;gap:8px"><a class="boton sec chico" href="${PANEL}/login">Entrar</a><a class="boton chico" href="/#demo">Pedir demo</a></div>
</div></header>
${p.cuerpo}
${pie()}
</body>
</html>`
}

function pie() {
  return `<footer><div class="envolver">
  <div class="cols">
    <div><a class="logo" href="/">${LOGO}<span>Cuidalo<b>IA</b></span></a><p style="max-width:360px">Observabilidad autónoma de activos y mantenimiento predictivo con IA.</p></div>
    <div><h4>Producto</h4><a href="/#pantallas">La plataforma</a><a href="/#como-se-conecta">Cómo se conecta</a><a href="/#razones">Por qué CuidaloIA</a><a href="/#comparativa">Comparativa</a><a href="/#planes">Planes</a><a href="${BROCHURE}">Brochure (PDF)</a></div>
    <div><h4>Empresa</h4><a href="/aliados">Canales y aliados</a><a href="/#implementacion">Implementación</a><a href="/#demo">Demo técnica</a><a href="/#faq">Preguntas frecuentes</a></div>
    <div><h4>Acceso</h4><a href="${PANEL}/login">Entrar a cuidaloia.app</a><a href="/privacidad">Garantía de datos y privacidad</a><a href="${PANEL}/login">Términos de uso (en la app)</a></div>
  </div>
  <div class="legal"><span>© ${AÑO()} CuidaloIA. Todos los derechos reservados.</span><span>cuidaloia.com · cuidaloia.app</span></div>
</div></footer>`
}

const RAZONES: [string, string, string, string][] = [
  ['☁', '#0066FF', 'Nada que instalar', 'Se abre en el navegador o se instala como app en el teléfono y la tablet. Sin servidores ni licencias por puesto.'],
  ['⏱', '#00A38A', 'Ves lo que viene', 'Cada lubricante y cada filtro con su vida útil, los neumáticos proyectados hasta 1,5 mm y la agenda de los próximos 7, 15 y 30 días.'],
  ['📶', '#D98A00', 'El patio no tiene señal', 'La tablet guarda todo en el equipo y lo sube cuando vuelve la conexión. Nadie pasa hojas a limpio al final del día.'],
  ['🔒', '#FF5A4E', 'Cada quien con su clave', 'Administrador, Analista, Técnico de campo y Solo consulta. El técnico carga la hoja de servicio y no ve costos ni informes.'],
  ['🧰', '#0066FF', 'El repuesto está cuando toca', 'Inventario de lubricantes y filtros por sitio, con costo promedio. La previsión dice qué comprar antes del servicio.'],
  ['📈', '#00A38A', 'Crece con tu flota', 'Camiones por km, maquinaria por horas o equipos con los dos medidores. Empiezas con pocos activos y sumas los que hagan falta.'],
]

const COMPARA: [string, string, string][] = [
  ['Enfoque', 'Registrar órdenes de trabajo después de la falla.', 'Observar el activo y alertar antes de que la falla pare la operación.'],
  ['Infraestructura', 'Servidor propio o licencias por puesto, con soporte de TI.', 'En la nube, sin servidores ni instalaciones. Se abre en cualquier navegador.'],
  ['Trabajo en campo', 'Se anota en papel y se transcribe después (o no se transcribe).', 'App en el teléfono o la tablet, con registro sin señal y sincronización al volver.'],
  ['Datos de uso', 'Lecturas manuales y desactualizadas.', 'Lecturas desde los servicios, las cargas y el GPS; el odómetro se compara con el recorrido real.'],
  ['Neumáticos y fluidos', 'Hojas de cálculo aparte, sin proyección.', 'Vida útil restante, proyección de desgaste, pérdida por presión e inventario con costo promedio.'],
  ['Análisis y alertas', 'Reportes que alguien tiene que revisar.', 'Alertas autónomas (vencimientos, velocidad, maniobras bruscas, emergencias) y resumen semanal priorizado por IA.'],
  ['Inventario', 'Se descubre que falta el filtro el día del servicio.', 'Filtros y lubricantes por sitio, asignados a los activos que los usan y con alerta de compra.'],
]

const FAQ: [string, string][] = [
  ['¿CuidaloIA es un CMMS o un software de taller?', 'No. Un CMMS administra órdenes de trabajo. CuidaloIA observa el estado y el uso de cada activo (lecturas, fluidos, neumáticos, análisis de aceite, GPS y conducción) y avisa antes de que algo pare la operación. Puede convivir con el sistema de taller que ya tengas.'],
  ['¿Qué hace exactamente la inteligencia artificial?', 'Las detecciones y alertas son reglas técnicas con umbrales que se pueden verificar. La IA lee esos hechos cada semana, los ordena por prioridad y redacta el resumen para el responsable. Solo usa cifras calculadas por la plataforma: si escribe un número que no está en los datos, se descarta.'],
  ['¿Necesito servidores o un equipo de TI?', 'No. La plataforma corre en la nube y se usa desde el navegador o como app instalada en el teléfono. Tu equipo solo necesita un correo para entrar.'],
  ['¿Funciona sin internet?', 'Sí, en la versión completa: la tablet o el teléfono guardan una copia y registran sin señal; todo sube al reconectarse. Si un equipo pasa mucho tiempo sin sincronizar, la plataforma lo avisa.'],
  ['¿Quién ve los datos de mi flota?', 'Los usuarios que tu empresa invita, cada uno con el rol que le asigne, y el personal técnico que la empresa autorice para darle soporte.'],
  ['¿Qué hace el técnico de campo con la tablet?', 'Entra con su usuario y contraseña y carga lo que pasa en el patio: lecturas, presiones y desgastes de los neumáticos, la hoja de servicio (combustible, rotaciones, montajes, envíos y retiros de reencauche, cambios de lubricante y filtros). No ve costos, informes ni usuarios.'],
  ['¿Puedo llevarme mis datos?', 'Sí. El administrador de tu empresa descarga en cualquier momento un archivo con todos los registros de la flota, sin pedir permiso a nadie.'],
  ['¿El GPS sigue a los operadores fuera del trabajo?', 'No. Solo se guardan posiciones con una jornada o un viaje abierto. Lo que el teléfono envía después se descarta, y las posiciones se borran a los 90 días.'],
  ['¿Cómo se licencia?', 'Por activo, con una versión gratuita de hasta 10 activos en la nube y una versión completa con todas las funciones. Para flotas grandes hay convenios. Te cotizamos según tu flota.'],
  ['¿Qué es Sarego Industrial para CuidaloIA?', 'Es el Canal Autorizado e Integrador Oficial de CuidaloIA en Venezuela: licenciamiento, implementación y capacitación.'],
]

function jsonld() {
  const app = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'CuidaloIA',
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Observabilidad autónoma de activos y mantenimiento predictivo',
    operatingSystem: 'Web, Android, iOS',
    url: 'https://cuidaloia.com/',
    description: DESCRIPCION,
    inLanguage: 'es',
    offers: [
      { '@type': 'Offer', name: 'Gratis', price: '0', priceCurrency: 'USD', description: 'Hasta 10 activos, en la nube' },
      { '@type': 'Offer', name: 'Completa', description: 'Licencia por activo, cotizada según la flota' },
    ],
    publisher: { '@type': 'Organization', name: 'CuidaloIA', url: 'https://cuidaloia.com/', logo: 'https://cuidaloia.com/isotipo.svg' },
  }
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  }
  const s = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`
  return s(app) + '\n' + s(faq)
}

const FORMULARIO = `
<form class="demo" id="form-demo" method="post" action="/api/demo">
  <label class="campo">Nombre y apellido<input name="nombre" required maxlength="120" autocomplete="name"></label>
  <label class="campo">Empresa<input name="empresa" required maxlength="160" autocomplete="organization"></label>
  <label class="campo">Cargo<input name="cargo" maxlength="120" autocomplete="organization-title"></label>
  <label class="campo">Correo de trabajo<input name="correo" type="email" required maxlength="160" autocomplete="email"></label>
  <label class="campo">Teléfono o WhatsApp<input name="telefono" maxlength="40" autocomplete="tel"></label>
  <label class="campo">Ciudad y país<input name="ubicacion" maxlength="120"></label>
  <label class="campo">Activos a cuidar<select name="activos"><option value="">Elige…</option><option>1 a 10</option><option>11 a 30</option><option>31 a 100</option><option>Más de 100</option></select></label>
  <label class="campo">Tipo de operación<select name="tipo_operacion"><option value="">Elige…</option><option>Transporte de carga</option><option>Maquinaria pesada / construcción</option><option>Minería</option><option>Agroindustria</option><option>Distribución / última milla</option><option>Flota mixta</option><option>Otra</option></select></label>
  <label class="campo ancho">Qué te interesa<select name="interes"><option>Demo técnica</option><option>Planes y licenciamiento</option><option>Convenio para flota grande</option><option>Ser canal o integrador</option></select></label>
  <label class="campo ancho">Cuéntanos tu operación (opcional)<textarea name="mensaje" maxlength="2000" placeholder="Cuántos equipos, qué mides hoy, qué te preocupa…"></textarea></label>
  <div class="trampa" aria-hidden="true"><label>Sitio web<input name="sitio_web" tabindex="-1" autocomplete="off"></label></div>
  <div class="ancho" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
    <button class="boton" type="submit">Pedir demo técnica</button>
    <span class="estado" id="estado-demo" role="status" aria-live="polite"></span>
  </div>
  <p class="ancho" style="margin:0;color:var(--gris);font-size:.85rem">Usamos estos datos solo para responderte. No los compartimos ni los usamos para otra cosa.</p>
</form>
<script>
(function(){
  var f=document.getElementById('form-demo'),e=document.getElementById('estado-demo');if(!f||!window.fetch)return;
  var q=new URLSearchParams(location.search),origen={};['utm_source','utm_medium','utm_campaign','utm_content','utm_term','ref'].forEach(function(k){if(q.get(k))origen[k]=q.get(k)});
  if(document.referrer)origen.referrer=document.referrer.slice(0,200);
  f.addEventListener('submit',function(ev){
    ev.preventDefault();var d={};new FormData(f).forEach(function(v,k){d[k]=v});d.origen=origen;
    var b=f.querySelector('button');b.disabled=true;e.className='estado';e.textContent='Enviando…';
    fetch('/api/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(x){
      if(x.ok&&x.j.ok){f.reset();e.className='estado ok';e.textContent='Listo: te escribimos pronto para coordinar la demo.';}
      else{e.className='estado error';e.textContent=(x.j&&x.j.error)||'No se pudo enviar. Intenta de nuevo.';}
    }).catch(function(){e.className='estado error';e.textContent='No se pudo enviar. Revisa tu conexión e intenta de nuevo.';}).finally(function(){b.disabled=false});
  });
})();
</script>`

export function landing(): string {
  const img = (src: string, alt: string, w: number, h: number, extra = '') => `<img src="/capturas/${src}.webp" alt="${alt}" width="${w}" height="${h}" loading="lazy" decoding="async"${extra}>`
  const PANTALLAS: [string, string, string, string, number, number][] = [
    ['ficha', 'Cada equipo, con su historia', 'Lecturas, compartimientos con su vida útil, filtros, análisis de aceite usado, combustible y neumáticos por posición, en una sola ficha.', 'Ficha de un equipo con sus compartimientos y su vida útil', 1200, 817],
    ['neumaticos', 'Neumáticos que rinden hasta el final', 'Profundidad medida, km por milímetro y cuánto le queda a cada uno hasta 1,5 mm. Se ve cuál rinde menos que sus pares y se actúa antes.', 'Lista de neumáticos con profundidad y proyección de vida', 1200, 545],
    ['lubricantes', 'Lubricantes y filtros bajo control', 'Lo que se usó, dónde y a qué costo; lo que hay en cada sitio y lo que hay que comprar para los servicios que vienen.', 'Consumo de lubricantes por producto', 1200, 464],
  ]
  const cuerpo = `
<main>
<section class="heroe" id="inicio"><div class="envolver">
  <div class="cols">
    <div>
      <span class="etiqueta">Mantenimiento predictivo para flotas y maquinaria</span>
      <h1>Tu flota trabajando, <em>no en el taller.</em></h1>
      <p class="intro">CuidaloIA lleva la vida de cada camión y cada equipo: lecturas, lubricantes, filtros, neumáticos, análisis de aceite y GPS. Avisa antes de que algo falle y le dice a compras qué pedir antes de que falte.</p>
      <div class="acciones"><a class="boton" href="#demo">Pedir una demo</a><a class="boton sec" href="#pantallas">Ver la plataforma</a></div>
      <div class="chips"><span class="chip"><i style="background:#0066FF"></i>Observa</span><span class="chip"><i style="background:#FFB020"></i>Detecta</span><span class="chip"><i style="background:#FF5A4E"></i>Alerta</span></div>
    </div>
    <div class="pila-img">
      <div class="marco"><div class="ventana"><span></span><span></span><span></span></div>${img('alertas', 'Pantalla de inicio de CuidaloIA con cambios y neumáticos por atender', 1200, 504, ' loading="eager" fetchpriority="high"')}</div>
      ${img('tablet', 'Ficha de un equipo en el teléfono', 520, 1125, ' class="telefono"')}
    </div>
  </div>
  <div class="cifras">
    <div class="cifra"><b>7 · 15 · 30</b><span>días de agenda de cambios y compras</span></div>
    <div class="cifra"><b>1,5 mm</b><span>hasta donde se proyecta cada neumático</span></div>
    <div class="cifra"><b>Sin señal</b><span>la tablet registra igual y sincroniza después</span></div>
    <div class="cifra"><b>4 roles</b><span>cada uno con su usuario y su contraseña</span></div>
  </div>
</div></section>

<section id="pantallas"><div class="envolver">
  <span class="etiqueta">La plataforma</span>
  <h2>Así se ve <em>en el día a día.</em></h2>
  <p class="intro">Capturas de la plataforma con una flota de ejemplo (datos ficticios). Arriba, el inicio: lo que toca esta semana, primero.</p>
  <div class="galeria">${PANTALLAS.map(([src, t, d, alt, w, h]) => `<div class="pantalla"><div class="texto"><h3>${t}</h3><p>${d}</p></div><div class="marco"><div class="ventana"><span></span><span></span><span></span></div>${img(src, alt, w, h)}</div></div>`).join('')}</div>
</div></section>

<section class="oscuro" id="como-se-conecta"><div class="envolver">
  <span class="etiqueta">Cómo se conecta</span>
  <h2>Una nube, tres puestos de trabajo.</h2>
  <p class="intro">Lo que el técnico anota en el patio llega a compras y a gerencia sin que nadie lo transcriba.</p>
  <div class="diagrama">${DIAGRAMA}</div>
  <div class="rejilla" style="margin-top:22px">
    <div class="tarjeta"><h3 style="color:#FFB020">Tablet en el campo</h3><p>El <b>Técnico de campo</b> entra con su contraseña y carga presiones y desgastes, lecturas y la hoja de servicio: combustible, rotaciones, montajes, envíos y retiros de reencauche, cambios de lubricante y filtros. Funciona sin señal. No ve costos.</p></div>
    <div class="tarjeta"><h3 style="color:#5B9BFF">Oficina de compras</h3><p>El <b>Analista</b> ve lo que viene en los próximos días contra lo que hay en cada sitio: lubricantes, filtros y neumáticos. Registra las compras y el inventario sale solo con cada servicio.</p></div>
    <div class="tarjeta"><h3 style="color:#00D4B2">Gerencia</h3><p>El <b>Administrador</b> ve el costo por km u hora de cada activo, el informe mensual, las alertas de la flota y el resumen de cada lunes. También maneja los usuarios.</p></div>
  </div>
</div></section>

<section id="razones"><div class="envolver">
  <span class="etiqueta">Por qué CuidaloIA</span>
  <h2>Hecho para el patio, <em>no para la sala de servidores.</em></h2>
  <p class="intro">Seis cosas que cambian cuando la información del equipo se mueve sola.</p>
  <div class="rejilla">${RAZONES.map(([ic, c, t, d]) => `<div class="tarjeta"><div class="icono" style="background:${c}">${ic}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
  <div class="aviso" style="margin-top:26px"><b>Sobre la IA.</b> Las alertas salen de reglas técnicas que tu equipo puede revisar. La IA lee esos resultados cada lunes, los ordena y redacta el resumen; si escribe un número que no está en tus datos, se descarta.</div>
</div></section>

<section id="comparativa" style="background:#fff"><div class="envolver">
  <span class="etiqueta">Comparativa</span>
  <h2>La hoja de cálculo te dice qué pasó. <em>CuidaloIA, qué viene.</em></h2>
  <p class="intro">Frente a un CMMS tradicional o a un Excel compartido.</p>
  <div style="overflow-x:auto"><table class="comparar">
    <thead><tr><th></th><th>CMMS o Excel</th><th>CuidaloIA</th></tr></thead>
    <tbody>${COMPARA.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody>
  </table></div>
</div></section>

<section id="implementacion"><div class="envolver">
  <span class="etiqueta">Implementación</span>
  <h2>La implementación es sencilla: <em>tu equipo la puede hacer solo.</em></h2>
  <p class="intro">Todo lo necesario para arrancar ya viene dentro de la plataforma. Si prefieres que lo hagamos contigo, hay planes de puesta a punto a tu medida.</p>
  <div class="rejilla">
    <div class="tarjeta"><h3>Manuales prácticos con ejemplos</h3><p>Cada operación explicada paso a paso con casos reales de una flota de camiones y maquinaria pesada: lecturas, servicios, inspección de neumáticos, combustible y valorización. Se imprimen o se guardan en PDF.</p></div>
    <div class="tarjeta"><h3>Empresa de prueba ya cargada</h3><p>Tu cuenta trae una empresa de ejemplo con sus equipos, lubricantes, filtros, neumáticos y casos de alerta. Tu equipo practica ahí, sin miedo a dañar los datos reales.</p></div>
    <div class="tarjeta"><h3>Ayuda en cada pantalla</h3><p>En cada operación, un “¿Cómo se hace?” explica qué anotar y por qué, con el mismo ejemplo. El técnico en el patio tiene la suya, con letra grande.</p></div>
  </div>
  <div class="aviso" style="margin-top:22px"><b>Puesta a punto, si la prefieres.</b> Planes personalizados de implementación: primera carga de tu flota desde papel o Excel, lecturas iniciales e inventario por sitio, operadores con GPS y pantalla de monitoreo, y capacitación por rol en el patio y en la oficina.</div>
  <div class="dos" style="margin-top:34px">
    <div class="aviso"><b>Brochure.</b> Capturas y flujos principales con una flota de ejemplo: alta de la flota, servicio de lubricante, inspección de neumáticos, jornada del operador y resumen semanal. Es una referencia funcional; la plataforma se actualiza con frecuencia.</div>
    <div><a class="boton sec" href="${BROCHURE}" download>Descargar brochure (PDF)</a></div>
  </div>
</div></section>

<section id="planes" style="background:#fff"><div class="envolver">
  <span class="etiqueta">Planes</span>
  <h2>Licencia por activo.</h2>
  <p class="intro">Empieza gratis. Los precios de la versión completa se cotizan según el tamaño y el tipo de flota.</p>
  <div class="rejilla">
    <div class="tarjeta plan"><h3>Gratis</h3><div class="para">Para ordenar la flota</div><ul class="lista"><li>Hasta 10 activos</li><li>En la nube, con internet</li><li>Lecturas, servicios, neumáticos y costos básicos</li></ul><p class="precio">US$ 0</p></div>
    <div class="tarjeta plan destacado"><h3>Completa</h3><div class="para">Para operar y prevenir</div><ul class="lista"><li>Tablet y teléfono sin señal</li><li>Inventario de lubricantes y filtros, previsión de compras</li><li>GPS del operador, emergencias y monitoreo</li><li>Costo por km completo y calculadora de flete</li><li>Resumen semanal con IA</li></ul><p class="precio">Por activo · a cotizar</p></div>
    <div class="tarjeta plan"><h3>Convenios</h3><div class="para">Flotas grandes y grupos</div><ul class="lista"><li>Precio por volumen</li><li>Paquetes de implementación y capacitación</li><li>Con un canal autorizado</li></ul><p class="precio">A convenir</p></div>
  </div>
</div></section>

<section id="garantia"><div class="envolver dos">
  <div>
    <span class="etiqueta">Garantía de datos</span>
    <h2>Información protegida y portable.</h2>
    <ul class="lista">
      <li><b>Propiedad:</b> la información de la flota pertenece a la empresa cliente.</li>
      <li><b>Aislamiento:</b> cada flota está separada de las demás y cada usuario ve lo que su rol permite.</li>
      <li><b>Exportación:</b> el administrador descarga los registros completos cuando lo necesita.</li>
    </ul>
  </div>
  <div class="aviso"><b>¿Y el GPS del operador?</b> Solo se guardan posiciones mientras hay una jornada o un viaje abierto. Lo demás se descarta, y las posiciones se borran a los 90 días. <a href="/privacidad">Lee la garantía completa</a>.</div>
</div></section>

<section id="aliados" style="background:#fff"><div class="envolver">
  <span class="etiqueta">Canales autorizados</span>
  <h2>Una plataforma independiente, con canales que la implementan.</h2>
  <p class="intro">CuidaloIA desarrolla y opera la plataforma. Sus canales autorizados la licencian, la implementan y capacitan en cada país.</p>
  <div class="tarjeta aliado"><div class="sello">VE</div><div><h3>Sarego Industrial (Distribuidora Sarego)</h3><p>Canal Autorizado e Integrador Oficial de CuidaloIA en Venezuela. Licenciamiento, implementación y capacitación para flotas y maquinaria pesada.</p><p style="margin-top:10px"><a href="/aliados">Ver canales y aliados →</a></p></div></div>
</div></section>

<section id="faq"><div class="envolver">
  <span class="etiqueta">Preguntas frecuentes</span>
  <h2>Lo que nos preguntan antes de empezar</h2>
  <div style="margin-top:24px">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
</div></section>

<section id="demo" style="padding-top:20px"><div class="envolver">
  <div class="banda" style="margin-bottom:40px"><div><h2>Míralo con tus propios equipos.</h2><p>Una sesión con el equipo técnico, con los casos de tu operación. Trae tus dudas: cuántos equipos, qué mides hoy y qué se te escapa.</p></div><a class="boton" href="#form-demo">Pedir la demo</a></div>
  <div class="dos">
    <div><span class="etiqueta">Demo</span><h2>Cuéntanos de tu flota.</h2><p class="intro">Te respondemos para coordinar la fecha.</p><p style="color:var(--gris)">¿Ya tienes cuenta? <a href="${PANEL}/login">Entra a cuidaloia.app</a>.</p></div>
    <div class="tarjeta">${FORMULARIO}</div>
  </div>
</div></section>
</main>`
  return esqueleto({ titulo: 'CuidaloIA · Mantenimiento predictivo para flotas y maquinaria pesada', descripcion: DESCRIPCION, ruta: '/', cuerpo, jsonld: jsonld() })
}

export function aliados(): string {
  const cuerpo = `<main class="pagina"><div class="envolver">
  <span class="etiqueta">Canales y aliados autorizados</span>
  <h1>CuidaloIA es independiente. Sus canales la llevan a cada operación.</h1>
  <p class="intro">CuidaloIA desarrolla y opera la plataforma. Los canales autorizados la licencian, la implementan y capacitan a los equipos de cada cliente.</p>
  <div class="tarjeta aliado" style="margin-top:32px"><div class="sello">VE</div><div>
    <h3>Sarego Industrial (Distribuidora Sarego)</h3>
    <p><b>Canal Autorizado e Integrador Oficial en Venezuela.</b></p>
    <ul class="lista" style="margin-top:12px"><li>Licenciamiento y convenios para flotas</li><li>Onboarding, implementación y capacitación por horas</li><li>Acompañamiento técnico en lubricación, neumáticos y análisis de aceite usado</li></ul>
  </div></div>
  <h2>Qué hace un canal autorizado</h2>
  <ul class="lista">
    <li>Licenciamiento y convenios según el tamaño de la flota.</li>
    <li>Configuración de la empresa, los roles y la primera carga de activos.</li>
    <li>Capacitación por rol y acompañamiento técnico.</li>
  </ul>
  <h2>¿Quieres ser canal o integrador?</h2>
  <p>Buscamos integradores con experiencia en mantenimiento de flotas y maquinaria pesada. <a class="boton chico" style="margin-left:8px" href="/#demo">Escríbenos</a></p>
</div></main>`
  return esqueleto({ titulo: 'Canales y aliados autorizados · CuidaloIA', descripcion: 'CuidaloIA es una plataforma independiente. Sarego Industrial es su Canal Autorizado e Integrador Oficial en Venezuela.', ruta: '/aliados', cuerpo })
}

export function privacidad(): string {
  const cuerpo = `<main class="pagina"><div class="envolver" style="max-width:860px">
  <span class="etiqueta">Garantía de datos y privacidad</span>
  <h1>Cómo cuidamos la información de tu flota.</h1>
  <p class="intro">Resumen de los compromisos de CuidaloIA con la información de tu flota. Las condiciones completas están en los términos de uso, que cada usuario acepta al entrar a cuidaloia.app.</p>
  <h2>Propiedad</h2>
  <p>La información que tu empresa carga en CuidaloIA pertenece a tu empresa y se usa para prestarle el servicio.</p>
  <h2>Quién puede verla</h2>
  <ul class="lista">
    <li>Los usuarios que tu empresa invita, según su rol: administrador, analista, técnico de campo o solo consulta.</li>
    <li>El personal técnico que tu empresa autorice para darle soporte. El administrador puede quitar ese acceso en cualquier momento.</li>
  </ul>
  <h2>Aislamiento</h2>
  <p>Cada flota está separada de las demás, en la base de datos propia de CuidaloIA.</p>
  <h2>Exportación</h2>
  <p>El administrador de tu empresa descarga en cualquier momento un archivo con todos los registros de la flota.</p>
  <h2>GPS y operadores</h2>
  <p>El teléfono del operador solo guarda posiciones mientras tiene una jornada o un viaje abierto; lo que envía fuera de eso se descarta. Las posiciones se borran a los 90 días; queda el resumen de cada viaje.</p>
  <h2>Inteligencia artificial</h2>
  <p>El resumen semanal se redacta con un servicio de IA de pago que no entrena con tus datos. A la IA le llegan los hechos calculados por la plataforma, sin los nombres de los operadores.</p>
  <h2>Contacto</h2>
  <p>Para cualquier consulta sobre tus datos, escríbenos desde el <a href="/#demo">formulario</a> o pídeselo al administrador de tu empresa en la app.</p>
</div></main>`
  return esqueleto({ titulo: 'Garantía de datos y privacidad · CuidaloIA', descripcion: 'Propiedad de la información, aislamiento por flota y por rol, y exportación de los registros.', ruta: '/privacidad', cuerpo })
}

export function gracias(ok: boolean, mensaje?: string): string {
  const cuerpo = `<main class="pagina"><div class="envolver" style="max-width:720px">
  <h1>${ok ? 'Recibimos tu solicitud.' : 'No se pudo enviar.'}</h1>
  <p class="intro">${ok ? 'Te escribimos pronto para coordinar la demo técnica.' : (mensaje ?? 'Intenta de nuevo en un rato.')}</p>
  <a class="boton" href="/">Volver al inicio</a>
</div></main>`
  return esqueleto({ titulo: 'Demo técnica · CuidaloIA', descripcion: DESCRIPCION, ruta: '/gracias', cuerpo, indexar: false })
}
