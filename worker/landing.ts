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
  'Observabilidad autónoma de activos y mantenimiento predictivo con IA para flotas y maquinaria pesada: detecta el desgaste antes de que la máquina se pare. Sin servidores, con operación en campo sin señal.'

const CSS = `
:root{--fondo:#0B1120;--fondo2:#111a2e;--acento:#0066FF;--senal:#00D4B2;--claro:#F8FAFC;--gris:#94a3b8;--linea:rgba(148,163,184,.18);--texto:#0f172a}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:Inter,"Segoe UI",system-ui,-apple-system,Roboto,sans-serif;color:var(--claro);background:var(--fondo);line-height:1.55;-webkit-font-smoothing:antialiased}
a{color:inherit}img{max-width:100%}
.envolver{max-width:1160px;margin:0 auto;padding:0 24px}
header.barra{position:sticky;top:0;z-index:10;background:rgba(11,17,32,.88);backdrop-filter:blur(10px);border-bottom:1px solid var(--linea)}
header.barra .envolver{display:flex;align-items:center;justify-content:space-between;gap:16px;height:64px}
.logo{display:flex;align-items:center;gap:10px;text-decoration:none;font-size:1.25rem;letter-spacing:-.01em}
.logo b{color:var(--acento);font-weight:800}.logo span{font-weight:500}
nav.menu{display:flex;gap:22px;font-size:.92rem;color:var(--gris)}nav.menu a{text-decoration:none}nav.menu a:hover{color:var(--claro)}
.boton{display:inline-flex;align-items:center;gap:8px;background:var(--acento);color:#fff;font-weight:700;padding:12px 20px;border-radius:10px;text-decoration:none;border:0;font-size:1rem;cursor:pointer}
.boton:hover{filter:brightness(1.1)}.boton.sec{background:transparent;border:1px solid var(--linea);color:var(--claro)}.boton.chico{padding:8px 14px;font-size:.9rem}
.etiqueta{display:inline-block;font-size:.78rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--senal);margin-bottom:14px}
section{padding:88px 0;border-bottom:1px solid var(--linea)}
h1{font-size:clamp(2.2rem,5.2vw,3.7rem);line-height:1.06;letter-spacing:-.025em;margin:0 0 20px;max-width:920px}
h2{font-size:clamp(1.7rem,3.4vw,2.5rem);line-height:1.12;letter-spacing:-.02em;margin:0 0 14px}
h3{font-size:1.12rem;margin:0 0 8px}
p.intro{font-size:1.12rem;color:#cbd5e1;max-width:760px;margin:0 0 32px}
.heroe{padding:96px 0 88px;background:radial-gradient(1000px 500px at 80% -10%,rgba(0,102,255,.25),transparent 60%),radial-gradient(700px 400px at 0% 110%,rgba(0,212,178,.12),transparent 60%)}
.heroe .acciones{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:36px}
.senales{display:flex;gap:26px;flex-wrap:wrap;color:var(--gris);font-size:.92rem}.senales span::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--senal);margin-right:8px;box-shadow:0 0 0 4px rgba(0,212,178,.15)}
.rejilla{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}
.tarjeta{background:var(--fondo2);border:1px solid var(--linea);border-radius:14px;padding:24px}
.tarjeta p{margin:0;color:#cbd5e1}.tarjeta .num{font-size:.8rem;font-weight:800;color:var(--acento);letter-spacing:.08em;margin-bottom:10px;display:block}
.claro{background:var(--claro);color:var(--texto)}.claro p.intro{color:#334155}.claro .etiqueta{color:#0f766e}
.claro .tarjeta{background:#fff;border-color:#e2e8f0}.claro .tarjeta p{color:#475569}
table.comparar{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;font-size:.97rem}
table.comparar th,table.comparar td{padding:14px 18px;text-align:left;border-bottom:1px solid #e2e8f0;vertical-align:top}
table.comparar thead th{background:#0B1120;color:#fff;font-size:.9rem}table.comparar thead th:last-child{background:var(--acento)}
table.comparar td:first-child{font-weight:700;color:#0f172a;width:24%}table.comparar td:nth-child(2){color:#64748b}table.comparar td:last-child{color:#0f172a}
.aviso{border-left:3px solid var(--senal);background:rgba(0,212,178,.07);padding:14px 18px;border-radius:8px;color:#cbd5e1;font-size:.95rem}
.claro .aviso{color:#334155;background:#ecfeff}
.dos{display:grid;gap:32px;grid-template-columns:1.1fr .9fr;align-items:start}@media(max-width:860px){.dos{grid-template-columns:1fr}nav.menu{display:none}}
ul.lista{list-style:none;padding:0;margin:0;display:grid;gap:10px}ul.lista li{padding-left:26px;position:relative;color:#cbd5e1}ul.lista li::before{content:"";position:absolute;left:0;top:.55em;width:12px;height:2px;background:var(--senal)}
.claro ul.lista li{color:#334155}
.plan h3{font-size:1.3rem}.plan .para{color:var(--gris);font-size:.92rem;margin-bottom:14px}.plan.destacado{border-color:var(--acento);box-shadow:0 0 0 1px var(--acento)}
.precio{font-weight:700;color:var(--senal);margin:14px 0 0}
details{background:var(--fondo2);border:1px solid var(--linea);border-radius:12px;padding:16px 20px}details+details{margin-top:10px}
summary{cursor:pointer;font-weight:700;list-style:none}summary::-webkit-details-marker{display:none}summary::after{content:"+";float:right;color:var(--acento)}details[open] summary::after{content:"–"}
details p{color:#cbd5e1;margin:12px 0 0}
form.demo{display:grid;gap:14px;grid-template-columns:1fr 1fr}form.demo .ancho{grid-column:1/-1}@media(max-width:640px){form.demo{grid-template-columns:1fr}}
label.campo{display:grid;gap:6px;font-size:.88rem;color:#cbd5e1}
input,select,textarea{font:inherit;color:var(--claro);background:#0b1326;border:1px solid var(--linea);border-radius:10px;padding:11px 13px}
input:focus,select:focus,textarea:focus{outline:2px solid var(--acento);border-color:transparent}textarea{min-height:110px;resize:vertical}
.trampa{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.estado{font-size:.95rem}.estado.ok{color:var(--senal)}.estado.error{color:#fca5a5}
.aliado{display:flex;gap:20px;align-items:flex-start}.aliado .sello{flex:none;width:56px;height:56px;border-radius:12px;background:#fff;color:#0B1120;display:grid;place-items:center;font-weight:800}
footer{padding:48px 0 36px;color:var(--gris);font-size:.9rem}footer .cols{display:grid;gap:24px;grid-template-columns:2fr 1fr 1fr 1fr}@media(max-width:760px){footer .cols{grid-template-columns:1fr 1fr}}
footer h4{color:var(--claro);font-size:.85rem;text-transform:uppercase;letter-spacing:.08em;margin:0 0 12px}footer a{display:block;text-decoration:none;margin:6px 0}footer a:hover{color:var(--claro)}
.legal{margin-top:32px;padding-top:20px;border-top:1px solid var(--linea);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.pagina{padding:72px 0}.pagina h1{font-size:clamp(2rem,4.2vw,3rem)}.pagina h2{font-size:1.5rem;margin-top:40px}.pagina p,.pagina li{color:#cbd5e1}
`

