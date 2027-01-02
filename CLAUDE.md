# Notas para Claude

- **Nombre: Cuídalo IA** (Andrea, 31/dic/2026; reemplaza a EnMarcha). Tarjeta de
  presentación: "Observabilidad, detección y alarmas autónomas con inteligencia
  artificial que preservan la vida útil de tus equipos, aseguran la continuidad del
  servicio y reducen los costos operativos" (lema "Observa · Detecta · Alerta"). Todo
  se orienta a eso. Ojo: las detecciones son reglas; la IA es el resumen semanal (0189), que ordena
  y redacta pero no calcula: las cifras salen de la app.
- **Dominios** (Andrea, 31/dic/2026): panel en **cuidaloia.app**; presentación y
  correo en **cuidaloia.com** (`worker/landing.ts`); cuidalo-ia.com y los www
  redirigen (`worker/index.ts`, rutas en `wrangler.toml`). **Nada de la app queda en
  distribuidorasarego.com.** El viejo `flota.distribuidorasarego.com`
  se quitó (Andrea, 31/dic/2026: era de prueba), sin mudanza. Constantes en `lib/marca.ts`.
  Correos **sin Resend** (Andrea, 31/dic/2026): salen por Cloudflare Email Service desde
  este Worker (`POST /api/correo`, `worker/correo.ts`, binding `CORREO`, clave
  `CORREO_CLAVE`), remitente `notificaciones@cuidaloia.com`; las Edge Functions lo llaman
  (`_shared/flotaMarca.ts` del repo retail) y si falla salen por la vía vieja.
- **Antes: EnMarcha** (Andrea, 31/dic/2026, provisional). SAREGO es un
  distribuidor, no el dueño del software: **no aparece en nada que vea el
  cliente o el chofer** (pantallas, PDF, correos, manifiesto de la PWA). Se
  dice "tu distribuidor" / "del distribuidor" (pill "Distribuidor" para sus
  productos). Los mensajes viejos de la base que lo nombran se cambian al
  mostrarlos (`sinMarcaDistribuidor` en `ErrorMsg` y `mensajeError`); un
  texto nuevo no debe nombrarlo. Términos de uso versión 2 (0176). En el
  código y en estas notas el nombre interno sigue igual (`esSarego`,
  `flota_es_sarego`, "personal de SAREGO").

- **FASE PREPARATORIA: NO HAY NINGÚN CLIENTE ACTIVO** (Andrea, 2/ene/2027: "recuerda todo el tiempo").
  Todo lo que hay en la base es de prueba o de demostración. Nada de lo que se decida debe suponer
  clientes reales, usuarios que molestar ni historia que cuidar (p. ej., subir la versión de los términos
  no afecta a nadie). Cuando entre el primer cliente real, Andrea lo dirá y se quita esta nota.
- **TODO ES DE PRUEBA** (Andrea, 31/dic/2026): los vehículos, conductores, viajes,
  posiciones y alertas que hay hoy en la base **no son reales**. DISTRIBUIDORA SAREGO:
  sa001, SA002, SA003, sa004 y sus 4 conductores;
  TRANSGALLO CA: TG010. Sirven para probar: no sacar conclusiones de negocio ni de
  conducción de esos datos, y se pueden corregir o borrar sin cuidar historia. Los
  reales se crean después; cuando Andrea lo diga, se quita esta nota.
- **Base propia** (Andrea, 1/ene/2027): Cuídalo IA usa `odtyyqspedrukvbkmisb` (cuidalo-ia),
  ya no la del CRM. Lo de la B2B y el ERP (botellas, muestras pendientes, quitar botella,
  facturas, análisis, cuenta ganada, team) pasa por la Edge Function `canal-b2b`
  (`lib/canal.ts`), que revisa permisos y habla con `canal-cuidalo` de la base interna. Las
  funciones de esta base viven en `supabase/functions` y se publican solas; las tablas y
  funciones nuevas, por ahora, en `separacion/cuidalo/` del repo retail. Lo que dicen abajo
  sobre "la misma Supabase de la app retail" y las migraciones en ese repo quedó viejo.
- Flota SAREGO: app para que los clientes de SAREGO lleven el
  mantenimiento de su flota (`cuidaloia.app`). La base es
  la **misma Supabase de la app retail**
  (`andreafalconeb-bot/app-retail-lubricantes`). Los cambios de esquema
  van como migración **en ese repo** (tablas `flota_*`, desde
  `0128_flota_base.sql`), nunca aquí. Las notas de negocio (planes,
  bloqueo, aditivos, cuentas de costo) están en el `CLAUDE.md` de ese
  repo, sección "Flota SAREGO".
- Usuarios: los clientes tienen `profiles.role = 'cliente_externo'` y
  entran solo aquí. El personal de SAREGO (B2B interno o vendedor /
  supervisor de la retail) ve solo las empresas que tiene asignadas; la
  gestión (admin, gerente y oficina B2B) ve todas y asigna desde
  "Empresa" (migración 0129).
- **Privacidad** (Andrea, 31/dic/2026; migración 0177, reemplaza el punto
  anterior): los datos son del cliente y SAREGO cuenta como tercero. Los
  ven los administradores de la app (`yo.esGestion`, tabla
  `flota_administradores`) y el ingeniero que el cliente autorice en
  "Usuarios" (`Ingenieros` en `pages/Usuarios.tsx`). Nunca vendedores ni
  gerentes. `e.rol === 'sarego'` es uno de esos dos; el ingeniero carga
  información técnica pero no administra usuarios ni borra. Quien pierde el
  acceso pierde también la copia local (`olvidarEmpresa`, `olvidarOtras`).
