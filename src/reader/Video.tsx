import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronsRight, Pause, Play, SkipForward } from 'lucide-react'
import type { Shot } from '../story.ts'

type FilmProps = {
  video: string
  title: string
  shots: Shot[]
  level: number
  paused: boolean
  togglePause: () => void
  still: boolean
  onExit: () => void
}

function captionAt(shots: Shot[], seconds: number) {
  let ms = seconds * 1000
  for (const [index, shot] of shots.entries()) {
    ms -= shot.ms
    if (ms < 0) return index
  }
  return shots.length - 1
}

export function Video({
  video,
  title,
  shots,
  level,
  paused,
  togglePause,
  still,
  onExit,
}: FilmProps) {
  const player = useRef<HTMLVideoElement>(null)
  const finished = useRef(false)
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<'loading' | 'ready' | 'blocked' | 'error' | 'reading'>('loading')
  const manual = still || mode === 'error' || mode === 'reading'
  const shot = shots[index]!

  // WebKit может смешать диапазоны большого blob: при перемотке. Передаём
  // декодеру один полный WebM из сети или кэша. Храним только открытый ролик.
  useEffect(() => {
    const element = player.current
    if (manual || !element) return
    const controller = new AbortController()
    const { signal } = controller
    // На медленной сети весь фильм может загружаться дольше 15 секунд.
    let timeout = 0
    const waitForData = () => {
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => {
        if (element.readyState < 2) setMode('error')
      }, 15000)
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (!signal.aborted && typeof reader.result === 'string') element.src = reader.result
    }
    reader.onerror = () => {
      if (!signal.aborted) setMode('error')
    }
    const load = async () => {
      waitForData()
      const response = await fetch('/video/' + video + '.webm', { signal })
      if (!response.ok || !response.body) throw new Error('Видео недоступно')
      const stream = response.body.getReader()
      const chunks: BlobPart[] = []
      while (!signal.aborted) {
        const { value, done } = await stream.read()
        if (done || signal.aborted) break
        if (!value.byteLength) continue
        chunks.push(value)
        waitForData()
      }
      if (signal.aborted) return
      reader.readAsDataURL(new Blob(chunks, { type: 'video/webm' }))
    }
    void load().catch(() => {
      if (!signal.aborted) setMode('error')
    })
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
      element.pause()
      element.removeAttribute('src')
      element.load()
      reader.abort()
    }
  }, [video, manual])

  useEffect(() => {
    const element = player.current
    if (!element || manual) return
    element.muted = level === 0
    element.volume = level / 100
  }, [level, manual])

  function start(element: HTMLVideoElement) {
    setMode('ready')
    void element.play().catch((error: unknown) => {
      if (
        element !== player.current ||
        (error instanceof DOMException && error.name === 'AbortError')
      )
        return
      setMode(
        error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'error',
      )
    })
  }

  useEffect(() => {
    const element = player.current
    if (!element || manual) return
    if (paused) element.pause()
    else if (mode === 'ready' && element.paused && !element.ended && element.readyState >= 2)
      start(element)
  }, [mode, paused, manual])

  function finish() {
    if (finished.current) return
    finished.current = true
    player.current?.pause()
    onExit()
  }

  function next() {
    if (index === shots.length - 1) finish()
    else setIndex(index + 1)
  }

  return (
    <section className="cinema screening" aria-label={title}>
      <div
        className="film-light"
        style={{ backgroundImage: 'url(/art/' + shots[0]!.art + '.webp)' }}
      />
      <div className="projection">
        <h2>{title}</h2>
        <div className="screen">
          {manual ? (
            <img src={'/art/' + shot.art + '.webp'} alt="" />
          ) : (
            <video
              ref={player}
              aria-label={title}
              poster={'/art/' + shots[0]!.art + '.webp'}
              playsInline
              onLoadedData={(event) => {
                setIndex(0)
                if (!paused) start(event.currentTarget)
                else setMode('ready')
              }}
              onTimeUpdate={(e) => setIndex(captionAt(shots, e.currentTarget.currentTime))}
              onEnded={finish}
              onError={() => setMode('error')}
            />
          )}
          {!manual && mode === 'blocked' && !paused && (
            <button
              className="start-video"
              onClick={() => {
                if (player.current) start(player.current)
              }}
            >
              <Play /> Воспроизвести
            </button>
          )}
        </div>
        <div className="captions" role="status">
          {mode === 'error' && <small>Видео недоступно. Читайте по кадрам.</small>}
          <p>{shot.text}</p>
        </div>
      </div>
      <div className="movie-controls">
        {manual ? (
          <button className="link" onClick={next}>
            Далее <ChevronsRight />
          </button>
        ) : (
          <button
            className="round"
            aria-label={paused ? 'Продолжить сцену' : 'Пауза'}
            onClick={togglePause}
          >
            {paused ? <Play /> : <Pause />}
          </button>
        )}
        {manual ? (
          <span className="page-count">
            {index + 1} / {shots.length}
          </span>
        ) : (
          <button className="link film-text" onClick={() => setMode('reading')}>
            <BookOpen /> Читать
          </button>
        )}
        <button className="link" onClick={finish}>
          Пропустить <SkipForward />
        </button>
      </div>
    </section>
  )
}
