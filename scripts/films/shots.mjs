const { sin, cos, exp } = Math
const phase = (t, ...ends) => ends.filter((e) => t >= e).length
function outdoor(S, t, beat, x = 640, size = 990) {
  const { shot, pose, plume, oval, smooth, glow, motes } = S
  const u = t - beat
  const j = u > 0 ? 16 * exp(-u * 5) * sin(42 * u) : 0
  shot('plain', 0, 1, 1, 1.16, 0.48 + t * 0.055, 0.42 - j * 0.006)
  const frame = phase(u, -1.22, -0.64, -0.05)
  const cx = x + 40 * t
  const ty = 362 + 8 * sin(t * 3) + j
  oval(cx, ty + size * 0.268, size * 0.38, 24, '#42182688')
  pose('ruta', frame, 2, 2, cx, ty, size, -0.02 + 0.052 * smooth((u + 0.5) * 1.6))
  plume(u, cx + size * 0.3, ty + size * 0.298, 1.35)
  plume(u + 0.04, cx - size * 0.23, ty + size * 0.28, 0.78)
  glow(50, 237, 460, '#ffdbaa55')
  motes(t, 1, -120)
}
function tram(S, t) {
  const { shot, glow, smooth, pose, group, plume, track, motes, wire, sparks } = S
  const sh = 0.004 * sin(18 * t)
  if (t < 1.04) {
    shot('ida', phase(t, 0.54, 0.67, 0.88), 3, 2, 1.06 + 0.13 * t, 0.65, 0.5, sh - 0.012 * t)
  } else if (t < 2.6) {
    const u = t - 1.04
    shot(
      'clip',
      phase(u, 0.36, 0.68, 1.01),
      2,
      2,
      1.94 - 0.19 * u,
      0.29 + 0.065 * u,
      0.05,
      sh + 0.022 * sin(4 * t),
    )
    glow(724, 204, 127, 'rgba(255,230,143,' + 0.72 * exp(-((u - 0.75) ** 2) * 64) + ')')
  } else if (t < 4.08) {
    const u = t - 2.6
    const i = [0, 1, 2, 1, 2, 3][phase(u, 0.29, 0.46, 0.78, 0.89, 1.23)]
    shot('lev', i, 2, 2, 1.12 + 0.09 * u, 0.69, 0.26, 0.018 * cos(t * 7) + sh)
  } else if (t < 4.7) {
    shot('ida', phase(t, 4.34, 4.58) + 3, 3, 2, 1.34 + 0.21 * (t - 4.08), 0.74, 0.34, sh)
  } else if (t < 7.66) {
    outdoor(S, t - 4.7, 1.84, 575, 1080)
    return
  } else if (t < 10.95) {
    const u = t - 7.66
    const fall = smooth((u - 1.64) / 1.32)
    const wiggle = sin(u * 39) * 0.032 * fall
    const bank = 0.015 + 0.114 * fall + wiggle
    shot('ridgeway', 0, 1, 1, 1.49 - 0.05 * u, 0.19 + 0.21 * u, 0.43, bank)
    group(640, 360, bank, () => {
      const x = 110 + 310 * u - 81 * u * u * 0.5,
        w = 733
      const y = 485 + fall * 86
      track(-960, 148, fall * 0.052, 928)
      track(-32 + fall * 32, 148 + fall * 45, fall * 0.365, 1150)
      wire(-891, -310, 1270, -359 + fall * 116, 70, 7)
      wire(-690, -289, 1710, -393 + fall * 175, 109, 4)
      group(x - 640, y - 360, 0.335 * fall + 0.004 * sin(16 * t), () => {
        pose('tram', 0, 1, 1, 0, -w * 0.24, w)
        glow(w * 0.457, -w * 0.114, 116, '#ffe39c72')
      })
      sparks(u - 1.64, 0, 152)
      sparks(u - 2.08, 136, 190)
      plume(u - 1.66, 60, 230, 0.86)
    })
    motes(t, 1.4, -242)
    return
  } else {
    shot(
      'ida',
      [5, 4, 3][phase(t, 11.19, 11.67)],
      3,
      2,
      1.25,
      0.64,
      0.41,
      -0.068 + 0.019 * sin(t * 22),
    )
  }
  motes(t, 1.35, -73)
  glow(1200, 32, 565, '#ffb87030')
}

