import { ChevronRight, Images, RotateCcw } from 'lucide-react'
import type { Progress, Story } from '../engine.ts'
import { Star } from '../ui/Ornaments.tsx'

function Dialogue({
  story,
  game,
  go,
}: {
  story: Story
  game: Progress
  go: (next: Progress) => void
}) {
  const { current, advance, available } = story
  const scene = current(game)
  if (scene.kind === 'movie' || scene.kind === 'end') return null
  const line = scene.kind === 'line'
  const next = () => go(advance(game))
  return (
    <div className={'reader' + (!line ? ' choosing' : '')}>
      {line && <div className="tap-zone" onClick={next} aria-hidden="true" />}
      <section className="line" aria-label={line ? 'Диалог' : 'Ваш выбор'} aria-live="polite">
        <div key={game.path.at(-1)} className="words">
          {line && scene.note && (
            <div className="note">
              <Star /> {scene.note}
            </div>
          )}
          <div className="speaker">
            {line && !scene.speaker ? (
              <Star />
            ) : (
              <>
                <Star />
                {line ? scene.speaker : 'Ваш выбор'}
                <Star />
              </>
            )}
          </div>
          <p>{scene.text}</p>
        </div>
        {line ? (
          <button type="button" className="next" onClick={next} aria-label="Далее">
            <span>
              Далее <ChevronRight />
            </span>
          </button>
        ) : (
          <div className="options">
            {available(game).map((option) => (
              <button
                className="option"
                key={option.to}
                onClick={() => go(advance(game, option.to))}
              >
                <Star />
                {option.label}
                <ChevronRight />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

type ReaderProps = {
  story: Story
  game: Progress
  go: (next: Progress) => void
  openGallery: () => void
  toMenu: () => void
}

export function Reader({ story, game, go, openGallery, toMenu }: ReaderProps) {
  const scene = story.current(game)
  if (scene.kind !== 'end') return <Dialogue story={story} game={game} go={go} />
  const { advance, rewind } = story
  const nextChapter = story.nextChapter(game)
  const chapterIndex = story.chapterIndex(game)
  const endingCount = story.chapterEndings[chapterIndex]!.length
  const previous = rewind(game)
  return (
    <div className="reader">
      <section className="ending" aria-live="polite">
        <div className="eyebrow">
          {nextChapter ? 'Глава ' + (chapterIndex + 1) + ' пройдена' : 'Финал'}
          {(!nextChapter || endingCount > 1) && (
            <>
              <Star /> Открыто {story.earned(game, chapterIndex).length} из {endingCount}
            </>
          )}
        </div>
        <h2>{scene.title}</h2>
        <p>{scene.text}</p>
        <div className="actions">
          {nextChapter && (
            <button className="outline" onClick={() => go(advance(game))}>
              Следующая глава <ChevronRight />
            </button>
          )}
          {previous !== game && (
            <button className={nextChapter ? 'link' : 'outline'} onClick={() => go(previous)}>
              <RotateCcw /> Изменить выбор
            </button>
          )}
          <button className="link" onClick={openGallery}>
            <Images />
            Галерея
          </button>
          <button className="link" onClick={toMenu}>
            В меню
          </button>
        </div>
      </section>
    </div>
  )
}