const LOGO = `<svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="#0066FF" stroke-width="5"/><circle cx="32" cy="32" r="12" fill="none" stroke="#0066FF" stroke-opacity=".45" stroke-width="2.5"/><polyline points="9,32 22,32 27,22 32,42 37,27 40,32 55,32" fill="none" stroke="#00D4B2" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`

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
<meta name="theme-color" content="#0B1120">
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
    <a href="/#razones">Por qué</a><a href="/#comparativa">Comparativa</a><a href="/#implementacion">Implementación</a><a href="/#planes">Planes</a><a href="/aliados">Aliados</a><a href="/#faq">Preguntas</a>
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
    <div><a class="logo" href="/">${LOGO}<span>Cuidalo<b>IA</b></span></a><p style="max-width:360px">Observabilidad autónoma de activos y mantenimiento predictivo con IA. Plataforma independiente; tus datos son tuyos.</p></div>
    <div><h4>Producto</h4><a href="/#razones">Por qué CuidaloIA</a><a href="/#comparativa">Comparativa</a><a href="/#planes">Planes</a><a href="${BROCHURE}">Brochure (PDF)</a></div>
    <div><h4>Empresa</h4><a href="/aliados">Canales y aliados</a><a href="/#implementacion">Implementación</a><a href="/#demo">Demo técnica</a><a href="/#faq">Preguntas frecuentes</a></div>
    <div><h4>Acceso</h4><a href="${PANEL}/login">Entrar a cuidaloia.app</a><a href="/privacidad">Garantía de datos y privacidad</a><a href="${PANEL}/login">Términos de uso (en la app)</a></div>
  </div>
  <div class="legal"><span>© ${AÑO()} CuidaloIA. Todos los derechos reservados.</span><span>cuidaloia.com · cuidaloia.app</span></div>
