import { additions } from './reading.ts'
import { passages } from './revision.ts'
import { revise, type StoryData } from '../../story.ts'
import { expandedLetter } from './letter-expanded.ts'

import { chapter as lady } from './lady.ts'
import { chapter as doubles } from './doubles.ts'
import { chapter as yes } from './yes.ts'
import { chapter as house } from './house.ts'
import { chapter as reply } from './reply.ts'

export const midnight: StoryData = {
  artwork: {
    cover: 'Под луной',
    canal: 'Ночная Венеция',
    letter: 'Письмо с печатью',
    livia: 'Ливия',
    lorenzo: 'Лоренцо',
    bianca: 'Бьянка Марини',
    ball: 'Вальс под люстрами',
    mirror: 'Зал отражений',
    mask: 'Снятая маска',
    dawn: 'Свет над лагуной',
    kiss: 'Первый поцелуй',
    theater: 'Дама с молниями',
    vitto: 'Виттория Бенедетти',
  },
  id: 'midnight',
  motif: 'mask',
  roses: { art: ['cover', 'livia'], moods: ['dance'] },
  title: 'Маска полуночи',
  heroes: 'Ливия, Лоренцо и Бьянка',
  poster: { art: 'midnight-poster', caption: 'Письмо с завтрашней датой', position: '50% 19%' },
  journal: 'Дневник Ливии',
  genre: 'Романтика · Мистика',
  description: [
    'В последнюю ночь карнавала Ливия получает письмо с завтрашней датой. В нём всего одна просьба — не дать незнакомцу в чёрной маске открыть лицо.',
    'Почерк принадлежит самой Ливии.',
  ],
  cover: 'cover',
  illustration: 'canal',
  moods: {
    canal: 'canal',
    letter: 'canal',
    mask: 'canal',
    ball: 'dance',
    cover: 'dance',
    kiss: 'dance',
    theater: 'dance',
    vitto: 'palace',
    dawn: 'dance',
  },
  chapters: [expandedLetter, lady, doubles, yes, house, reply].map((c) =>
    revise(revise(c, 'r4', passages[c.id]!), 'r5', additions[c.id]!),
  ),
}
