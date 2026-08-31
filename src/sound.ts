const NOISE_SECONDS = 0.4

export class SoundKit {
  private context: AudioContext | null = null
  private noise: AudioBuffer | null = null
  private master: GainNode | null = null

  enabled = true

  private ensure(): AudioContext | null {
    if (!this.enabled) return null
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.master = this.context.createGain()
        this.master.gain.value = 0.9
        this.master.connect(this.context.destination)
        const frames = Math.floor(this.context.sampleRate * NOISE_SECONDS)
        const buffer = this.context.createBuffer(1, frames, this.context.sampleRate)
        const channel = buffer.getChannelData(0)
        for (let i = 0; i < frames; i += 1) {
          channel[i] = Math.random() * 2 - 1
        }
        this.noise = buffer
      }
      if (this.context.state === 'suspended') void this.context.resume()
      return this.context
    } catch {
      return null
    }
  }

  /** Browsers only allow audio to start from a user gesture. */
  unlock() {
    this.ensure()
  }

  /** Metallic knock produced when two magnet bodies bump into each other. */
  clack(impact: number, mass: number) {
    const context = this.ensure()
    if (!context || !this.noise || !this.master) return
    const now = context.currentTime
    const loudness = Math.min(0.34, 0.035 + impact * 0.00042)
    const pitch = 2100 / Math.pow(mass, 0.32)

    const body = context.createBufferSource()
    body.buffer = this.noise
    body.playbackRate.value = 0.8 + Math.random() * 0.4
    const bandpass = context.createBiquadFilter()
    bandpass.type = 'bandpass'
    bandpass.frequency.value = pitch
    bandpass.Q.value = 1.4
    const click = context.createGain()
    click.gain.setValueAtTime(loudness, now)
    click.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)
    body.connect(bandpass).connect(click).connect(this.master)
    body.start(now, Math.random() * 0.2, 0.07)

    const thud = context.createOscillator()
    const thudGain = context.createGain()
    thud.type = 'triangle'
    thud.frequency.setValueAtTime(190 / Math.pow(mass, 0.3), now)
    thud.frequency.exponentialRampToValueAtTime(58, now + 0.09)
    thudGain.gain.setValueAtTime(loudness * 0.7, now)
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1)
    thud.connect(thudGain).connect(this.master)
    thud.start(now)
    thud.stop(now + 0.11)
  }

  /** Bright click plus a low pull, used when opposite poles lock together. */
  snap(strength: number) {
    const context = this.ensure()
    if (!context || !this.noise || !this.master) return
    const now = context.currentTime

    const tick = context.createBufferSource()
    tick.buffer = this.noise
    const highpass = context.createBiquadFilter()
    highpass.type = 'highpass'
    highpass.frequency.value = 2600
    const tickGain = context.createGain()
    tickGain.gain.setValueAtTime(0.2, now)
    tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04)
    tick.connect(highpass).connect(tickGain).connect(this.master)
    tick.start(now, Math.random() * 0.2, 0.05)

    const pull = context.createOscillator()
    const pullGain = context.createGain()
    pull.type = 'sine'
    pull.frequency.setValueAtTime(520 - strength * 26, now)
    pull.frequency.exponentialRampToValueAtTime(150, now + 0.1)
    pullGain.gain.setValueAtTime(0.0001, now)
    pullGain.gain.exponentialRampToValueAtTime(0.19, now + 0.01)
    pullGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
    pull.connect(pullGain).connect(this.master)
    pull.start(now)
    pull.stop(now + 0.17)
  }

  /** Airy sweep for magnets that shove each other away. */
  repel(strength: number) {
    const context = this.ensure()
    if (!context || !this.noise || !this.master) return
    const now = context.currentTime
    const source = context.createBufferSource()
    source.buffer = this.noise
    const bandpass = context.createBiquadFilter()
    bandpass.type = 'bandpass'
    bandpass.frequency.setValueAtTime(340, now)
    bandpass.frequency.exponentialRampToValueAtTime(1150 + strength * 60, now + 0.18)
    bandpass.Q.value = 3.2
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.05)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2)
    source.connect(bandpass).connect(gain).connect(this.master)
    source.start(now, Math.random() * 0.15, 0.22)
  }
}
