// Página de presentación de cuidaloia.com (Andrea, 31/dic/2026): la tarjeta de
// presentación de Cuídalo IA. Provisional hasta tener el logo del focus group.
export function landing(): string {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cuídalo IA · Observa, detecta y alerta</title>
<meta name="description" content="Observabilidad, detección y alarmas autónomas con inteligencia artificial que preservan la vida útil de tus equipos, aseguran la continuidad del servicio y reducen los costos operativos.">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="canonical" href="https://cuidaloia.com/">
<meta name="theme-color" content="#123a4a">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Cuídalo IA">
<meta property="og:locale" content="es_VE">
<meta property="og:url" content="https://cuidaloia.com/">
<meta property="og:title" content="Cuídalo IA · Observa, detecta y alerta">
<meta property="og:description" content="Observabilidad, detección y alarmas autónomas con inteligencia artificial para tu flota y tus equipos.">
<meta property="og:image" content="https://cuidaloia.com/compartir.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<style>
  :root { --azul: #123a4a; --ambar: #e8a23a; --celeste: #5fb4d8; --fondo: #f3f5f6; --texto: #1d2a30; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--texto); background: var(--fondo); line-height: 1.5; }
  header { background: var(--azul); color: #fff; padding: 20px 6vw; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  header .marca { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 1.2rem; }
  a.boton { display: inline-block; background: var(--ambar); color: var(--azul); font-weight: 700; padding: 10px 20px; border-radius: 8px; text-decoration: none; }
  a.boton.claro { background: transparent; color: #fff; border: 1px solid rgba(255,255,255,.5); }
  .heroe { background: var(--azul); color: #fff; padding: 56px 6vw 72px; }
  .heroe h1 { font-size: clamp(2rem, 5vw, 3.2rem); margin: 0 0 8px; line-height: 1.1; }
  .heroe .lema { color: var(--ambar); font-weight: 700; letter-spacing: .04em; margin: 0 0 18px; }
  .heroe p { max-width: 720px; font-size: 1.15rem; opacity: .92; margin: 0 0 28px; }
  main { padding: 48px 6vw; display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
  .pilar { background: #fff; border-radius: 12px; padding: 22px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  .pilar h2 { margin: 0 0 6px; color: var(--azul); font-size: 1.15rem; }
  .pilar p { margin: 0; color: #4a5a61; }
  .resultado { padding: 0 6vw 56px; }
  .resultado ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
  .resultado li { border-left: 4px solid var(--ambar); background: #fff; padding: 14px 16px; border-radius: 6px; font-weight: 600; }
  footer { padding: 24px 6vw; color: #6b7a80; font-size: .9rem; }
</style>
</head>
<body>
<header>
  <span class="marca"><img src="/favicon.svg" alt="" width="32" height="32"> Cuídalo IA</span>
  <a class="boton claro" href="https://cuidaloia.app/login">Entrar</a>
</header>
<section class="heroe">
  <h1>Cuídalo IA</h1>
  <p class="lema">OBSERVA · DETECTA · ALERTA</p>
  <p>Observabilidad, detección y alarmas autónomas con inteligencia artificial que preservan la vida útil de tus equipos, aseguran la continuidad del servicio y reducen los costos operativos.</p>
  <a class="boton" href="https://cuidaloia.app/login">Entrar al panel</a>
</section>
<main>
  <div class="pilar"><h2>Observa</h2><p>Cada vehículo y equipo en el mapa, en tiempo real. El kilometraje del GPS se compara con el odómetro y mantiene al día lecturas y vida útil.</p></div>
  <div class="pilar"><h2>Detecta</h2><p>Fluidos y filtros por vencer, desgaste de neumáticos, presión baja, excesos de velocidad, frenadas bruscas y posibles choques.</p></div>
  <div class="pilar"><h2>Alerta</h2><p>Avisos al responsable antes de que la falla pare la operación, y el mantenimiento proyectado de la semana, la quincena y el mes.</p></div>
</main>
<section class="resultado">
  <ul>
    <li>Más vida útil de tus equipos</li>
    <li>Continuidad del servicio</li>
    <li>Menos costo por kilómetro</li>
  </ul>
</section>
<footer>© ${new Date().getFullYear()} Cuídalo IA</footer>
</body>
</html>`
}