- Neumáticos: cada uno tiene serial propio (`numero`, lo pone la base);
  la marca a fuego es opcional y se repite. Las facturas de neumáticos
  de SAREGO las carga el personal asignado y el cliente las recibe
  (`src/components/facturas.tsx`). Las invitaciones pasan por la Edge Function
  `flota-invitar` del repo retail.
- Base local: `src/lib/datos.ts` (IndexedDB + cola de cambios +
  sincronización completa). Los cálculos están en `src/lib/calculos.ts`
  con pruebas. Si se agrega una tabla `flota_*` con datos de la empresa,
  se suma a `TABLAS` y `ORDEN_COLECCIONES` en `src/lib/tipos.ts`.
- Análisis de aceite usado: los hace SAREGO en la B2B y llegan a
  `flota_analisis` al exportar la cuenta ganada y después solos
  (migración 0140). El cliente solo los ve (`src/components/analisis.tsx`).
- Costos y neumáticos (Andrea, 27–28/nov/2026), en `src/lib/calculos.ts`:
  costo de operación por km u hora de cada activo (`costoOperacion`);
  proyección de cada neumático por regla de tres km/mm hasta el
  remanente de **1,5 mm** (sustituir o renovar si la carcasa está buena,
  `proyeccionNeumatico`); dinero perdido por presión con la curva TMC
  (`perdidaPorPresion`).
- Costo por km del activo (`costoKmActivo`, Andrea 29/nov/2026): lo que
  se le dice al dueño. Neumáticos (costo ÷ vida proyectada) y aceites
  (último cambio ÷ intervalo) proyectados; combustible, rellenos y
  mantenimiento, lo real. Solo gastos **por uso**: los **fortuitos**
  (choque, espejo roto, robo…) son reales pero van aparte
  (`flota_costos.naturaleza`, 0143; si es null, `reconocerNaturaleza`
  los reconoce por la descripción con reglas, no con IA). Los daños de
  neumáticos y rines rodando (corte, impacto, reventón, rin golpeado)
  son una realidad de la operación, no un accidente: van **por uso**;
  solo es fortuito si los roban o se dañan en un choque, volcamiento o
  incendio (Andrea, 29/nov/2026).
- **Todo en dólares** (Andrea, 30/nov/2026): ningún costo en Bs. Una
  factura en Bs se pasa a US$ con la tasa BCV del día de la factura
  (`CampoMonto`, guarda `monto_bs` y `tasa_bcv`, 0144). Las normas para
  los analistas están en `NormasBs` (Costos → "Normas: gastos en Bs").
- **Costo por km completo** (versión paga, `costo_completo`; la gratis lo
  ve apagado con `Bloqueado` y la base no le deja escribir): costos fijos
  y depreciación del activo, indirectos de la empresa repartidos por km
  (`flota_costos_fijos`, `fijosDelActivo`), costo por km cargado con el %
  de retorno vacío, indicador de completitud (`completitud`) y
  calculadora de flete (`/flete`, `calcularFlete`). En `src/components/costoCompleto.tsx`.
- **IVA** (Andrea, 30/nov/2026): es crédito fiscal; los gastos se anotan
  **sin IVA**. Si la empresa no lo recupera, el dueño le indica a su
  equipo sumarlo al costo (lo dicen las normas, `NormasBs`).
- **Informe mensual** al dueño (`/informe`, `informeMensual`): costo por
  km del mes y estructural por activo, en qué se fue el dinero, lo
  perdido por presión, lo fortuito aparte, la comparación con el mes
  anterior y lo que hay que atender. Se guarda en PDF imprimiendo
  (estilos `@media print`, A4). La productividad (ingresos por activo)
  queda para después.
- Inspección de neumáticos: la lectura de km u horas es **obligatoria
  antes** de medir. Cada neumático muestra profundidad de nuevo, la
  última y la proyección con la medida que se anota (`evaluarMedida`).
  Si rinde por debajo de su historial o del promedio, hay desgaste
  irregular, duales con más de 3 mm de diferencia o la profundidad
  **sube** respecto a la anterior (ilógico), se pide revisar en el
  momento y marcar lo encontrado antes de guardar. Se aconseja hacerla
  con tablet, frente al vehículo.
- **Lecturas desde los registros** (Andrea, 30/nov/2026): un servicio de
  lubricante o grasa pide km u horas (obligatorio, arranca vacío) y,
  como las cargas y los gastos, guarda esa lectura en `flota_lecturas`
  con su fecha; si es la más reciente actualiza el activo y avisa
  "ACTUALIZADO KM a la fecha actual en REGISTRO LECTURA". Si no cuadra
  con las lecturas de antes y después, no deja guardar
  (`coherenciaLectura`).
- **Lubricante o Grasa** (Andrea, 30/nov/2026): una sola palabra.
  Lubricante en Lt; Grasa en Kg (compartimiento o servicio de engrase,
  `esGrasa`). Se dice "cambio de lubricante", no "de aceite"; "análisis
  de aceite usado" se queda (nombre del laboratorio). La cantidad va en
  la misma columna (`litros`, `capacidad_l`) y la unidad la da el
  compartimiento.
- **Operaciones en los campos numéricos** (Andrea, 30/nov/2026): todo
  campo con teclado decimal acepta "+350/1.16*.4" o "=350/1,16*0,4"
  (`evaluarExpresion`, analizador propio, sin eval). Mientras se escribe
  se ve el resultado (`ResultadoCalculo`) y al salir del campo queda el
  número (`instalarCalculoAlSalir`, en main.tsx).
