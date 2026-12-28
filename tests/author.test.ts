import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { check, resolveConfig } from 'prettier'
import { createStory } from '../src/engine.ts'
import { catalog, findStory } from '../src/catalog.ts'
import { chapterRoutes } from '../scripts/routes.ts'

function workspace(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'lunaria-author-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const src = join(cwd, 'src')
  mkdirSync(join(src, 'stories'), { recursive: true })
  copyFileSync('src/story.ts', join(src, 'story.ts'))
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [resolve('scripts/author.ts'), ...args], { cwd, encoding: 'utf8' })
  return { src, run }
}

await test('[AC-003-08] Черновики истории и глав не меняют каталог и не перезаписывают работу автора', async (t) => {
  const { src, run } = workspace(t)
  const draft = join(src, 'stories', 'my-draft')
  assert.notEqual(run('story', '../escape', 'Ошибка').status, 0)
  assert.notEqual(run('chapter', 'my-draft', 'fog', 'Туман').status, 0)
  const name = 'Атлас "Ноль"'
  const created = run('story', 'my-draft', name)
  assert.equal(created.status, 0, created.stderr)
  assert.equal(run('chapter', 'my-draft', 'fog', 'В тумане').status, 0)
  const style = await resolveConfig(import.meta.filename, { editorconfig: false })
  for (const filename of ['first.ts', 'index.ts', 'fog.ts']) {
    const filepath = join(draft, filename)
    assert.ok(await check(readFileSync(filepath, 'utf8'), { ...style, filepath }), filename)
  }
  assert.notEqual(run('story', 'my-draft', 'Другая история').status, 0)
  assert.notEqual(run('chapter', 'my-draft', 'fog', 'Другая глава').status, 0)
  assert.notEqual(run('chapter', 'my-draft', '../bad', 'Ошибка').status, 0)
  const { story } = await import(pathToFileURL(join(draft, 'index.ts')).href)
  const { chapter } = await import(pathToFileURL(join(draft, 'fog.ts')).href)
  assert.equal(story.title, name)
  assert.equal(chapter.title, 'В тумане')
  assert.equal(story.chapters.length, 1)
  const book = createStory({ ...story, chapters: [...story.chapters, chapter] })
  const end = book.advance(book.begin())
  assert.equal(book.nextChapter(end)?.id, 'fog')
  assert.equal(book.chapterIndex(book.advance(end)), 1)
  assert.equal(findStory(story.id), undefined)
  assert.ok(!readFileSync(join(draft, 'index.ts'), 'utf8').includes('./fog.ts'))
})

await test('[AC-003-05] Каждое опубликованное прохождение можно продолжить новой главой', async (t) => {
  const { src, run } = workspace(t)
  for (const story of catalog) {
    const dir = join(src, 'stories', story.id)
    cpSync(join('src', 'stories', story.id), dir, { recursive: true })
    const result = run('chapter', story.id, 'test-sequel', 'Продолжение')
    assert.equal(result.status, 0, result.stderr)
    const { chapter } = await import(pathToFileURL(join(dir, 'test-sequel.ts')).href)
    const updated = createStory({ ...story, chapters: [...story.chapters, chapter] })
    for (const { game } of chapterRoutes(story)) {
      if (story.current(game).kind !== 'end' || story.nextChapter(game)) continue
      const loaded = updated.restore(JSON.stringify(game))!
      assert.deepEqual(loaded, game)
      const next = updated.advance(loaded)
      assert.deepEqual(next.path, [...game.path, chapter.start])
      assert.deepEqual(next.endings, game.endings)
      const scene = updated.current(next)
      assert.ok(scene.kind === 'line' && scene.art === story.cover)
      assert.deepEqual(updated.restore(JSON.stringify(next)), next)
      assert.equal(updated.chapterIndex(next), story.chapters.length)
    }
  }
})
