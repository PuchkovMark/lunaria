// Координаты мизансцены 1280×720. Персонажи отрисованы по фазам на отдельных листах.
export function makeStudio(c, art) {
  const { sin, cos, PI, exp } = Math
  const clamp = (x) => Math.max(0, Math.min(1, x))
  const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
  const rnd = (n) => {
    const v = sin(n * 718.145 + 0.023) * 491.995
    return v - Math.floor(v)
  }
  function group(x, y, a, paint) {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    paint()
    c.restore()
  }
  function line(color, w, ...p) {
    c.beginPath()
    c.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
    c.lineWidth = w
    c.strokeStyle = color
    c.stroke()
  }
  function oval(x, y, w, h, col) {
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, PI * 2)
    c.fillStyle = col
    c.fill()
  }
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(254,182,99,0)')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  function cell(id, frame = 0, nx = 1, ny = 1) {
    const img = art[id],
      w = img.width / nx,
      h = img.height / ny
    return [img, Math.floor((frame % nx) * w) + 3, Math.floor(frame / nx) * h + 3, w - 6, h - 6]
  }
  function pose(id, frame, nx, ny, x, y, w, angle = 0) {
    const part = cell(id, frame, nx, ny)
    const h = (w * part[4]) / part[3]
    group(x, y, angle, () => c.drawImage(...part, -w / 2, -h / 2, w, h))
  }
  function shot(id, frame = 0, nx = 1, ny = 1, zoom = 1, x = 0.5, y = 0.5, a = 0) {
    const part = cell(id, frame, nx, ny)
    const k = Math.max(1280 / part[3], 720 / part[4]) * zoom
    const w = k * part[3],
      h = k * part[4]
    group(640, 360, a, () =>
      c.drawImage(...part, -640 - (w - 1280) * x, -360 - (h - 720) * y, w, h),
    )
  }
  function motes(t, d = 1, wind = 0, color = '#ffe5a2') {
    c.save()
    for (let i = 1; i <= 64 * d; i++) {
      const z = 0.12 + 0.88 * rnd(i * 3)
      const x =
        ((((rnd(i) * 1450 + t * (wind + 17) * z + 8 * cos(t + z * 11)) % 1450) + 1450) % 1450) - 84
      const y = ((rnd(i + 23) * 850 + t * 21 * z + 8 * sin(t * 1.7 + i)) % 850) - 64
      c.globalAlpha = (0.18 + 0.35 * z) * (0.6 + 0.4 * sin(i + t * 4))
      oval(x, y, 0.5 + z * z * 2, 0.6 + z * z * 2, color)
    }
    c.restore()
  }
  function plume(t, x, y, m = 1, count = 31) {
    if (t < 0) return
    c.save()
    for (let i = 0; i < count; i++) {
      const age = t - rnd(i) * 0.41
      const u = age / (1.7 + 1.3 * rnd(81 + i))
      if (u < 0 || u > 1) continue
      const px = x + m * (rnd(i + 17) - 0.5) * 855 * (1 - exp(-3 * u))
      const py = y - m * (13 + 225 * rnd(i + 11)) * u
      glow(
        px,
        py,
        1 + m * (21 + rnd(i + 38) * 74 + u * 130),
        'rgba(255,185,116,' + Math.min(0.53, 1.8 * sin(PI * u) * (0.16 + rnd(i + 2) * 0.16)) + ')',
      )
    }
    c.restore()
  }
  function sparks(time, x, y, hue = '#ffe395', m = 1) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let i = 1; i < 67; i++) {
      const t = time - 0.36 * rnd(i + 4)
      if (t < 0 || t > 0.72) continue
      const dx = m * (rnd(i + 29) - 0.65) * 800,
        dy = -m * 470 * rnd(i)
      const px = x + dx * t,
        py = y + dy * t + 480 * t * t
      c.globalAlpha = 1 - t / 0.72
      line(hue, rnd(i * 2) * 2.7 + 0.4, px, py, px - dx * 0.019, py - (dy + 960 * t) * 0.019)
    }
    c.restore()
  }
  function beam(x, y, u, v, w) {
    line('#231b25', w, x, y, u, v)
    line('#623a31', w * 0.66, x, y - 1, u, v - 1)
    line('#bc7542', w * 0.16, x, y - w * 0.34, u, v - w * 0.34)
  }
  // У фермы два ряда опор. Ближние видны на фоне дальних через решётку.
  function track(x, y, angle, length = 1680) {
    group(x, y, angle, () => {
      for (const near of [false, true]) {
        const base = near ? 0 : -14
        let p = 0
        while (p < length) {
          const next = Math.min(length, p + 104)
          beam(p, base, next, base + 81, 11)
          beam(p, base + 81, next, base, 12)
          beam(p, base, p, base + 82, 13)
          for (const h of [11, 68]) oval(p, base + h, 4, 4, '#da8a53')
          p = next
        }
        beam(0, base, length, base, 21)
        beam(0, base + 81, length, base + 81, 15)
        line('#ffe1a4', 2, 0, base - 10, length, base - 10)
      }
    })
  }
  function wire(x, y, u, v, sag, width = 4) {
    for (const [dy, color, w] of [
      [0, '#231b25', width],
      [-width * 0.31, '#f6bc74', width * 0.18],
    ]) {
      c.beginPath()
      c.moveTo(x, y + dy)
      c.quadraticCurveTo((x + u) * 0.5, (y + v) * 0.5 + sag + dy, u, v + dy)
      c.lineWidth = w
      c.strokeStyle = color
      c.stroke()
    }
  }
  function finish(t, duration) {
    const gradient = c.createRadialGradient(645, 315, 284, 640, 335, 796)
    gradient.addColorStop(0, '#08092300')
    gradient.addColorStop(1, '#100a25a8')
    c.fillStyle = gradient
    c.fillRect(0, 0, 1280, 720)
    const fade = clamp(Math.max(1 - t / 0.18, 1 - (duration - t) / 0.19))
    if (fade > 0) {
      c.fillStyle = 'rgba(25,11,14,' + fade + ')'
      c.fillRect(0, 0, 1280, 720)
    }
  }
  return {
    c,
    clamp,
    smooth,
    rnd,
    group,
    line,
    oval,
    glow,
    shot,
    pose,
    motes,
    plume,
    sparks,
    beam,
    track,
    wire,
    finish,
  }
}