- **Cada fluido con su nombre** (Andrea, 31/dic/2026): `claseFluido` / `FLUIDOS` en
  `lib/catalogos.ts` (lubricante, grasa, refrigerante, líquido de frenos): título,
  campos y tipos ("Cambio de refrigerante", "Agregar refrigerante") dicen el que es.
  Desde la tarjeta del compartimiento el servicio no pregunta qué se hizo: botones
  "Cambiar …" / "Agregar …" con la sugerencia según la vida útil (`vidaFluido`: más de
  10 % → agregar; sin cambio anotado o 10 % o menos → cambiar) y "Otro" para el resto.
- **Lubricantes y grasa** (Andrea, 6/dic/2026, versión pago,
  `consumo_fluidos`): pestaña `/lubricantes` con lo usado y su costo (solo
  el producto, sin filtros ni mano de obra), agrupado por tipo (según el
  compartimiento), marca, producto o viscosidad (`viscosidadDe`, leída del
  nombre). Tocar una fila muestra dónde se usó: por activo y cada
  servicio (`usosDeFluidos`, `agruparFluidos`). Lo apagado para la
  gratis va desenfocado: se ve cómo es, no los datos.
- **Vida útil y previsión** (Andrea, 6/dic/2026): cada compartimiento
  muestra una barra con el % de vida útil restante y la fecha aproximada
  del cambio (`vidaFluido`, por lectura o días, lo que llegue primero).
  Previsión de los próximos N días (30 por defecto, versión pago,
  `prevision`): en Lubricantes, cambios que tocan y rellenos estimados con
  cantidad y costo por producto (`previsionFluidos`); en Neumáticos, los
  que llegan a 1,5 mm y las posiciones vacías contra el stock por medida,
  con alertas de compra (`previsionNeumaticos`). Un activo sin ningún
  neumático registrado no cuenta como vacío. La viscosidad no se pide
  aparte al registrar el servicio: va en el nombre del producto.
- **Fichas técnicas** (0153, Andrea 6/dic/2026): PDF por parte del
  activo (cada compartimiento, neumáticos y el equipo en general) en
  `src/components/fichas.tsx`. Las suben el personal de SAREGO asignado o
  el cliente con permiso de carga; depósito privado `flota-documentos`,
  registro en `documentos` (`flota_documentos`). Subir y abrir piden
  internet (enlace firmado de 10 minutos).
- **Medida de neumáticos por eje** (0153, `medidas_eje`): obligatoria al
  crear un activo con neumáticos; la previsión la usa para las
  posiciones vacías y, si falta, toma la de los montados.
- **Otro proveedor**: la nota ⓘ pide la descripción completa del
  lubricante (marca, nombre comercial, viscosidad y niveles de servicio
  o aprobaciones de la ficha técnica del equipo).
- **Filtros** (0154, Andrea 7/dic/2026): MARCA + REFERENCIA por
  compartimiento (`flota_filtros`, `src/components/filtros.tsx`; la caja
  automática lleva kit de filtros). En el servicio se marcan los que se
  cambiaron (`filtros_det`) y la previsión de compras los suma
  (`filtrosDePrevision`). Equivalencias entre marcas (versión paga,
  `equivalencias`): Edge Function `flota-equivalencias` del repo retail
  (internet + IA, solo lo que aparece en la fuente citada); quedan "a
  verificar" hasta que el personal de SAREGO las verifica o rechaza. La
  tabla de equivalencias es de todas las empresas y no va en la copia
  local (se consulta con internet).
  Cada compartimiento acepta solo los filtros de su área
  (`FILTROS_DE_COMPONENTE`: motor = aceite; transmisión = kit, filtro y
  respiradero; hidráulico; refrigerante; diferencial = respiradero). Los
  de combustible, separador, aire y cabina van en "Otros filtros" del
  activo (`compartimiento_id` null, `otrosFiltrosDelActivo`); lo mal
  anotado en un compartimiento se muestra allí sin tocar la base. Los de
  combustible y el separador acompañan el cambio de lubricante de motor
  (`FILTROS_CON_MOTOR`): vienen marcados y entran en la previsión. La
  tarjeta muestra solo "🔧 N filtros · Ver".
- **Facturas de neumáticos**: las importa solo el personal de SAREGO
  asignado a la empresa (y la gestión); el cliente solo las recibe. Lo
  exige la base (`flota_factura_erp`, políticas de `flota_facturas` y
  `flota_proteger_neumatico`), no solo la pantalla.
- **Recuperar contraseña** (Andrea, 31/dic/2026): `pages/OlvideClave.tsx` y
  `pages/NuevaClave.tsx` (`/nueva-clave`), con la Edge Function
  `recuperar-clave` del repo retail (0181). Iguales en la B2B.
  **Las tres apps son totalmente independientes** (Andrea, 31/dic/2026): la recuperación
  solo usa la cuenta de la app donde se pide y nunca manda el enlace de otra; si ahí no
  tiene cuenta y el correo es conocido, le avisa "No tienes cuenta de <app>" sin nombrar
  la otra. `NuevaClave` revisa `cuenta_de_app` y rechaza un enlace de otra app.
- **Cuentas aparte** (0184, Andrea 31/dic/2026): EnMarcha no comparte
  usuarios ni claves con la B2B ni la retail (`lib/entrar.ts`). El ingeniero
  autorizado entra con su cuenta de EnMarcha, que se crea al autorizarlo.
- **Versión y actualización** (Andrea, 31/dic/2026): `lib/version.ts` y
  `components/version.tsx`. La versión visible (pie de la app y portal del chofer) es la
  fecha y hora de publicación en Venezuela + el commit (`__VERSION__`, `vite.config.ts`).
  El service worker va en modo `prompt`: revisa al abrir, cada hora y al volver a la app
  (como mucho cada 5 min; el iPhone no reabre una app de inicio que no se cierra). Al
  abrir se pone la nueva sola; con la app en uso ofrece "Actualizar a la nueva" y se pone
  sola al salir de la app. **Con el tablero encendido nunca recarga** (`marcarTablero`).
