import { ChevronRight, X } from 'lucide-react'
import { conflict, description } from '../cloud/sync.ts'
import { inVK } from '../device/platform.ts'
import { useDevice } from '../device/useDevice.ts'
import type { Progress } from '../engine.ts'
import { Library, StoryCover } from '../library/Library.tsx'
import { chapterStatus } from '../library/status.ts'
import { Reader } from '../reader/Reader.tsx'
import { Air, Backdrop, Movie } from '../reader/Stage.tsx'
import { Header } from './Header.tsx'
import { Panels } from './Panels.tsx'
import { useKeyboard, useNavigation } from './useNavigation.ts'
import { useProgress } from './useProgress.ts'

export function App() {
  const nav = useNavigation()
  const { screen, home, panel, open, stopped } = nav
  const story = screen.kind === 'catalog' ? undefined : screen.story
  const progress = useProgress(story)
  const { game, games, account, warning, warn } = progress
  const scene =
    screen.kind === 'replay'
      ? screen.story.scenes[screen.movie]
      : screen.kind === 'reader' && game
        ? screen.story.current(game)
        : null
  const art = scene && scene.kind !== 'movie' ? scene.art : story?.cover
  const isMovie = scene?.kind === 'movie'
  const mood = isMovie ? scene.mood : !scene ? 'canal' : (story?.moods[scene.art] ?? 'palace')
  const roses = story?.roses
  const showRoses =
    !!roses && (roses.moods.includes(mood) || (!isMovie && !!art && roses.art.includes(art)))
  const device = useDevice(progress.initialPrefs, isMovie && scene.video ? null : mood, warn)
  const { prefs, hidden, sound, still, enable } = device
  function go(next: Progress) {
    progress.save(next)
    nav.read()
    if (!prefs.muted) enable()
  }
  function play() {
    if (!story) return
    if (!game) return go(story.begin())
    switch (chapterStatus(story, game).action) {
      case 'restart':
        return open({ from: 'cover', game, owner: account.user?.id })
      case 'next':
        return go(story.advance(game))
      case 'resume':
        return go(game)
    }
  }
  function playMovie(id: string) {
    if (!prefs.muted) enable()
    nav.replay(id)
  }
  function leaveMovie() {
    if (screen.kind === 'replay') return nav.back()
    if (story && game) go(story.advance(game))
  }
  useKeyboard(
    !!panel,
    nav.back,
    scene?.kind === 'line' && game && story ? () => go(story.advance(game)) : undefined,
  )
  const classes = [
    screen.kind === 'catalog' ? 'catalog' : home ? 'home' : 'reading',
    isMovie ? 'film' : '',
    still ? 'still' : '',
    prefs.large ? 'large' : '',
    inVK ? 'embedded' : '',
    hidden ? 'paused' : '',
  ].join(' ')
  return (
    <main className={classes}>
      {art && !isMovie && <Backdrop art={art} />}
      <div className="shade" />
      <Air paused={still || hidden || !!panel || (isMovie && stopped)} roses={showRoses} />

      <Header nav={nav} device={device} user={account.user} isMovie={isMovie} />
      {screen.kind === 'catalog' && (
        <Library games={games} select={nav.select} focusId={screen.focusId} />
      )}
      {screen.kind === 'cover' && (
        <StoryCover story={screen.story} game={game} play={play} open={open} />
      )}
      {isMovie && (
        <Movie
          key={JSON.stringify([
            story?.id,
            account.user?.id,
            screen.kind,
            scene.video ?? scene.title,
          ])}
          scene={scene}
          onExit={leaveMovie}
          stopped={stopped}
          togglePause={nav.togglePause}
          frozen={hidden || !!panel}
          still={still}
          sound={sound}
          bellVolume={prefs.muted ? 0 : prefs.effects}
        />
      )}

      {screen.kind === 'reader' && game && !isMovie && (
        <Reader
          story={screen.story}
          game={game}
          go={go}
          openGallery={() => open('gallery')}
          toMenu={nav.back}
        />
      )}
      {home && !warning && !panel && (conflict(account) || account.connection === 'expired') && (
        <button className="warning" onClick={() => open('account')}>
          {description(account)} <ChevronRight />
        </button>
      )}
      {warning && (
        <div className="warning" role="alert">
          {warning}
          <button aria-label="Скрыть сообщение" onClick={() => warn('')}>
            <X />
          </button>
        </div>
      )}

      <Panels
        nav={nav}
        device={device}
        progress={progress}
        go={go}
        play={play}
        playMovie={playMovie}
      />
    </main>
  )
}
