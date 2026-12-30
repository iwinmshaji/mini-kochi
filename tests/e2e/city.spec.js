import { expect, test } from '@playwright/test'

const TILES = '**/tiles.openfreemap.org/planet/**'
const ready = page => expect(page.locator('#loading')).toHaveClass('gone', { timeout: 30_000 })
const trains = page => page.evaluate(() => window.kochi.scene.metro.trains.map(t => t.km.toFixed(4)).join())
const kochiNow = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date())

test.beforeEach(async ({ page }, info) => {
  await page.route('**/api/weather', r => r.fulfill({ json: { available: true, degrees: 29, words: 'Clear', rain: 0, cloud: 0 } }))
  if (!info.title.includes('@real')) await page.route(TILES, r => r.fulfill({ body: Buffer.alloc(0), contentType: 'application/x-protobuf' }))
})

const START = Date.UTC(2026, 11, 30) - 19_800_000
const shift = clock => {
  const [h, m] = clock.split(':').map(Number)
  return START + (h * 60 + m) * 60_000 + 5000 - Date.now()
}

async function openAt(page, clock) {
  await page.addInitScript(ms => {
    const real = Date.now.bind(Date)
    window.shift = ms
    Date.now = () => real() + window.shift
  }, shift(clock))
  await page.goto('/')
  await ready(page)
  await expect(page.locator('.clock strong')).toHaveText(clock)
}

async function jump(page, clock) {
  await page.evaluate(ms => { window.shift = ms }, shift(clock))
  await expect(page.locator('.clock strong')).toHaveText(clock)
}

test('opens with real buildings and no errors @real', async ({ page }) => {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('/')
  await ready(page)
  await expect.poll(() => page.evaluate(() => [...window.kochi.scene.city.tiles.values()].reduce((n, t) => n + (t.group?.userData.buildings ?? 0), 0))).toBeGreaterThan(500)
  expect(errors).toEqual([])
})

test('a visitor abroad sees Kochi time', async ({ browser }) => {
  const page = await (await browser.newContext({ timezoneId: 'America/New_York', locale: 'en-US' })).newPage()
  await page.route(TILES, r => r.fulfill({ body: Buffer.alloc(0) }))
  await page.goto('/')
  await ready(page)
  await expect(async () => expect(await page.locator('.clock strong').textContent()).toBe(kochiNow())).toPass()
  await page.close()
})

test('day, sunset and night follow the time in Kochi', async ({ page }) => {
  await openAt(page, '12:00')
  const sky = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--haze'))
  const night = value => expect(page.locator('html')).toHaveAttribute('data-night', value)
  await night('no')
  const noon = await sky()
  await jump(page, '18:05')
  await expect.poll(sky).not.toBe(noon)
  const dusk = await sky()
  await jump(page, '20:30')
  await night('yes')
  await expect.poll(sky).not.toBe(dusk)
  await expect(page.locator('.count')).toHaveText(/^\d+ trains by timetable$/)
  await jump(page, '03:00')
  await night('yes')
  await expect(page.locator('.count')).toHaveText('First train 05:00')
  await jump(page, '07:30')
  await night('no')
})

test('trains move by themselves in real time', async ({ page }) => {
  await openAt(page, '10:00')
  const before = await trains(page)
  await expect.poll(() => trains(page)).not.toBe(before)
  await jump(page, '10:01')
})

