import { updateRecord, loadRecords, assignLegacy } from '../src/records.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, defaults, types, cells } from '../src/game.ts'
function finishClear(g) {
  let beats = 0
  while (g.clearing) {
    beats++
    g.act('tick')
    assert.ok(beats <= 220)
  }
  return beats
}
function dropAndLock(g) {
  g.act('drop')
  g.act('tick')
}
test('hard drop keeps the active piece movable until gravity locks it', () => {
  for (const gravity of ['Fall', 'Rise', 'Alternate']) {
    const g = new Game({ ...defaults, pool: ['T'], gravity })
    const piece = g.piece
    const next = g.queue[0]
    const landing = g.landing()
    assert.ok(g.act('drop'))
    assert.equal(g.y, landing)
    assert.equal(g.piece, piece)
    assert.equal(g.queue[0], next)
    assert.equal(g.locks, 0)
    assert.equal(g.board.flat().filter(Boolean).length, 0)
    assert.equal(g.act('drop'), false)
    assert.ok(g.act('right'))
    assert.ok(g.act('cw'))
    assert.equal(g.piece.rotation, 1)
    g.act('drop')
    assert.equal(g.locks, 0)
    assert.equal(g.queue[0], next)
    const finalCells = cells(g.piece).map(([x, y]) => [g.x + x, g.y + y])
    g.act('tick')
    assert.equal(g.locks, 1)
    assert.equal(g.piece, next)
    assert.equal(g.board.flat().filter(Boolean).length, 4)
    for (const [x, y] of finalCells) assert.equal(g.board[y][x], 'T')
  }
})
test('gravity resumes falling if a hard-dropped piece moves off a ledge', () => {
  for (const gravity of ['Fall', 'Rise']) {
    const g = new Game({ ...defaults, pool: ['O'], gravity })
    const ledge = g.dir === 1 ? 10 : 7
    g.board[ledge][0] = 'I'
    g.act('soft')
    assert.ok(g.act('drop'))
    assert.ok(g.soft)
    const y = g.y
    assert.ok(g.act('right'))
    g.act('tick')
    assert.equal(g.y, y + g.dir)
    assert.equal(g.locks, 0)
    assert.ok(g.soft)
    dropAndLock(g)
    assert.equal(g.locks, 1)
    assert.equal(g.soft, false)
  }
})
test('all rotations have four unique squares and fit the smallest board', () => {
  for (const k of types) {
    const g = new Game({ ...defaults, rows: 4, cols: 4, pool: [k] })
    for (let i = 0; i < 4; i++) {
      assert.ok(g.act('cw'))
      assert.equal(new Set(cells(g.piece).map(String)).size, 4)
      assert.ok(g.fits(g.piece, g.x, g.y))
    }
    assert.equal(g.piece.rotation, 0)
  }
})
test('hold and rotate the queue independently', () => {
  const g = new Game(defaults)
  const first = g.piece,
    third = g.queue[1]
  g.act('flip', 2)
  g.act('hold')
  g.act('ccw', 0)
  assert.equal(g.held, first)
  assert.equal(first.rotation, 3)
  assert.equal(g.queue[0], third)
  assert.equal(third.rotation, 2)
  g.act('swap')
  assert.equal(g.held, third)
})
test('gravity, perfect clears, level and score', () => {
  const g = new Game({
    ...defaults,
    rows: 4,
    cols: 4,
    pool: ['I'],
    gravity: 'Alternate',
  })
  for (let i = 0; i < 4; i++) {
    assert.equal(g.y, i % 2 ? 3 : 0)
    dropAndLock(g)
    assert.equal(finishClear(g), 4)
    assert.ok(!g.over)
  }
  assert.equal(g.lines, 4)
  assert.equal(g.level, 2)
  assert.equal(g.score, 250)
  g.act('cw')
  dropAndLock(g)
  assert.equal(g.board.flat().filter(Boolean).length, 4)
})
test('perfect double rewards a streak and moves in both directions', () => {
  const g = new Game({
    ...defaults,
    rows: 4,
    cols: 4,
    pool: ['O'],
    gravity: 'Alternate',
  })
  for (let i = 0; i < 2; i++) {
    g.act('left')
    dropAndLock(g)
    g.act('rightMax')
    dropAndLock(g)
    assert.equal(finishClear(g), 8)
    assert.equal(g.lines, (i + 1) * 2)
    assert.equal(g.dir, i ? 1 : -1)
    assert.equal(g.multiplier, i ? 20 : 9)
    assert.equal(g.lastClearedRow, i ? 1 : 2)
  }
})
test('all 16891 grid and piece combinations spawn and stay in bounds', () => {
  for (let cols = 4; cols <= 10; cols++)
    for (let rows = 4; rows <= 22; rows++)
      for (let mask = 1; mask < 128; mask++) {
        const pool = types.filter((_, i) => mask & (1 << i))
        const g = new Game({
          ...defaults,
          rows,
          cols,
          pool,
          gravity: mask % 2 ? 'Fall' : 'Rise',
        })
        for (const p of [...g.queue, g.piece]) assert.ok(pool.includes(p.kind))
        assert.ok(!g.over)
        while (g.act('left')) {}
        g.act('cw')
        dropAndLock(g)
        assert.equal(g.board.length, rows)
        assert.ok(g.board.every((r) => r.length === cols))
      }
})
test('blocked spawn stops game and freezes score', () => {
  const g = new Game({ ...defaults, cols: 4, rows: 4, pool: ['O'] })
  g.act('right')
  dropAndLock(g)
  g.act('right')
  dropAndLock(g)
  assert.ok(g.over)
  assert.ok(!g.act('drop'))
  assert.equal(g.locks, 2)
})
test('wall shifts stop at the first obstruction', () => {
  const g = new Game({ ...defaults, pool: ['O'] })
  g.x = 4
  g.board[0][2] = 'I'
  g.board[1][8] = 'J'
  assert.ok(g.act('leftMax'))
  assert.equal(g.x, 3)
  assert.equal(g.act('leftMax'), false)
  assert.ok(g.act('rightMax'))
  assert.equal(g.x, 6)
  assert.equal(g.act('rightMax'), false)
})
test('next outline matches the next spawn for all rotated shapes, in both directions', () => {
  for (const gravity of ['Fall', 'Rise'])
    for (const kind of types)
      for (let rotation = 0; rotation < 4; rotation++) {
        const g = new Game({ ...defaults, gravity })
        g.queue[0] = { kind, rotation }
        for (let i = 0; i < 6; i++) g.act('tick')
        const outline = g.nextOutline
        assert.equal(outline.length, 4)
        dropAndLock(g)
        assert.deepEqual(
          cells(g.piece).map(([x, y]) => [g.x + x, g.y + y]),
          outline,
        )
      }
})
test('outline scans around active and settled blocks and respects the three pivot rows', () => {
  const g = new Game({ ...defaults, cols: 6, pool: ['O'] })
  assert.deepEqual(g.nextOutline, [
    [2, 0],
    [3, 0],
    [2, 1],
    [3, 1],
  ])
  g.act('rightMax')
  assert.deepEqual(g.nextOutline[0], [0, 0])
  g.board[0][0] = 'I'
  assert.deepEqual(g.nextOutline[0], [1, 0])
  g.board[0].fill('I')
  assert.deepEqual(g.nextOutline[0], [0, 1])
  g.board[1].fill('I')
  assert.deepEqual(g.nextOutline, [])
})
test('queue rotation and swapping change the forecast without moving the active piece', () => {
  const g = new Game({ ...defaults, pool: ['O'] })
  g.queue[0] = { kind: 'I', rotation: 0 }
  g.held = { kind: 'L', rotation: 0 }
  g.act('rightMax')
  assert.deepEqual(g.nextOutline, [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ])
  g.act('cw', 1)
  assert.deepEqual(g.nextOutline, [
    [0, 0],
    [0, 1],
    [0, 2],
    [0, 3],
  ])
  g.act('swap')
  assert.deepEqual(g.nextOutline, [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ])
})
test('full lines and surviving tiles sweep from left to right with one beat per occupied cell', () => {
  for (const gravity of ['Fall', 'Rise']) {
    const g = new Game({ ...defaults, rows: 8, cols: 6, pool: ['O'], gravity })
    const floor = g.dir === 1 ? 7 : 0,
      middle = floor - g.dir,
      far = middle - g.dir
    g.spawn({kind: 'O', rotation: 0})
    g.board[floor].fill('J', 2)
    g.board[middle][4] = 'S'
    g.board[far].fill('L', 2)
    dropAndLock(g)
    assert.equal(g.period, 400 / 6)
    assert.equal(g.act('hold'), false)
    assert.equal(g.lines, 0)
    for (let x = 0; x < 6; x++) {
      assert.equal(g.board[floor][x], null)
      if (x < 5) assert.ok(g.board[floor][x + 1])
      g.act('tick')
    }
    assert.equal(g.board[floor][0], 'O')
    assert.equal(g.board[middle][0], null)
    assert.equal(g.board[middle][1], 'O')
    assert.equal(finishClear(g), 7)
    assert.deepEqual(g.board[floor], ['O', 'O', null, null, 'S', null])
    assert.deepEqual(g.board[middle], [null, null, 'L', 'L', 'L', 'L'])
    assert.equal(g.lines, 1)
  }
})
test('triple clear previews each share once and assigns the remainder to the last row', () => {
  for (const gravity of ['Fall', 'Rise']) {
    const g = new Game({ ...defaults, cols: 4, rows: 8, pool: ['I'], gravity })
    const floor = g.dir === 1 ? 7 : 0
    for (let i = 0; i < 3; i++) g.board[floor - i * g.dir].fill('J', 1)
    g.act('cw')
    g.act('leftMax')
    dropAndLock(g)
    const awards = []
    while (g.clearing) {
      assert.equal(g.score, 0)
      if (g.rowAward && g.rowAward !== awards.at(-1)) awards.push(g.rowAward)
      g.act('tick')
    }
    assert.deepEqual(
      awards.map((a) => a.points),
      [1333, 1333, 1334],
    )
    assert.deepEqual(
      awards.map((a) => a.row),
      [floor, floor - g.dir, floor - 2 * g.dir],
    )
    assert.equal(g.score, 4000)
    assert.equal(g.rowAward, undefined)
    assert.equal(g.lastClearedRow, floor - 2 * g.dir)
  }
})
test('the preview includes level and perfect clear bonuses', () => {
  const g = new Game({ ...defaults, cols: 4, rows: 4, pool: ['O'] })
  g.lines = 3
  dropAndLock(g)
  g.act('rightMax')
  dropAndLock(g)
  assert.equal(g.rowAward.points, 1000)
  assert.equal(g.multiplier, 1)
  finishClear(g)
  assert.equal(g.score, 2000)
  assert.equal(g.multiplier, 10)
})
test('doubles grow the streak and a single cuts the multiplier before scoring', () => {
  const g = new Game({ ...defaults, cols: 4, rows: 8, pool: ['I'] })
  assert.equal(g.multiplier, 1)

  for (const [count, nextMultiplier, points] of [
    [2, 5, 1000],
    [2, 11, 2200],
    [1, 7, 350],
    [2, 11, 2200],
  ]) {
    g.board.forEach((row) => row.fill(null))
    if (count === 2) {
      g.board[6].fill('J', 1)
      g.board[7].fill('J', 1)
      g.act('cw')
      g.act('leftMax')
    }
    const previous = g.multiplier
    const score = g.score
    dropAndLock(g)
    assert.ok(g.clearing)
    while (g.clearing) {
      assert.equal(g.multiplier, previous)
      assert.equal(g.score, score)
      g.act('tick')
    }
    assert.equal(g.multiplier, nextMultiplier)
    assert.equal(g.score, score + points)
    if (nextMultiplier === 5) {
      g.act('cw')
      g.act('rightMax')
      dropAndLock(g)
      assert.equal(g.clearing, false)
      assert.equal(g.lastClearedRow, undefined)
      assert.equal(g.multiplier, 5)
      assert.equal(g.score, 1000)
    }
  }
})
test('singles respect the level floor and a level up can cancel the drop', () => {
  const g = new Game({ ...defaults, cols: 4, rows: 8, pool: ['I'] })
  dropAndLock(g)
  finishClear(g)
  assert.equal(g.multiplier, 1)
  g.lines = 3
  g.multiplier = 3
  dropAndLock(g)
  finishClear(g)
  assert.equal(g.level, 2)
  assert.equal(g.multiplier, 3)
  assert.equal(g.score, 200)
})
test('personal bests keep their owners and ties preserve the original holder', () => {
  const run = (score) => ({ score, lines: 1, games: 1 })
  let board = updateRecord(undefined, defaults, 'Mo', run(200))
  board = updateRecord(board, defaults, 'Rey', run(200))
  assert.equal(board.username, 'Mo')
  board = updateRecord(board, defaults, 'Rey', run(300))
  board = updateRecord(board, defaults, 'Mo', run(100))
  assert.equal(board.username, 'Rey')
  assert.equal(board.players[1].score, 200)
  assert.equal(board.games, 4)
  assert.throws(() => updateRecord(board, defaults, '  ', run(500)))
})
test('unnamed older scores survive migration and are assigned only on request', () => {
  const old = loadRecords({
    a: { config: defaults, score: 200, lines: 3, games: 7 },
  }).a
  const newer = updateRecord(old, defaults, 'Kit', {
    score: 100,
    lines: 2,
    games: 1,
  })
  assert.equal(newer.username, null)
  const merged = assignLegacy(newer, 'Kit')
  assert.equal(merged.username, 'Kit')
  assert.equal(merged.score, 200)
  assert.equal(merged.games, 8)
  assert.equal(merged.players.length, 1)
})