- **Presentación cuidaloia.com** (Andrea, 1/ene/2027; `worker/landing.ts`): marca **CuidaloIA**,
  SaaS independiente de "Observabilidad Autónoma de Activos y Mantenimiento Predictivo con IA" (no
  es CMMS). Colores `#0B1120`, `#0066FF`, `#00D4B2`, `#F8FAFC`; isotipo `web/public/isotipo.svg`.
  Páginas `/`, `/aliados`, `/privacidad` (sitemap). **Excepción a la regla de no nombrar a SAREGO,
  solo en la presentación:** "Sarego Industrial (Distribuidora Sarego)" aparece como Canal
  Autorizado e Integrador Oficial en Venezuela (sección y `/aliados`, FAQ, brochure); en la app, el
  portal del operador y los correos sigue sin nombrarse. Formulario de demo: `POST /api/demo` del
  Worker → Edge Function `demo-solicitud` → tabla `demo_solicitudes` (separacion/cuidalo/0006) y
  correo a los administradores (campo trampa y topes). Brochure `web/public/cuidaloia-brochure.pdf`
  con capturas de una flota ficticia (`brochure/`), marcado "referencia funcional, en evolución
  continua". Precios: no se publican (a cotizar). Texto honesto: las detecciones son reglas; la IA
  ordena y redacta el resumen.
  **Tono de los datos** (Andrea, 2/ene/2027): sobrio, sin proyectar ideas en el cliente. La
  garantía de datos va una sola vez (propiedad, aislamiento, exportación) y en `/privacidad`; nada
  de "tus datos son tuyos" repetido ni frases sobre vendedores, áreas comerciales o quién no ve.
- **Exportar datos** (Andrea, 1/ene/2027): el administrador de la empresa descarga todo en JSON desde
  Usuarios (`components/exportarDatos.tsx`, desde la copia de la app; sin posiciones GPS ni PDF).
- Todo texto de la interfaz en español de Venezuela, tuteando.
- **Publicación:** Andrea (23/nov/2026) autorizó que Claude publique solo
  los cambios de esta app, igual que la B2B: abrir el PR, unirlo a
  `main` cuando `tsc`, las pruebas y el build pasen, revisar que el
  deploy a Cloudflare termine en verde y avisarle qué se publicó. Si el
  cambio necesita una migración en `app-retail-lubricantes`, se une
  primero esa (y se espera su workflow) y después la de aquí.
- **Botella del laboratorio** (Andrea, 8/dic/2026; migración 0164): en la
  pestaña Análisis de aceite del activo, el cliente (admin u operador) o el
  personal de SAREGO registra la botella de cada muestra que toma, con su
  compartimiento, fecha, lectura y uso del lubricante
  (`components/muestrasLab.tsx`, rpc `flota_registrar_muestra`; necesita
  internet y que la empresa esté ligada a un proyecto B2B). Si el activo o
  el compartimiento no están en la B2B, la base los crea y los liga. Lo que
  espera resultado sale con `flota_muestras_pendientes`; un error se
  corrige con `flota_quitar_botella` (motivo). Con la botella, el PDF del
  laboratorio cae solo en ese compartimiento.
- **Botella confirmada dos veces** (Andrea, 12/dic/2026; migración 0166): al
  registrar la botella se escanea su código (QR o barras, en el mismo
  teléfono, sin internet) y se escribe el número, o se escribe dos veces
  (la segunda no deja pegar). `components/CampoBotella.tsx` y
  `lib/botella.ts` (iguales en la B2B); `flota_registrar_muestra` pide
  `p_verificacion` y sin ella la base la rechaza.
  El QR de la botella trae el mismo número impreso (p000324191, foto de
  Andrea 12/dic/2026); el formato no se valida porque puede crecer.
- **Rastreo GPS** (Andrea, 31/dic/2026; migración 0174, versión paga,
  `gps`): el chofer usa **Traccar Client** (envía con el teléfono
  bloqueado y guarda lo que toma sin señal) hacia la Edge Function
  `flota-gps` del repo retail, con su `codigo_gps`. Su web app es
  `/chofer/:token` (`pages/PortalChofer.tsx`, sin cuenta; el token queda
  en el teléfono para volver al abrir la app): acepta los términos
  (borrador pendiente de revisión legal, `TERMINOS_CHOFER_VERSION`),
  inicia el viaje con un vehículo que tenga asignado **hoy** y lo termina,
  con el odómetro u horómetro (van al registro de lecturas). **Solo se
  guardan posiciones con el viaje abierto**: lo que mande después (camino
  a su casa) se descarta y no suma km. Conductores y asignación del día
  en `/conductores` (enlace por WhatsApp); mapa (Leaflet + OpenStreetMap)
  y viajes en `/mapa`, leídos de la nube (las posiciones no van en la
  copia local). `alertaViaje`: abierto más de 16 h o 3 h sin posiciones.
  Las posiciones se borran a los 90 días; el resumen del viaje se queda.
  El activo tiene "¿Se mueve?" (`es_movil`, `tipo_operacion`).
  Lo que ve el chofer (términos, avisos, mensaje de WhatsApp) **no nombra a
  SAREGO** (Andrea, 31/dic/2026): su teléfono reporta la posición a la
  aplicación de mantenimiento de la flota, y quién la ve después no va ahí.
