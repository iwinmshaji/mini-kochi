import { getBuffer } from './fetch.js'
import { buffersOf, buildTile } from './mesher.js'

self.onmessage = async ({ data: { key, url, tx, ty, detail } }) => {
  try {
    const mesh = buildTile(tx, ty, await getBuffer(url), detail)
    self.postMessage({ key, mesh }, buffersOf(mesh))
  } catch (error) {
    self.postMessage({ key, error: error.message })
  }
}
