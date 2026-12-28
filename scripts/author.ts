import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { format, resolveConfig } from 'prettier'
import { findStory } from '../src/catalog.ts'

const [mode, storyId = '', ...rest] = process.argv.slice(2)
const isStory = mode === 'story'
const chapterId = isStory ? 'first' : (rest.shift() ?? '')
const title = rest.join(' ').trim()
const validId = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/

async function createDraft() {
  if (
    (!isStory && mode !== 'chapter') ||
    !title ||
    !validId.test(storyId) ||
    !validId.test(chapterId)
  )
    throw new Error(
      'Формат команды\nnpm run story:new -- atlas "Тайный атлас"\nnpm run chapter:new -- atlas fog "В тумане"\nДля ID используй строчные латинские буквы, цифры и дефисы.',
    )

  const dir = join('src', 'stories', storyId)
  const index = join(dir, 'index.ts')
  const path = join(dir, chapterId + '.ts')
  const existing = findStory(storyId)
  if (isStory) {
    if (existing || existsSync(dir))
      throw new Error('История или папка уже существует — ' + storyId)
    mkdirSync(dir)
  } else {
    if (!existsSync(index)) throw new Error('Не найден файл истории ' + index)
    if (existing?.chapters.some((c) => c.id === chapterId) || existsSync(path))
      throw new Error('Глава или файл уже существует — ' + chapterId)
  }
  const style = await resolveConfig(import.meta.filename, { editorconfig: false })
  async function writeDraft(filepath: string, source: string) {
    const formatted = await format(source, { ...style, filepath })
    writeFileSync(filepath, formatted, { flag: 'wx' })
  }
  const art = JSON.stringify(existing?.cover ?? storyId)
  await writeDraft(
    path,
    `import { line, type Chapter } from '../../story.ts'

export const chapter: Chapter = {
  id: '${chapterId}',
  title: ${JSON.stringify(isStory ? 'Первая глава' : title)},
  start: '${chapterId}-start',
  scenes: {
    '${chapterId}-start': line(${art}, 'Первая реплика', '${chapterId}-end'),
    '${chapterId}-end': { kind: 'end', art: ${art}, title: 'Конец главы', text: 'Последствие выбора' },
  },
}
`,
  )

  if (isStory) {
    await writeDraft(
      index,
      `import type { StoryData } from '../../story.ts'
import { chapter as first } from './first.ts'

export const story: StoryData = {
  id: '${storyId}',
  title: ${JSON.stringify(title)},
  heroes: 'Имена героев',
  journal: 'Дневник',
  genre: 'Жанр',
  description: ['Завязка истории'],
  cover: '${storyId}',
  illustration: '${storyId}',
  artwork: { '${storyId}': 'Обложка' },
  moods: {},
  chapters: [first],
}
`,
    )
    console.log(
      'Черновик создан в',
      dir,
      '\nЗаполни историю, добавь public/art/' + storyId + '.webp и подключи её в src/catalog.ts.',
    )
  } else
    console.log(
      'Черновик создан в',
      path,
      '\nПосле редактирования добавь главу в конец chapters в',
      index,
    )
  console.log('Инструкция для автора — docs/stories.md')
}

try {
  await createDraft()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