// Осколки летят от места удара по разным баллистическим траекториям.
function fragments(S, t, x, y, glass = false) {
  const { c, group, rnd } = S
  for (let i = 1; i < 95; i++) {
    const a = t - rnd(i) * 0.72
    if (a < 0 || a > 2) continue
    const dx = (rnd(i + 5) - 0.5) * 1280,
      dy = -(rnd(i + 3) * 560)
    const w = 2 + 24 * rnd(i + 41) ** 2
    group(x + dx * a, y + (dy + 490 * a) * a, a * 14 * rnd(i + 11), () => {
      c.fillStyle = glass ? '#b8e8ff99' : '#772e20'
      c.fillRect(-w, -w / 2, 2 * w, w)
      c.fillStyle = glass ? '#f3ffff' : '#ec9053'
      c.fillRect(-w, -w / 2, 2 * w, w * 0.28)
    })
  }
}

function winch(S, t) {
  const { shot, pose, smooth, wire, track, glow, motes, plume, group, sparks } = S
  if (t < 3) {
    shot(
      'crash',
      t < 1.24 ? 0 : 1,
      2,
      2,
      1.48 - 0.12 * t,
      0.78,
      0.3,
      0.009 * sin(40 * t) * smooth(t),
    )
    sparks(t - 1.15, 860, 434)
    plume(t - 1.17, 870, 454, 0.44)
  } else if (t < 6.2) {
    const u = t - 3,
      k = smooth(u / 2.36)
    const x = 938 - k * 505,
      y = 364 + 139 * k + 9 * sin(u * 8) * (1 - k),
      a = 0.35 * (1 - k)
    shot('ridgeway', 0, 1, 1, 1.29, 0.6 - k * 0.36, 0.47, -0.074 * (1 - k))
    track(-380, 523, 0, 1135)
    wire(
      -35,
      53,
      x - 307 * cos(a) + 115 * sin(a),
      y - 307 * sin(a) - 115 * cos(a),
      12 + 24 * smooth(u - 2),
      13,
    )
    group(x, y, a, () => {
      pose('tram', 0, 1, 1, 0, -165, 686)
      glow(310, -96, 87, '#ffe59372')
    })
    sparks(u - 2.1, 616, 494, '#fff4c5', 0.48)
  } else {
    const u = t - 6.2,
      v = u - 1.1
    shot(
      'crash',
      phase(u, 1.03, 1.64) + 1,
      2,
      2,
      1.23 - 0.044 * u,
      0.74,
      0.4,
      0.036 * exp(-Math.abs(v) * 2) * sin(u * 46),
    )
    fragments(S, v, 910, 271)
    plume(v, 833, 501, 1.32)
    plume(v - 0.57, 1060, 610, 1.2)
  }
  motes(t, 1.4, -90)
}

