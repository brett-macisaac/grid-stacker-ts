export const colors = {
  I: '#26d6f5',
  J: '#5384ff',
  L: '#ff9446',
  O: '#ffcd42',
  S: '#3fe198',
  T: '#b476ff',
  Z: '#ff5874',
}
export type Kind = keyof typeof colors
export const types = Object.keys(colors) as Kind[]
export type Config = {
  circular?: boolean
  cols: number
  rows: number
  pool: Kind[]
  gravity: 'Fall' | 'Rise' | 'Alternate'
}
export const defaults: Config = {
  cols: 10,
  rows: 18,
  pool: types,
  gravity: 'Fall',
}
export type Piece = { kind: Kind; rotation: number }
export type Point = [number, number]
const base: Record<Kind, Point[]> = {
  I: [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  J: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  L: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  O: [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  S: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  T: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  Z: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
}
export function cells(p: Piece) {
  let a = base[p.kind]
  for (let i = 0; i < p.rotation; i++) {
    const bottom = Math.max(...a.map((v) => v[1]))
    a = a.map(([x, y]) => [bottom - y, x])
  }
  return a
}
export function size(p: Piece) {
  const a = cells(p)
  return [
    1 + Math.max(...a.map((v) => v[0])),
    1 + Math.max(...a.map((v) => v[1])),
  ]
}
export type Action =
  | 'leftMax'
  | 'rightMax'
  | 'left'
  | 'right'
  | 'drop'
  | 'soft'
  | 'hold'
  | 'swap'
  | 'cw'
  | 'ccw'
  | 'flip'
  | 'tick'
export const keys: Record<string, Action> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowDown: 'soft',
  ArrowUp: 'drop',
  Space: 'hold',
  KeyW: 'swap',
  KeyD: 'cw',
  KeyA: 'ccw',
  KeyS: 'flip',
}
// Undefined cells lie outside the grid. Null cells are playable and empty.
type Row = (Kind | null | undefined)[]
export function gridLabel(c: Config) {
  return c.circular ? 'Circle \u00d8 ' + c.cols : c.cols + ' \u00d7 ' + c.rows
}
export class Game {
  config: Config
  board: Row[]
  queue: Piece[] = []
  held?: Piece
  piece!: Piece
  x = 0
  y = 0
  dir = 1
  score = 0
  lines = 0
  multiplier = 1
  streak = [0, 0, 0]
  over = false
  soft = false
  lastLockY = 0
  locks = 0
  private steps: { x: number; y: number; to: number | null }[] = []
  private pending?: ReturnType<Game['planScore']>
  rowAward?: { row: number; points: number }
  lastClearedRow?: number
  get clearing() {
    return this.pending !== undefined
  }
  gain = 0
  constructor(config: Config, preview = false) {
    this.config = config
    this.board = Array.from({ length: config.rows }, (_, y) =>
      Array.from({ length: config.cols }, (_, x) => {
        const r = config.cols / 2
        return config.circular && Math.hypot(x + 0.5 - r, y + 0.5 - r) > r
          ? undefined
          : null
      }),
    )
    this.dir = config.gravity === 'Rise' ? -1 : 1
    for (let i = 0; i < 5; i++) this.queue.push(this.random())
    this.spawn(this.queue.shift()!)
    if (preview) this.demo()
  }
  get level() {
    return Math.floor(this.lines / 4) + 1
  }
  get period() {
    if (this.clearing) return 400 / this.config.cols
    return this.soft ? 90 : Math.max(125, 1000 * Math.pow(0.88, this.level - 1))
  }
  get outlinePath() {
    if (!this.config.circular) return undefined
    const n = this.config.cols
    const edge = this.board.flatMap((row, y) => {
      const x = row.findIndex((cell) => cell !== undefined)
      return [
        [x, y],
        [x, y + 1],
      ]
    })
    const points = [...edge, ...edge.reverse().map(([x, y]) => [n - x, y])]
    return (
      'polygon(' +
      points
        .map(([x, y]) => (100 * x) / n + '% ' + (100 * y) / n + '%')
        .join(',') +
      ')'
    )
  }
  random(): Piece {
    const pool = this.config.pool
    return { kind: pool[Math.floor(Math.random() * pool.length)], rotation: 0 }
  }
  take() {
    this.queue.push(this.random())
    return this.queue.shift()!
  }
  demo() {
    const { pool, cols, rows } = this.config
    const pick = (k: Kind) =>
      pool.includes(k) ? k : pool[types.indexOf(k) % pool.length]
    this.queue = (['L', 'I', 'S', 'O'] as Kind[]).map((k) => ({
      kind: pick(k),
      rotation: 0,
    }))
    this.spawn({ kind: pick('T'), rotation: 0 })
    if (rows < 8 || this.config.circular) return
    this.x = Math.floor((cols - size(this.piece)[0]) / 2)
    this.y += this.dir * Math.floor(rows * 0.17)
    const stack = [
      'JZZIIII.OO',
      'JJJZZ..LOO',
      'OO.SS..LLL',
      'OOSS...LT.',
      'IIII...TTT',
      '..........',
    ]
    for (let i = 0; i < Math.min(stack.length, Math.floor(rows * 0.34)); i++) {
      const row = this.board[this.dir === 1 ? rows - 1 - i : i]
      for (let x = 0; x < cols; x++) {
        const k = stack[i][x < cols / 2 ? x : 10 - cols + x] as Kind
        if (colors[k] && (cols === 10 || x !== cols - 3)) row[x] = pick(k)
      }
    }
  }
  // The original spawn search scans pivot cells, not bounding-box corners.
  // Rotation preserves the index of the pivot in the piece's cell list.
  startAt(p: Piece, includeActive = false): Point | undefined {
    const shape = cells(p)
    const [px, py] = shape[p.kind === 'I' ? 1 : 2]
    const moving = includeActive && !this.clearing ? cells(this.piece) : []
    for (let depth = 0; depth < 3; depth++) {
      const y = (this.dir === 1 ? depth : this.config.rows - 1 - depth) - py
      for (let x = 0; x + px < this.config.cols; x++) {
        if (
          shape.every(
            ([i, j]) =>
              this.board[y + j]?.[x + i] === null &&
              !moving.some(
                ([a, b]) => this.x + a === x + i && this.y + b === y + j,
              ),
          )
        )
          return [x, y]
      }
    }
  }
  get nextOutline(): Point[] {
    if (this.over) return []
    const p = this.queue[0]
    const at = this.startAt(p, true)
    return at ? cells(p).map(([i, j]) => [at[0] + i, at[1] + j]) : []
  }
  spawn(p: Piece) {
    this.piece = p
    const at = this.startAt(p)
    this.soft = false
    this.over = !at
    if (at) [this.x, this.y] = at
  }
  fits(p: Piece, x: number, y: number) {
    return cells(p).every(([i, j]) => this.board[y + j]?.[x + i] === null)
  }
  landing() {
    let y = this.y
    while (this.fits(this.piece, this.x, y + this.dir)) y += this.dir
    return y
  }
  act(action: Action, target = -1) {
    if (this.over) return false
    if (this.clearing) {
      if (action !== 'tick') return false
      this.advanceClear()
      return true
    }
    this.gain = 0
    if (action === 'leftMax' || action === 'rightMax') {
      const step = action === 'leftMax' ? -1 : 1
      const old = this.x
      while (this.fits(this.piece, this.x + step, this.y)) this.x += step
      return this.x !== old
    } else if (action === 'left' || action === 'right') {
      const x = this.x + (action === 'left' ? -1 : 1)
      if (!this.fits(this.piece, x, this.y)) return false
      this.x = x
    } else if (action === 'soft') {
      this.soft = !this.soft
    } else if (action === 'hold') {
      const next = this.held ?? this.queue[0]
      if (!this.startAt(next)) return false
      const prev = this.piece
      this.spawn(this.held ?? this.take())
      this.held = prev
    } else if (action === 'swap') {
      if (!this.held) return false
      ;[this.held, this.queue[0]] = [this.queue[0], this.held]
    } else if (action === 'drop') {
      const y = this.landing()
      if (y === this.y) return false
      this.y = y
    } else if (action === 'tick') {
      if (!this.fits(this.piece, this.x, this.y + this.dir)) this.lock()
      else this.y += this.dir
    } else {
      const p =
        target === -1
          ? this.piece
          : target === 0
            ? this.held
            : this.queue[target - 1]
      if (!p) return false
      const next = {
        ...p,
        rotation:
          (p.rotation + (action === 'cw' ? 1 : action === 'flip' ? 2 : 3)) % 4,
      }
      if (target >= 0) {
        p.rotation = next.rotation
        return true
      }
      const [w, h] = size(p),
        [nw, nh] = size(next)
      const x = Math.max(
        0,
        Math.min(this.config.cols - nw, this.x + Math.trunc((w - nw) / 2)),
      )
      const y = Math.max(
        0,
        Math.min(this.config.rows - nh, this.y + Math.trunc((h - nh) / 2)),
      )
      for (const dy of [0, -this.dir, -2 * this.dir]) {
        for (const dx of [0, -1, 1, -2, 2]) {
          if (this.fits(next, x + dx, y + dy)) {
            this.x = x + dx
            this.y = y + dy
            this.piece = next
            return true
          }
        }
      }
      return false
    }
    return true
  }
  lock() {
    this.lastLockY = this.y
    this.locks++
    this.lastClearedRow = undefined
    for (const [i, j] of cells(this.piece))
      this.board[this.y + j][this.x + i] = this.piece.kind
    // Sweep away from the floor, interleaving removals with the tiles
    // that must move into the newly available rows.
    const { rows } = this.config
    // A short cleared row only opens space in the columns it spans.
    const shifts = Array(this.config.cols).fill(0)
    let fullRows = 0
    let perfect = true
    for (let depth = 0; depth < rows; depth++) {
      const y = this.dir === 1 ? rows - 1 - depth : depth
      const row = this.board[y]
      const full = row.every((cell) => cell !== null)
      if (full) fullRows++
      else if (row.some(Boolean)) perfect = false
      if (!fullRows) continue
      row.forEach((tile, x) => {
        if (!tile) return
        if (full) shifts[x]++
        if (shifts[x])
          this.steps.push({ x, y, to: full ? null : y + this.dir * shifts[x] })
      })
    }
    if (fullRows) {
      this.pending = this.planScore(fullRows, perfect)
      this.advanceClear()
    } else this.spawn(this.take())
  }
  private advanceClear() {
    const plan = this.pending!
    const step = this.steps.shift()
    if (step) {
      const { x, y, to } = step
      if (to !== null) {
        this.rowAward = undefined
        this.board[to][x] = this.board[y][x]
      } else if (this.rowAward?.row !== y) {
        this.rowAward = { row: y, points: plan.shares.shift()! }
        this.lastClearedRow = y
      }
      this.board[y][x] = null
      return
    }
    // Leave the last tile's beat intact before the next piece enters.
    this.rowAward = undefined
    this.pending = undefined
    this.streak = plan.streak
    this.multiplier = plan.multiplier
    this.lines += plan.count
    this.gain = plan.total
    this.score += plan.total
    if (plan.perfect && this.config.gravity === 'Alternate') this.dir *= -1
    this.spawn(this.take())
  }
  // Calculate once before the sweep. Commit the result only after its last beat.
  private planScore(count: number, perfect: boolean) {
    const streak = this.streak.map((s, i) => (count >= i + 2 ? s + 1 : 0))
    const bonus = streak.reduce((sum, s, i) => sum + (s + 1) ** (i + 1), 0)
    let multiplier =
      count === 1
        ? Math.max(this.level, Math.floor((2 * this.multiplier) / 3))
        : this.multiplier + bonus * (perfect ? 2 : 1)
    if (Math.floor((this.lines + count) / 4) + 1 > this.level) multiplier++
    const total =
      (1500 * Math.floor(count / 4) + [0, 50, 200, 500][count % 4]) * multiplier
    const shares: number[] = Array(count).fill(Math.floor(total / count))
    shares[count - 1] += total % count
    return { count, perfect, streak, multiplier, total, shares }
  }
}
