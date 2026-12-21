import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { cells, colors, types, size, type Game, type Kind } from './game'

// Use the same enamel finish for Three.js meshes and small UI previews.
function enamel(kind: Kind) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  function rect(inset: number, r: number, ...shades: string[]) {
    const g = c.createLinearGradient(26, inset, 61, 128 - inset)
    shades.forEach((s, i) => g.addColorStop(i / (shades.length - 1), s))
    c.fillStyle = g
    c.beginPath()
    c.roundRect(inset, inset, 128 - 2 * inset, 128 - 2 * inset, r)
    c.fill()
  }
  const col = colors[kind]
  rect(0, 16, col, col)
  rect(0, 16, '#ffffffc9', '#ffffff55', '#09092c33', '#080f385e')
  rect(3, 14, col, col)
  rect(3, 14, '#ffffff88', '#ffffff05', '#10094a55', '#11043a70')
  rect(12, 10, col, col)
  rect(12, 10, '#ffffff66', '#ffffff1a', '#11004d1a', '#ffffff26')
  rect(15, 9, col, col)
  rect(15, 9, '#ffffff44', '#ffffff09', '#0a005511')
  c.strokeStyle = '#ffffff4a'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(10, 10)
  c.lineTo(17, 17)
  c.moveTo(118, 10)
  c.lineTo(111, 17)
  c.stroke()
  return canvas
}
const tiles = Object.fromEntries(types.map((k) => [k, enamel(k)])) as Record<
  Kind,
  HTMLCanvasElement