function net(S, t) {
  const { shot, pose, wire, track, glow, motes, plume, smooth, group, oval } = S
  if (t < 3.5) {
    shot(
      'jump',
      0,
      2,
      2,
      2.41 - 1.32 * smooth(t / 3.9),
      0.94 - 0.19 * t,
      0.91 - 0.14 * t,
      0.016 * sin(4 * t),
    )
    glow(931, 139, 326, '#ffefa838')
  } else if (t < 7.3) {
    const u = t - 3.5,
      v = u - 1.91
    const n = phase(u, 1.1, 1.91, 2.79)
    const bounce = v > 0 ? 0.075 * sin(v * 10) * exp(-v * 2.4) : 0
    shot(
      'jump',
      n,
      2,
      2,
      1.28 - 0.12 * sin(u),
      0.44,
      0.37 + 0.12 * smooth(u) + bounce,
      bounce - 0.027 * cos(3 * u),
    )
    plume(v, 532, 608, 0.46)
  } else {
    const u = t - 7.3
    const fall = Math.max(0, u - 0.22)
    shot('ridgeway', 0, 1, 1, 1.46, 0.64, 0.38 + 0.39 * smooth(u / 2.1), -0.05)
    track(-640, 116, 0.18, 983)
    group(689 + 92 * u, 231 + 193 * fall ** 2, 0.16 + 0.23 * fall + 0.19 * fall ** 2, () => {
      pose('empty', 0, 1, 1, 0, 0, 770 - 220 * smooth(u / 2))
    })
    for (let i = 0; i < 7; i++)
      wire(-40, 19 + i * 12, 1410, -118 + 13 * i, 167 + 15 * sin(4 * u + i * 0.1), 6)
    for (let i = 0; i < 34; i++)
      oval(i * 41, 30 + 40 * sin(i * 0.13) + 6 * sin(4 * u), 4, 5, '#d6a568')
    fragments(S, u - 0.08, 369, 204, true)
    plume(u - 1.54, 844, 788, 2.2)
  }
  motes(t, 1.4, -263)
}

function flakes(S, t, density, wind = 0, water = false) {
  const { group, rnd, oval, c } = S
  c.save()
  for (let i = 1; i <= 330 * density; i++) {
    const z = 0.2 + rnd(i + 21),
      k = 2 + 4 * z * z
    const x =
      ((((rnd(i + 10) * 1500 + t * wind * z + 16 * cos(i + t * z * 2)) % 1500) + 1500) % 1500) - 118
    const y = ((rnd(i) * 937 + t * z * (water ? 480 : 156)) % 937) - 106
    c.globalAlpha = 0.25 + 0.53 * z
    group(x, y, water ? -0.16 : 0.9 * sin(t * 4 + i), () => {
      oval(1, 2, k, (water ? 2 : 0.48) * k, '#95463d66')
      oval(0, 0, k, water ? 2 * k : k * (0.52 + 0.38 * cos(t * 6 + i)), '#fff8df')
    })
  }
  c.restore()
}

function snow(S, t) {
  const { shot, glow, smooth, oval } = S
  if (t < 3) {
    shot('gutter', phase(t, 2.06), 2, 2, 1.08 + 0.11 * t, 0.29, 0.25)
    flakes(S, t, 1.34, 166)
  } else if (t < 6.25) {
    const u = t - 3
    shot(
      'gutter',
      phase(u, 0.61, 1.23) + 1,
      2,
      2,
      1.34 - 0.24 * smooth(u / 3),
      0.6,
      0.69,
      0.018 * sin(u * 4),
    )
    flakes(S, t, 0.36, -79)
    if (u > 1.22) flakes(S, u, 0.1, 93, true)
    glow(907, 580, 163, '#ffdb8d4a')
  } else {
    const u = t - 6.25
    shot('tim', phase(u, 0.92, 1.79, 3.06), 2, 2, 1.09 + 0.058 * u, 0.64, 0.44 + 0.06 * sin(3 * u))
    for (const a of [u - 1.02, u - 2.98]) {
      if (a > 0 && a < 1) {
        const x = 933 + 29 * a,
          y = 347 + 790 * a * a
        oval(x, y, 9, 15, '#5997c4b0')
        oval(x - 2, y - 5, 4, 6, '#fff8e1')
      }
    }
    flakes(S, t, 0.26, 107)
  }
}

function shell(S, t) {
  const { shot, smooth, glow, plume } = S
  const pulse = [4.14, 5.6, 6.57].reduce((s, a) => s + exp(-Math.abs(t - a) * 9), 0)
  const n = t < 3.6 ? phase(t, 1.08, 2.46) : t < 6.55 ? 2 : 3
  shot(
    'palm',
    n,
    2,
    2,
    1.05 + 0.25 * smooth((t - 2) / 2.4) - 0.22 * smooth((t - 6) / 5) + pulse * 0.038,
    0.56,
    0.54 + sin(t * 32) * pulse * 0.18,
    pulse * 0.017,
  )
  glow(842, 437, 411, 'rgba(255,199,67,' + (0.13 + pulse * 0.7) + ')')
  plume(t - 1.02, 731, 498, 0.26)
  if (t > 7) flakes(S, t, 1.62 * smooth(t - 7), -242)
  else flakes(S, t, 0.074, 230)
}

