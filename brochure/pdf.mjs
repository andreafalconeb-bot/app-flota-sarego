import pw from '/opt/node-tools/node_modules/playwright/index.js'
const b = await pw.chromium.launch(); const p = await b.newPage()
await p.goto('file://' + process.cwd() + '/brochure.html'); await p.waitForTimeout(800)
await p.pdf({ path: new URL('../web/public/cuidaloia-brochure.pdf', import.meta.url).pathname, format: 'A4', landscape: true, printBackground: true })
await p.setViewportSize({ width: 1123, height: 794 })
for (const i of [0, 2, 5]) { await p.evaluate((y) => scrollTo(0, y), i * 794); await p.screenshot({ path: `pag${i}.png` }) }
await b.close()