- **Emergencias y conducción** (Andrea, 31/dic/2026; migración 0178,
  versión paga): en el portal del chofer, botones de emergencia (accidente,
  médica, avería, neumático; robo silencioso manteniendo 2 s; llamar al
  911) y **modo tablero** (solo con un viaje abierto: sin viaje no se registra nada aunque marque la velocidad; pantalla encendida, velocímetro contra el límite,
  posible choque con el acelerómetro: golpe ≥ 3,5 g con el vehículo a más
  de 20 km/h en los últimos 15 s → "¿Estás bien?" y alerta sola a los 30 s;
  `components/tablero.tsx`, `esPosibleChoque`). El acelerómetro y el
  velocímetro **solo funcionan con el portal abierto**; con el teléfono
  bloqueado queda el SOS de Traccar. Las alertas van por la Edge Function
  `flota-alerta`; la empresa las ve en la franja roja (`AvisoEmergencias`)
  y en el Mapa (`ListaAlertas`, "Atender" con nota) y le llegan por correo.
  Conducción por viaje (`conduccion`) en el Mapa y calificación de 7 días
  por conductor (`resumenConduccion`) en Conductores.
- **Traccar desde el portal y app de inicio** (Andrea, 31/dic/2026): Traccar
  Client tiene enlace propio `org.traccar.client://` (iPhone y Android):
  `setup?url=…&id=…` lo configura (`traccarConfigurar`) y
  `action/start|stop` lo enciende o apaga; iniciar y terminar el viaje lo
  hacen solos si el chofer ya lo configuró desde el portal. Botón SOS directo
  en el portal (`flota-alerta`, tipo `sos`). En el iPhone la app de inicio
  no comparte memoria con Safari: el portal usa el manifiesto
  `/chofer-manifest/<token>` que sirve `worker/index.ts` (arranca en el
  enlace del chofer), y en el Login está "Soy conductor" para pegar el enlace.
  El portal pide confirmar una lectura que salta más de 300 km (24 h) o da más
  de 130 km/h de promedio. Mapa: recorrido de un vehículo por fecha y hora
  (`kmDeRuta`, misma regla que `flota_km_gps`) y odómetro contra GPS por viaje
  y por vehículo en 30 días (`compararOdometroGps`: hasta 5 % coinciden).
- **Corregir lecturas de un viaje** (Andrea, 31/dic/2026; migración 0185): en el
  Mapa, el administrador de la empresa toca "Corregir" en la fila del viaje
  (`CorregirViaje`) y cambia el odómetro u horómetro de inicio y fin con motivo
  (`flota_corregir_viaje`); se ajustan las lecturas del registro y la lectura
  actual del vehículo, y la fila queda "corregido". Hoy todos los vehículos son
  de prueba; los reales se crean después.
- **Traccar apagado** (Andrea, 31/dic/2026): regla para el chofer, "Traccar nunca
  se cierra durante el viaje: solo se sale de ella" (`REGLA_TRACCAR`). El portal no
  puede ver si Traccar está abierto: lo deduce porque no llegan posiciones con el
  viaje abierto (`traccarApagado`: ninguna a los 3 min o la última hace más de 8;
  Traccar manda al menos cada 5 min parado, `heartbeat=300`). Solo si el portal acaba
  de hablar con la base, para no acusar al chofer sin internet. Entonces tapa la
  pantalla en rojo (vibra) con Encender Traccar, revisar, Configurar y los botones
  de emergencia, hasta que vuelva la ubicación; "Voy a terminar el viaje" lo aparta
  3 min. Solo se ve con el portal abierto. **En iPhone Traccar se pausa con el vehículo
  parado** (huecos de 13–22 min, 31/dic/2026; Android no pasa de 23 s): el aviso sale
  solo si el GPS del teléfono dice que se mueve (`seMueve`, `useMovimiento`); en el
  monitor, una unidad cuya última posición fue parada sigue "Detenido · última hace N".
  **Menos sensible** (Andrea, 31/dic/2026: "si no envía por un momentico, no debe
  molestar"; `nivelAvisoTraccar`): solo cuenta el tiempo que el teléfono lleva
  moviéndose sin que llegue ninguna ubicación desde que arrancó (2 min quieto reinicia
  la cuenta; sin GPS en el teléfono no se acusa). A los 4 min, franja amarilla que no
  tapa nada; a los 12, la pantalla roja. "Voy a terminar el viaje" la aparta 10 min.
  Tablero en iPhone: no vibra (suena, audio habilitado con el toque de Encender) y la
  pantalla se mantiene con un video mudo en bucle (técnica NoSleep, `nosleep.js/src/media.js`).
- **Configuración de Traccar** (Andrea, 31/dic/2026): `distance=50`, `interval=300`,
  `angle=30`, `heartbeat=300`, precisión alta (`traccarConfigurar`). Traccar manda una
  posición si se cumple cualquiera (tiempo, distancia o giro; `LocationFilter` de
  traccar-client-sdk): en marcha una cada 50 m (a 100 km/h ≈ 2 s, a 20 km/h ≈ 9 s), que
  basta para el exceso con tolerancia, las frenadas (puntos a ≤ 10 s) y los km. Antes
  era 1 m: una por segundo, 4 veces más datos y batería. Distancia en 0 está mal: con
  solo 300 s no se ve la velocidad ni la ruta. Parado está bien que no mande: si el
  vehículo está parado, es por algo (Andrea).
- **Límite de velocidad con tolerancia** (Andrea, 31/dic/2026; migración
  0180): los límites legales no dejan adelantar con seguridad. En
  Conductores, el administrador pone el límite (110 km/h) y el tiempo máximo
  por encima (30 s, para un adelantamiento seguro); queda como la última
  configuración y cada asignación del día lo copia y lo puede cambiar en su
  fila. La alarma sale solo si se pasa de ese tiempo, en el punto donde
  empezó el exceso, y llega por correo. El **modo tablero** ocupa toda la
  pantalla: velocímetro gigante (naranja con los segundos que quedan para
  adelantar, rojo al pasarse), SOS y los botones de emergencia a mano; si el
  teléfono no da la velocidad (iPhone), la calcula entre lecturas.
- **Maniobras bruscas desde el tablero** (Andrea, 31/dic/2026; migración 0187): Traccar
  no mide aceleraciones y con una posición cada 50 m las frenadas se diluyen. El modo
  tablero detecta en el teléfono (`DetectorConduccion`, GPS una vez por segundo: frenada o
  aceleración ≥ 12 km/h por segundo en 1,5–3,5 s, severa ≥ 18; curva ≥ 0,4 g lateral,
  severa ≥ 0,55). El acelerómetro solo confirma (si dio datos en los últimos 2 s y marcó
  < 0,15 g, era un salto del GPS). Sale **solo el evento** (`lib/tableroCola.ts`, guardado
  en el teléfono, cada minuto y al terminar el viaje, `flota_chofer_tablero`) y los segundos
  con el tablero encendido. Solo se mide con el tablero encendido: Conductores y el Mapa
  muestran el % del viaje con tablero (en naranja si < 80 %); el recorrido marca cada maniobra.
- **Inventario de lubricantes, fluidos y grasas** (Andrea, 31/dic/2026; migración
  0186): en Lubricantes (`components/inventarioFluidos.tsx`), existencia por sitio en
  Lt o Kg con costo promedio ponderado (`existenciasFluidos`, sumando
  `fluidoMovimientos`; llave `claveFluido` = código del catálogo o nombre). Entradas:
  compra manual y factura del distribuidor (la importa el personal autorizado con
  `flota_factura_fluidos_erp`, el cliente la recibe y elige el sitio con
  `flota_recibir_fluidos`; si no tiene neumáticos por recibir, la factura queda
  recibida). Salidas: en el servicio se elige **"Tomar del inventario" o "Compra
  puntual"** (Andrea, 31/dic/2026). Del inventario (por defecto si hay existencia; sitio
  del activo primero): el costo es cantidad × promedio, no se pide costo ni factura y no
  deja sacar más de lo que hay. Compra puntual: el costo es obligatorio, va todo a gasto y no toca el inventario ni su
  promedio. Borrar el servicio devuelve lo sacado. Ajuste por conteo con motivo y traslado
  entre sitios. La previsión muestra lo que hay y cuánto comprar.