// Под нагрузкой соседние секции откликаются с задержкой.
function footbridge(S, t) {
  const { group, beam, wire, oval, line } = S
  const h = (i) => 402 + 101 * cos((i - 7.5) * 0.19) + 29 * sin(5.5 * t - i * 0.81)
  for (let i = -1; i < 17; i++) {
    const x = i * 90 - 14 * t,
      y = h(i)
    wire(x - 25, y - 290, x, y, 0, 6)
    wire(x - 25, y - 290, x + 65, h(i + 1) - 290, 15, 15)
    group(x, y, 0.087 * sin(t * 6 - i), () => {
      beam(-41, 0, 34, 0, 46)
      line('#d89a5e', 6, -45, -14, 39, -14)
      for (const k of [-21, 22]) oval(k, 1, 4, 4, '#282525')
      for (let j = 0; j < 6; j++) {
        oval(18 * sin(t * 6 - j * 0.15) + j * 6 - 6, 27 + j * 12, 6, 11, '#372d2a')
        oval(18 * sin(t * 6 - j * 0.15) + j * 6 - 6, 26 + j * 12, 3, 8, '#dfa569')
      }
    })
    wire(x, y + 11, x + 90, h(i + 1) + 11, 14, 14)
  }
}

function bridge(S, t) {
  const { shot, smooth, motes, glow, plume } = S
  if (t < 3.4)
    shot(
      'walkers',
      phase(t, 1.1, 2.8),
      2,
      2,
      1.55 - 0.13 * t,
      0.09 + 0.06 * t,
      0.33,
      0.017 * sin(4 * t),
    )
  else if (t < 6.08) {
    const u = t - 3.4
    shot('ridgeway', 0, 1, 1, 1.44, 0.45 + 0.04 * u, 0.67 + 0.07 * sin(5.5 * t), 0.073 * sin(t * 4))
    footbridge(S, u)
  } else {
    const u = t - 6.08
    shot(
      'walkers',
      u < 1.65 ? 2 : 3,
      2,
      2,
      1.07 + 0.16 * smooth(u / 3) + 0.04 * sin(u * 2),
      0.49 + 0.18 * sin(u),
      0.66 + 0.1 * sin(u * 5),
      0.019 * sin(u * 4),
    )
    plume(u - 2, 312, 601, 0.23)
  }
  glow(731, 145, 294, '#ffe8a134')
  motes(t, 1.93, -295)
}

function staple(S, t) {
  const { shot, glow, plume, smooth, sparks, pose, motes } = S
  if (t < 2.8) {
    const u = t - 1.79
    shot(
      'hammer',
      phase(u, -0.17, 0, 0.46),
      2,
      2,
      1.13 + 0.062 * t,
      0.62,
      0.64,
      0.052 * exp(-Math.abs(u) * 6) * sin(u * 49),
    )
    sparks(u, 744, 424, '#ffae51', 2)
    glow(740, 428, 412, 'rgba(255,246,178,' + 0.93 * exp(-Math.abs(u) * 12) + ')')
  } else if (t < 5.9) {
    const u = t - 2.8,
      k = smooth((u - 1.42) * 1.24)
    shot('plain', 0, 1, 1, 1.15, 0.5, 0.51)
    pose('ruta', u < 1.47 ? 0 : 1, 2, 2, 665, 328 + 46 * k, 1072, k * 0.096)
    plume(u - 1.65, 946, 603, 1.36)
  } else {
    const u = t - 5.9
    const a = 0.31 * smooth(u / 2.02) + 0.032 * sin(u * 29) * exp(-u * 0.5)
    shot('ridgeway', 0, 1, 1, 1.66 - 0.056 * u, 0.58, 0.44, a)
    fragments(S, u - 0.61, 283, 70, true)
    fragments(S, u - 1.1, 1049, 89, true)
    plume(u - 0.8, 248, 636, 1.8)
    plume(u - 1.33, 928, 681, 1.87)
  }
  motes(t, 1.86, -171)
}

