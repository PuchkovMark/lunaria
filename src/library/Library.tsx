import { Fragment } from 'react'
import {
  BookOpen,
  Check,
  ArrowRight,
  ChevronRight,
  Compass,
  Images,
  List,
  LockKeyhole,
  Play,
  RotateCcw,
} from 'lucide-react'
import { catalog } from '../catalog.ts'
import type { Progress, Story } from '../engine.ts'
import { Crest, MainAction, Star } from '../ui/Ornaments.tsx'
import { catalogPoster, chapterStatus } from './status.ts'

const plurals = new Intl.PluralRules('ru')
function chapterCount(count: number) {
  const rule = plurals.select(count)
  return count + (rule === 'one' ? ' глава' : rule === 'few' ? ' главы' : ' глав')
}

type LibraryProps = {
  games: Record<string, Progress | null>
  select: (story: Story) => void
  focusId?: string
}

export function Library({ games, select, focusId }: LibraryProps) {
  return (
    <div className="library">
      <h1>
        <Star />
        Выберите историю
        <Star />
      </h1>
      <div className="books">
        {catalog.map((book) => {
          const poster = catalogPoster(book)
          const game = games[book.id] ?? null
          const { active, action } = chapterStatus(book, game)
          const progress =
            action === 'restart'
              ? 'Прочитано'
              : game
                ? 'Глава ' + (active + 1) + ' из ' + book.chapters.length
                : chapterCount(book.chapters.length)
          return (
            <button
              key={book.id}
              className="book"
              autoFocus={book.id === focusId}
              aria-describedby={'caption-' + book.id + ' progress-' + book.id}
              onClick={() => select(book)}
            >
              <img
                src={'/art/' + poster.art + '.webp'}
                alt=""
                style={{ objectPosition: poster.position }}
              />
              <span className="book-count" id={'progress-' + book.id} aria-hidden="true">
                {action === 'restart' ? <Check /> : <BookOpen />}
                {progress}
              </span>
              <span className="book-text">
                <strong>{book.title}</strong>
                <span id={'caption-' + book.id} aria-hidden="true">
                  {poster.caption}
                </span>
              </span>
              <span className="open-book" aria-hidden="true">
                <ArrowRight />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

type CoverProps = {
  story: Story
  game: Progress | null
  play: () => void
  open: (panel: 'about' | 'gallery' | 'chapters') => void
}

export function StoryCover({ story, game, play, open }: CoverProps) {
  const { active, label } = chapterStatus(story, game)
  const chapter = story.chapters[active]!
  const [first, ...rest] = story.title.split(' ')
  return (
    <div className="menu" key={story.id}>
      {story.motif === 'mask' ? (
        <Crest />
      ) : story.motif === 'compass' ? (
        <div className="compass" aria-hidden="true">
          <Star />
          <Compass strokeWidth={1} />
          <Star />
        </div>
      ) : null}
      <h1 aria-live="polite">
        {first}
        {rest.length > 0 && (
          <>
            {' '}
            <i>{rest.join(' ')}</i>
          </>
        )}
      </h1>
      <div className="chapter">
        Глава {active + 1}
        <Star />
        {chapter.title}
      </div>
      <MainAction onClick={play}>
        <Play fill="currentColor" />
        {label}
      </MainAction>
      <nav aria-label="Дополнительно">
        <button className="link" onClick={() => open('about')}>
          <BookOpen />
          Об истории
        </button>
        <span className="divider" />
        <button className="link" onClick={() => open('chapters')}>
          <List />
          Главы
        </button>
        <span className="divider" />
        <button className="link" onClick={() => open('gallery')}>
          <Images />
          Галерея
        </button>
      </nav>
    </div>
  )
}

type ChaptersProps = {
  story: Story
  game: Progress | null
  play: () => void
  restart: (index: number) => void
  focusIndex?: number
}

export function Chapters({ story, game, play, restart, focusIndex }: ChaptersProps) {
  const { active, action, label } = chapterStatus(story, game)
  return (
    <div className="chapters">
      <p>{story.title}</p>
      {story.chapters.map((chapter, index) => {
        const locked = index > active
        const complete = index < active || action === 'restart'
        const previous = story.isPrevious(game, index)
        const expanded = previous && !complete
        const again = previous ? 'Читать расширенную версию' : 'Пройти заново'
        return (
          <Fragment key={chapter.id}>
            <button
              className="chapter-item"
              autoFocus={!expanded && index === focusIndex}
              disabled={locked}
              onClick={() => (complete ? restart(index) : play())}
            >
              <span className="chapter-number">{complete ? <Check /> : index + 1}</span>
              <span>
                <strong>{chapter.title}</strong>
                <small>
                  {locked ? 'Сначала пройдите предыдущую главу' : complete ? again : label}
                </small>
              </span>
              {locked ? <LockKeyhole /> : complete ? <RotateCcw /> : <ChevronRight />}
            </button>
            {expanded && (
              <button
                className="link expand-chapter"
                autoFocus={index === focusIndex}
                onClick={() => restart(index)}
              >
                <RotateCcw /> {again}
              </button>
            )}
          </Fragment>
        )
      })}
    </div>
  )
}
