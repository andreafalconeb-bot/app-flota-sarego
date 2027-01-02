import { abrir } from './capturar.mjs'
const { b, page, desconocidos, E, datos } = await abrir({ ancho: 1440, alto: 900 })
const id = (c) => datos.activos.find((a) => a.codigo === c).id
const tomas = [['inicio', ''], ['activos', 'activos'], ['ficha', 'activos/' + id('TDA-103')], ['neumaticos', 'neumaticos'], ['lubricantes', 'lubricantes'], ['costos', 'costos'], ['usuarios', 'usuarios']]
for (const [n, r] of tomas) {
  await page.goto(`https://cuidaloia.app/e/${E}/${r}`); await page.waitForTimeout(2500)
  await page.addStyleTag({ content: 'footer,.version{display:none!important}' })
  await page.screenshot({ path: `${n}.png` })
}
await b.close()
const m = await abrir({ ancho: 390, alto: 844, escala: 3 })
await m.page.goto(`https://cuidaloia.app/e/${E}/activos/${id('CF-201')}`); await m.page.waitForTimeout(2500)
await m.page.screenshot({ path: 'movil.png' })
await m.b.close()
console.log([...desconocidos])
