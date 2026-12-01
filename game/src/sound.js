// Void Lantern sound: tiny WebAudio bleeps synthesised in code, no audio
// files. The context is created on the first user gesture (browser rule),
// and every effect is a short oscillator sweep so nothing is ever loaded.

export function createSound() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx !== null) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freqFrom, freqTo, seconds, type, volume) {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds);
  }

  return {
    unlock() { ensure(); },
    shoot() { tone(880, 420, 0.07, 'square', 0.25); },
    kill() { tone(300, 60, 0.18, 'sawtooth', 0.5); },
    core() { tone(990, 1560, 0.09, 'sine', 0.45); },
    hurt() { tone(220, 40, 0.4, 'sawtooth', 0.7); },
    dash() { tone(500, 1100, 0.12, 'triangle', 0.35); },
    waveClear() { tone(660, 990, 0.16, 'triangle', 0.5); },
    extraLife() { tone(784, 1175, 0.22, 'sine', 0.55); },
    gameOver() { tone(392, 98, 0.7, 'triangle', 0.6); },
  };
}