- **Órdenes de servicio** (Andrea, 31/dic/2026; migración 0188): `flota_ordenes`
  (colección `ordenes`, `lib/ordenes.ts`, `components/ordenes.tsx`). La orden es global
  del activo: varios fluidos y cambios de cauchos en una misma. Orden interna `OS-N`
  (la numera la base al subir; mientras tanto "OS por numerar") y orden externa
  opcional = n.º de la hoja de servicio, que no se repite y es de un solo activo
  (`resolverOrden`). Sin hoja, se junta con la orden sin hoja del mismo activo y día. La
  hoja del día viene puesta (`hojaDelDia`). Va en el servicio de fluidos y al montar,
  desmontar o rotar un caucho. En Lubricantes, "Ver todos los movimientos" lista
  entradas, salidas del inventario y compras puntuales con las dos órdenes, con búsqueda.
- **Resumen semanal con IA** (Andrea, 31/dic/2026; migración 0189, versión paga,
  `resumen_ia`): la primera IA de verdad de Cuídalo IA. Cada lunes a las 6 a. m. (cron del
  Worker, `worker/resumen.ts`) y con "Generar ahora" en `/semanal` (`pages/Semanal.tsx`,
  menú "Resumen IA"): los hechos los arma `hechosSemana` (`lib/resumenSemanal.ts`, con
  pruebas) con los cálculos de la app (agenda de cambios vencidos, a 7, 15 y 30 días,
  neumáticos a 1,5 mm, compras contra el inventario, lecturas atrasadas, conducción,
  odómetro contra GPS); la Edge Function `flota-resumen-ia` del repo retail le pide a
  Claude que los ordene y **descarta cualquier número que no esté en los hechos**
  (`numerosInventados`, igual allá en `validar.ts`). A la IA no le llegan los nombres de los
  conductores. Va por correo a los administradores y hasta 3 correos más (el gerente de
  mantenimiento, aunque no use la app). Si se agrega un hecho con un número de una regla
  (como `remanente_mm`), va dentro de los hechos para que la IA lo pueda escribir.
- **Pantallas de monitoreo** (Andrea, 31/dic/2026; migración 0179, versión
  paga): `/monitor/:token` (`pages/Monitor.tsx`, sin cuenta) para un
  televisor de la oficina: todas las unidades móviles con su última posición
  (en marcha, detenido, sin señal con la regla de `traccarApagado` —"¿Traccar apagado?"—, fuera de viaje), se actualiza cada
  30 s y deja la pantalla encendida. Los enlaces los crea y quita el
  administrador de la empresa en Mapa → "Pantallas de monitoreo". Una
  emergencia sin atender hace **parpadear** la unidad (`.marca-vehiculo.emergencia`)
  en el Mapa y en el monitor, y el monitor la centra.