test('the screen has no time controls and no credit lines until asked', async ({ page }) => {
  await openAt(page, '10:00')
  await expect(page.getByRole('slider')).toHaveCount(0)
  for (const name of ['Pause', 'Play', '1x', '10x', '60x', 'Now']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(page.locator('.info, footer')).toHaveCount(0)
  for (const text of ['Simulated from', 'Open-Meteo.com', 'OpenStreetMap']) await expect(page.getByText(text)).toHaveCount(0)
})

test('a station shows the next trains in both directions', async ({ page }) => {
  await openAt(page, '12:00')
  await page.getByRole('button', { name: 'Whole line' }).click()
  await page.getByRole('button', { name: 'Vyttila' }).click()
  const panel = page.locator('#panel')
  await expect(panel.locator('.en')).toHaveText('Vyttila')
  await expect(panel.locator('.way')).toHaveCount(2)
  await expect(panel.locator('.photo a')).toHaveCount(2)
  await expect(panel.locator('.photo a').first()).toHaveAttribute('href', /commons\.wikimedia\.org/)
  await expect(panel.locator('.way li')).toHaveCount(6)
  const url = await page.evaluate(() => `/api/stations/VYTA/next?at=${Math.floor(Date.now() / 1000)}`)
  const { directions } = await (await page.request.get(url)).json()
  const clock = s => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(s * 1000)
  await expect(panel.locator('.way time')).toHaveText(directions.flatMap(l => l.slice(0, 3).map(t => clock(t.leaves))))
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
})

test('clicking a train follows it', async ({ page }) => {
  await openAt(page, '10:03')
  const spot = () => page.evaluate(() => {
    const { metro } = window.kochi.scene
    const seen = metro.trains.map(t => window.kochi.scene.screen(t.x, t.y, t.z)).filter(p => p && p.x > 260 && p.x < 900 && p.y > 170 && p.y < 600)
    return seen[0] ?? null
  })
  await expect.poll(spot).not.toBeNull()
  const p = await spot()
  await page.mouse.click(p.x, p.y)
  await expect(page.locator('#panel h2')).toHaveText(/^Train to /)
  await expect(page.locator('#tip')).toBeVisible()
  await expect.poll(() => page.evaluate(() => Boolean(window.kochi.follow))).toBe(true)
  const a = await page.evaluate(() => window.kochi.map.getCenter().toArray())
  await jump(page, '10:06')
  await expect.poll(async () => {
    const b = await page.evaluate(() => window.kochi.map.getCenter().toArray())
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }).toBeGreaterThan(0.001)
})

test('works when the weather is down', async ({ page }) => {
  await page.route('**/api/weather', r => r.abort())
  await page.goto('/')
  await ready(page)
  await expect(page.locator('.sky')).toContainText('Weather unavailable')
  await expect(page.locator('.count')).toBeVisible()
})

test('comes back when train times load late', async ({ page }) => {
  let down = true
  await page.route('**/api/timetable**', r => down ? r.abort() : r.continue())
  await page.goto('/')
  await ready(page)
  await expect(page.locator('.count')).toHaveText('No train times. Retrying.')
  down = false
  await expect(page.locator('.count')).toHaveText(/by timetable|First train/, { timeout: 25_000 })
})

test('shows trains on a line map when the 3D map is down, then recovers', async ({ page }) => {
  let down = true
  await page.route('**/tiles.openfreemap.org/planet', r => down ? r.abort() : r.continue())
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'The 3D city is out of reach' })).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.stop')).toHaveCount(25)
  await expect(page.locator('.now2d span')).toHaveText(/running|First train/)
  await page.getByRole('button', { name: 'Vyttila' }).click()
  await expect(page.locator('.board .en')).toHaveText('Vyttila')
  await expect(page.locator('.board .way')).toHaveCount(2)
  down = false
  await ready(page)
})

test('explains itself when the browser has no 3D', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind.startsWith('webgl') ? null : real.call(this, kind, ...rest) }
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'This browser cannot draw the 3D city' })).toBeVisible({ timeout: 25_000 })
  await expect(page.locator('.stop')).toHaveCount(25)
})

test('every station has a photo and the about page is gone', async ({ request }) => {
  const { stations } = await (await request.get('/api/stations')).json()
  for (const s of stations) expect((await request.get(`/photos/${s.id}.webp`)).status(), s.name).toBe(200)
  expect((await request.get('/about')).status()).toBe(404)
})

test('one button shows the credits and the timetable notice', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: 'Credits' }).click()
  const box = page.locator('#credits')
  for (const text of ['Simulated from the KMRL timetable valid to 31 Dec 2025. Not for travel planning.', 'Contains data provided by Kochi Metro Rail Limited', 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap', 'Weather data by Open-Meteo.com']) await expect(box).toContainText(text)
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
})

test('fits a phone @phone', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Whole line' }).tap()
  await page.getByRole('button', { name: 'Vyttila' }).tap()
  await expect(page.locator('#panel .way')).toHaveCount(2)
  const [panel, clock] = await Promise.all(['#panel', '.clock'].map(s => page.locator(s).boundingBox()))
  expect(panel.y + panel.height).toBeLessThanOrEqual(clock.y)
})