function ride(S, t) {
  const { shot, pose, group, track, motes, glow, wire, line, beam, smooth } = S
  if (t >= 3.2 && t < 6.4) {
    const u = t - 3.2
    shot(
      'aboard',
      phase(u, 0.86, 1.49, 2.29),
      2,
      2,
      1.11 + 0.047 * u,
      0.48,
      0.38,
      0.012 * sin(12 * t),
    )
    glow(1034, 95, 362, '#ffd26644')
  } else {
    const far = t > 6,
      u = far ? t - 6.4 : t
    const w = far ? 606 : 990
    const x = far ? 133 + 267 * u + 29 * u * u : 116 + 545 * smooth(u / 3.8)
    const y = far ? 484 : 583
    shot('ridgeway', 0, 1, 1, 1.54, 0.35 + 0.107 * u, far ? 0.43 : 0.65)
    track(-90 - u * 55, y, 0, 1805)
    wire(-90, y - w * 0.58, 1531, y - w * 0.58, 57, 8)
    group(x, y - w * 0.24 - 24 + sin(t * 15) * 2, 0.003 * cos(t * 10), () => {
      pose('tram', 0, 1, 1, 0, 0, w)
      for (const a of [-1, 1])
        line(
          '#e7c798bb',
          5,
          -0.26 * w,
          (-0.037 - 0.063 * a) * w,
          -0.16 * w,
          (-0.037 + 0.063 * a) * w,
        )
      glow(0.455 * w, 0.066 * w, 120, '#fff8b583')
    })
    for (let i = -1; i <= 4; i++) {
      const p = 133 + i * 697 - u * (far ? 420 : 247)
      beam(p, 813, p, -106, 27)
      beam(p, 194, p + 171, -40, 21)
    }
  }
  motes(t, 1.18, -379)
}

function walk(S, t) {
  const { shot, glow, motes, group, line, oval, beam, plume, smooth } = S
  if (t < 3.25) {
    shot('barrel', 0, 2, 2, 1.57 - 0.154 * t, 0.16, 0.31 + 0.02 * sin(t * 7))
  } else if (t < 6.43) {
    const u = t - 3.25
    shot('ridgeway', 0, 1, 1, 1.56, 0.32 + 0.19 * u, 0.58)
    beam(-20, 652, 1470, 652, 123)
    const x = 221 + 248 * u,
      y = 378 + 3 * sin(11 * u)
    plume(u - 1, x - 212, 607, 0.26)
    group(x, y, u * 0.987, () => {
      oval(0, 0, 252, 252, '#331d1e')
      oval(0, 0, 242, 242, '#c47941')
      oval(0, 0, 232, 232, '#68381e')
      for (let i = -11; i <= 11; i++) {
        const r = Math.sqrt(217 ** 2 - (i * 19) ** 2)
        line(i % 2 ? '#a76234' : '#965129', 18, -r, i * 19, r, i * 19)
        line('#db9252', 2, -r, i * 19 - 7, r, i * 19 - 7)
      }
      for (let a = 0; a < 6.28; a += Math.PI / 5)
        group(0, 0, a, () => {
          beam(0, 0, 211, 0, 29)
          oval(188, 0, 9, 9, '#e5b768')
          oval(189, 1, 6, 6, '#4f2e20')
        })
      oval(0, 0, 70, 70, '#39201c')
      oval(0, 0, 58, 58, '#c19156')
      oval(0, 0, 32, 32, '#4a2723')
    })
  } else {
    const u = t - 6.43
    shot(
      'barrel',
      phase(u, 1.03, 2.15) + 1,
      2,
      2,
      1.32 - 0.267 * smooth(u / 4.6),
      0.52,
      0.49 + 0.07 * sin(4 * u),
    )
  }
  glow(1112, 73, 444, '#ffe9b234')
  motes(t, 1.4, -80)
}

