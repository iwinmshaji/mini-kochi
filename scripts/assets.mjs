import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'

await mkdir('public/maplibre', { recursive: true })
await copyFile('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'public/maplibre/worker.mjs')

const { dependencies } = JSON.parse(await readFile('package.json', 'utf8'))
const parts = []
for (const name of Object.keys(dependencies).sort()) {
  const dir = `node_modules/${name}`
  const { version, license } = JSON.parse(await readFile(`${dir}/package.json`, 'utf8'))
  const licence = (await readdir(dir)).find(f => /^licen[cs]e/i.test(f))
  const text = licence ? await readFile(`${dir}/${licence}`, 'utf8') : `Licence: ${license}`
  parts.push(`${name} ${version}\n\n${text.trim()}`)
}
await writeFile('public/licences.txt', parts.join(`\n\n${'-'.repeat(70)}\n\n`) + '\n')
