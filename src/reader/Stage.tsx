import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ChevronsRight, Pause, Play, SkipForward } from 'lucide-react'
import type { Art, Scene } from '../story.ts'
import type { Soundscape } from '../device/audio.ts'
import { Video } from './Video.tsx'
import { Star } from '../ui/Ornaments.tsx'

export function Backdrop({ art }: { art: Art }) {
  const [loaded, setLoaded] = useState(art)
  return (
    <div className="backdrop" aria-hidden="true">
      {loaded !== art && (
        <img key={loaded} data-art={loaded} src={'/art/' + loaded + '.webp'} alt="" />
      )}
      <img
        key={art}
        className="incoming"
        data-art={art}
        src={'/art/' + art + '.webp'}
        alt=""
        onLoad={(event) => {
          const image = event.currentTarget
          Promise.allSettled(image.getAnimations().map((a) => a.finished))
            .then(() => {
              if (image.isConnected) setLoaded(art)
            })
            .catch(reportError)
        }}
      />
    </div>
  )
}

// Each petal turns around its own axis while falling in a slow lateral breeze.
export function Air({ paused, roses }: { paused: boolean; roses: boolean }) {
  const surface = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = surface.current!
    const context = canvas.getContext('2d')
    if (!context || paused) return
    const ctx = context
    const spark = document.createElement('canvas')
    spark.width = spark.height = 32
    const brush = spark.getContext('2d')!
    brush.fillStyle = '#ffde9b'
    brush.shadowBlur = 9
    brush.shadowColor = '#ff9239'
    brush.arc(16, 16, 3, 0, 2 * Math.PI)
    brush.fill()
    const petals = new Path2D('M-10 1Q-9 -8 0 -6T12 -1Q3 10 -10 1')
    const red = ctx.createLinearGradient(-7, -6, 4, 6)
    red.addColorStop(0, '#761328')
    red.addColorStop(0.55, '#d2394a')
    red.addColorStop(1, '#590720')
    const particles = Array.from({ length: roses ? 58 : 46 }, (_, i) => ({
      petal: i >= 46,
      x: Math.random(),
      y: Math.random(),
      seed: i * 971,
      size: 0.35 + Math.random() * 0.8,
    }))
    let frame = 0,
      last = 0,
      elapsed = 0
    function resize() {
      const scale = Math.min(1.25, window.devicePixelRatio)
      canvas.width = canvas.offsetWidth * scale
      canvas.height = canvas.offsetHeight * scale
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    function draw(time: number) {
      frame = requestAnimationFrame(draw)
      if (time - last < 32) return
      const dt = Math.min(0.05, (time - last) / 1000)
      last = time
      elapsed += dt
      const w = canvas.offsetWidth,
        h = canvas.offsetHeight
      ctx.clearRect(0, 0, w, h)
      for (const p of particles) {
        const phase = elapsed + p.seed
        const v = p.petal ? 26 : -10
        p.y = (p.y + 1 + (dt * v * p.size) / h) % 1
        p.x = (p.x + 1 - (dt * (p.petal ? 22 : 4) * p.size) / w) % 1
        ctx.save()
        ctx.translate(p.x * (w + 70) - 35 + Math.sin(phase * 0.58) * 23, p.y * (h + 40) - 20)
        if (p.petal) {
          ctx.globalAlpha = 0.62
          ctx.rotate(Math.sin(phase) * 0.8 + phase * 0.54)
          ctx.scale(p.size, Math.cos(1.6 * phase) * p.size)
          ctx.fillStyle = red
          ctx.fill(petals)
        } else {
          ctx.globalAlpha = 0.42 + 0.39 * Math.sin(phase * 0.94)
          const radius = 8 * p.size
          ctx.drawImage(spark, -radius, -radius, 2 * radius, 2 * radius)
        }
        ctx.restore()
      }
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [paused, roses])
  return <canvas className="air" ref={surface} aria-hidden="true" />
}

function ClockFace() {
  return (
    <svg
      className="dial"
      aria-hidden="true"
      viewBox="0 0 300 300"
      stroke="currentColor"
      fill="none"
    >
      <circle cx="150" cy="150" r="145" />
      <circle cx="150" cy="150" r="140" />
      <circle cx="150" cy="150" r="134" strokeDasharray="1 13.03" strokeWidth="5" />
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          d="M150 12l3 8-3 10-3-10Z"
          transform={'rotate(' + i * 30 + ' 150 150)'}
          fill="currentColor"
        />
      ))}
      <path d="M150 150l-4-54 4-18 4 18Z" fill="currentColor" />
      <path className="hand" d="M150 172l-2-123 2-17 2 17Z" fill="currentColor" />
      <circle cx="150" cy="150" r="5" fill="currentColor" />
    </svg>
  )
}

