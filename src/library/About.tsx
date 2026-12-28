import type { Story } from '../engine.ts'

export function About({ story }: { story: Story }) {
  return (
    <>
      <img
        className="story-image"
        src={'/art/' + story.illustration + '.webp'}
        alt={story.artwork[story.illustration]}
      />
      <p className="eyebrow">{story.genre}</p>
      <h3>{story.heroes}</h3>
      {story.description.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <p className="fine">
        Глав в истории — {story.chapters.length} · Финалов — {story.finalIds.length}
      </p>
      <p className="fine">
        Выборы меняют ход истории. Игра сохраняет прогресс автоматически. Для чтения нажимайте на
        экран или используйте пробел.
      </p>
    </>
  )
}