>
export const pictures = Object.fromEntries(
  types.map((k) => [k, tiles[k].toDataURL()]),
)
type Cube = { x: number; y: number; k: Kind }
export function renderer(canvas: HTMLCanvasElement, fx: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  const web = gl
    ? new THREE.WebGLRenderer({
        canvas,
        context: gl,
        alpha: true,
        antialias: true,
      })
    : null
  const flat = web ? null : canvas.getContext('2d')
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(0, 10, 0, -18, 0.1, 40)
  camera.position.z = 10
  const geometry = new RoundedBoxGeometry(0.965, 0.965, 0.42, 3, 0.112)
  const pos = geometry.attributes.position,
    uv = geometry.attributes.uv
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, pos.getX(i) / 0.965 + 0.5, pos.getY(i) / 0.965 + 0.5)
  scene.add(new THREE.AmbientLight(0xffffff, 1.9))
  const light = new THREE.DirectionalLight(0xffffff, 1.7)
  light.position.set(-3, 5, 6)
  scene.add(light)
  const meshes = types.map((k) => {
    const map = new THREE.CanvasTexture(tiles[k])
    map.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.MeshPhongMaterial({
      map,
      specular: 0x555555,
      shininess: 28,
      alphaTest: 0.25,
    })
    const mesh = new THREE.InstancedMesh(geometry, mat, 224)
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
  // Capture each lit Three.js tile once. The active piece and its glow share
  // one transform and one display surface, independent of GPU instance updates.
  const movingTiles = { ...tiles }
  if (web) {
    const closeup = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 40)
    closeup.position.z = 10
    web.setSize(128, 128, false)
    meshes.forEach((m) => (m.count = 0))
    meshes.forEach((mesh, i) => {
      mesh.count = 1
      mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0.5, -0.5, 0))
      mesh.instanceMatrix.needsUpdate = true
      web.render(scene, closeup)
      const tile = document.createElement('canvas')
      tile.width = tile.height = 128
      const ctx = tile.getContext('2d')!
      ctx.drawImage(canvas, 0, 0)
      if (ctx.getImageData(64, 64, 1, 1).data[3] === 255)
        movingTiles[types[i]] = tile
      mesh.count = 0
    })
  }
  const c = fx.getContext('2d')!
  const obj = new THREE.Object3D()
  let frame = 0,
    prevLocks = 0,
    impact = -1000
  let last: Game
  let previous: { piece: Game['piece']; x: number; y: number } | undefined
  let trail: { k: Kind; x: number; y: number; end: number }[] = []
  let movement = -1000,
    angle = 0,
    dx = 0,
    dy = 0
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
  function draw(g: Game, showPieces: boolean) {
    cancelAnimationFrame(frame)
    const time = performance.now()
    if (last !== g) {
      impact = -1000
      prevLocks = g.locks
      last = g
      previous = undefined
      movement = -1000
    }
    if (previous && prevLocks !== g.locks) {
      const old = previous
      // The last visible position and the locked cells define the light trails.
      const bottom = old.y
      trail = cells(old.piece).map(([x, y]) => ({
        x: old.x + x,
        y: bottom + y,
        k: old.piece.kind,
        end: g.lastLockY + y,
      }))
    }
    const [pw, ph] = size(g.piece)
    if (
      previous &&
      g.locks === prevLocks &&
      previous.piece.kind === g.piece.kind &&
      (previous.piece !== g.piece || previous.x !== g.x || previous.y !== g.y)
    ) {
      const [ow, oh] = size(previous.piece)
      dx = previous.x - g.x + (ow - pw) / 2
      dy = previous.y - g.y + (oh - ph) / 2
      movement = Math.abs(dy) > 2 || Math.abs(dx) > 1 ? -1000 : time
      const turns = (g.piece.rotation - previous.piece.rotation + 4) % 4
      angle = ((turns === 3 ? -1 : turns) * Math.PI) / 2
    } else if (prevLocks !== g.locks || previous?.piece.kind !== g.piece.kind)
      movement = -1000
    previous =
      !showPieces || g.clearing ? undefined : { piece: g.piece, x: g.x, y: g.y }
    if (prevLocks !== g.locks) {
      prevLocks = g.locks
      impact = g.clearing ? -1000 : time
    }
    const { cols, rows: height } = g.config
    const w = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio)),
      h = Math.round(canvas.clientHeight * Math.min(2, devicePixelRatio))
    if (!w || !h) return
    if (
      w !== fx.width ||
      h !== fx.height ||
      canvas.width !== w ||
      canvas.height !== h
    ) {
      fx.width = w
      fx.height = h
      if (web) web.setSize(w, h, false)
      else {
        canvas.width = w
        canvas.height = h
      }
    }
    const s = w / cols
    camera.right = cols
    camera.bottom = -height
    camera.updateProjectionMatrix()
    const cubes: Cube[] = []
    if (showPieces)
      g.board.forEach((row, y) =>
        row.forEach((k, x) => {
          if (k) cubes.push({ k, x, y })
        }),
      )
    const active = cells(g.piece),
      k = g.piece.kind
    const outline = showPieces ? g.nextOutline : []
    let redrawStack = true
    function render() {
      const now = performance.now()
      const moving = motion
        ? Math.max(0, 1 - (now - movement) / (angle ? 95 : 60)) ** 2
        : 0
      const kick = motion ? Math.max(0, 1 - (now - impact) / 185) : 0
      c.setTransform(s, 0, 0, h / height, 0, 0)
      c.clearRect(0, 0, cols, height)
      if (redrawStack) {
        flat?.setTransform(s, 0, 0, h / height, 0, 0)
        flat?.clearRect(0, 0, cols, height)
        meshes.forEach((m) => (m.count = 0))
        for (const cube of cubes) {
          const { x, y, k } = cube
          const bounce = Math.sin(kick * Math.PI) * 0.087 * g.dir
          obj.position.set(x + 0.5, -y - 0.5 - bounce, 0)
          obj.rotation.set(bounce * 1.55, 0, 0)
          obj.updateMatrix()
          const m = meshes[types.indexOf(k)]
          m.setMatrixAt(m.count++, obj.matrix)
          flat?.drawImage(tiles[k], x + 0.02, y + 0.02 + bounce, 0.96, 0.96)
        }
        meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true))
        web?.render(scene, camera)
        redrawStack = kick > 0
      }
      // The outline marks the first legal entry for the queued piece.
      const nextColor = colors[g.queue[0].kind]
      for (const [x, y] of outline) {
        c.beginPath()
        c.roundRect(x + 0.065, y + 0.065, 0.87, 0.87, 0.12)
        c.fillStyle = nextColor + '20'
        c.fill()
        c.lineWidth = 0.065
        c.strokeStyle = nextColor + 'db'
        c.stroke()
      }
      if (showPieces && !g.over && !g.clearing) {
        c.save()
        c.translate(g.x + pw / 2 + dx * moving, g.y + ph / 2 + dy * moving)
        c.rotate(-angle * moving)
        c.translate(-pw / 2, -ph / 2)
        c.globalCompositeOperation = 'lighter'
        for (const [i, j] of active) {
          const x = i + 0.5,
            y = j + 0.5
          const grad = c.createRadialGradient(x, y, 0, x, y, 1.6)
          grad.addColorStop(0, colors[k] + '1c')
          grad.addColorStop(1, 'transparent')
          c.fillStyle = grad
          c.fillRect(x - 1.6, y - 1.6, 3.2, 3.2)
        }
        c.globalCompositeOperation = 'source-over'
        for (const [i, j] of active) c.drawImage(movingTiles[k], i, j, 1, 1)
        c.restore()
      }
      if (kick > 0)
        for (const { x, y, k, end } of trail) {
          if (Math.abs(end - y) < 2) continue
          const grad = c.createLinearGradient(x, y, x, end)
          grad.addColorStop(0, 'transparent')
          grad.addColorStop(1, colors[k] + '77')
          c.globalAlpha = kick
          c.fillStyle = grad
          c.fillRect(x + 0.1, y + 0.5, 0.8, end - y)
          c.globalAlpha = 1
        }
      if (kick > 0 || moving > 0) frame = requestAnimationFrame(render)
    }
    render()
  }
  return {
    draw,
    dispose() {
      cancelAnimationFrame(frame)
      geometry.dispose()
      meshes.forEach((m) => {
        m.material.map?.dispose()
        m.material.dispose()
        m.dispose()
      })
      web?.dispose()
    },
  }
}