</div></footer>`
}

const RAZONES: [string, string][] = [
  ['Sin TI ni servidores', 'Funciona en el navegador y como app en el teléfono o la tablet. No instalas servidores, no contratas hosting y no depende de tu departamento de TI.'],
  ['Prevención, no reacción', 'Vida útil de cada lubricante y filtro, desgaste de neumáticos proyectado hasta 1,5 mm, análisis de aceite usado y lecturas atrasadas: ves lo que viene en 7, 15 y 30 días, no lo que ya se rompió.'],
  ['Operación en campo sin señal', 'La versión completa guarda una copia en el equipo: el técnico registra en el patio o en la mina sin internet y todo se sincroniza al volver la señal.'],
  ['Despliegue rápido y por roles', 'Administrador, operador y solo consulta. El operador inicia y cierra su jornada desde un enlace, sin cuenta ni contraseña. Arrancas con lo que ya tienes: activos, lecturas y compartimientos.'],
  ['Independencia y datos exportables', 'Tus datos son tuyos: los descargas completos cuando quieras desde la app. Ningún canal comercial ve tu información, y cada flota está aislada de las demás.'],
  ['Escala por activo', 'Empiezas con pocos equipos y creces al ritmo de tu flota: camiones, maquinaria pesada por horas o equipos mixtos con odómetro y horómetro.'],
]

const COMPARA: [string, string, string][] = [
  ['Enfoque', 'Registrar órdenes de trabajo después de la falla.', 'Observar el activo y alertar antes de que la falla pare la operación.'],
  ['Infraestructura', 'Servidor propio o licencias por puesto, con soporte de TI.', 'En la nube, sin servidores ni instalaciones. Se abre en cualquier navegador.'],
  ['Trabajo en campo', 'Se anota en papel y se transcribe después (o no se transcribe).', 'App en el teléfono o la tablet, con registro sin señal y sincronización al volver.'],
  ['Datos de uso', 'Lecturas manuales y desactualizadas.', 'Lecturas desde los servicios, las cargas y el GPS; el odómetro se compara con el recorrido real.'],
  ['Neumáticos y fluidos', 'Hojas de cálculo aparte, sin proyección.', 'Vida útil restante, proyección de desgaste, pérdida por presión e inventario con costo promedio.'],
  ['Análisis y alertas', 'Reportes que alguien tiene que revisar.', 'Alertas autónomas (vencimientos, velocidad, maniobras bruscas, emergencias) y resumen semanal priorizado por IA.'],
  ['Propiedad de los datos', 'Atados al proveedor o al archivo de una persona.', 'Del cliente, exportables en cualquier momento, aislados por flota y por rol.'],
]

const FAQ: [string, string][] = [
  ['¿CuidaloIA es un CMMS o un software de taller?', 'No. Un CMMS administra órdenes de trabajo. CuidaloIA observa el estado y el uso de cada activo (lecturas, fluidos, neumáticos, análisis de aceite, GPS y conducción) y avisa antes de que algo pare la operación. Puede convivir con el sistema de taller que ya tengas.'],
  ['¿Qué hace exactamente la inteligencia artificial?', 'Las detecciones y alertas son reglas técnicas con umbrales que se pueden verificar. La IA lee esos hechos cada semana, los ordena por prioridad y redacta el resumen para el responsable. Solo usa cifras calculadas por la plataforma: si escribe un número que no está en los datos, se descarta.'],
  ['¿Necesito servidores o un equipo de TI?', 'No. La plataforma corre en la nube y se usa desde el navegador o como app instalada en el teléfono. Tu equipo solo necesita un correo para entrar.'],
  ['¿Funciona sin internet?', 'Sí, en la versión completa: el equipo guarda una copia y registra sin señal; sincroniza al reconectarse. Si un equipo pasa mucho tiempo sin sincronizar, la plataforma lo avisa para que no se pierdan datos.'],
  ['¿Quién ve los datos de mi flota?', 'Tú y los usuarios que invites, con el rol que les asignes. El personal técnico que opera el servicio y el ingeniero que tú autorices por su nombre, para ayudarte. Ningún vendedor ni canal comercial ve tu información, y tus datos no se cruzan con los de otras flotas.'],
  ['¿Puedo llevarme mis datos?', 'Sí. El administrador de tu empresa descarga en cualquier momento un archivo con todos los registros de la flota, sin pedir permiso a nadie.'],
  ['¿El GPS sigue a los operadores fuera del trabajo?', 'No. Solo se guardan posiciones con una jornada o un viaje abierto. Lo que el teléfono envía después se descarta, y las posiciones se borran a los 90 días.'],
  ['¿Cómo se licencia?', 'Por activo, con una versión gratuita de hasta 10 activos en la nube y una versión completa con todas las funciones. Para flotas grandes hay convenios. Te cotizamos según tu flota.'],
  ['¿Qué es Sarego Industrial para CuidaloIA?', 'Es el Canal Autorizado e Integrador Oficial en Venezuela: vende las licencias, implementa y capacita. No es dueño de la plataforma ni de tus datos, y su área comercial no tiene acceso a tu información.'],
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
  const cuerpo = `