test('circular grids fit all rotations within the three entry rows', () => {
  for (let n = 7; n <= 12; n++)
    for (const gravity of ['Fall', 'Rise']) {
      const g = new Game({
        ...defaults,
        circular: true,
        cols: n,
        rows: n,
        gravity,
      })
      for (const kind of types)
        for (let rotation = 0; rotation < 4; rotation++) {
          const p = { kind, rotation }
          g.spawn(p)
          assert.ok(!g.over && g.fits(p, g.x, g.y))
          const pivot = g.y + cells(p)[kind === 'I' ? 1 : 2][1]
          assert.ok((gravity === 'Fall' ? pivot : n - 1 - pivot) < 3)
          for (const [x, y] of cells(p))
            assert.ok(
              Math.hypot(g.x + x + 0.5 - n / 2, g.y + y + 0.5 - n / 2) <= n / 2,
            )
        }
    }
})
test('a short circular row clears without pulling outer tiles through the wall', () => {
  for (const gravity of ['Fall', 'Rise']) {
    const g = new Game({
      ...defaults,
      circular: true,
      cols: 7,
      rows: 7,
      pool: ['O'],
      gravity,
    })
    const floor = gravity === 'Fall' ? 6 : 0
    const above = floor - g.dir
    g.board[floor].fill('T', 2, 5)
    g.board[above][1] = 'L'
    g.board[above][3] = 'S'
    g.lock()
    assert.equal(g.rowAward.row, floor)
    finishClear(g)
    assert.equal(g.lines, 1)
    assert.equal(g.lastClearedRow, floor)
    assert.equal(g.board[floor][1], undefined)
    assert.equal(g.board[above][1], 'L')
    assert.equal(g.board[floor][3], 'S')
  }
})
