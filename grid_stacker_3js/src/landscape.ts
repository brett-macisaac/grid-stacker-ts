// Paint once per resize. A repeatable noise field keeps the peaks and tree line stable.
export function paint(canvas: HTMLCanvasElement, theme: string) {
  const d = Math.min(
    devicePixelRatio,
    2,
    Math.sqrt(4800000 / (innerWidth * innerHeight)),
  )
  const w = (canvas.width = Math.round(innerWidth * d)),
    h = (canvas.height = Math.round(innerHeight * d))
  const c = canvas.getContext('2d')!
  let seed = 731
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const sin = Math.sin
  const horizon = 0.785 * h
  function gradient(y: number, end: number, colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, end)
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col))
    return g
  }
  function bloom(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  c.fillStyle = gradient(0, horizon, [
    '#040c1e',
    '#0a1938',
    '#143263',
    '#245483',
    '#549bb0',
  ])
  c.fillRect(0, 0, w, h)
  if (theme === 'Midnight') {
    c.fillStyle = '#081426'
    c.fillRect(0, 0, w, h)
    return
  }
  c.globalCompositeOperation = 'lighter'
  // Overlapping translucent aurora curtains
  for (let band = 0; band < 3; band++) {
    let density = 0.6
    for (let x = 0; x < w; x++) {
      const t = x / w
      const y =
        h *
        (0.26 +
          band * 0.074 +
          0.102 * sin(t * 5.8 - 0.45) +
          0.034 * sin(t * 11 + band * 0.9) +
          0.009 * sin(t * 29 + band * 2))
      density = density * 0.94 + rand() * 0.06
      const a =
        Math.max(
          0,
          (density + 0.12 * sin(t * 90) + 0.09 * sin(t * 185)) *
            (0.54 + 0.38 * sin(10 * t + band * 0.8)),
        ) * 0.66
      const g = c.createLinearGradient(
        x,
        y - h * 0.31,
        x - h * 0.04,
        y + h * 0.07,
      )
      const rgb = band === 2 ? '83,74,202' : '14,189,158'
      for (const [pos, f] of [
        [0, 0],
        [0.55, 0.3],
        [0.79, 0.9],
        [0.83, 1],
        [0.94, 0.2],
        [1, 0],
      ])
        g.addColorStop(pos, 'rgba(' + rgb + ',' + a * f + ')')
      c.fillStyle = g
      c.fillRect(x, 0, 1, horizon)
    }
  }
  for (let i = 0; i < (w * h) / (d * d * 1100); i++) {
    const x = rand() * w,
      y = rand() * h * 0.62,
      r = d * (0.22 + rand() ** 5 * 1.16)
    c.globalAlpha = (0.24 + rand() * 0.72) * (1 - y / h)
    c.fillStyle = '#ccfaff'
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fill()
    if (r > d * 1.1) {
      bloom(x, y, r * 6, '#56aafa99')
      c.fillRect(x - r * 3, y - 0.3 * d, r * 6, 0.6 * d)
      c.fillRect(x - 0.3 * d, y - r * 3, 0.6 * d, r * 6)
    }
  }
  c.globalAlpha = 1
  for (const [u, v, length] of [
    [0.26, 0.174, 0.072],
    [0.84, 0.37, 0.048],
    [0.742, 0.105, 0.032],
  ]) {
    const x = u * w,
      y = v * h,
      l = w * length
    const g = c.createLinearGradient(x, y, x + l, y - l * 0.38)
    g.addColorStop(0, '#bdefffbb')
    g.addColorStop(1, 'transparent')
    c.strokeStyle = g
    c.lineWidth = d
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + l, y - l * 0.38)
    c.stroke()
  }
  const mx = w * 0.112,
    my = h * 0.286,
    mr = Math.min(w * 0.039, h * 0.041)
  bloom(mx, my, mr * 4.8, '#64daff70')
  bloom(mx, my, mr * 1.8, '#9cecff88')
  c.fillStyle = '#fffce9'
  c.beginPath()
  c.arc(mx, my, mr, 0, 7)
  c.fill()
  c.globalCompositeOperation = 'source-over'
  function pine(x: number, y: number, s: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x, y - s)
    for (const sign of [1, -1]) {
      for (let j = 1; j <= 22; j++) {
        const f = (sign === 1 ? j : 23 - j) / 22
        const dx = sign * s * (0.013 + 0.15 * f) * (0.55 + rand() * 0.55)
        c.lineTo(x + dx, y - s + f * s)
        c.lineTo(x + dx * 0.34, y - s + f * s - 0.049 * s)
      }
      c.lineTo(x, sign === 1 ? y : y - s)
    }
    c.fill()
  }
  function ridge(
    points: number[],
    top: string,
    bottom: string,
    rough: number,
    trees = 0,
  ) {
    const path: number[] = []
    function segment(a: number, b: number, ya: number, yb: number) {
      if (b - a <= 1) {
        path[a] = ya
        return
      }
      const m = (a + b) >> 1,
        ym = (ya + yb) * 0.5 + (rand() - 0.5) * rough * (b - a) ** 0.79
      segment(a, m, ya, ym)
      segment(m, b, ym, yb)
    }
    const step = w / (points.length - 1)
    for (let i = 1; i < points.length; i++)
      segment(
        Math.round(step * (i - 1)),
        Math.round(step * i),
        h * points[i - 1],
        h * points[i],
      )
    c.fillStyle = gradient(Math.min(...points) * h, horizon, [top, bottom])
    c.beginPath()
    c.moveTo(0, horizon)
    path.forEach((y, x) => c.lineTo(x, y))
    c.lineTo(w, horizon)
    c.fill()
    if (trees)
      for (let x = 0; x < w; x += 1 + rand() * trees * h * 0.09)
        pine(
          x,
          path[Math.floor(x)] + d * 2,
          trees * h * (0.25 + rand() * 0.8),
          top,
        )
  }
  ridge(
    [
      0.51, 0.445, 0.53, 0.375, 0.51, 0.44, 0.57, 0.5, 0.38, 0.46, 0.34, 0.475,
      0.405,
    ],
    '#326395',
    '#67aabc',
    0.55,
  )
  ridge(
    [
      0.43, 0.54, 0.473, 0.565, 0.46, 0.55, 0.55, 0.51, 0.55, 0.42, 0.52, 0.41,
      0.47,
    ],
    '#193b69',
    '#5694ad',
    0.6,
  )
  ridge(
    [
      0.54, 0.58, 0.49, 0.61, 0.63, 0.57, 0.63, 0.54, 0.59, 0.49, 0.555, 0.535,
      0.46,
    ],
    '#11294f',
    '#35788b',
    0.39,
    0.013,
  )
  ridge(
    [
      0.555, 0.633, 0.653, 0.713, 0.67, 0.727, 0.67, 0.686, 0.645, 0.62, 0.598,
      0.54,
    ],
    '#0b2141',
    '#204964',
    0.26,
    0.034,
  )
  ridge(
    [
      0.665, 0.704, 0.746, 0.769, 0.78, 0.78, 0.775, 0.775, 0.742, 0.707, 0.683,
      0.636,
    ],
    '#071930',
    '#0f2b41',
    0.17,
    0.065,
  )
  // Broken reflections on the lake
  for (let y = Math.floor(horizon); y < h; y++) {
    const depth = (y - horizon) / h
    const dx = (rand() - 0.5) * depth * 90 * d
    c.drawImage(
      canvas,
      0,
      Math.floor(horizon - (y - horizon) * 1.4 - 2),
      w,
      1,
      dx,
      y,
      w,
      1,
    )
  }
  c.fillStyle = gradient(horizon, h, ['#448eac88', '#10274bbb', '#050c1afc'])
  c.fillRect(0, horizon, w, h - horizon)
  for (let i = 0; i < 1600; i++) {
    const x = rand() * w,
      y = horizon + rand() * (h - horizon)
    c.fillStyle =
      Math.abs(x - mx) < rand() * 0.08 * w ? '#9ffafa45' : '#76d8ff18'
    c.fillRect(x, y, rand() * w * 0.042, d * rand() * 1.3)
  }
  for (const side of [1, -1]) {
    c.save()
    if (side < 0) {
      c.translate(w, 0)
      c.scale(-1, 1)
    }
    c.fillStyle = '#050f21'
    c.beginPath()
    c.moveTo(0, h * 0.78)
    c.lineTo(w * 0.36, h)
    c.lineTo(0, h)
    c.fill()
    for (let i = 0; i < 160; i++) {
      const u = rand() ** 1.6
      pine(
        w * 0.35 * u,
        h * (0.85 + 0.18 * u),
        h * (1 - u) * (0.04 + 0.29 * rand() ** 3),
        '#050f21',
      )
    }
    c.restore()
  }
  const pixels = c.getImageData(0, 0, w, h)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (rand() - 0.5) * 6
    for (let k = 0; k < 3; k++) pixels.data[i + k] += noise
  }
  c.putImageData(pixels, 0, 0)
}