<main>
<section class="heroe" id="inicio"><div class="envolver">
  <span class="etiqueta">Observabilidad autónoma de activos · Mantenimiento predictivo con IA</span>
  <h1>Detecta el desgaste antes de que la máquina se pare.</h1>
  <p class="intro">CuidaloIA observa cada camión y cada equipo pesado: lecturas, lubricantes, filtros, neumáticos, análisis de aceite usado, GPS y conducción. Te avisa a tiempo y cada semana te dice qué atender primero. Sin servidores, sin instalar nada y funcionando en campo aunque no haya señal.</p>
  <div class="acciones"><a class="boton" href="#demo">Pedir demo técnica</a><a class="boton sec" href="#como-funciona">Ver cómo funciona y los planes</a></div>
  <div class="senales"><span>Observa</span><span>Detecta</span><span>Alerta</span><span>Plataforma independiente: tus datos son tuyos</span></div>
</div></section>

<section id="como-funciona"><div class="envolver dos">
  <div>
    <span class="etiqueta">Cómo funciona</span>
    <h2>Del dato de campo a la alerta, sin pasos en el medio.</h2>
    <p class="intro" style="margin-bottom:20px">Tu equipo registra en el teléfono o la tablet, y el GPS del operador alimenta el recorrido. CuidaloIA calcula la vida útil, proyecta el desgaste y compara el odómetro contra el recorrido real. Si algo se sale de lo normal, avisa al responsable.</p>
    <ul class="lista">
      <li><b>Observa:</b> mapa en tiempo real, lecturas de km y horas, vida útil de cada compartimiento, neumáticos por posición.</li>
      <li><b>Detecta:</b> cambios vencidos o por vencer, desgaste irregular, presión baja, excesos de velocidad con tolerancia para adelantar, frenadas y curvas bruscas, posibles choques.</li>
      <li><b>Alerta:</b> avisos al responsable, botones de emergencia del operador, pantalla de monitoreo para la oficina y resumen semanal priorizado por IA.</li>
    </ul>
  </div>
  <div class="aviso"><b>Cómo usamos la IA, sin exagerar.</b> Las detecciones son reglas técnicas con umbrales que tu equipo puede verificar. La IA lee esos hechos cada semana, los ordena por prioridad y redacta el resumen. Solo usa cifras calculadas por la plataforma: si escribe un número que no está en tus datos, se descarta.</div>
</div></section>

