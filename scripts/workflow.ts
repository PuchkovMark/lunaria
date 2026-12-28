import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'

const stages = ['task', 'plan', 'impl-plan'] as const
type Stage = (typeof stages)[number]
const names = { task: 'Задача', plan: 'План фичи', 'impl-plan': 'План реализации' }
type RecordFile = { title: string; status: string; path: string; archived: boolean }
type Task = { file: string; docs: Partial<Record<Stage, RecordFile>> }

function field(text: string, name: string, path: string) {
  const prefix = '- ' + name + ': '
  const lines = text.split(/\r?\n/).filter((line) => line.startsWith(prefix))
  const value = lines[0]?.slice(prefix.length).trim()
  if (lines.length !== 1 || !value) throw new Error(path + ' — проверь поле «' + name + '»')
  return value
}

function inventory() {
  const tasks = new Map<string, Task>()
  for (const stage of stages) {
    const dir = 'docs/' + stage + 's/'
    for (const path of globSync([dir + '*.md', dir + 'completed/*.md'])) {
      const file = basename(path)
      const number = file.match(/^(\d{3,})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/)?.[1]
      if (!number || number !== String(Number(number)).padStart(3, '0') || Number(number) < 1)
        throw new Error('Некорректный номер или имя ' + path)
      const task: Task = tasks.get(number) ?? { file, docs: {} }
      if (task.file !== file || task.docs[stage]) throw new Error(path + ' — занят номер ' + number)
      const src = readFileSync(path, 'utf8')
      if (field(src, 'Номер', path) !== number)
        throw new Error(path + ' — номер не совпадает с именем файла')
      const status = field(src, 'Статус', path)
      const archived = path.includes('/completed/')
      const date = field(src, 'Дата завершения', path)
      if (
        archived
          ? status !== 'выполнено' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
          : !['черновик', 'утверждено'].includes(status) || date !== '—'
      )
        throw new Error(path + ' — проверь статус, дату завершения и каталог')
      task.docs[stage] = { title: field(src, 'Название', path), status, path, archived }
      tasks.set(number, task)
    }
  }
  for (const task of tasks.values()) {
    const { docs, file } = task
    if (!docs.task) throw new Error(file + ' — отсутствует задача')
    if (Object.values(docs).some((doc) => doc.archived)) {
      if (!stages.every((stage) => docs[stage]?.archived))
        throw new Error(file + ' — перенеси все три документа вместе')
    } else if (docs['impl-plan']) requireApproval(task, 'plan')
    else if (docs.plan) requireApproval(task, 'task')
  }
  return tasks
}

function requireApproval(task: Task, through: Stage) {
  for (const stage of stages) {
    if (task.docs[stage]?.status !== 'утверждено')
      throw new Error(
        task.file + ' — нужно подтверждение человека для документа «' + names[stage] + '»',
      )
    if (stage === through) return
  }
}

function write(stage: Stage, number: string, file: string, title: string) {
  const dir = 'docs/' + stage + 's'
  const links = ['[Дорожная карта](../roadmap.md)']
  for (const prior of stages.slice(0, stages.indexOf(stage)))
    links.push('[' + names[prior] + '](../' + prior + 's/' + file + ')')
  const template = readFileSync('docs/templates/' + stage + '.md', 'utf8')
  const values: Record<string, string> = {
    number,
    title,
    date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' }),
    links: links.join(' · '),
  }
  const draft = template.replace(/{{(\w+)}}/g, (_, key: string) => values[key]!)
  mkdirSync(dir, { recursive: true })
  const path = dir + '/' + file
  writeFileSync(path, draft, { flag: 'wx' })
  console.log('Создан черновик', path)
}

function main() {
  const [action, id = '', ...rest] = process.argv.slice(2)
  const tasks = inventory()
  if (action === 'check' && !id) {
    console.log('Порядок согласования и архив проверены. Задач —', tasks.size)
    return
  }
  if (action === 'task') {
    const title = rest.join(' ').trim()
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !title || /[\r\n]/.test(title))
      throw new Error('Пример команды — npm run task:new -- library "Меню"')
    const number = String(1 + Math.max(0, ...[...tasks.keys()].map(Number))).padStart(3, '0')
    return write(action, number, number + '-' + id + '.md', title)
  }
  const task = tasks.get(id)
  if (!task?.docs.task || task.docs.task.archived)
    throw new Error('Нет активной задачи с номером ' + id)
  if (action === 'check') {
    requireApproval(task, 'impl-plan')
    console.log('Три статуса проверены для', task.file)
    return
  }
  if (action !== 'plan' && action !== 'impl-plan') throw new Error('Неизвестный этап')
  requireApproval(task, action === 'plan' ? 'task' : 'plan')
  if (task.docs[action]) throw new Error('Уже существует ' + task.docs[action].path)
  write(action, id, task.file, task.docs.task.title)
}

try {
  main()
} catch (error) {
  process.exitCode = 1
  console.error(error instanceof Error ? error.message : error)
}
