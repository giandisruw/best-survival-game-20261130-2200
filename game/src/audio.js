// Procedural sounds, made with the Web Audio API and nothing else: no audio files,
// no network. Created lazily on the first user gesture, so a browser's autoplay
// policy never blocks the game from starting.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function noise(dur, vol, lowpass) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    gather() { noise(0.09, 0.25, 900); tone(320, 0.08, 'triangle', 0.12, 520); },
    build() { tone(180, 0.12, 'square', 0.1, 260); tone(360, 0.14, 'triangle', 0.1, 480); },
    eat() { tone(520, 0.1, 'sine', 0.14, 760); },
    swing() { noise(0.12, 0.12, 2400); },
    hit() { tone(140, 0.25, 'sawtooth', 0.2, 60); noise(0.15, 0.2, 500); },
    repel() { tone(220, 0.2, 'square', 0.12, 440); },
    dawn() { tone(392, 0.3, 'sine', 0.12); tone(523, 0.4, 'sine', 0.12); tone(659, 0.5, 'sine', 0.1); },
    night() { tone(110, 0.7, 'sawtooth', 0.1, 55); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.14), i * 130)); },
    over() { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.14), i * 170)); },
  };
}