<section id="razones"><div class="envolver">
  <span class="etiqueta">6 razones para licenciar CuidaloIA</span>
  <h2>Hecho para la operación, no para la oficina de sistemas.</h2>
  <p class="intro">Lo que cambia cuando la información del activo se mueve sola en vez de esperar a que alguien la pase a una hoja de cálculo.</p>
  <div class="rejilla">${RAZONES.map(([t, d], i) => `<div class="tarjeta"><span class="num">0${i + 1}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>

<section class="claro" id="comparativa"><div class="envolver">
  <span class="etiqueta">Comparativa</span>
  <h2>Software tradicional frente a CuidaloIA</h2>
  <p class="intro">Un CMMS o un Excel te dicen qué pasó. CuidaloIA te dice qué va a pasar y a quién avisarle.</p>
  <div style="overflow-x:auto"><table class="comparar">
    <thead><tr><th></th><th>Software tradicional (CMMS / Excel)</th><th>CuidaloIA</th></tr></thead>
    <tbody>${COMPARA.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody>
  </table></div>
</div></section>

<section id="brochure"><div class="envolver dos">
  <div>
    <span class="etiqueta">Brochure y madurez del producto</span>
    <h2>Mira los flujos antes de la demo.</h2>
    <p class="intro" style="margin-bottom:20px">El brochure trae capturas de la plataforma con una flota de ejemplo (datos ficticios) y los flujos principales: alta de la flota, servicio de lubricante, inspección de neumáticos, jornada del operador y resumen semanal.</p>
    <a class="boton" href="${BROCHURE}" download>Descargar brochure (PDF)</a>
  </div>
  <div class="aviso"><b>Referencia funcional, en evolución continua.</b> CuidaloIA publica mejoras con frecuencia. Las capturas muestran cómo funciona hoy; la apariencia final y los módulos pueden cambiar. En la demo técnica ves la versión vigente con los casos de tu operación.</div>
</div></section>

<section class="claro" id="implementacion"><div class="envolver">
  <span class="etiqueta">Adopción, manuales e implementación</span>
  <h2>Una plataforma se paga cuando la gente la usa.</h2>
  <p class="intro">Por eso la implementación es un servicio propio, con horas de trabajo técnico y guías por rol, separado de la venta.</p>
  <div class="rejilla">
    <div class="tarjeta"><h3>Guías prácticas por rol</h3><p>Administrador de la flota, jefe de mantenimiento, técnico de campo, operador y gerencia: cada uno recibe lo que necesita para su trabajo diario. Las guías se entregan en la implementación y se actualizan con cada versión.</p></div>
    <div class="tarjeta"><h3>Onboarding</h3><p>Configuramos tu empresa, los roles y los usuarios, y dejamos lista la primera carga de activos, compartimientos, lubricantes y neumáticos con lo que ya tienes.</p></div>
    <div class="tarjeta"><h3>Implementación</h3><p>Lecturas iniciales, límites de velocidad, operadores y enlaces del GPS, inventario de fluidos y pantalla de monitoreo. Se trabaja contigo en sitio o a distancia.</p></div>
    <div class="tarjeta"><h3>Capacitación por horas</h3><p>Sesiones por rol, en el patio o en la oficina, contratadas por paquetes de horas. El equipo técnico de integradores es distinto del comercial: quien te capacita no es quien te vende.</p></div>
  </div>
</div></section>

<section id="planes"><div class="envolver">
  <span class="etiqueta">Planes y licenciamiento</span>
  <h2>Licencia por activo. Convenios para flotas grandes.</h2>
  <p class="intro">Empieza gratis y pasa a la versión completa cuando lo necesites. Los precios se cotizan según el tamaño y el tipo de tu flota.</p>
  <div class="rejilla">
    <div class="tarjeta plan"><h3>Gratis</h3><div class="para">Para empezar a ordenar la flota</div><ul class="lista"><li>Hasta 10 activos</li><li>En la nube, con internet</li><li>Lecturas, servicios, neumáticos y costos básicos</li></ul><p class="precio">US$ 0</p></div>
    <div class="tarjeta plan destacado"><h3>Completa</h3><div class="para">Para operar y prevenir</div><ul class="lista"><li>Copia en el equipo y registro sin señal</li><li>GPS del operador, emergencias y monitoreo en la oficina</li><li>Previsión de cambios y compras, inventario de fluidos</li><li>Costo por km completo y calculadora de flete</li><li>Resumen semanal con IA</li></ul><p class="precio">Por activo · a cotizar</p></div>
    <div class="tarjeta plan"><h3>Convenios</h3><div class="para">Flotas grandes y grupos de empresas</div><ul class="lista"><li>Precio por volumen</li><li>Paquetes de implementación y capacitación</li><li>A través de un canal autorizado</li></ul><p class="precio">A convenir</p></div>
  </div>
</div></section>

<section class="claro" id="garantia"><div class="envolver dos">
  <div>
    <span class="etiqueta">Garantía de datos</span>
    <h2>Tus datos son 100 % tuyos.</h2>
    <ul class="lista">
      <li><b>Propiedad:</b> la información de tu flota es de tu empresa. No se vende, no se cede y no se usa para otros fines.</li>
      <li><b>Aislamiento por rol:</b> cada usuario ve lo que su rol permite, y cada flota está aislada de las demás: no hay cruce de datos entre clientes.</li>
      <li><b>Sin acceso comercial:</b> ningún vendedor ni canal comercial ve tu información. Solo el personal técnico que opera el servicio y el ingeniero que tú autorices por su nombre.</li>
      <li><b>Exportación libre:</b> el administrador de tu empresa descarga todos los registros cuando quiera.</li>
    </ul>
  </div>
  <div class="aviso"><b>¿Y el GPS del operador?</b> Solo se guardan posiciones mientras hay una jornada o un viaje abierto. Lo demás se descarta, y las posiciones se borran a los 90 días. <a href="/privacidad">Lee la garantía completa</a>.</div>
</div></section>

<section id="aliados"><div class="envolver">
  <span class="etiqueta">Canales y aliados autorizados</span>
  <h2>Una plataforma independiente, con canales que la implementan.</h2>
  <p class="intro">CuidaloIA es una plataforma 100 % independiente. Sus canales autorizados venden las licencias, implementan y capacitan en cada país; no son dueños de la plataforma ni de los datos de sus clientes.</p>
  <div class="tarjeta aliado"><div class="sello">VE</div><div><h3>Sarego Industrial (Distribuidora Sarego)</h3><p>Canal Autorizado e Integrador Oficial de CuidaloIA en Venezuela. Licenciamiento, implementación y capacitación para flotas y maquinaria pesada.</p><p style="margin-top:10px"><a href="/aliados">Ver canales y aliados →</a></p></div></div>
</div></section>

<section id="faq"><div class="envolver">
  <span class="etiqueta">Preguntas frecuentes</span>
  <h2>Lo que nos preguntan antes de empezar</h2>
  <div style="margin-top:24px">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
</div></section>

<section id="demo"><div class="envolver dos">
  <div>
    <span class="etiqueta">Demo técnica</span>
    <h2>Te mostramos CuidaloIA con los casos de tu operación.</h2>
    <p class="intro">Una sesión con el equipo técnico, no una presentación de ventas. Trae tus dudas: cuántos equipos, qué mides hoy y qué se te escapa.</p>
    <p style="color:var(--gris)">¿Ya tienes cuenta? <a href="${PANEL}/login">Entra a cuidaloia.app</a>.</p>
  </div>
  <div class="tarjeta">${FORMULARIO}</div>
</div></section>
</main>`
  return esqueleto({ titulo: 'CuidaloIA · Observabilidad autónoma de activos y mantenimiento predictivo con IA', descripcion: DESCRIPCION, ruta: '/', cuerpo, jsonld: jsonld() })
}

export function aliados(): string {
  const cuerpo = `<main class="pagina"><div class="envolver">
  <span class="etiqueta">Canales y aliados autorizados</span>
  <h1>CuidaloIA es independiente. Sus canales la llevan a cada operación.</h1>
  <p class="intro">La plataforma, su desarrollo y la custodia de los datos son de CuidaloIA. Los canales autorizados venden las licencias, implementan y capacitan. Ningún canal es dueño de la plataforma ni tiene acceso a la información privada de sus clientes.</p>
  <div class="tarjeta aliado" style="margin-top:32px"><div class="sello">VE</div><div>
    <h3>Sarego Industrial (Distribuidora Sarego)</h3>
    <p><b>Canal Autorizado e Integrador Oficial en Venezuela.</b></p>
    <ul class="lista" style="margin-top:12px"><li>Licenciamiento y convenios para flotas</li><li>Onboarding, implementación y capacitación por horas</li><li>Acompañamiento técnico en lubricación, neumáticos y análisis de aceite usado</li></ul>
  </div></div>
  <h2>Lo que un canal puede y no puede hacer</h2>
  <ul class="lista">
    <li>Puede venderte la licencia, configurar tu empresa y capacitar a tu equipo.</li>
    <li>Su ingeniero puede ayudarte con tus datos solo si tú lo autorizas por su nombre, y puedes quitarle el acceso cuando quieras.</li>
    <li>Su área comercial no ve la información de tu flota, ni tus activos, lecturas, costos o recorridos.</li>
    <li>Tus datos no se cruzan con los de otros clientes del canal.</li>
  </ul>
  <h2>¿Quieres ser canal o integrador?</h2>
  <p>Buscamos integradores con experiencia en mantenimiento de flotas y maquinaria pesada. <a class="boton chico" style="margin-left:8px" href="/#demo">Escríbenos</a></p>
</div></main>`
  return esqueleto({ titulo: 'Canales y aliados autorizados · CuidaloIA', descripcion: 'CuidaloIA es una plataforma independiente. Sarego Industrial es su Canal Autorizado e Integrador Oficial en Venezuela.', ruta: '/aliados', cuerpo })
}

export function privacidad(): string {
  const cuerpo = `<main class="pagina"><div class="envolver" style="max-width:860px">
  <span class="etiqueta">Garantía de datos y privacidad</span>
  <h1>Tus datos son tuyos. Así lo cuidamos.</h1>
  <p class="intro">Resumen de los compromisos de CuidaloIA con la información de tu flota. Las condiciones completas están en los términos de uso, que cada usuario acepta al entrar a cuidaloia.app.</p>
  <h2>Propiedad</h2>
  <p>La información que tu empresa carga en CuidaloIA es de tu empresa. No se vende, no se cede a terceros y no se usa para otros fines que prestarte el servicio.</p>
  <h2>Quién puede verla</h2>
  <ul class="lista">
    <li>Los usuarios que tu empresa invita, según su rol: administrador, operador o solo consulta.</li>
    <li>El personal técnico que opera la plataforma, para darte soporte.</li>
    <li>El ingeniero que tu empresa autorice por su nombre. Tu administrador puede quitarle el acceso en cualquier momento.</li>
    <li>Nunca el personal comercial de los canales: vendedores ni gerentes comerciales.</li>
  </ul>
  <h2>Aislamiento</h2>
  <p>Cada flota está separada de las demás: no hay cruce de datos entre clientes. La base de datos de CuidaloIA es propia y no se comparte con los sistemas de ningún canal.</p>
  <h2>Exportación</h2>
  <p>El administrador de tu empresa descarga en cualquier momento un archivo con todos los registros de la flota.</p>
  <h2>GPS y operadores</h2>
  <p>El teléfono del operador solo guarda posiciones mientras tiene una jornada o un viaje abierto; lo que envía fuera de eso se descarta. Las posiciones se borran a los 90 días; queda el resumen de cada viaje.</p>
  <h2>Inteligencia artificial</h2>
  <p>El resumen semanal se redacta con un servicio de IA de pago que no entrena con tus datos. A la IA le llegan los hechos calculados por la plataforma, sin los nombres de los operadores.</p>
  <h2>Contacto</h2>
  <p>Para cualquier consulta sobre tus datos, escríbenos desde el <a href="/#demo">formulario</a> o pídeselo al administrador de tu empresa en la app.</p>
</div></main>`
  return esqueleto({ titulo: 'Garantía de datos y privacidad · CuidaloIA', descripcion: 'Propiedad 100 % del cliente, aislamiento por rol y por flota, exportación libre y sin acceso de canales comerciales.', ruta: '/privacidad', cuerpo })
}

export function gracias(ok: boolean, mensaje?: string): string {
  const cuerpo = `<main class="pagina"><div class="envolver" style="max-width:720px">
  <h1>${ok ? 'Recibimos tu solicitud.' : 'No se pudo enviar.'}</h1>
  <p class="intro">${ok ? 'Te escribimos pronto para coordinar la demo técnica.' : (mensaje ?? 'Intenta de nuevo en un rato.')}</p>
  <a class="boton" href="/">Volver al inicio</a>
</div></main>`
  return esqueleto({ titulo: 'Demo técnica · CuidaloIA', descripcion: DESCRIPCION, ruta: '/gracias', cuerpo, indexar: false })
}
