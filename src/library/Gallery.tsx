import { useEffect, useState, useRef } from 'react'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, LockKeyhole, Play } from 'lucide-react'
import type { Art } from '../story.ts'
import type { Story, Progress } from '../engine.ts'

export function Gallery({
  story,
  game,
  play,
}: {
  story: Story
  game: Progress | null
  play: (id: string) => void
}) {
  const { artwork, scenes, finalIds } = story
  const images = Object.keys(artwork)
  const earned = story.chapters.map((_, index) => story.earned(game, index))
  const [zoom, setZoom] = useState<Art | null>(null)
  const seen = game?.seen ?? [story.cover]
  const unlocked = images.filter((a) => seen.includes(a))
  const index = zoom ? unlocked.indexOf(zoom) : -1
  const opener = useRef<HTMLButtonElement | null>(null)
  const back = useRef<HTMLButtonElement>(null)
  function show(offset: number) {
    setZoom(unlocked[(index + offset + unlocked.length) % unlocked.length]!)
  }
  useEffect(() => {
    if (zoom) back.current?.focus()
    else opener.current?.focus()
  }, [zoom])
  return (
    <>
      <div className="collection" hidden={!!zoom}>
        <p className="fine">
          Открыто {unlocked.length} из {images.length} · Финалов {earned.at(-1)!.length} из{' '}
          {finalIds.length}
        </p>
        {!!game?.movies.length && (
          <div className="repeats">
            <h3>Катсцены</h3>
            {game.movies.map((id) => {
              const movie = scenes[id]!
              if (movie.kind !== 'movie') return null
              return (
                <button key={id} onClick={() => play(id)} className="link">
                  <Play />
                  {movie.title}
                </button>
              )
            })}
          </div>
        )}
        <div className="tiles">
          {images.map((a) =>
            seen.includes(a) ? (
              <button
                type="button"
                key={a}
                onClick={(e) => {
                  opener.current = e.currentTarget
                  setZoom(a)
                }}
              >
                <img src={'/art/' + a + '.webp'} alt={artwork[a]} />
              </button>
            ) : (
              <div className="locked" key={a} aria-label="Иллюстрация закрыта" role="img">
                <LockKeyhole />
              </div>
            ),
          )}
        </div>
        {unlocked.length < images.length && (
          <p className="fine">Открывайте новые сцены, меняя решения в истории.</p>
        )}
        {earned.map((endings, index) => {
          if (!endings.length) return null
          const chapter = story.chapters[index]!
          const count = story.chapterEndings[index]!.length
          return (
            <div key={chapter.id}>
              {story.chapters.length > 1 && (
                <p className="fine">
                  Глава {index + 1} · {chapter.title}
                  {index < earned.length - 1 &&
                    count > 1 &&
                    ` · Финалов ${endings.length} из ${count}`}
                </p>
              )}
              <div className="earned">
                {endings.map((id) => {
                  const end = scenes[id]!
                  return (
                    end.kind === 'end' && (
                      <span key={id}>
                        <Check /> {end.title}
                      </span>
                    )
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {zoom && (
        <div
          className="zoom"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') show(1)
            if (e.key === 'ArrowLeft') show(-1)
          }}
        >
          <img src={'/art/' + zoom + '.webp'} alt={artwork[zoom]} />
          <div className="zoom-nav">
            <button
              className="round"
              ref={back}
              onClick={() => setZoom(null)}
              aria-label="К галерее"
            >
              <ArrowLeft />
            </button>
            <span aria-live="polite">{artwork[zoom]}</span>
            {unlocked.length > 1 && (
              <>
                <button
                  className="round"
                  onClick={() => show(-1)}
                  aria-label="Предыдущая иллюстрация"
                >
                  <ChevronLeft />
                </button>
                <button
                  className="round"
                  onClick={() => show(1)}
                  aria-label="Следующая иллюстрация"
                >
                  <ChevronRight />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
