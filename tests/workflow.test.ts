import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

function workspace(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'lunaria-sdd-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  cpSync('docs/templates', join(cwd, 'docs/templates'), { recursive: true })
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [resolve('scripts/workflow.ts'), ...args], {
      cwd,
      encoding: 'utf8',
    })
  const file = (dir: string) => join(cwd, 'docs', dir, '001-library.md')
  function status(dir: string, next: string) {
    const path = file(dir)
    const src = readFileSync(path, 'utf8').replace(/^- Статус: .+$/m, '- Статус: ' + next)
    writeFileSync(
      path,
      next === 'выполнено' ? src.replace('Дата завершения: —', 'Дата завершения: 2026-12-28') : src,
    )
  }
  return { run, file, status }
}

await test('SDD требует отдельного утверждения задачи и каждого плана', (t) => {
  const { run, file, status } = workspace(t)
  assert.equal(run('task', '../bad', 'Проверка').status, 1)
  assert.equal(run('task', 'library', 'Меню').status, 0)
  assert.equal(run('plan', '001').status, 1)
  status('tasks', 'утверждено')
  assert.equal(run('plan', '001').status, 0)
  assert.equal(run('plan', '001').status, 1)
  assert.equal(run('impl-plan', '001').status, 1)
  status('plans', 'утверждено')
  assert.equal(run('impl-plan', '001').status, 0)
  assert.match(readFileSync(file('impl-plans'), 'utf8'), /Статус: черновик/)
  assert.equal(run('check').status, 0)
  assert.equal(run('check', '001').status, 1)
  status('impl-plans', 'утверждено')
  assert.equal(run('check', '001').status, 0)
  status('tasks', 'черновик')
  assert.equal(run('check').status, 1)
})
await test('SDD проверяет целостность архива и не переиспользует завершённые номера', (t) => {
  const { run, file, status } = workspace(t)
  for (const [action, dir] of [
    ['task', 'tasks'],
    ['plan', 'plans'],
    ['impl-plan', 'impl-plans'],
  ] as const) {
    assert.equal(run(action, ...(action === 'task' ? ['library', 'Каталог'] : ['001'])).status, 0)
    status(dir, 'утверждено')
  }
  for (const dir of ['tasks', 'plans', 'impl-plans']) {
    status(dir, 'выполнено')
    mkdirSync(join(file(dir), '../completed'), { recursive: true })
    renameSync(file(dir), file(dir + '/completed'))
    if (dir === 'tasks') assert.equal(run('check').status, 1)
  }
  assert.equal(run('check').status, 0)
  assert.equal(run('check', '001').status, 1)
  assert.equal(run('plan', '001').status, 1)
  assert.match(run('task', 'story', 'Новая история').stdout, /002-story.md/)
})