type MovieProps = {
  scene: Extract<Scene, { kind: 'movie' }>
  onExit: () => void
  stopped: boolean
  togglePause: () => void
  frozen: boolean
  still: boolean
  sound: Soundscape
  bellVolume: number
}

export function Movie(props: MovieProps) {
  const { scene, bellVolume, stopped, frozen, togglePause, still, onExit } = props
  if (scene.video)
    return (
      <Video
        title={scene.title}
        video={scene.video}
        shots={scene.shots}
        level={bellVolume}
        paused={stopped || frozen}
        togglePause={togglePause}
        still={still}
        onExit={onExit}
      />
    )
  return <IllustratedMovie {...props} />
}

function IllustratedMovie({
  scene,
  onExit,
  frozen,
  still,
  sound,
  bellVolume,
  stopped,
  togglePause,
}: MovieProps) {
  const [index, setIndex] = useState(0)
  const shot = scene.shots[index]!
  const paused = stopped || frozen
  const remaining = useRef(shot.ms)
  useEffect(() => {
    remaining.current = shot.ms
  }, [shot])
  function next() {
    const following = scene.shots[index + 1]
    if (!following) {
      onExit()
      return
    }
    setIndex(index + 1)
  }
  const autoNext = useEffectEvent(next)
  useEffect(() => {
    if (paused || still) return
    const start = performance.now()
    const id = window.setTimeout(autoNext, remaining.current)
    return () => {
      clearTimeout(id)
      remaining.current -= performance.now() - start
    }
  }, [paused, still, index])

  const ring = useEffectEvent(() => {
    if (bellVolume) void sound.chime(bellVolume).catch(() => {})
  })
  useEffect(() => {
    if (shot.effect === 'chime') ring()
    return () => sound.stopChime()
  }, [shot, sound])

  return (
    <div className={'cinema' + (paused ? ' paused' : '')} role="group" aria-label={scene.title}>
      <Backdrop art={shot.art} />
      <div className="bars" />
      <div key={index} className="shot" role="status">
        {shot.effect === 'chime' && <ClockFace />}
        {shot.effect === 'stars' && <div className="flare" />}
        {shot.effect === 'candle' && <div className="candle" />}
        {shot.effect === 'lights' && (
          <div className="lights">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <i key={i} style={{ animationDelay: -i * 0.45 + 's', left: 9 + i * 14 + '%' }} />
            ))}
          </div>
        )}
        <p>{shot.text}</p>
      </div>
      <div className="movie-controls">
        {!still && (
          <button
            className="round"
            aria-label={stopped ? 'Продолжить сцену' : 'Пауза'}
            onClick={togglePause}
          >
            {stopped ? <Play /> : <Pause />}
          </button>
        )}
        {still && (
          <button className="link" onClick={next}>
            Далее <ChevronsRight />
          </button>
        )}
        <div className="frames" aria-hidden="true">
          {scene.shots.map((_, i) => (
            <span key={i} className={i <= index ? 'lit' : ''}>
              {i === index ? <Star /> : null}
            </span>
          ))}
        </div>
        <button className="link" onClick={onExit}>
          Пропустить <SkipForward />
        </button>
      </div>
    </div>
  )
}