- **Operador y equipos por horas** (Andrea, 31/dic/2026; migración 0190): la maquinaria
  pesada se lleva por horas. En el portal, un equipo con medidor `horas` le habla al
  **operador** de su **jornada** (`vocabulario` en `lib/kmPorHora.ts`; operador solo si todo
  lo asignado hoy es por horas). Medidor `km_horas` ("Ambos") pide **odómetro y horómetro**
  al iniciar y al terminar (`flota_viajes.horas_inicio` / `horas_fin`, los dos en
  `flota_lecturas`; `CorregirViaje` corrige también el horómetro). Con un solo medidor no
  se pide el otro: los km de una máquina por horas salen del GPS y las horas de un camión
  por km, de la duración del viaje.
  **Km por hora de operación** (`kmPorHora`, `kmPorHoraFlota`, con pruebas; 90 días): en la
  ficha del activo, en Lecturas y en la lista de la flota. Las horas de motor (horómetro) y
  las de viaje (duración, con paradas) **no se mezclan**: la flota da un número para cada una.
  **Operador, no chofer** (Andrea, 31/dic/2026): en todo texto que se ve se dice "operador"
  (conductores de camiones incluidos). El enlace es `/operador/<token>` y la app de inicio
  `/operador-manifest/<token>`; `/chofer/` y `/chofer-manifest/` siguen funcionando para los
  enlaces ya enviados y las apps ya instaladas. En el código y en la base quedan los nombres
  internos (`PortalChofer`, `flota_chofer_*`, concepto `chofer` de los costos fijos).
  **El horómetro debe coincidir** con el último registrado del equipo (y el odómetro): si no,
  el portal pide confirmar (`descuadre`) y la base guarda la diferencia
  (`diferencia_inicio`, `diferencia_horas_inicio`); el Mapa la muestra "⚠ no coincidió".
- **Técnico de campo y Analista** (Andrea, 2/ene/2027; separacion/cuidalo/0007 y 0008): el rol
  `operador` de los usuarios se muestra **Analista** (mismos permisos; "operador" queda para el
  conductor del portal). Rol nuevo `campo`, **Técnico de campo**: la tablet del patio con su
  contraseña. Carga lecturas, presiones y desgastes, servicios, combustible y movimientos de
  neumáticos; no ve costos, informes, resumen IA ni usuarios (`esCampo`, `verCostos` en
  `useEmpresa`, rutas en `rutaDeCampo` de `Layout.tsx`). La base no le deja escribir costos
  (`flota_puede_costos`) ni compras o ajustes del inventario (solo el consumo del servicio). Ojo:
  las columnas de costo le siguen llegando en la copia local; solo se ocultan en pantalla.
- **Inventario de filtros y filtro como componente** (Andrea, 2/ene/2027; 0008): mismo libro que los
  lubricantes (`flota_fluido_movimientos.clase = 'filtro'`, unidad `und`, llave
  `claveFiltro` = MARCA|REFERENCIA; `lib/filtros.ts` con pruebas). Un filtro se asigna a varios
  activos, iguales o distintos ("Filtros por referencia" en Lubricantes). Cada filtro puede tener
  intervalo propio (`intervalo_km/horas/dias`): sin él acompaña al cambio de lubricante (viene
  marcado, se desmarca y sigue contando desde su último cambio); con él es otro componente, con su
  vida (`vidaFiltro`) y "Cambiar" propio, y en el cambio de lubricante viene marcado solo si le
  toca. Los marcados salen del inventario si hay (costo promedio). La previsión suma los que
  acompañan al lubricante y los de cambio propio contra lo que hay (`previsionFiltros`).
- **Página nueva** (Andrea, 2/ene/2027): fondo claro y colores vivos, textos directos, capturas en
  `web/public/capturas/*.webp` (flota ficticia) y diagrama "Cómo se conecta" (nube, tablet de campo,
  compras, gerencia) en `DIAGRAMA` de `worker/landing.ts`.
