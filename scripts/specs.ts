import { globSync, readFileSync, writeFileSync } from 'node:fs'

function specs() {
  const files = globSync('specs/*.md').filter(
    (file) => !['specs/_template.md', 'specs/README.md'].includes(file),
  )
  return files.map((file) => {
    const match = file.match(/^specs\/(\d{3,})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/)
    if (!match) throw new Error(file + ' — требуется имя вида 001-short-name.md')
    return { file, id: match[1]!, slug: match[2]! }
  })
}

function create(slug: string | undefined, title: string) {
  if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !title || /[\r\n]/.test(title)) {
    throw new Error('Использование: npm run spec:new -- short-name "Название задачи"')
  }
  const files = specs()
  if (files.some((spec) => spec.slug === slug)) {
    throw new Error('Спецификация с таким именем уже существует: ' + slug)
  }
  const last = Math.max(0, ...files.map((spec) => Number(spec.id)))
  const id = String(last + 1).padStart(3, '0')
  const file = 'specs/' + id + '-' + slug + '.md'
  const template = readFileSync('specs/_template.md', 'utf8')
  writeFileSync(
    file,
    template.replaceAll('{{id}}', id).replace('{{title}}', () => title),
    { flag: 'wx' },
  )
  console.log('Создана спецификация', file)
}

function check() {
  const ids = new Set<string>()
  const criteria = new Map<string, boolean>()
  const evidence = new Set<string>()
  const errors: string[] = []
  for (const { file, id } of specs()) {
    if (ids.has(id)) errors.push(file + ' — номер ' + id + ' уже занят')
    ids.add(id)
    const before = criteria.size
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (line.startsWith('- Вручную AC-')) {
        const manual = line.match(/^- Вручную (AC-\d+-\d+) — \S/)?.[1]
        if (manual?.startsWith('AC-' + id + '-')) evidence.add(manual)
        else errors.push(file + ' — проверь запись ручного результата ' + line)
      }
      if (!/^- \[.\] AC-/.test(line)) continue
      const match = line.match(/^- \[([ xX])\] (AC-\d{3,}-\d{2,}) \S/)
      const key = match?.[2]
      if (!match || !key?.startsWith('AC-' + id + '-') || criteria.has(key)) {
        errors.push(file + ' — неверный или повторный критерий ' + line)
        continue
      }
      criteria.set(key, match[1] !== ' ')
    }
    if (criteria.size === before) errors.push(file + ' — нужны критерии приёмки')
  }
  if (!ids.size) errors.push('В specs/ нет спецификаций')
  for (const file of globSync(['tests/*.test.ts', 'tests/**/*.spec.ts'])) {
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(/^\s*(?:await\s+)?test\(\s*['"]\[(AC-[\d-]+)\]/gm))
      evidence.add(match[1]!)
  }
  for (const key of evidence) {
    if (!criteria.has(key)) errors.push(key + ' — проверка без критерия')
  }
  for (const [key, checked] of criteria) {
    if (checked && !evidence.has(key))
      errors.push(key + ' — нет метки в тесте или результата ручной проверки')
  }
  if (errors.length) throw new Error(errors.join('\n'))
  const done = [...criteria.values()].filter(Boolean).length
  console.log('Спецификаций', ids.size, '· Выполнено критериев', done, 'из', criteria.size)
}

try {
  const [action, slug, ...title] = process.argv.slice(2)
  if (action === 'new') create(slug, title.join(' ').trim())
  else if (action === 'check') check()
  else throw new Error('Используй npm run spec:new или npm run spec:check')
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