// Шесть витых стальных тросов или обвитый медью отцовский канат.
function cable(S, t, old) {
  const { c, group, line, oval, glow } = S
  group(640, 349, -0.19 + 0.065 * sin(t * 3) * exp(-t), () => {
    const speed = old ? 120 : 166
    const col = old
      ? ['#321711', '#87431e', '#cc8e53', '#ffdf9e']
      : ['#171f2b', '#395367', '#91a5ac', '#f9e6bb']
    for (let i = -25; i <= 27; i++) {
      for (let n = 0; n < 6; n++) {
        const x = 38 * i + ((speed * t) % 38),
          y = (n - 2.5) * 38,
          dx = n % 2 ? 32 : -32
        for (const [k, w] of [54, 49, 32, 8].entries()) {
          const yp = y - k * 4
          line(col[k], w, x, yp - 19, x + dx, yp + 18)
        }
        line('#f8dfb9', 1.7, x + 7, y - 25, x + 7 + dx, y + 12)
      }
    }
    if (old)
      for (let i = -3; i <= 3; i++) {
        const x = i * 473 + speed * t - 220
        group(x, 0, 0.1 * sin(t * 5), () => {
          for (let k = 0; k < 2; k++) {
            const dx = k * 39
            for (const [j, w] of [42, 36, 26, 9].entries()) {
              c.beginPath()
              c.moveTo(dx, 137)
              c.bezierCurveTo(dx + 36, 110, dx + 36, -116, dx, -146)
              c.strokeStyle = ['#4f241e', '#ac4d25', '#dc803a', '#ffdb76'][j]
              c.lineWidth = w
              c.stroke()
            }
            glow(dx + 22, -53, 68, '#fff3978a')
            oval(dx + 27, -59, 10, 14, '#fff9bf')
          }
        })
      }
  })
}

function lift(S, t, old) {
  const { shot, pose, smooth, wire, glow, group, motes, plume } = S
  const start = old ? 3.6 : 3.2,
    end = old ? 7.5 : 6.7
  if (t < start) {
    shot('workshop', 0, 1, 1, 1.38, 0.32 + 0.046 * t, 0.55)
    cable(S, t, old)
  } else if (t < end) {
    const u = t - start,
      frac = u / (end - start)
    const x = 627 + 119 * sin(3 * u) * exp(-u * 0.47),
      y = -60 + 548 * smooth(frac)
    shot('shore', 0, 1, 1, 1.24, 0.31, 0.84)
    group(x, y, 0.118 * sin(3 * u) * exp(-u * 0.47), () => {
      for (let i = -2; i <= 3; i++) wire(i * 6, -193, i * 6, -1001, 0, 7)
      pose('cargo', 0, 1, 1, 0, 0, 618)
    })
    if (frac > 0.68) plume(u - (end - start) * 0.86, x, 724, 0.6)
    glow(111, 317, 378, '#ffdc8338')
  } else {
    const u = t - end
    shot(
      'catch',
      phase(u, 0.83, 1.56, 2.73),
      2,
      2,
      1.04 + 0.13 * smooth(u / 3.9),
      old ? 0.26 : 0.73,
      0.71,
      0.014 * sin(u * 4),
    )
    glow(933, 474, 137, 'rgba(255,216,132,' + (0.25 + 0.18 * sin(6 * t)) + ')')
  }
  motes(t, 0.96, -165)
}

