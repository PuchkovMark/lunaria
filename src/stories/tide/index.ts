import { additions } from './reading.ts'
import { passages } from './revision.ts'
import { revise, type StoryData } from '../../story.ts'
import { expandedSignal } from './signal-expanded.ts'
import { expandedLandfall } from './landfall-expanded.ts'

import { chapter as line } from './line.ts'
import { chapter as desk } from './desk.ts'
import { chapter as site } from './site.ts'
import { chapter as handmade } from './handmade.ts'
import { chapter as bell } from './bell.ts'

export const tide: StoryData = {
  id: 'tide',
  motif: 'compass',
  title: 'Голос прилива',
  heroes: 'Ника, Эрик и Соня',
  poster: { art: 'tide-poster', caption: 'Полночь. В эфире пропавший рейс', position: '50% 15%' },
  journal: 'Дневник Ники',
  genre: 'Романтика · Приключения',
  description: [
    'На полярном маяке у Ники последняя ночная смена. Сквозь треск помех она слышит голос пилота, пропавшего три года назад.',
    'До рассвета у неё есть шанс вернуть Эрика домой. Но что, если он летит в прошлое?',
  ],
  cover: 'tide',
  illustration: 'beacon',
  artwork: {
    tide: 'Под северным сиянием',
    beacon: 'Маяк на краю света',
    wireless: 'Ночная частота',
    seaplane: 'Посадка в бухте',
    schoolhouse: 'На рыбьем месте',
    varia: 'Варя в эфире',
    sonya: 'Соня на берегу',
  },
  moods: {
    schoolhouse: 'canal',
    varia: 'palace',
    beacon: 'canal',
    wireless: 'palace',
    seaplane: 'canal',
    sonya: 'canal',
    tide: 'palace',
  },
  chapters: [expandedSignal, expandedLandfall, line, desk, site, handmade, bell].map((c) =>
    revise(revise(c, 'r4', passages[c.id]!), 'r5', additions[c.id]!),
  ),
}
