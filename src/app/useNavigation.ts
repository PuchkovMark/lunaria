import { useEffect, useEffectEvent, useReducer } from 'react'
import { findStory } from '../catalog.ts'
import type { Story } from '../engine.ts'
import { vkReturn } from '../cloud/sync.ts'
import { navigate, startAt, type Panel } from './navigation.ts'

function linkedStory() {
  return findStory(new URLSearchParams(location.search).get('story'))
}

export function useNavigation() {
  const [state, dispatch] = useReducer(navigate, undefined, () =>
    startAt(linkedStory(), vkReturn ? 'account' : null),
  )
  const { screen } = state
  useEffect(() => {
    const onHistoryChange = () => dispatch({ type: 'navigate', story: linkedStory() })
    window.addEventListener('popstate', onHistoryChange)
    return () => window.removeEventListener('popstate', onHistoryChange)
  }, [])
  function select(story: Story) {
    const url = new URL(location.href)
    url.searchParams.set('story', story.id)
    history.pushState({ fromLibrary: true }, '', url)
    dispatch({ type: 'navigate', story })
    window.scrollTo(0, 0)
  }
  function back() {
    if (screen.kind === 'catalog') return
    if (screen.kind !== 'replay') {
      if (history.state?.fromLibrary) return history.back()
      const url = new URL(location.href)
      url.searchParams.delete('story')
      history.replaceState(null, '', url)
    }
    dispatch({ type: 'back' })
  }
  return {
    ...state,
    home: screen.kind === 'catalog' || screen.kind === 'cover',
    select,
    back,
    open: (panel: Panel | null) => dispatch({ type: 'panel', panel }),
    close: () => dispatch({ type: 'close' }),
    read: () => dispatch({ type: 'read' }),
    replay: (movie: string) => dispatch({ type: 'replay', movie }),
    togglePause: () => dispatch({ type: 'pause' }),
  }
}
export type GameNavigation = ReturnType<typeof useNavigation>

export function useKeyboard(blocked: boolean, back: () => void, next?: () => void) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (blocked || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key === 'Escape') return back()
    if (!next) return
    if (e.key === 'ArrowRight' || ([' ', 'Enter'].includes(e.key) && e.target === document.body)) {
      e.preventDefault()
      next()
    }
  })
  useEffect(() => {
    function handle(event: KeyboardEvent) {
      onKey(event)
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
}
