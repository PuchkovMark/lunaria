import { Download } from 'lucide-react'
import { inVK } from './platform.ts'
import type { Settings } from './storage.ts'

export function Options({
  prefs,
  change,
  prompt,
  offline,
  motionReduced,
}: {
  prefs: Settings
  change: (s: Partial<Settings>) => void
  prompt: (() => void) | null
  offline: string
  motionReduced: boolean
}) {
  return (
    <>
      {(['music', 'effects'] as const).map((key) => (
        <label className="range" key={key}>
          {key === 'music' ? 'Музыка' : 'Звуки окружения'}
          <span>{prefs[key]}%</span>
          <input
            type="range"
            aria-label={key === 'music' ? 'Музыка' : 'Звуки окружения'}
            value={prefs[key]}
            min="0"
            max="100"
            onChange={(e) => change({ [key]: e.target.valueAsNumber, muted: false })}
          />
        </label>
      ))}
      {(['muted', 'large', 'still'] as const).map((key) => (
        <label className="row" key={key}>
          {{ muted: 'Без звука', large: 'Крупный текст', still: 'Меньше движения' }[key]}
          <input
            type="checkbox"
            role="switch"
            checked={prefs[key] || (key === 'still' && motionReduced)}
            disabled={key === 'still' && motionReduced}
            onChange={(e) => change({ [key]: e.target.checked })}
          />
        </label>
      ))}
      {(prefs.still || motionReduced) && (
        <p className="fine">{motionReduced && 'Включено в системе. '}Кадры сменяются по нажатию.</p>
      )}
      {!inVK && (
        <p className="fine" role="status">
          {offline}
        </p>
      )}
      {!inVK && prompt && (
        <button className="outline" onClick={prompt}>
          <Download /> Установить игру
        </button>
      )}
    </>
  )
}