- **Inicio del Técnico de campo** (Andrea, 2/ene/2027: "muchas veces tienen guantes, muchas veces
  tienen las manos sucias"; `pages/Campo.tsx`, estilos `.campo-*` y `.modo-campo`): en vez del
  resumen, 6 botones grandes con ícono (Lectura, Presión y desgaste, Servicio, Combustible, Cauchos,
  Ver un equipo) → equipo en botones grandes (con Lectura, primero los pendientes) → el dato. La
  lectura usa un **teclado propio** de teclas de 76 px (`LecturaGrande`), sin el del teléfono:
  "Igual que la última", rechaza lo que no cuadra (`coherenciaLectura`) y pide confirmar un salto
  grande; un equipo con los dos medidores pide odómetro y después horómetro. Presión, servicio y
  combustible abren los formularios de siempre, con controles agrandados (`.modo-campo`).
  Capturas por rol: `ROL=campo` en `brochure/capturar.mjs`.
- **Campo sin internet** (Andrea, 2/ene/2027: "tiene que funcionar completamente offline"): probado
  con el service worker y la red cortada (abre, guarda, se cierra y reabre, sube sola al volver la
  señal; también con la sesión vencida). Con **señal mala** la app se quedaba en "Cargando…": ahora
  `fetchConTope` (`lib/supabase.ts`) corta las consultas y la sesión a los 25 s, `sesion.tsx`
  muestra al instante el usuario guardado en el equipo y espera a la nube como mucho 6 s
  (`conTope`), y `main.tsx` pide `navigator.storage.persist()`. Límites: la primera vez se entra
  con internet (usuario y copia de la flota); la versión gratis no carga sin internet.
- **Hojas de servicio impresas** (Andrea, 2/ene/2027; separacion/cuidalo/0009): una por activo, A4 en
  blanco y negro, para cuando no se usa la tablet (`pages/Hojas.tsx`, `components/hojaServicio.tsx` y
  `.css`, datos en `lib/hojaServicio.ts` con pruebas). Trae los datos completos del activo, los cauchos
  por posición (presión encontrada y dejada, 3 profundidades, válvula, movimientos) y la lubricación y
  filtros. Pensada para leerla con IA después: números en casillas, opciones para encerrar, QR
  `cuidaloia:hoja:HS-000124:<activo>` (`contenidoQR` / `leerQR`) y marcas en las esquinas. El número lo
  reserva la base al imprimir (`flota_reservar_hojas`, tabla `flota_hojas`) y al cargarla queda como la
  orden externa; sin internet sale sin número. Membrete con el logo del cliente (`flota_empresas.logo`,
  data URL ≤ 300 KB, lo sube el administrador en **Mi empresa**, `pages/MiEmpresa.tsx`).
  **Campamento = sitio = centro de costo** (`flota_sitios.centro_costo`, código contable opcional); se
  crean en Mi empresa. Profundidades en **mm enteros**, sin decimales (Andrea, 2/ene/2027), también en la app: inspección, desmontaje, alta del caucho y facturas (`errorProfundidad` rechaza decimales). La
  **maquinaria pesada** lleva siempre horómetro y odómetro (`lecturasDeHoja`): el de su medidor es
  obligatorio y el otro "si lo tiene" (un roquero trabaja por horas o por km). Fase siguiente: cargar
  la hoja con IA (borrador que la persona confirma).
- **Valorización para contabilidad** (Andrea, 2/ene/2027: "la mano de obra la debe especificar la
  oficina con el analista"; separacion/cuidalo/0010): menú **Valorización** (`pages/Valorizacion.tsx`,
  lógica en `lib/valorizacion.ts` con pruebas), solo quien ve costos. Cada orden de servicio suma los
  materiales de sus servicios (inventario a costo promedio o compra puntual) y la mano de obra y otros
  gastos que anota la oficina: son `flota_costos` con `orden_id` (así entran solos en el costo por km y
  el informe). La app **no calcula** la mano de obra. "Marcar valorizada" guarda `valorizada_at` y el
  campamento de ese momento (`flota_ordenes.sitio_id`); reabrir para corregir. Resumen por centro de
  costo y cuenta, y CSV para Excel (`;`, coma decimal, solo lo valorizado). La base no deja al técnico
  de campo valorizar, reabrir ni borrar una orden valorizada (`flota_orden_valorizacion`).
- **Versión gratis: hasta 3 activos** (Andrea, 2/ene/2027; antes 10; separacion/cuidalo/0012, términos
  versión 6). En la base (`max_activos` por defecto y al crear, `flota_limite_activos`), la app, la página y
  los términos.
- **Varias cuentas a la vez, una por pestaña** (Andrea, 2/ene/2027; `lib/ranura.ts`): "＋ Otra cuenta" abre
  `/?sesion=<id>`; esa pestaña guarda su sesión, su copia local (IndexedDB) y sus datos aparte. La pestaña
  normal no cambia (la tablet de campo sigue igual sin internet). El título de la pestaña dice el rol.
- **Empresa DEMO: INVERSIONES EL PROGRESO (DEMO)** (Andrea, 2/ene/2027): "usaremos este cliente y estos
  equipos para el manual y para las pruebas". Base cuidalo-ia, plan pago, sucursal 03, Puerto Ordaz (Patio,
  CC-100) y Mina El Callao (CC-200). 7 equipos: IP-101 y IP-102 volteos (Mack, International), IP-103 cisterna
  Mack, IP-201 Cat 773G (horas), IP-202 Volvo A40G (km y horas), IP-301 Cat 966M, IP-401 Komatsu PC350LC-8.
  Solo productos que vende el distribuidor (Andrea, 2/ene/2027): fluidos Mobil y M4P (los TO-4 de los Cat: M4P
  TRANSMISSION OIL TO-4 SAE 30, y SAE 50 en el diferencial del 966M) y neumáticos Michelin con su código del ERP
  (`articulo_codigo`). Filtros del fabricante: el distribuidor no vende filtros. Casos armados: IP-301 cambio de motor vencido por 30 h, IP-101
  próximo, IP-101 eje 2 der. ext. en 2 mm, IP-102 3DI a 75 de 100 psi, IP-201 duales con 5 mm de diferencia.
  Usuarios de los 4 roles: `admin`, `analista`, `campo` y `consulta` `@demo.cuidaloia.com` (Andrea, 2/ene/2027: claves simples, en minúsculas); las claves y los enlaces de los
  operadores y del monitor **no van al repo**: se le entregaron a Andrea. Operadores asignados solo el 2/ene/2027.
- **Ayuda en cada operación y manual** (Andrea, 2/ene/2027: "toda la app deberá tener ayudas y explicaciones en
  cada momento de las operaciones y usarán el ejemplo del DEMO"): una sola fuente, `lib/ayuda.ts` (con
  pruebas: sin SAREGO ni "chofer"). El panel plegable "¿Cómo se hace?" (`components/ayuda.tsx`, prop `ayuda`
  de `Modal`) y el manual imprimible `/ayuda` (`pages/Manual.tsx`, menú "Ayuda", también para el técnico de
  campo) salen de ahí. Los ejemplos usan Inversiones El Progreso y sus números tienen que cuadrar con lo
  cargado. Primeras: lectura, lectura en la tablet, servicio, inspección de neumáticos, combustible y
  valorización. Una pantalla nueva suma su clave a `AYUDAS` y a `ORDEN_MANUAL`.
- **Válvula con varios problemas** (Andrea, 2/ene/2027; separacion/cuidalo/0013): 'ok' o 'sin_tapa,danada,
  extension_floja' en ese orden (`alternarValvula`, `textoValvula` en `lib/catalogos.ts`, con pruebas).
- **Términos versión 5** (Andrea, 2/ene/2027; separacion/cuidalo/0011): sin "sus vendedores y sus gerentes
  comerciales no los ven". Usuarios tampoco lo dice ya.
