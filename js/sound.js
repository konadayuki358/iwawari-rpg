export class StoneSound {
  constructor() {
    this.context = null;
    this.buffers = new Map();
    this.voices = new Set();
    this.last = new Map();
    this.volume = 50;
    this.enabled = false;
    this.quiet = false;
    this.loading = null;
  }
  settings(enabled, volume) {
    this.enabled = enabled;
    this.volume = volume;
    if (this.master) this.master.gain.setTargetAtTime((volume/100)**1.7 * .78, this.context.currentTime, .009);
    if (!enabled || volume === 0) this.stop();
  }
  async unlock() {
    if (!this.enabled || this.quiet) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!this.context) {
        this.context = new Audio();
        const ctx = this.context;
        this.compressor = ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.ratio.value = 12;
        this.compressor.attack.value = .002;
        const limiter = ctx.createWaveShaper();
        limiter.curve = Float32Array.from({length:1025}, (_,i) => .8*Math.tanh((i/512-1)*1.8));
        this.master = ctx.createGain();
        this.master.gain.value = (this.volume/100)**1.7 * .78;
        this.compressor.connect(limiter).connect(this.master).connect(ctx.destination);
      }
      if (!this.loading) this.loading = Promise.all(['hit','golem','ui','wake'].map(async name => {
        if (this.buffers.has(name)) return;
        const response = await fetch(new URL('../sounds/'+name+'.wav', import.meta.url));
        if (!response.ok) throw Error('sound');
        this.buffers.set(name, await this.context.decodeAudioData(await response.arrayBuffer()));
      })).catch(() => { this.loading = null; });
      const resumed = this.context.state === 'running' ? null : this.context.resume();
      await Promise.all([this.loading, resumed]);
    } catch { /* Browser playback can require another foreground gesture. */ }
  }
  play(name) {
    const ctx = this.context;
    if (this.quiet || !this.enabled || !this.volume || !ctx || ctx.state !== 'running' || !this.buffers.has(name)) return;
    const t = ctx.currentTime;
    // Merge coincident sounds only. Every finger still gets its own growth and effect.
    if (t - (this.last.get(name) ?? -1) < .024 || this.voices.size >= 8) return;
    this.last.set(name,t);
    const src = ctx.createBufferSource();
    src.buffer = this.buffers.get(name);
    src.connect(this.compressor);
    this.voices.add(src);
    src.onended = () => { this.voices.delete(src); src.disconnect(); };
    src.start();
  }
  stop() {
    for (const src of this.voices) { try { src.stop(); } catch {} }
    this.voices.clear();
    this.last.clear();
  }
  silence(on) {
    this.quiet = on;
    if (on) {
      this.stop();
      if (this.context?.state === 'running') this.context.suspend().catch(() => {});
    } else if (this.context && this.enabled) this.unlock();
  }
}