function slide(S, t) {
  const { shot, group, pose, smooth, plume, sparks, motes } = S
  const u = t - 8.4,
    slip = smooth((t - 1.5) / 5.4)
  const drop = smooth((t - 5.55) / 2.85)
  const j = u > 0 ? 0.044 * exp(-u * 3) * sin(39 * u) : 0.005 * sin(33 * t)
  const size = t < 4.1 ? 1.63 - 0.09 * t : 1.01 + 0.07 * smooth(u)
  shot('plain', 0, 1, 1, 1.23, 0.38 + 0.036 * t, 0.54, j)
  group(640, 360, j, () => {
    const x = -260 + 47 * t
    pose('ruta', phase(t, 4.12, 4.83, 6.1), 2, 2, x, 70, 831, 0.042 * slip)
    const w = 603 * size
    const cx = x + 319 * slip,
      cy = -95 + 76 * slip + 191 * drop
    pose(
      'platefall',
      0,
      1,
      1,
      cx,
      cy,
      w,
      0.056 * sin(t * 4) * (1 - drop) + 0.49 * slip * (1 - drop) - 0.044 * drop,
    )
    plume(t - 2.7, x + 65, 17, 0.73)
    sparks(t - 3.4, cx + 152, 8, '#f7ca8d', 0.43)
    plume(t - 5.58, x + 89, 50, 0.93)
    fragments(S, u, cx, 222)
    for (let i = -1; i <= 1; i++) plume(u - i * 0.09, cx + i * 309, 295, 2.06, 37)
  })
  motes(t, 1.61, -290)
}

function descend(S, t) {
  const { c, shot, pose, wire, sparks, glow, motes, plume, smooth } = S
  if (t < 1.76) {
    shot('shore', 0, 1, 1, 1.38, 0.19 + t * 0.24, 0.41)
    const x = 30 + 558 * t,
      y = 73 + 0.23 * x
    wire(-60, 59, 1440, 397, 4, 24)
    wire(x, y + 93, x - 254, 869, 0, 27)
    wire(x + 11, y + 93, x - 190, 869, 0, 21)
    wire(x + 19, y + 90, x - 181, 869, 0, 6)
    const metal = c.createLinearGradient(x - 56, y - 12, x + 54, y + 103)
    for (const [n, col] of [
      '#301e26',
      '#ffaf4c',
      '#fff4c1',
      '#9f4f24',
      '#f1ad53',
      '#71341e',
      '#33191a',
    ].entries())
      metal.addColorStop(n / 6, col)
    for (const [w, col] of [
      [38, '#2e2027'],
      [32, metal],
      [3, '#fcd187'],
    ]) {
      c.beginPath()
      c.arc(x, y + 39, 54, 0, 2 * Math.PI)
      c.strokeStyle = col
      c.lineWidth = w
      c.stroke()
    }
    wire(x - 94, y - 21, x + 19, y + 4, -1, 18)
    sparks(t - 0.42, x - 42, y + 7, '#fff4bc', 0.34)
    glow(x, y, 124, '#ffe98c88')
  } else if (t < 6.55) {
    const u = t - 1.76
    shot(
      'down',
      phase(t, 3.27, 4.32, 5.52),
      2,
      2,
      1.19 - 0.09 * smooth(u / 3),
      0.27 + 0.09 * u,
      0.44 + 0.071 * sin(t * 4),
      0.019 * sin(8 * u),
    )
    plume(t - 4.24, 461, 671, 0.34)
  } else {
    const u = t - 6.55
    shot('plain', 0, 1, 1, 1.18, 0.28 + 0.06 * u, 0.5)
    pose(
      'ruta',
      [3, 0, 1, 2, 3][phase(u, 0.8, 1.75, 2.35, 3.14)],
      2,
      2,
      531 + 42 * u,
      394 - 44 * smooth(u),
      985,
      0.083 * (1 - smooth(u)),
    )
    plume(u - 3.08, 950, 633, 1.28)
  }
  motes(t, 1.37, -160)
}

