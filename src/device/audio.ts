import type { Settings } from './storage.ts'

import type { Mood } from '../story.ts'

type Loop = 'laguna' | 'ballo' | 'water'
type Track = Loop | 'bell'

// Amplitudes compensate for the different dynamics of the recordings.
const gain = { laguna: 1.6, ballo: 0.68, water: 5, bell: 2.4 }

export class Soundscape {
  private context?: AudioContext
  private cache = new Map<Track, Promise<AudioBuffer>>()
  private channels = new Map<Loop, GainNode>()
  private bell?: AudioBufferSourceNode
  private cue = 0

  private async load(name: Track) {
    let request = this.cache.get(name)
    if (!request) {
      const ctx = this.context!
      request = fetch('/audio/' + name + '.mp3').then(async (response) => {
        if (!response.ok) throw new Error('Звук недоступен')
        return ctx.decodeAudioData(await response.arrayBuffer())
      })
      this.cache.set(name, request)
      request.catch(() => this.cache.delete(name))
    }
    return request
  }

  async start() {
    // This call must happen synchronously inside the user's gesture.
    const ctx = (this.context ??= new AudioContext())
    await ctx.resume()
    await Promise.all(
      (['laguna', 'ballo', 'water'] as const).map(async (name) => {
        const buffer = await this.load(name)
        if (this.channels.has(name)) return
        const channel = ctx.createGain()
        channel.gain.value = 0
        channel.connect(ctx.destination)
        const source = ctx.createBufferSource()
        source.loop = true
        source.buffer = buffer
        source.connect(channel)
        source.start()
        this.channels.set(name, channel)
      }),
    )
  }

  mix(mood: Mood | null, prefs: Settings) {
    const ctx = this.context
    if (!ctx) return
    const values = {
      laguna: mood === 'dance' ? 0 : prefs.music,
      ballo: mood === 'dance' ? prefs.music : 0,
      water: mood === 'canal' ? prefs.effects : 0,
    }
    for (const [name, channel] of this.channels) {
      const level = prefs.muted || !mood ? 0 : (values[name] * gain[name]) / 100
      channel.gain.setTargetAtTime(level, ctx.currentTime, prefs.muted ? 0.013 : 0.32)
    }
    if (!mood || prefs.muted || !prefs.effects) this.stopChime()
  }

  stopChime() {
    this.cue++
    this.bell?.stop()
    this.bell = undefined
  }

  async chime(level: number) {
    const ctx = this.context
    if (!ctx || !level) return
    this.stopChime()
    const request = this.cue
    const buffer = await this.load('bell')
    if (request !== this.cue) return
    const volume = ctx.createGain()
    volume.gain.value = (level * gain.bell) / 100
    volume.connect(ctx.destination)
    const source = (this.bell = ctx.createBufferSource())
    source.buffer = buffer
    source.connect(volume)
    source.start()
  }

  async visibility(hidden: boolean) {
    if (hidden) await this.context?.suspend()
    else await this.context?.resume()
  }
}
