import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useReducer,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  loadRecords,
  updateRecord,
  assignLegacy,
  type RecordsBySetup,
} from './records'
import { PlayerPicker, Scores } from './Players'
import { createRoot } from 'react-dom/client'
import {
  Trophy,
  Volume2,
  VolumeX,
  Settings,
  Play,
  Pause,
  SlidersHorizontal,
  Keyboard,
  X,
  RotateCcw,
  Hand,
  Layers,
  ChevronRight,
  Minus,
  Plus,
  Grid2X2,
  ChevronsDown,
  ChevronsUp,
} from 'lucide-react'
import {
  Game,
  colors,
  gridLabel,
  defaults,
  types,
  cells,
  size,
  keys,
  type Piece,
  type Action,
  type Config,
} from './game'
import { renderer, pictures } from './render'
import { paint } from './landscape'
import { banks, unlock, play, prepare } from './audio'
import '@fontsource-variable/space-grotesk'
import '@fontsource/space-mono/latin-700.css'
import { TouchPad, PadButton } from './TouchPad'
import './style.css'
import './touch.css'

function read<T>(key: string, init: T): T {
  try {
    return JSON.parse(localStorage.getItem('gs3-' + key) ?? 'null') ?? init
  } catch {
    return init
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem('gs3-' + key, JSON.stringify(value))
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
}
function Mini({ p }: { p: Piece }) {
  const [w, h] = size(p)
  const element = useRef<HTMLSpanElement>(null)
  const previous = useRef({ piece: p, rotation: p.rotation })
  const animation = useRef<Animation | null>(null)
  useLayoutEffect(() => {
    const node = element.current!
    const old = previous.current
    previous.current = { piece: p, rotation: p.rotation }
    const turns = (p.rotation - old.rotation + 4) % 4
    // A queue advance or swap replaces the piece even when the colour matches.
    if (
      old.piece !== p ||
      !turns ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      animation.current?.cancel()
      return
    }
    // The new cell positions already represent the final orientation. Start
    // from the last visible angle so quick consecutive turns stay continuous.
    const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform)
    const residual = (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI
    const from = residual - (turns === 3 ? -1 : turns) * 90
    animation.current?.cancel()
    animation.current = node.animate(
      [{ transform: 'rotate(' + from + 'deg)' }, { transform: 'rotate(0deg)' }],
      {
        duration: turns === 2 ? 165 : 115,
        easing: 'cubic-bezier(.18,.68,.32,1)',
      },
    )
  }, [p, p.rotation])
  return (
    <span
      ref={element}
      className="mini"
      style={{ width: w + 'em', height: h + 'em' }}
    >
      {cells(p).map(([x, y], i) => (
        <img
          alt=""
          draggable={false}
          key={i}
          src={pictures[p.kind]}
          style={{ left: x + 'em', top: y + 'em' }}
        />
      ))}
    </span>
  )
}
function Sky({ theme }: { theme: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const draw = () => paint(ref.current!, theme)
    draw()
    let timer = 0
    const resize = () => {
      clearTimeout(timer)
      timer = window.setTimeout(draw, 120)
    }
    window.addEventListener('resize', resize)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', resize)
    }
  }, [theme])
  return <canvas className={'sky ' + theme} ref={ref} />
}
type MultiplierAward = {
  game: Game
  lock: number
  row: number
  increased: boolean
  value: number
}
const multiplierAwardDuration = 600
function Board({
  game,
  ready,
  children,
  act,
  multiplierAward,
}: {
  game: Game
  ready: boolean
  children: ReactNode
  act: (a: Action) => void
  multiplierAward?: MultiplierAward
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    fx = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof renderer> | null>(null)
  useLayoutEffect(() => {
    const r = (view.current = renderer(canvas.current!, fx.current!))
    return () => r.dispose()
  }, [])
  useLayoutEffect(() => {
    const obs = new ResizeObserver(() => view.current!.draw(game, !ready))
    obs.observe(canvas.current!)
    return () => obs.disconnect()
  }, [game, ready])
  useLayoutEffect(() => view.current!.draw(game, !ready))
  const touch = useRef([0, 0])
  const multiplierText = multiplierAward
    ? `${multiplierAward.increased ? '↑' : '↓'} ×${multiplierAward.value}`
    : ''
  return (
    <div className={game.config.circular ? 'frame circle' : 'frame'}>
      <div
        className={game.soft ? 'board fast' : 'board'}
        aria-label="Game board"
        style={{ clipPath: game.outlinePath }}
        onPointerDown={(e) => {
          touch.current = [e.clientX, e.clientY]
        }}
        onPointerUp={(e) => {
          if (!(e.target instanceof HTMLCanvasElement)) return
          const x = e.clientX - touch.current[0],
            y = (e.clientY - touch.current[1]) * game.dir
          if (Math.abs(x) > 24 && Math.abs(x) > Math.abs(y))
            act(x > 0 ? 'right' : 'left')
          else act(y > 30 ? 'drop' : y < -30 ? 'cw' : 'soft')
        }}
      >
        <canvas ref={canvas} />
        <canvas ref={fx} />
        {game.rowAward && (
          <span
            key={game.locks + '-' + game.rowAward.row}
            className="row-award"
            style={{
              top: ((game.rowAward.row + 0.5) / game.config.rows) * 100 + '%',
            }}
          >
            +{game.rowAward.points}
          </span>
        )}
        {multiplierAward && (
          <span
            key={multiplierAward.lock}
            className={`multiplier-award ${multiplierAward.increased ? 'increase' : 'decrease'}`}
            style={
              {
                '--award-row':
                  ((multiplierAward.row + 0.5) / game.config.rows) * 100 + '%',
                // Fit the monospace text and padding within the playable row.
                '--award-fit':
                  game.board[multiplierAward.row].filter(
                    (cell) => cell !== undefined,
                  ).length /
                  (multiplierText.length * 0.6 + 1),
                animationDuration: multiplierAwardDuration + 'ms',
              } as CSSProperties
            }
            aria-hidden="true"
          >
            {multiplierText}
          </span>
        )}
        {children}
      </div>
    </div>
  )
}
function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector<HTMLInputElement>('#username')?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
function Setup({
  config,
  apply,
}: {
  config: Config
  apply: (c: Config) => void
}) {
  const [circle, setCircle] = useState(!!config.circular)
  const [diameter, resize] = useState(config.circular ? config.cols : 10)
  const [draft, set] = useState<Config>(
    config.circular
      ? { ...defaults, pool: config.pool, gravity: config.gravity }
      : config,
  )
  const { pool, gravity } = draft
  return (
    <>
      <label>Grid shape</label>
      <div className="segment">
        <button aria-pressed={!circle} onClick={() => setCircle(false)}>
          Rectangular
        </button>
        <button aria-pressed={circle} onClick={() => setCircle(true)}>
          Circular
        </button>
      </div>
      <div className="sizes">
        {(circle ? (['diameter'] as const) : (['cols', 'rows'] as const)).map(
          (key) => {
            const value = key === 'diameter' ? diameter : draft[key]
            const change = (by: number) =>
              key === 'diameter'
                ? resize(value + by)
                : set({ ...draft, [key]: value + by })
            return (
              <div key={key}>
                <label>
                  {circle ? 'Diameter' : key === 'cols' ? 'Columns' : 'Rows'}
                </label>
                <div className="step">
                  <button
                    aria-label={'Decrease ' + key}
                    disabled={value === (circle ? 7 : 4)}
                    onClick={() => change(-1)}
                  >
                    <Minus />
                  </button>
                  {value}
                  <button
                    aria-label={'Increase ' + key}
                    disabled={
                      value === (circle ? 12 : key === 'cols' ? 10 : 22)
                    }
                    onClick={() => change(1)}
                  >
                    <Plus />
                  </button>
                </div>
              </div>
            )
          },
        )}
      </div>
      <label>Spawn pieces · {pool.length} of 7</label>
      <div className="choose">
        {types.map((kind) => (
          <button
            key={kind}
            aria-label={kind + ' piece'}
            aria-pressed={pool.includes(kind)}
            disabled={pool.includes(kind) && pool.length === 1}
            onClick={() =>
              set({
                ...draft,
                pool: types.filter((k) =>
                  k === kind ? !pool.includes(k) : pool.includes(k),
                ),
              })
            }
          >
            <Mini p={{ kind, rotation: 0 }} />
          </button>
        ))}
      </div>
      <label>Gravity</label>
      <div className="segment">
        {(['Fall', 'Rise', 'Alternate'] as const).map((v) => (
          <button
            key={v}
            aria-pressed={gravity === v}
            onClick={() => set({ ...draft, gravity: v })}
          >
            {v}
          </button>
        ))}
      </div>
      <p>
        {gravity === 'Alternate'
          ? 'Gravity reverses each time you clear the entire board.'
          : gravity === 'Fall'
            ? 'Pieces fall from the top of the board.'
            : 'Pieces rise from the bottom of the board.'}
      </p>
      <button
        className="primary"
        onClick={() =>
          apply(
            circle
              ? { ...draft, circular: true, cols: diameter, rows: diameter }
              : draft,
          )
        }
      >
        Apply changes
      </button>
      <button
        className="plain"
        onClick={() => {
          set(defaults)
          setCircle(false)
          resize(10)
        }}
      >
        Restore defaults
      </button>
    </>
  )
}
type Status = 'ready' | 'playing' | 'paused' | 'over'
type Page =
  | 'Choose player'
  | 'Change username'
  | 'Customize'
  | 'Settings'
  | 'Controls'
  | 'High scores'
  | 'Restart game'
  | 'Change setup'
const help = [
  ['Move', '←  →'],
  ['Shift to edge', 'Shift + ← / →'],
  ['Toggle soft drop', '↓'],
  ['Hard drop', '↑'],
  ['Rotate left / right', 'A  D'],
  ['Rotate 180°', 'S'],
  ['Hold / retrieve', 'Space'],
  ['Swap hold and next', 'W'],
  ['Pause / resume', 'P  Esc'],
]
const digits = (n: number, len = 2) => String(n).padStart(len, '0')
function App() {
  const [game, setGame] = useState(
    () => new Game(read('config', defaults), true),
  )
  const [status, setStatus] = useState<Status>('ready')
  const [multiplierAward, setMultiplierAward] = useState<MultiplierAward>()
  useEffect(() => {
    if (!multiplierAward) return
    const timeout = window.setTimeout(
      () =>
        setMultiplierAward((award) =>
          award === multiplierAward ? undefined : award,
        ),
      multiplierAwardDuration,
    )
    return () => window.clearTimeout(timeout)
  }, [multiplierAward])
  const [page, setPage] = useState<Page | null>(null)
  const [prefs, setPrefs] = useState(() =>
    read('prefs', {
      theme: 'Aurora',
      bank: 'Typewriter',
      volume: 65,
      mute: false,
    }),
  )
  const [records, setRecords] = useState(() => loadRecords(read('records', {})))
  const [recent, setRecent] = useState(() => read<string[]>('players', []))
  const [username, setUsername] = useState(() => read('username', ''))
  // Keep the current game's scores together if the player changes in Settings.
  const [player, setPlayer] = useState('')
  function selectPlayer(name: string) {
    remember(name)
    setUsername(name)
    save('username', name)
  }
  function remember(name: string) {
    const names = [name, ...recent.filter((n) => n !== name)].slice(0, 8)
    setRecent(names)
    save('players', names)
  }
  function storeRecords(next: RecordsBySetup) {
    setRecords(next)
    save('records', next)
  }
  const [, refresh] = useReducer((n) => n + 1, 0)
  const { config } = game
  const id = JSON.stringify(config)
  const record = records[id]
  const ready = status === 'ready',
    running = status === 'playing',
    paused = status === 'paused',
    over = status === 'over'
  const digit = useRef(-1),
    deadline = useRef(0),
    timer = useRef(0)
  const muted = prefs.mute || !prefs.volume
  const sound = (a: Parameters<typeof play>[2]) => {
    if (!muted) void play(prefs.bank, prefs.volume, a)
  }
  const update = (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    save('prefs', next)
  }
  function open(p: Page) {
    if (running) setStatus('paused')
    setPage(p)
  }
  function begin(name = username) {
    if (!name) {
      setPage('Choose player')
      return
    }
    if (!paused || page === 'Restart game') {
      setPlayer(name)
      setGame(new Game(config))
    }
    unlock()
    if (!muted) prepare(prefs.bank)
    sound('hold')
    setPage(null)
    setStatus('playing')
  }
  function action(a: Action, target = -1) {
    if (!running || page) return
    const wasClearing = game.clearing
    const before = game.locks
    const previousMultiplier = game.multiplier
    if (!game.act(a, target)) return
    const locked = before !== game.locks
    if (locked && game.clearing) {
      setMultiplierAward(undefined)
    } else if (
      wasClearing &&
      !game.clearing &&
      game.lastClearedRow !== undefined &&
      game.multiplier !== previousMultiplier
    ) {
      setMultiplierAward({
        game,
        lock: game.locks,
        row: game.lastClearedRow,
        increased: game.multiplier > previousMultiplier,
        value: game.multiplier,
      })
    }
    if (locked || a === 'soft' || a === 'hold' || a === 'tick')
      schedule(wasClearing && game.clearing)
    if (game.clearing) sound('clear')
    else if (!wasClearing) sound(locked ? 'lock' : a)
    if (game.over || game.gain) {
      storeRecords({
        ...records,
        [id]: updateRecord(record, config, player, {
          score: game.score,
          lines: game.lines,
          games: Number(game.over),
        }),
      })
    }
    if (game.over) setStatus('over')
    refresh()
  }
  const tick = useRef(() => {})
  tick.current = () => action('tick')
  function schedule(continueSweep = false) {
    clearTimeout(timer.current)
    const now = performance.now()
    // Keep a steady beat without batching multiple tile changes into a frame.
    deadline.current = continueSweep
      ? Math.max(now + game.period / 2, deadline.current + game.period)
      : now + game.period
    timer.current = window.setTimeout(
      () => tick.current(),
      deadline.current - now,
    )
  }
  useEffect(() => {
    if (!running) return
    schedule()
    return () => clearTimeout(timer.current)
  }, [running, game])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (page || e.metaKey || e.ctrlKey || e.altKey) return
      if (
        e.code === 'Enter' &&
        !(e.target instanceof HTMLButtonElement) &&
        !running
      ) {
        begin()
        return
      }
      if (
        e.code === 'Space' &&
        e.target instanceof HTMLButtonElement &&
        !running
      )
        return
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) {
          if (running) setStatus('paused')
          else if (paused) begin()
        }
        return
      }
      if (/^(Digit|Numpad)[0-4]$/.test(e.code)) {
        digit.current = Number(e.code.at(-1))
        return
      }
      const a =
        e.shiftKey && e.code === 'ArrowLeft'
          ? 'leftMax'
          : e.shiftKey && e.code === 'ArrowRight'
            ? 'rightMax'
            : keys[e.code]
      if (!a) return
      e.preventDefault()
      if (!e.repeat || a === 'left' || a === 'right') action(a, digit.current)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code.endsWith(String(digit.current))) digit.current = -1
    }
    const blur = () => {
      digit.current = -1
      if (running) setStatus('paused')
    }
    const hide = () => {
      if (document.hidden) blur()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  })
  function preview(p: Piece | undefined, index: number) {
    return (
      <button
        className="preview"
        style={
          index === 1 && p
            ? { boxShadow: 'inset 0 0 0 1px ' + colors[p.kind] }
            : undefined
        }
        key={index}
        aria-label={
          p
            ? 'Rotate ' +
              (index ? 'next ' + index : 'held') +
              ' piece ' +
              p.kind
            : 'Hold piece'
        }
        title={p ? 'Rotate left or right' : 'Hold piece'}
        disabled={!running}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.preventDefault()
          const rect = e.currentTarget.getBoundingClientRect()
          if (p)
            action(e.clientX < rect.left + rect.width / 2 ? 'ccw' : 'cw', index)
          else action('hold')
        }}
        onClick={(e) => {
          if (!e.detail) action(p ? 'cw' : 'hold', index)
        }}
      >
        {p ? (
          <Mini p={p} />
        ) : (
          <span className="empty">
            <Hand />
          </span>
        )}
      </button>
    )
  }
  const main = (
    <button
      className="primary"
      onClick={() => (running ? setStatus('paused') : begin())}
    >
      {running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      {running
        ? 'Pause'
        : paused
          ? 'Resume'
          : over
            ? 'Play again'
            : 'Start game'}
    </button>
  )
  const settings = (
    <button
      className="secondary"
      onClick={() => open(ready || over ? 'Customize' : 'Change setup')}
    >
      <SlidersHorizontal />
      Customize
    </button>
  )
  const restart = (
    <button className="secondary" onClick={() => open('Restart game')}>
      <RotateCcw />
      Restart
    </button>
  )
  return (
    <div
      className={running ? 'app playing' : 'app'}
      onPointerDownCapture={unlock}
      onClickCapture={(e) => {
        if (e.detail) (e.target as Element).closest('button')?.blur()
      }}
    >
      <Sky theme={prefs.theme} />
      <header>
        <h1>
          <img src="./mark.svg" alt="" />
          Grid Stacker
        </h1>
        <nav>
          {(
            [
              ['High scores', Trophy, () => open('High scores')],
              [
                muted ? 'Unmute' : 'Mute',
                muted ? VolumeX : Volume2,
                () => {
                  if (muted) void play(prefs.bank, prefs.volume || 65)
                  update({ mute: !muted, volume: prefs.volume || 65 })
                },
              ],
              ['Settings', Settings, () => open('Settings')],
            ] as const
          ).map(([title, Icon, fn]) => (
            <button
              key={title}
              title={title}
              aria-label={title}
              className="icon"
              onClick={fn}
            >
              <Icon />
            </button>
          ))}
          <button
            className="icon mobile"
            aria-label="Help"
            onClick={() => open('Controls')}
          >
            <Keyboard />
          </button>
        </nav>
      </header>
      <main
        style={
          { '--cols': config.cols, '--rows': config.rows } as CSSProperties
        }
      >
        <aside className="left">
          <section className="panel stats" aria-label="Game stats">
            <div className="score-group">
              <div className="score" aria-live="polite">
                <h3>
                  {ready ? (
                    'Score'
                  ) : (
                    <bdi className="current-player" title={player}>
                      {player}
                    </bdi>
                  )}
                </h3>
                <strong className={game.score >= 1e6 ? 'large-score' : undefined}>
                  {digits(game.score, 6)}
                </strong>
              </div>
              {!ready && (
                <div className="multiplier">
                  <div aria-live="polite" aria-atomic="true">
                    <h3>Multiplier</h3>
                    <b>×{game.multiplier}</b>
                  </div>
                </div>
              )}
            </div>
            <button
              className="best"
              aria-label={`Best score for this setup: ${record?.score ?? 0}`}
              title={
                'Best score · ' +
                (record?.username ?? (record ? 'Unassigned' : 'No record'))
              }
              onClick={() => open('High scores')}
            >
              <Trophy />
              <bdi>
                {record?.username ?? (record ? 'Unassigned' : 'Best')}
              </bdi>{' '}
              <b>{digits(record?.score ?? 0, 6)}</b>
            </button>
            <div className="lines">
              <h3>Lines</h3>
              <b>{digits(game.lines)}</b>
            </div>
          </section>
          <div className="actions">
            {!over && !paused && main}
            {(ready || over || paused) && settings}
            {(running || paused) && restart}
            <button className="plain" onClick={() => open('Controls')}>
              <Keyboard />
              Controls
            </button>
          </div>
        </aside>
        <div className="stage">
          <Board
            game={game}
            ready={ready}
            act={action}
            multiplierAward={
              multiplierAward?.game === game ? multiplierAward : undefined
            }
          >
            {(paused || over) && (
              <div className="overlay">
                <h2 role="status">{over ? 'Game over' : 'Paused'}</h2>
                {over && (
                  <p>
                    {game.score} points · {game.lines} lines
                  </p>
                )}
                {main}
              </div>
            )}
          </Board>
        </div>
        <aside className="right">
          <section className="panel next">
            <h3>
              Next <Layers />
            </h3>
            <div>{game.queue.map((p, i) => preview(p, i + 1))}</div>
          </section>
          <section className="panel hold">
            <h3>
              Hold{' '}
              <button
                className="key"
                onClick={() => action('hold')}
                disabled={!running}
              >
                Space
              </button>
            </h3>
            {preview(game.held, 0)}
          </section>
        </aside>
        <footer>
          <span>
            <Grid2X2 />
            {gridLabel(config)}
          </span>
          <i />
          <span>
            {game.dir === 1 ? <ChevronsDown /> : <ChevronsUp />}
            {config.gravity}
            {game.soft ? ' · Fast' : ''}
          </span>
        </footer>
        {running && (
          <>
            <TouchPad act={action} />
            <button
              className="touch-pause"
              aria-label="Pause"
              onClick={() => setStatus('paused')}
            >
              <Pause fill="currentColor" />
            </button>
            <div className="rail-swap">
              <PadButton name="swap" act={action} />
            </div>
          </>
        )}
      </main>
      {page && (
        <Modal key={page} title={page} close={() => setPage(null)}>
          {page === 'Choose player' && (
            <PlayerPicker
              recent={recent}
              choose={(name) => {
                selectPlayer(name)
                begin(name)
              }}
            />
          )}
          {page === 'Change username' && (
            <PlayerPicker
              recent={recent}
              current={username}
              choose={(name) => {
                selectPlayer(name)
                setPage('Settings')
              }}
            />
          )}
          {page === 'Customize' && (
            <Setup
              config={config}
              apply={(c) => {
                save('config', c)
                setGame(new Game(c, true))
                setStatus('ready')
                setPage(null)
              }}
            />
          )}
          {page === 'Controls' && (
            <>
              {help.map(([label, key]) => (
                <div className="row help" key={key}>
                  {label}
                  <kbd>{key}</kbd>
                </div>
              ))}
              <p>
                The outline shows where the next piece fits on the current
                board. Spawns search left to right from the entry edge. Hold 1–4
                for a queued piece or 0 for the held piece while rotating. You
                can also tap the left or right half of its preview.
              </p>
              <p>
                Use single arrows to step and double arrows to shift to the
                edge. Tap the grid to toggle soft drop. Swipe sideways to move,
                with gravity to drop, or against it to rotate.
              </p>
              <p>
                Fill rows to clear them. Clear multiple rows together to grow
                your score multiplier. A single row resets your streaks and
                usually cuts the multiplier by about a third. Pieces fall
                faster every four lines.
              </p>
            </>
          )}
          {page === 'Settings' && (
            <>
              <button
                className="plain"
                onClick={() => setPage('Change username')}
              >
                Change username
                <ChevronRight />
              </button>
              <label>Sound set</label>
              <div className="banks">
                {banks.map((bank) => (
                  <button
                    key={bank}
                    aria-pressed={bank === prefs.bank}
                    onClick={() => {
                      unlock()
                      update({ bank, mute: false })
                      void play(bank, prefs.volume, 'cw')
                    }}
                  >
                    {bank}
                  </button>
                ))}
              </div>
              <label htmlFor="volume">
                Volume · {muted ? 0 : prefs.volume}%
              </label>
              <input
                id="volume"
                type="range"
                value={muted ? 0 : prefs.volume}
                onChange={(e) =>
                  update({ volume: +e.target.value, mute: false })
                }
                onPointerUp={() => sound('cw')}
              />
              <label>Scene</label>
              <div className="segment">
                {['Aurora', 'Dusk', 'Midnight'].map((theme) => (
                  <button
                    key={theme}
                    aria-pressed={theme === prefs.theme}
                    onClick={() => update({ theme })}
                  >
                    {theme}
                  </button>
                ))}
              </div>
              <button className="plain" onClick={() => setPage('Controls')}>
                <Keyboard />
                Controls
                <ChevronRight />
              </button>
            </>
          )}
          {page === 'High scores' && (
            <Scores
              records={records}
              current={id}
              recent={recent}
              assign={(key, name) => {
                remember(name)
                storeRecords({
                  ...records,
                  [key]: assignLegacy(records[key], name),
                })
              }}
            />
          )}
          {(page === 'Restart game' || page === 'Change setup') && (
            <>
              <p>
                This will end your current game. Your best score will be saved.
              </p>
              <button
                className="primary"
                onClick={() => {
                  if (page === 'Restart game') begin()
                  else {
                    setGame(new Game(config, true))
                    setStatus('ready')
                    setPage('Customize')
                  }
                }}
              >
                {page === 'Restart game' ? 'Restart' : 'Continue'}
              </button>
              <button className="plain" onClick={() => setPage(null)}>
                Cancel
              </button>
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