function depart(S, t) {
  const { shot, sparks, motes, glow, smooth, plume } = S
  if (t < 3.6) {
    shot(
      'cut',
      phase(t, 0.96, 2.01, 2.57),
      2,
      2,
      1.11 + 0.11 * sin(t * 0.85),
      0.49,
      0.55,
      0.018 * sin(6 * t),
    )
    sparks(t - 2, 957, 504, '#fff894', 1.15)
  } else if (t < 6.12) {
    const u = t - 3.6
    const k = smooth(u / 1.62)
    shot('plain', 0, 1, 1, 1.27, 0.37, 0.79, 0.024 * sin(26 * u) * k)
    for (const [dy, w, col] of [
      [0, 31, '#291519'],
      [-3, 25, '#874526'],
      [-9, 7, '#d78b4c'],
      [-10, 2, '#ffdba4'],
    ]) {
      const x = 1117 - 284 * k,
        y = 61 + 554 * k
      const steps = []
      for (let j = 0; j <= 50; j++) {
        const f = j / 50
        steps.push(
          -40 + f * (x + 40),
          -95 + f * (y + 95) + dy - 144 * sin(k * 5) * sin(f * Math.PI),
        )
      }
      S.line(col, w, ...steps)
    }
    plume(u - 1.24, 837, 633, 0.92)
  } else if (t < 8.43) {
    const u = t - 6.12
    shot('high', phase(u, 1.25), 2, 2, 1.27, 0.41, 0.37 + 0.06 * sin(u * 4), 0.024 * sin(t * 3))
  } else if (t < 10.2) {
    const u = t - 8.43
    shot('shore', 0, 1, 1, 1.67 - 0.36 * u, 0.23 + 0.23 * u, 0.91, 0.024 * sin(3 * u))
    glow(91, 361, 301, '#ffdc9333')
  } else {
    const u = t - 10.2
    shot('high', phase(u, 0.87) + 2, 2, 2, 1.08 + 0.04 * u, 0.32, 0.22, 0.016 * sin(t * 4))
  }
  motes(t, 2.3, -541)
}

export const films = {
  tram: {
    ms: [4500, 3200, 4300],
    stills: [1.92, 6.64, 10.6],
    art: ['clip', 'ida', 'lev', 'plain', 'ruta', 'tram', 'ridgeway'],
    paint: tram,
  },
  winch: {
    ms: [3000, 3200, 4300],
    stills: [2, 5.4, 7.42],
    art: ['crash', 'tram', 'ridgeway'],
    paint: winch,
  },
  net: {
    ms: [3500, 3800, 3700],
    stills: [1.2, 5.84, 8.54],
    art: ['jump', 'empty', 'ridgeway'],
    paint: net,
  },
  snow: { ms: [3000, 3250, 3750], stills: [2.25, 5.77, 7.68], art: ['gutter', 'tim'], paint: snow },
  shell: { ms: [3600, 3500, 4400], stills: [2.8, 5, 9.16], art: ['palm'], paint: shell },
  bridge: {
    ms: [3400, 4100, 3500],
    stills: [1.34, 5.1, 9.3],
    art: ['walkers', 'ridgeway'],
    paint: bridge,
  },
  staple: {
    ms: [2800, 3100, 3600],
    stills: [1.89, 5.4, 7.82],
    art: ['hammer', 'plain', 'ruta', 'ridgeway'],
    paint: staple,
  },
  ride: {
    ms: [3200, 3200, 3600],
    stills: [1.93, 4.61, 8.32],
    art: ['tram', 'ridgeway', 'aboard'],
    paint: ride,
  },
  walk: {
    ms: [3250, 3550, 4200],
    stills: [1.26, 4.91, 9.84],
    art: ['barrel', 'ridgeway'],
    paint: walk,
  },
  'lift-new': {
    ms: [3200, 3500, 3800],
    stills: [1.97, 5.94, 8.57],
    art: ['shore', 'cargo', 'catch', 'workshop'],
    paint: (S, t) => lift(S, t, false),
  },
  'lift-old': {
    ms: [3600, 3900, 4000],
    stills: [2.39, 6.68, 9.96],
    art: ['shore', 'cargo', 'catch', 'workshop'],
    paint: (S, t) => lift(S, t, true),
  },
  slide: {
    ms: [4100, 4100, 3800],
    stills: [3.4, 6.93, 8.9],
    art: ['plain', 'ruta', 'platefall'],
    paint: slide,
  },
  descend: {
    ms: [3200, 3350, 3950],
    stills: [2.68, 4.69, 9.21],
    art: ['shore', 'plain', 'ruta', 'down'],
    paint: descend,
  },
  depart: {
    ms: [3600, 4300, 4100],
    stills: [2.17, 5.75, 10.41],
    art: ['cut', 'plain', 'shore', 'high'],
    paint: depart,
  },
}
