// Автономный рендер. См. docs/art-004.md. Запуск из корня проекта.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { makeStudio } from './studio.mjs'
import { films } from './shots.mjs'

const tools = createRequire(resolve(process.env.FILM_TOOLS || '.local/004/tools', 'package.json'))
const { createCanvas, loadImage } = tools('@napi-rs/canvas')
const out = process.env.FILM_OUT || '.local/004/output'
const width = Number(process.env.FILM_WIDTH || 1920)
const height = Math.round((width * 9) / 16)
const fps = 24
const canvas = createCanvas(width, height)
const c = canvas.getContext('2d')
const art = {}
const studio = makeStudio(c, art)
for (const dir of ['video', 'art', 'contact']) mkdirSync(join(out, dir), { recursive: true })

async function load(keys) {
  for (const id of Object.keys(art)) if (!keys.includes(id)) delete art[id]
  for (const id of keys) {
    const file = 'scripts/films/art/' + id + '.webp'
    art[id] ??= await loadImage(existsSync(file) ? file : 'public/art/' + id + '.webp')
  }
}

async function render(name) {
  const film = films[name]
  if (!film) throw new Error('Неизвестный ролик ' + name)
  await load(film.art)
  const temp = join(out, 'video', name + '.partial.webm')
  const duration = film.ms.reduce((a, b) => a + b, 0) / 1000
  const count = Math.round(fps * duration)
  const ffmpeg = process.env.FFMPEG || 'ffmpeg'
  const child = spawn(
    ffmpeg,
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      width + 'x' + height,
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      '-i',
      'scripts/films/foley/' + name + '.flac',
      '-vf',
      'format=yuv420p',
      '-c:v',
      'libvpx-vp9',
      '-deadline',
      'realtime',
      '-cpu-used',
      '5',
      '-threads',
      '3',
      '-row-mt',
      '1',
      '-tile-columns',
      '2',
      '-g',
      '48',
      '-crf',
      '24',
      '-b:v',
      width >= 1800 ? '3800k' : '2400k',
      '-af',
      'afade=t=in:d=0.04,afade=t=out:st=' + (duration - 0.15) + ':d=0.15,apad',
      '-t',
      String(duration),
      '-c:a',
      'libopus',
      '-b:a',
      '96k',
      '-f',
      'webm',
      temp,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const completion = once(child, 'close')
  const contact = createCanvas(4 * 320, 180 * 3)
  const stamps = film.stills.map((s) => Math.round(fps * s))
  const checks = Array.from({ length: 12 }, (_, i) => Math.round((count * (i + 0.5)) / 12))
  try {
    for (let i = 0; i < count; i++) {
      const t = i / fps
      c.save()
      c.scale(width / 1280, height / 720)
      c.fillStyle = '#211719'
      c.fillRect(0, 0, 1280, 720)
      c.imageSmoothingEnabled = true
      c.imageSmoothingQuality = 'medium'
      film.paint(studio, t)
      studio.finish(t, duration)
      c.restore()
      if (stamps.includes(i)) {
        const n = stamps.indexOf(i)
        writeFileSync(
          join(out, 'art', 'film-' + name + '-' + n + '.webp'),
          canvas.toBuffer('image/webp', 86),
        )
      }
      if (checks.includes(i)) {
        const n = checks.indexOf(i)
        contact.getContext('2d').drawImage(canvas, (n % 4) * 320, Math.floor(n / 4) * 180, 320, 180)
      }
      // Снимок до следующей отрисовки. Очередь ограничена обратным давлением канала.
      if (!child.stdin.write(Buffer.from(canvas.data()))) await once(child.stdin, 'drain')
      if (i % 96 === 0) console.log(name, i, '/', count)
    }
  } finally {
    child.stdin.end()
  }
  const [status] = await completion
  if (status !== 0) throw new Error('FFmpeg завершился с кодом ' + status)
  renameSync(temp, join(out, 'video', name + '.webm'))
  writeFileSync(join(out, 'contact', name + '.jpg'), contact.toBuffer('image/jpeg', 93))
  console.log(name, 'готов', duration)
}
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(films))
  await render(id)
