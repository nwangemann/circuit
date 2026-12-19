import { SOUND, enginePitch, filterFor, roadGain } from '../core/sound.ts';
import { carPose } from '../state/carPose.ts';
import { currentRoute } from '../state/route.ts';
import { soundOn } from '../state/sound.ts';

/** The circuit's engine and road sound, made in code: no files, no worklet. */
interface Rig {
  ctx: AudioContext;
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  engineGain: GainNode;
  filter: BiquadFilterNode;
  roadGain: GainNode;
}

let rig: Rig | null = null;
let frame = 0;

function build(): Rig {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = SOUND.master;
  const compressor = ctx.createDynamicsCompressor();
  master.connect(compressor).connect(ctx.destination);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'sawtooth';
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  osc1.connect(engineGain);
  osc2.connect(engineGain);
  engineGain.connect(filter).connect(master);
  osc1.start();
  osc2.start();

  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = SOUND.road.centre;
  const road = ctx.createGain();
  road.gain.value = 0;
  noise.connect(band).connect(road).connect(master);
  noise.start();

  return { ctx, osc1, osc2, engineGain, filter, roadGain: road };
}

function tick() {
  frame = 0;
  if (!rig || !soundOn()) return;
  const { ctx } = rig;
  const now = ctx.currentTime;
  const space = currentRoute().space;
  const moving = Math.abs(carPose.speed) > 0.5;
  const active = space === 'drive' || (space === 'landing' && moving);
  const f = enginePitch(carPose.speed);
  rig.osc1.frequency.setTargetAtTime(f, now, 0.05);
  rig.osc2.frequency.setTargetAtTime(f * SOUND.engine.detune, now, 0.05);
  rig.filter.frequency.setTargetAtTime(filterFor(carPose.speed, carPose.boost), now, 0.05);
  rig.engineGain.gain.setTargetAtTime(active ? SOUND.engine.gain : SOUND.engine.idle, now, 0.05);
  rig.roadGain.gain.setTargetAtTime(
    active ? roadGain(carPose.speed, carPose.surface) : 0,
    now,
    0.05,
  );
  frame = requestAnimationFrame(tick);
}

function onVisibility() {
  if (!rig) return;
  if (document.hidden) void rig.ctx.suspend();
  else if (soundOn()) resume();
}

/** Makes the audio context (the first time) and runs the loop. */
export function start(): void {
  if (!rig) {
    rig = build();
    document.addEventListener('visibilitychange', onVisibility);
  }
  resume();
}

export function resume(): void {
  if (!rig || document.hidden) return;
  void rig.ctx.resume();
  if (!frame) frame = requestAnimationFrame(tick);
}

export function suspend(): void {
  if (!rig) return;
  cancelAnimationFrame(frame);
  frame = 0;
  void rig.ctx.suspend();
}