for (const where of ['a phone @phone', 'a laptop']) {
  test(`the line map fits ${where}`, async ({ page }) => {
    await page.route('**/tiles.openfreemap.org/**', r => r.abort())
    await page.goto('/')
    await expect(page.locator('.stop')).toHaveCount(25, { timeout: 20_000 })
    const { width, wide, boxes } = await page.evaluate(() => ({
      width: innerWidth,
      wide: document.documentElement.scrollWidth,
      boxes: [...document.querySelectorAll('.stop')].map(e => {
        const range = document.createRange()
        range.selectNodeContents(e)
        const r = range.getBoundingClientRect()
        return { name: e.textContent, left: r.left, right: r.right, top: r.top + 2, bottom: r.bottom - 2 }
      })
    }))
    expect(wide).toBeLessThanOrEqual(width)
    expect(boxes.filter(b => b.left < 0 || b.right > width)).toEqual([])
    const clash = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top).map(b => `${a.name} / ${b.name}`))
    expect(clash).toEqual([])
  })
}

const view = page => page.evaluate(() => {
  const { map } = window.kochi
  return { pitch: map.getPitch(), bearing: map.getBearing(), zoom: map.getZoom(), at: map.getCenter().toArray() }
})
const apart = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])
const still = page => expect.poll(async () => {
  const a = await view(page)
  await page.waitForTimeout(200)
  const b = await view(page)
  return Math.abs(a.pitch - b.pitch) + Math.abs(a.zoom - b.zoom) + Math.abs(a.bearing - b.bearing)
}).toBeLessThan(0.001)

test('the buttons switch to the top view and back, zoom and turn north', async ({ page }) => {
  await openAt(page, '10:00')
  const button = page.getByRole('button', { name: 'Top view' })
  await button.click()
  await expect.poll(async () => (await view(page)).pitch).toBeLessThan(0.5)
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  const { zoom } = await view(page)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(zoom + 0.9)
  await still(page)
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(async () => (await view(page)).zoom).toBeLessThan(zoom + 0.1)
  await page.getByRole('button', { name: 'Turn north up' }).click()
  await expect.poll(async () => Math.abs((await view(page)).bearing)).toBeLessThan(0.5)
  await button.click()
  await expect.poll(async () => (await view(page)).pitch).toBeGreaterThan(55)
  await expect(button).toHaveAttribute('aria-pressed', 'false')
})

test('the mouse slides, zooms, tilts and turns the map', async ({ page }) => {
  await openAt(page, '10:00')
  const start = await view(page)
  const drag = async (from, to, button = 'left') => {
    await page.mouse.move(...from)
    await page.mouse.down({ button })
    for (let i = 1; i <= 15; i++) {
      await page.mouse.move(from[0] + (to[0] - from[0]) * i / 15, from[1] + (to[1] - from[1]) * i / 15)
      await page.waitForTimeout(20)
    }
    await page.mouse.up({ button })
    await still(page)
  }
  await drag([640, 420], [440, 380])
  const slid = await view(page)
  expect(apart(slid, start)).toBeGreaterThan(0.001)
  await drag([640, 300], [740, 560], 'right')
  await expect.poll(async () => Math.abs((await view(page)).pitch - slid.pitch)).toBeGreaterThan(20)
  await expect.poll(async () => Math.abs((await view(page)).bearing - slid.bearing)).toBeGreaterThan(20)
  await still(page)
  const flat = await view(page)
  const turned = async y => {
    const from = (await view(page)).bearing
    await drag([600, y], [660, y], 'right')
    return (((await view(page)).bearing - from + 540) % 360) - 180
  }
  const above = await turned(200)
  const below = await turned(650)
  expect(Math.min(Math.abs(above), Math.abs(below))).toBeGreaterThan(20)
  expect(Math.sign(above)).toBe(Math.sign(below))
  await page.mouse.wheel(0, -400)
  await expect.poll(async () => (await view(page)).zoom).toBeGreaterThan(flat.zoom + 0.3)
  await still(page)
  const before = await view(page)
  const box = await page.getByRole('button', { name: 'Turn north up' }).boundingBox()
  await drag([box.x + 20, box.y + 20], [box.x - 60, box.y + 60])
  expect(Math.abs((await view(page)).bearing - before.bearing)).toBeGreaterThan(20)
})

