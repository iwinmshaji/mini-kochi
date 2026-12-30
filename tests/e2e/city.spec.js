import { expect, test } from '@playwright/test'

const TILES = '**/tiles.openfreemap.org/planet/**'
const ready = page => expect(page.locator('#loading')).toHaveClass('gone', { timeout: 30_000 })
const trains = page => page.evaluate(() => window.kochi.scene.metro.trains.map(t => t.km.toFixed(4)).join())
const kochiNow = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date())

test.beforeEach(async ({ page }, info) => {
  await page.route('**/api/weather', r => r.fulfill({ json: { available: true, degrees: 29, words: 'Clear', rain: 0, cloud: 0 } }))
  if (!info.title.includes('@real')) await page.route(TILES, r => r.fulfill({ body: Buffer.alloc(0), contentType: 'application/x-protobuf' }))
})

async function setTime(page, clock) {
  const [h, m] = clock.split(':').map(Number)
  const bar = page.getByRole('slider', { name: 'Time of day' })
  await bar.fill(String((h * 60 + m) * 60))
  await expect(page.locator('.when strong')).toHaveText(clock)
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
  await expect(async () => expect(await page.locator('.when strong').textContent()).toBe(kochiNow())).toPass()
  await page.close()
})

test('the time bar moves the trains and brings the night', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await setTime(page, '10:00')
  await expect(page.locator('html')).toHaveAttribute('data-night', 'no')
  await expect(page.locator('.count')).toHaveText(/^\d+ trains running$/)
  const before = await trains(page)
  await setTime(page, '20:30')
  await expect.poll(() => trains(page)).not.toBe(before)
  await expect(page.locator('html')).toHaveAttribute('data-night', 'yes')
  await setTime(page, '03:00')
  await expect(page.locator('.count')).toHaveText(/^First train 0\d:\d\d$/)
})

test('play, pause, speed and Now work', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await setTime(page, '10:00')
  await page.getByRole('button', { name: 'Pause' }).click()
  const still = await trains(page)
  await page.waitForTimeout(700)
  expect(await trains(page)).toBe(still)
  await page.getByRole('button', { name: '60x' }).click()
  await expect(page.locator('.when strong')).toHaveText('10:02')
  await page.getByRole('button', { name: 'Now' }).click()
  await expect(async () => expect(await page.locator('.when strong').textContent()).toBe(kochiNow())).toPass()
})

test('a station shows the next trains in both directions', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await setTime(page, '12:00')
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('button', { name: 'Whole line' }).click()
  await page.getByRole('button', { name: 'Vyttila' }).click()
  const panel = page.locator('#panel')
  await expect(panel.locator('.en')).toHaveText('Vyttila')
  await expect(panel.locator('.way')).toHaveCount(2)
  await expect(panel.locator('.photo a')).toHaveAttribute('href', /commons\.wikimedia\.org/)
  await expect(panel.locator('.way li')).toHaveCount(6)
  const url = await page.evaluate(() => `/api/stations/VYTA/next?at=${Math.floor(window.kochi.clock.now() / 1000)}`)
  const { directions } = await (await page.request.get(url)).json()
  const clock = s => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(s * 1000)
  await expect(panel.locator('.way time')).toHaveText(directions.flatMap(l => l.slice(0, 3).map(t => clock(t.leaves))))
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
})

test('clicking a train follows it', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await setTime(page, '10:03')
  await page.evaluate(() => window.kochi.home())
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
  await page.getByRole('button', { name: '10x' }).click()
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
  await expect(page.locator('.count')).toHaveText(/running|First train/, { timeout: 25_000 })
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

test('every station has a photo with a credit', async ({ page, request }) => {
  const { stations } = await (await request.get('/api/stations')).json()
  for (const s of stations) expect((await request.get(`/photos/${s.id}.webp`)).status(), s.name).toBe(200)
  await page.goto('/about')
  await expect(page.locator('.credits.small li')).toHaveCount(stations.length)
})

test('credits and the timetable notice are always shown', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await expect(page.locator('footer')).toContainText('Simulated from the KMRL timetable valid to 31 Dec 2025. Not for travel planning.')
  await expect(page.locator('footer')).toContainText('Contains data provided by Kochi Metro Rail Limited')
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap')
  await page.getByRole('link', { name: 'About' }).click()
  await expect(page.getByRole('heading', { name: 'What is real and what is not' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the city' }).click()
  await ready(page)
})

test('fits a phone @phone', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Whole line' }).tap()
  await page.getByRole('button', { name: 'Vyttila' }).tap()
  await expect(page.locator('#panel .way')).toHaveCount(2)
  const [panel, dock] = await Promise.all(['#panel', '.dock'].map(s => page.locator(s).boundingBox()))
  expect(panel.y + panel.height).toBeLessThanOrEqual(dock.y)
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
