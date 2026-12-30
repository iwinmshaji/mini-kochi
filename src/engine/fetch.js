export const TILES = 'https://tiles.openfreemap.org/planet'

export async function getBuffer(url, { tries = 3, timeout = 9000 } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeout) })
      if (!r.ok) throw new Error(`${r.status} for ${url}`)
      return await r.arrayBuffer()
    } catch (error) {
      if (i >= tries) throw error
      await new Promise(done => setTimeout(done, 350 * 2 ** i))
    }
  }
}

export const getJson = async (url, options) => JSON.parse(new TextDecoder().decode(await getBuffer(url, options)))
