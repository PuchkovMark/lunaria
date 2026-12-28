import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Progress, Story } from '../engine.ts'
import { Cloud } from '../cloud/sync.ts'
import { readLocal, saveGame, saveActive } from '../device/storage.ts'

export function useProgress(selected?: Story) {
  const [local] = useState(readLocal)
  const [guest, setGuest] = useState(local.games)
  const [cloud] = useState(() => new Cloud())
  const account = useSyncExternalStore(cloud.subscribe, cloud.snapshot)
  useEffect(cloud.mount, [cloud])
  const games = account.user
    ? Object.fromEntries(Object.entries(account.slots).map(([id, slot]) => [id, slot.game]))
    : guest
  const game = selected ? (games[selected.id] ?? null) : null
  const [warning, warn] = useState(local.warning)
  const damaged = selected && !account.user && !game && local.damaged.includes(selected.id)
  useEffect(() => {
    if (damaged) warn('Сохранение повреждено. Можно начать заново.')
    else warn(local.warning)
    if (selected && !saveActive(selected.id))
      warn((message) => message || 'Не удалось сохранить выбор истории в браузере.')
  }, [selected, damaged, local.warning])

  function save(next: Progress) {
    if (account.user) return cloud.save(next)
    setGuest((previous) => ({ ...previous, [next.storyId]: next }))
    if (!saveGame(next)) warn('Не удалось сохранить прогресс. Он доступен до закрытия страницы.')
  }
  return { cloud, account, guest, games, game, warning, warn, save, initialPrefs: local.prefs }
}
export type ReadingProgress = ReturnType<typeof useProgress>
