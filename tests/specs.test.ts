import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'

function workspace(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'lunaria-specs-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(join(cwd, 'specs'))
  mkdirSync(join(cwd, 'tests'))
  copyFileSync('specs/_template.md', join(cwd, 'specs/_template.md'))
  return {
    file: (path: string) => join(cwd, path),
    run: (...args: string[]) =>
      spawnSync(process.execPath, [resolve('scripts/specs.ts'), ...args], {
        cwd,
        encoding: 'utf8',
      }),
  }
}

await test('Новая спецификация получает следующий номер и не перезаписывает существующую', (t) => {
  const { run, file } = workspace(t)
  writeFileSync(file('specs/003-start.md'), '- [ ] AC-003-01 Начало')
  const result = run('new', 'new-branch', 'Другая развязка')
  assert.equal(result.status, 0, result.stderr)
  const created = file('specs/004-new-branch.md')
  const draft = readFileSync(created, 'utf8')
  assert.ok(draft.includes('Другая развязка') && draft.includes('AC-004-01'))
  assert.equal(run('new', 'new-branch', 'Замена').status, 1)
  assert.equal(run('new', '../escape', 'Выход').status, 1)
  assert.equal(readFileSync(created, 'utf8'), draft)
  assert.equal(run('check').status, 0)
})

await test('Критерий закрывается с меткой теста или ручным результатом, посторонние и повторные ID отклоняются', (t) => {
  const { run, file } = workspace(t)
  const spec = file('specs/001-replay.md')
  const criteria = '- [x] AC-001-01 Повтор сохраняет прогресс\n- [x] AC-001-02 Текст виден\n'
  writeFileSync(spec, criteria)
  assert.equal(run('check').status, 1)
  writeFileSync(file('tests/replay.spec.ts'), "test('[AC-001-01] Повтор', () => {})")
  assert.match(run('check').stderr, /AC-001-02/)
  writeFileSync(spec, criteria + '- Вручную AC-001-02 — На 390×844 видна вся реплика.')
  assert.equal(run('check').status, 0)
  writeFileSync(file('tests/state.test.ts'), "test('[AC-003-01] Лишний', () => {})")
  assert.match(run('check').stderr, /AC-003-01/)
  writeFileSync(file('tests/state.test.ts'), "test('[AC-001-02] Размер', () => {})")
  writeFileSync(spec, criteria + '- [ ] AC-001-01 Дубль')
  assert.match(run('check').stderr, /AC-001-01/)
})
