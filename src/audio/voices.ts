import { SOUND, noteHz, otherGain, enginePitch, whoopHz } from '../core/sound.ts';

/** At most this many oscillators are alive at once. */
export const MAX_VOICES = 24;

let alive = 0;

/** How many oscillators the short sounds and the AI cars hold now. */
export function voiceCount(): number {
  return alive;
}

function claim(count: number): boolean {
  if (alive + count > MAX_VOICES) return false;
  alive += count;
  return true;
}

function release(osc: OscillatorNode, count = 1) {
  osc.addEventListener('ended', () => {
    alive -= count;
    osc.disconnect();
  });
}

/** A short triangle pluck at `hz`. */
export function pluck(ctx: AudioContext, out: AudioNode, hz: number): void {
  if (!claim(1)) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(SOUND.pluck.gain, now + 0.005);
  gain.gain.linearRampToValueAtTime(0, now + 0.005 + SOUND.pluck.seconds);
  osc.connect(gain).connect(out);
  release(osc);
  osc.start(now);
  osc.stop(now + 0.01 + SOUND.pluck.seconds);
}

/** A chord of triangle voices on scale `steps`; `releaseScale` stretches the release. */
export function chord(
  ctx: AudioContext,
  out: AudioNode,
  steps: readonly number[],
  releaseScale = 1,
): void {
  const { attack, release: rel, gain: peak } = SOUND.chord;
  const end = rel * releaseScale;
  for (const step of steps) {
    if (!claim(1)) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = noteHz(step);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.linearRampToValueAtTime(0, now + attack + end);
    osc.connect(gain).connect(out);
    release(osc);
    osc.start(now);
    osc.stop(now + attack + end + 0.05);
  }
}

/** The landing thump: a sine falling in pitch. */
export function thump(ctx: AudioContext, out: AudioNode): void {
  if (!claim(1)) return;
  const now = ctx.currentTime;
  const { from, to, seconds, gain: peak } = SOUND.thump;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.linearRampToValueAtTime(to, now + seconds);
  gain.gain.setValueAtTime(peak, now);
  gain.gain.linearRampToValueAtTime(0, now + seconds);
  osc.connect(gain).connect(out);
  release(osc);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

/** The take-off whoop: two triangles a fifth apart, gliding up an octave. */
export function whoop(ctx: AudioContext, out: AudioNode): void {
  const { seconds, attack, gain: peak } = SOUND.jump.whoop;
  for (const fifth of [false, true]) {
    if (!claim(1)) return;
    const now = ctx.currentTime;
    const [from, to] = whoopHz(fifth);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + seconds);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(fifth ? peak * 0.6 : peak, now + attack);
    gain.gain.linearRampToValueAtTime(0, now + seconds + 0.08);
    osc.connect(gain).connect(out);
    release(osc);
    osc.start(now);
    osc.stop(now + seconds + 0.1);
  }
}

/** A standing voice for an AI car, made once; its gain and pitch move each frame. */
export interface OtherVoice {
  set(speed: number, distance: number, now: number): void;
}

export function otherVoice(ctx: AudioContext, out: AudioNode): OtherVoice | null {
  if (!claim(1)) return null;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  filter.type = 'lowpass';
  filter.frequency.value = 600;
  gain.gain.value = 0;
  osc.connect(filter).connect(gain).connect(out);
  osc.start();
  return {
    set(speed, distance, now) {
      osc.frequency.setTargetAtTime(enginePitch(speed) * 0.75, now, 0.05);
      gain.gain.setTargetAtTime(otherGain(distance), now, 0.05);
    },
  };
}
