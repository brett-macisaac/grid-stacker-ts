import { testDropTiming, testTouch } from './touch.mjs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
mkdirSync('checks', { recursive: true })
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const errors = []
try {
  await testDropTiming(b)
  for (const standalone of [true, false]) {
    const context = await b.newContext({
      viewport: { width: 1366, height: 768 },
      offline: standalone,
    })
    const page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text())
        console.error(m.text().slice(0, 200))
      }
    })
    await page.addInitScript((flat) => {
      window.played = 0
      window.beats = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.played++
        window.beats.push({
          time: performance.now(),
          rate: this.playbackRate.value,
        })
        return start.apply(this, args)
      }
      if (flat) {
        const original = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === 'webgl2' ? null : original.call(this, type, ...args)
        }
      }
    }, !standalone)
    await page.goto(
      standalone
        ? new URL('../Grid Stacker.html', import.meta.url).href
        : server.resolvedUrls.local[0],
    )
    const button = (name) =>
      page.getByRole('button', { name, exact: true }).first()
    const click = (name) => button(name).click()
    const dropAndSettle = async () => {
      const locks = await page.evaluate(
        () => window.beats.filter((beat) => beat.rate < 1).length,
      )
      await page.keyboard.press('ArrowUp')
      await page.waitForFunction(
        (before) =>
          window.beats.filter((beat) => beat.rate < 1).length > before ||
          document.querySelector('.row-award'),
        locks,
      )
    }
    const snap = async (name) => {
      await page.waitForTimeout(250)
      const path = 'checks/' + name + '.png'
      try {
        await page.screenshot({ path })
      } catch (error) {
        // Chrome can briefly reject screenshots while the viewport resizes.
        if (!error.message.includes('Unable to capture screenshot')) throw error
        await page.waitForTimeout(250)
        await page.screenshot({ path })
      }
    }
    const checkPreviews = async () => {
      assert.equal(await page.locator('.next .preview').count(), 4)
      const hold = await page.locator('.hold').boundingBox()
      let top = hold.y
      for (let i = 1; i <= 4; i++) {
        const piece = page.locator('[aria-label^="Rotate next ' + i + ' "]')
        const box = await piece.boundingBox()
        assert.ok(box.y + box.height <= top + 0.1)
        assert.ok(Math.abs(box.x + box.width / 2 - hold.x - hold.width / 2) < 1)
        assert.equal(
          await piece.evaluate(
            (el) => getComputedStyle(el).boxShadow !== 'none',
          ),
          i === 1,
        )
        top = box.y
      }
    }
    const checkEmptyBoard = async () => {
      await button('Start game').waitFor()
      const empty = await page.locator('.board canvas').evaluateAll(
        (canvases) =>
          canvases.length === 2 &&
          canvases.every((canvas) => {
            const ctx = canvas.getContext('2d')
            if (!ctx) return true
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
            return !pixels.some((value, i) => i % 4 === 3 && value !== 0)
          }),
      )
      assert.ok(empty, 'The ready board should contain no pieces or outlines')
    }
    await button('Start game').waitFor()
    if (!standalone) {
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
      await context.setOffline(true)
      await page.reload()
    }
    await checkEmptyBoard()
    await snap(standalone ? 'desktop' : 'fallback')
    await page.keyboard.press('Enter')
    await page.getByLabel('Username', { exact: true }).fill('   ')
    assert.ok(await button('Play').isDisabled())
    await click('Close')
    await checkEmptyBoard()
    await click('Start game')
    await page.getByLabel('Username', { exact: true }).fill('  Ada  ')
    await page.keyboard.press('Enter')
    await page.locator('.current-player').getByText('Ada').waitFor()
    await checkPreviews()
    await page.keyboard.press('Space')
    await page.evaluate(() => {
      window.rotations = []
      const original = Element.prototype.animate
      Element.prototype.animate = function (frames, options) {
        if (this.matches('.preview .mini'))
          window.rotations.push([
            this.parentElement.getAttribute('aria-label'),
            frames[0].transform,
          ])
        return original.call(this, frames, options)
      }
    })
    for (const n of [0, 1, 2, 3, 4]) {
      await page.keyboard.down('Digit' + n)
      await page.keyboard.press(['a', 'd', 's', 'd', 'a'][n])
      await page.keyboard.up('Digit' + n)
    }
    await page.waitForTimeout(220)
    const rotations = await page.evaluate(() => window.rotations)
    assert.deepEqual(
      rotations.map((r) => r[1]),
      [
        'rotate(90deg)',
        'rotate(-90deg)',
        'rotate(-180deg)',
        'rotate(-90deg)',
        'rotate(90deg)',
      ],
    )
    await page.keyboard.press('w')
    await page.keyboard.press('d')
    await page.keyboard.press('ArrowUp')
    await page.waitForFunction(() => window.played > 0)
    await page.keyboard.press('p')
    await click('Resume')
    await click('Settings')
    await click('Mechanical')
    await click('Close')
    await click('Customize')
    await click('Continue')
    await click('Circular')
    for (let i = 0; i < 3; i++) await click('Decrease diameter')
    assert.ok(await button('Decrease diameter').isDisabled())
    for (let i = 0; i < 5; i++) await click('Increase diameter')
    assert.ok(await button('Increase diameter').isDisabled())
    await click('Apply changes')
    await page.locator('footer').getByText(/Circle .*12/).waitFor()
    await checkEmptyBoard()
    await click('Start game')
    await page.keyboard.press('ArrowUp')
    await snap('circle')
    assert.ok(
      await page
        .locator('.circle .board')
        .evaluate((el) => getComputedStyle(el).clipPath.startsWith('polygon')),
    )
    await page.keyboard.press('p')
    await click('Customize')
    await click('Continue')
    await click('Rectangular')
    await snap('custom')
    for (let i = 0; i < 6; i++) await click('Decrease cols')
    for (let i = 0; i < 14; i++) await click('Decrease rows')
    for (const k of 'IJLSTZ') await click(k + ' piece')
    await click('Alternate')
    await click('Apply changes')
    await page.setViewportSize({ width: 375, height: 667 })
    await snap('small')
    await checkPreviews()
    await click('Settings')
    await click('Change username')
    await page.getByLabel('Username', { exact: true }).fill('Sam')
    await snap('choose-player')
    await click('Save name')
    await click('Close')
    await click('Start game')
    await page.locator('.current-player').getByText('Sam').waitFor()
    const multiplier = page.locator('.multiplier b')
    const multiplierAward = page.locator('.board .multiplier-award')
    const checkMultiplierPosition = async (row, rows, rowWidth = 1) => {
      const position = await multiplierAward.evaluate((el, rowWidth) => {
        const board = el.parentElement.getBoundingClientRect()
        const popup = el.getBoundingClientRect()
        const inset = (board.width * (1 - rowWidth)) / 2
        return {
          center: (popup.top + popup.height / 2 - board.top) / board.height,
          anchor: el.style.getPropertyValue('--award-row'),
          top: getComputedStyle(el).top,
          boardHeight: board.height,
          contained:
            popup.left >= board.left + inset &&
            popup.right <= board.right - inset &&
            popup.top >= board.top &&
            popup.bottom <= board.bottom,
        }
      }, rowWidth)
      assert.ok(
        Math.abs(position.center - (row + 0.5) / rows) < 0.01,
        JSON.stringify(position),
      )
      assert.ok(position.contained)
      assert.equal(await page.locator('.stats .multiplier-award').count(), 0)
    }
    await multiplier.filter({ hasText: /^×1$/ }).waitFor()
    assert.ok(await page.locator('.best').isVisible())
    const stats = page.getByRole('region', { name: 'Game stats' })
    assert.ok(await stats.getByRole('heading', { name: 'Lines' }).isVisible())
    assert.equal(await stats.getByRole('heading', { name: 'Level' }).count(), 0)
    await checkPreviews()
    await page.keyboard.press('ArrowLeft')
    await dropAndSettle()
    await page.keyboard.press('Shift+ArrowRight')
    await page.waitForTimeout(90)
    await page.evaluate(() => {
      window.beats = []
      window.awards = []
      new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes) {
            if (node.matches?.('.row-award'))
              window.awards.push([node.textContent, node.style.top])
          }
      }).observe(document.querySelector('.board'), { childList: true })
    })
    await page.keyboard.press('ArrowUp')
    await page.locator('.row-award').waitFor()
    assert.equal(await multiplierAward.count(), 0)
    if (standalone) await page.screenshot({ path: 'checks/award.png' })
    await page.getByText('001800', { exact: true }).first().waitFor()
    assert.deepEqual(await page.evaluate(() => window.awards), [
      ['+900', '87.5%'],
      ['+900', '62.5%'],
    ])
    assert.equal(await page.locator('.row-award').count(), 0)
    await multiplierAward.filter({ hasText: /^↑ ×9$/ }).waitFor()
    await checkMultiplierPosition(2, 4)
    if (standalone) await page.screenshot({ path: 'checks/multiplier.png' })
    assert.equal(await multiplier.textContent(), '×9')
    // The hard-drop sound precedes the eight sounds from the row sweep.
    const sounds = await page.evaluate(() => window.beats)
    assert.equal(sounds.length, 9)
    const beats = sounds.slice(1)
    assert.ok(beats.every((b) => b.rate === 1))
    const elapsed = beats[7].time - beats[0].time
    console.log(
      '8 individual tile sounds, first to last in',
      Math.round(elapsed),
      'ms',
    )
    assert.ok(elapsed >= 600 && elapsed < 1000)
    await page.keyboard.press('ArrowRight')
    await multiplierAward.waitFor({ state: 'detached' })
    assert.equal(await multiplier.textContent(), '×9')
    assert.equal(await page.locator('.best b').textContent(), '001800')
    await dropAndSettle()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowUp')
    await page.getByText('Game over').waitFor()
    await snap('over')
    await checkPreviews()
    await click('Play again')
    await page.locator('.current-player').getByText('Sam').waitFor()
    assert.equal(await multiplier.textContent(), '×1')
    assert.equal(await multiplierAward.count(), 0)
    await page.keyboard.press('p')
    await click('Settings')
    await click('Change username')
    await click('Ada')
    await click('Save name')
    await click('Close')
    await click('Restart')
    await page.locator('dialog').getByText('Restart', { exact: true }).click()
    await page.locator('.current-player').getByText('Ada').waitFor()
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('ArrowRight')
      await dropAndSettle()
    }
    await page.getByText('Game over').waitFor()
    await page.reload()
    await click('Best score for this setup: 1800')
    await page.getByText(/Best lines · 2.*Games completed · 1/).waitFor()
    assert.deepEqual(await page.locator('.ranking bdi').allTextContents(), [
      'Sam',
      'Ada',
    ])
    assert.equal(
      await page.locator('.setup-record bdi').first().textContent(),
      'Sam',
    )
    await snap('records')
    await click('Close')
    await click('Start game')
    await page.locator('.current-player').getByText('Ada').waitFor()
    await page.keyboard.press('p')
    await click('Settings')
    await click('Change username')
    assert.deepEqual(
      await page.locator('.recent-players bdi').allTextContents(),
      ['Ada', 'Sam'],
    )
    await click('Sam')
    await click('Save name')
    await click('Close')
    await click('Resume')
    await page.setViewportSize({ width: 844, height: 390 })
    await snap('landscape')
    await checkPreviews()
    assert.ok(await multiplier.isVisible())
    await page.keyboard.press('p')
    await click('Customize')
    await click('Continue')
    await click('Restore defaults')
    for (let i = 0; i < 6; i++) await click('Decrease cols')
    for (let i = 0; i < 4; i++) await click('Increase rows')
    await click('Apply changes')
    await click('Start game')
    await page.locator('.current-player').getByText('Sam').waitFor()
    await page.keyboard.press('p')
    await click('Restart')
    await page.locator('dialog').getByText('Restart', { exact: true }).click()
    await page.locator('.current-player').getByText('Sam').waitFor()
    await page.keyboard.press('p')
    await snap('narrow')
    await click('Resume')
    await page.evaluate(() =>
      localStorage.setItem(
        'gs3-config',
        JSON.stringify({ cols: 4, rows: 8, pool: ['I'], gravity: 'Fall' }),
      ),
    )
    await page.reload()
    await click('Start game')
    for (let column = 0; column < 4; column++) {
      await page.keyboard.press('d')
      await page.keyboard.press('Shift+ArrowLeft')
      for (let step = 0; step < column; step++) {
        await page.keyboard.press('ArrowRight')
      }
      await dropAndSettle()
    }
    await multiplierAward.filter({ hasText: /^↑ ×30$/ }).waitFor()
    await checkMultiplierPosition(4, 8)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.keyboard.press('ArrowUp')
    await multiplierAward.filter({ hasText: /^↓ ×20$/ }).waitFor()
    await checkMultiplierPosition(7, 8)
    assert.equal(await multiplier.textContent(), '×20')
    assert.equal(
      await multiplierAward.evaluate((el) => getComputedStyle(el).animationName),
      'none',
    )
    await multiplierAward.waitFor({ state: 'detached' })
    assert.equal(await multiplier.textContent(), '×20')
    // Rising T pieces form a double on the circular grid in five drops.
    await page.evaluate(() =>
      localStorage.setItem(
        'gs3-config',
        JSON.stringify({
          cols: 7,
          rows: 7,
          circular: true,
          pool: ['T'],
          gravity: 'Rise',
        }),
      ),
    )
    await page.reload()
    await click('Start game')
    for (let i = 0; i < 5; i++) {
      if (i >= 3) await page.keyboard.press('s')
      await page.keyboard.press('Shift+ArrowLeft')
      await dropAndSettle()
    }
    await multiplierAward.filter({ hasText: /^↑ ×5$/ }).waitFor()
    await checkMultiplierPosition(5, 7, 5 / 7)
    assert.equal(await multiplier.textContent(), '×5')
    console.log(
      standalone
        ? 'Offline file with WebGL'
        : 'Offline PWA with canvas fallback',
      'passed',
    )
    await context.close()
  }
  await testTouch(b)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  server.httpServer.close()
}
