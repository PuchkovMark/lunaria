import { additions } from './reading.ts'
import { passages } from './revision.ts'
import { revise, type StoryData } from '../../story.ts'
import { chapter as first } from './first.ts'
import { chapter as snow } from './snow.ts'
import { chapter as stitch } from './stitch.ts'
import { chapter as cargo } from './cargo.ts'
import { chapter as camp } from './camp.ts'

const chapters = [first, snow, stitch, cargo, camp].map((c) =>
  revise(revise(c, 'r4', passages[c.id]!), 'r5', additions[c.id]!),
)
const stills: Record<string, string> = {}
for (const chapter of chapters) {
  for (const scene of Object.values(chapter.scenes)) {
    if (scene.kind !== 'movie') continue
    for (const [index, shot] of scene.shots.entries()) {
      stills[shot.art] = scene.title + ' · Кадр ' + (index + 1)
    }
  }
}

export const plate: StoryData = {
  id: 'plate',
  title: 'Седьмая пластина',
  heroes: 'Ида, Ная и Лев',
  journal: 'Дневник Иды',
  genre: 'Фэнтези · Приключения',
  poster: {
    art: 'plate-poster',
    caption: 'Город на спине исполинской черепахи',
    position: '62% 35%',
  },
  description: [
    'Меня зовут Ида. Я плету стальные канаты. Сегодня я наконец выкупила у банка отцовскую мастерскую. К вечеру под ней разойдётся земля.',
    'Весь город едет на спине Руты. Сейчас наш трамвай висит над щелью между двумя пластинами её панциря.',
  ],
  cover: 'plate',
  illustration: 'ridgeway',
  artwork: {
    plate: 'Над крышами Седьмой',
    ida: 'Ида',
    lev: 'Кондуктор Лев',
    naya: 'Ная',
    workshop: 'Мастерская отца',
    ridgeway: 'По мосткам над разломом',
    steppe: 'Первая стоянка',
    ...stills,
  },
  moods: {},
  chapters,
}