test('a slow computer lowers the quality only after the hand lets go', async ({ page }) => {
  await openAt(page, '10:00')
  const level = () => page.evaluate(() => window.kochi.level)
  await page.mouse.move(640, 300)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(660, 310, { steps: 3 })
  const before = await level()
  await page.evaluate(() => { window.kochi.checked = 0; window.kochi.fps = () => 5 })
  await page.waitForTimeout(1500)
  expect(await level()).toBe(before)
  await page.mouse.up({ button: 'right' })
  await expect.poll(level).toBeGreaterThan(before)
})

test('zooming and tilting keep following the chosen train, sliding lets go', async ({ page }) => {
  await openAt(page, '10:03')
  await page.evaluate(() => window.kochi.select({ kind: 'train', key: window.kochi.scene.metro.trains.find(t => !t.stopped).key }))
  const follows = value => expect.poll(() => page.evaluate(() => Boolean(window.kochi.follow))).toBe(value)
  await follows(true)
  await page.getByRole('button', { name: 'Top view' }).click()
  await follows(true)
  await page.mouse.move(500, 400)
  await page.mouse.wheel(0, 200)
  await follows(true)
  await page.mouse.down()
  await page.mouse.move(380, 330, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(600)
  await follows(false)
})

test('fingers slide, pinch, twist and tilt @phone', async ({ page }) => {
  await openAt(page, '10:00')
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  const swipe = async (from, to) => {
    await touch('touchStart', from)
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', from.map((p, n) => p.map((v, k) => v + (to[n][k] - v) * i / 12)))
      await page.waitForTimeout(16)
    }
    await touch('touchEnd', [])
    await still(page)
  }
  const a = await view(page)
  await swipe([[200, 420]], [[90, 360]])
  const slid = await view(page)
  expect(apart(slid, a)).toBeGreaterThan(0.0005)
  await swipe([[170, 420], [240, 420]], [[90, 420], [320, 420]])
  const pinched = await view(page)
  expect(pinched.zoom).toBeGreaterThan(slid.zoom + 0.5)
  await swipe([[130, 420], [280, 420]], [[180, 340], [230, 500]])
  expect(Math.abs((await view(page)).bearing - pinched.bearing)).toBeGreaterThan(20)
  const { pitch } = await view(page)
  await swipe([[150, 300], [260, 300]], [[150, 520], [260, 520]])
  expect(Math.abs((await view(page)).pitch - pitch)).toBeGreaterThan(20)
})

for (const where of ['a phone @phone', 'a laptop']) {
  test(`nothing hides behind the hosting badge on ${where}`, async ({ page }) => {
    await openAt(page, '10:00')
    await page.evaluate(() => {
      const badge = document.createElement('iframe')
      badge.id = 'nl-badge-frame'
      badge.style.cssText = 'position:fixed;right:0;bottom:0;width:197px;height:64px;border:0;z-index:99'
      document.body.append(badge)
      window.kochi.select({ kind: 'station', id: 'VYTA' })
    })
    await expect(page.locator('#panel .way')).toHaveCount(2)
    const clash = await page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect()
      const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
      const parts = ['#nl-badge-frame', '.camera', '.clock', '#panel']
      return parts.flatMap((a, i) => parts.slice(i + 1).filter(b => hit(box(a), box(b))).map(b => `${a} ${b}`))
    })
    expect(clash).toEqual([])
  })
}

test('Malayalam letters join as they should', async ({ page }) => {
  await openAt(page, '10:00')
  const [marked, plain] = await page.evaluate(async () => {
    await document.fonts.ready
    const ml = document.querySelector('header .ml')
    const copy = ml.cloneNode(true)
    copy.removeAttribute('lang')
    copy.setAttribute('lang', 'en')
    ml.after(copy)
    ml.style.width = copy.style.width = 'max-content'
    return [ml, copy].map(e => e.getBoundingClientRect().width)
  })
  expect(Math.abs(marked - plain)).toBeLessThan(0.5)
})
