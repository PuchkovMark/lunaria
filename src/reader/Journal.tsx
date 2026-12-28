import { Fragment, useEffect, useRef } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import type { Scene } from '../story.ts'
import type { Story, Progress } from '../engine.ts'
import { Star } from '../ui/Ornaments.tsx'

function Entry({ scene, next }: { scene: Scene; next?: string }) {
  if (scene.kind === 'movie')
    return <div className="fine">{scene.shots.map((shot) => shot.text).join(' ')}</div>
  if (scene.kind === 'choice') {
    const action = scene.options.find((o) => o.to === next)
    return (
      <div className="chosen">
        <Star />
        {action?.label ?? scene.text}
      </div>
    )
  }
  return (
    <div>
      {scene.kind === 'line' && scene.speaker && <strong>{scene.speaker} </strong>}
      {scene.text}
    </div>
  )
}

export function Journal({
  story,
  game,
  go,
  restart,
  focusRestart,
}: {
  story: Story
  game: Progress
  go: (p: Progress) => void
  restart: () => void
  focusRestart: boolean
}) {
  const feed = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [])
  const previous = story.rewind(game)
  return (
    <>
      <div className="journal" ref={feed} tabIndex={0}>
        {game.path.map((id, i) => {
          const chapter = story.chapterStartingAt(id)
          return (
            <Fragment key={id}>
              {chapter && <div className="eyebrow">{chapter.title}</div>}
              <Entry scene={story.sceneAt(game, id)} next={game.path[i + 1]} />
            </Fragment>
          )
        })}
      </div>
      <div className="actions">
        {previous !== game && (
          <button className="outline" onClick={() => go(previous)}>
            <ArrowLeft /> К последнему выбору
          </button>
        )}
        <button className="link" onClick={restart} autoFocus={focusRestart}>
          <RefreshCw /> Начать заново
        </button>
      </div>
    </>
  )
}
