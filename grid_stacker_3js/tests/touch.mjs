import assert from 'node:assert/strict'

// Measure opaque tile centres, not the translucent glow or spawn outline.
function solid() {
  const canvas = document.querySelector('.board canvas:last-of-type')
  const ctx = canvas.getContext('2d'),
    points = []
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  for (let y = 0; y < 18; y++)
    for (let x = 0; x < 10; x++) {
      const i =
        4 *
        (Math.floor(((y + 0.5) * canvas.height) / 18) * canvas.width +
          Math.floor(((x + 0.5) * canvas.width) / 10))
      if (
        pixels[i + 3] > 240 &&
        Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) > 160
      )
        points.push([x, y])
    }
  return points
}
export async function testDropTiming(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    offline: true,
    reducedMotion: 'reduce',
  })
  try {
    page.setDefaultTimeout(5000)
    await page.addInitScript(() => {
      localStorage.setItem(
        'gs3-config',
        JSON.stringify({ cols: 10, rows: 18, pool: ['T'], gravity: 'Fall' }),
      )
      localStorage.setItem('gs3-username', JSON.stringify('Timing test'))
    })
    await page.clock.install()
    await page.goto(new URL('../Grid Stacker.html', import.meta.url).href)
    const start = page.getByRole('button', { name: 'Start game', exact: true })
    await start.waitFor()
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    await start.tap({ force: true })
    await page.getByText('Timing test', { exact: true }).first().waitFor()
    const key = (a) => page.locator('.touch-pad [data-action="' + a + '"]')
    await page.clock.runFor(300)
    await page.keyboard.press('ArrowUp')
    const landed = await page.evaluate(solid)
    assert.equal(landed.length, 4)
    assert.equal(Math.max(...landed.map(([, y]) => y)), 17)
    await page.clock.runFor(200)
    await key('right').tap({ force: true })
    await key('cw').tap({ force: true })
    await key('drop').tap({ force: true })
    const adjusted = await page.evaluate(solid)
    assert.equal(adjusted.length, 4)
    assert.equal(new Set(adjusted.map(([x]) => x)).size, 2)
    assert.ok(
      Math.min(...adjusted.map(([x]) => x)) > Math.min(...landed.map(([x]) => x)),
    )
    await page.clock.runFor(499)
    assert.deepEqual(await page.evaluate(solid), adjusted)
    await page.clock.runFor(1)
    const spawned = await page.evaluate(solid)
    assert.equal(spawned.length, 4)
    assert.ok(spawned.every(([, y]) => y < 3))
    console.log(
      'Hard drop preserves the gravity deadline and accepts keyboard and touch inputs',
    )
  } finally {
    await page.close()
  }
}
export async function testTouch(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    offline: true,
  })
  page.setDefaultTimeout(5000)
  await page.addInitScript(() =>
    localStorage.setItem(
      'gs3-config',
      JSON.stringify({ cols: 10, rows: 18, pool: ['T'], gravity: 'Fall' }),
    ),
  )
  await page.goto(new URL('../Grid Stacker.html', import.meta.url).href)
  await page.getByText('Start game').tap()
  await page
    .getByLabel('Username', { exact: true })
    .fill('Arcade player 123456')
  await page.getByRole('button', { name: 'Play', exact: true }).tap()
  const key = (a) => page.locator('.touch-pad [data-action="' + a + '"]')
  const check = async () => {
    const points = await page.evaluate(solid)
    assert.equal(points.length, 4)
    return {
      x: Math.min(...points.map(([x]) => x)),
      y: Math.min(...points.map(([, y]) => y)),
      width: new Set(points.map(([x]) => x)).size,
    }
  }
  const initial = await check()
  await page.waitForTimeout(1200)
  assert.ok((await check()).y > initial.y)
  await key('leftMax').tap()
  assert.equal((await check()).x, 0)
  await key('right').tap()
  await page.waitForTimeout(130)
  assert.equal((await check()).x, 1)
  await key('rightMax').tap()
  assert.equal((await check()).x, 7)
  const session = await page.context().newCDPSession(page)
  const points = await Promise.all(
    ['leftMax', 'cw'].map(async (a, id) => {
      const r = await key(a).boundingBox()
      return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }),
  )
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: points,
  })
  await page.waitForTimeout(160)
  const result = await check()
  assert.equal(result.x, 0)
  assert.equal(result.width, 2)
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await key('hold').tap()
  await key('swap').tap()
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
    [568, 320],
    [1024, 768],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(220)
    const panel = page.locator('.stats')
    const stats = await panel.boundingBox()
    const multiplier = await page.locator('.multiplier').boundingBox()
    assert.ok(
      multiplier &&
        multiplier.x >= stats.x &&
        multiplier.y >= stats.y &&
        multiplier.x + multiplier.width <= stats.x + stats.width &&
        multiplier.y + multiplier.height <= stats.y + stats.height,
      `Multiplier fits the stats panel at ${width}×${height}`,
    )
    const best = page.locator('.best')
    assert.ok(await best.isVisible())
    assert.ok(
      await best.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const panel = el.closest('.stats').getBoundingClientRect()
        return box.right <= panel.right && box.bottom <= panel.bottom
      }),
      `Best score fits the stats panel at ${width}×${height}`,
    )
    if (width === 320) {
      const bestScore = best.locator('b')
      const originalScore = await bestScore.textContent()
      await bestScore.evaluate((el) => {
        el.textContent = '1234567890123456789'
      })
      assert.ok(await panel.evaluate((el) => el.scrollWidth > el.clientWidth))
      const x = Math.round(stats.x + stats.width * 0.75)
      const y = Math.round(stats.y + stats.height / 2)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      })
      for (const distance of [15, 35, 60, 90]) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x - distance, y }],
        })
      }
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await page.waitForFunction(
        () => document.querySelector('.stats').scrollLeft > 0,
      )
      await bestScore.evaluate((el, value) => {
        el.textContent = value
      }, originalScore)
      await panel.evaluate((el) => {
        el.scrollLeft = 0
      })
    }
    await page.screenshot({ path: 'checks/touch-' + width + '.png' })
    const controls = await page
      .locator('.touch-pad button')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return {
            ...r.toJSON(),
            action: el.dataset.action,
            reachable:
              document.elementFromPoint(
                r.x + r.width / 2,
                r.y + r.height / 2,
              ) === el,
          }
        }),
      )
    assert.equal(controls.length, 10)
    for (const r of controls)
      assert.ok(
        r.reachable &&
          r.height >= 44 &&
          r.width >= 44 &&
          r.x >= 0 &&
          r.y >= 0 &&
          r.right <= width + 1 &&
          r.bottom <= height + 1,
        JSON.stringify(r),
      )
    const order = controls
      .sort((a, b) =>
        width > height ? a.x - b.x || a.y - b.y : a.y - b.y || a.x - b.x,
      )
      .map((r) => r.action)
    assert.equal(
      order.join(' '),
      width > height
        ? 'drop leftMax left ccw hold swap rightMax right cw flip'
        : 'left leftMax hold rightMax right ccw swap flip drop cw',
    )
    await key('drop').tap()
  }
  console.log(
    'Visible falling tiles, wall shifts, concurrent thumb inputs and six touch layouts passed',
  )
  await page.close()
}
