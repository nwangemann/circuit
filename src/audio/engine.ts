import {
  LAP_CHORD,
  SOUND,
  WORK_CHORDS,
  engineCycle,
  enginePitch,
  type EngineCycle,
  filterFor,
  roadGain,
  tunnelFrameAt,
  tunnelNote,
  whistleHz,
  workPassed,
} from '../core/sound.ts';
import { carPose } from '../state/carPose.ts';
import { lap } from '../state/lap.ts';
import { OTHERS_MAX, otherPoses, otherBodies } from '../state/otherCars.ts';
import { chord, otherVoice, pluck, thump, whoop, type OtherVoice } from './voices.ts';
import { currentRoute } from '../state/route.ts';
import { soundOn } from '../state/sound.ts';

/** The circuit's engine and road sound, made in code: no files, no worklet. */
interface Rig {
  ctx: AudioContext;
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  sub: OscillatorNode;
  subGain: GainNode;
  whistle: OscillatorNode;
  whistleGain: GainNode;
  engineGain: GainNode;
  filter: BiquadFilterNode;
  roadGain: GainNode;
  master: GainNode;
  others: (OtherVoice | null)[];
}

interface Seen {
  along: number;
  frame: number;
  airborne: boolean;
  laps: number;
  workAt: Map<string, number>;
}

const seen: Seen = { along: -1, frame: -1, airborne: false, laps: 0, workAt: new Map() };

let rig: Rig | null = null;
const cycle: EngineCycle = { pitch: 1, level: 1, filter: 1, q: 1, sub: 0, detune: 1 };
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
  // The sub octave: a triangle whose level breathes in and out.
  const sub = ctx.createOscillator();
  sub.type = 'triangle';
  const subGain = ctx.createGain();
  subGain.gain.value = 0;
  osc1.connect(engineGain);
  osc2.connect(engineGain);
  sub.connect(subGain).connect(engineGain);
  engineGain.connect(filter).connect(master);
  osc1.start();
  osc2.start();
  sub.start();

  // The slide whistle: silent until the car leaves the ground.
  const whistle = ctx.createOscillator();
  whistle.type = 'sine';
  const whistleGain = ctx.createGain();
  whistleGain.gain.value = 0;
  whistle.connect(whistleGain).connect(master);
  whistle.start();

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

  const others: (OtherVoice | null)[] = [];
  for (let i = 0; i < 2; i++) others.push(otherVoice(ctx, master));

  return {
    ctx,
    osc1,
    osc2,
    sub,
    subGain,
    whistle,
    whistleGain,
    engineGain,
    filter,
    roadGain: road,
    master,
    others,
  };
}

function events(r: Rig, now: number, active: boolean) {
  const { ctx, master } = r;
  const along = carPose.along;
  if (active) {
    const tf = tunnelFrameAt(along);
    if (tf !== seen.frame) {
      if (tf >= 0) pluck(ctx, master, tunnelNote(tf));
      seen.frame = tf;
    }
    if (seen.along >= 0 && Math.abs(along - seen.along) < 0.5) {
      const key = workPassed(seen.along, along);
      const steps = key ? WORK_CHORDS[key] : undefined;
      if (key && steps && now - (seen.workAt.get(key) ?? -10) >= 3) {
        seen.workAt.set(key, now);
        chord(ctx, master, steps);
      }
    }
    if (!seen.airborne && carPose.airborne) whoop(ctx, master);
    if (seen.airborne && !carPose.airborne) thump(ctx, master);
    if (lap.laps > seen.laps) chord(ctx, master, LAP_CHORD, 2);
  }
  seen.along = along;
  seen.airborne = carPose.airborne;
  seen.laps = lap.laps;

  // The two nearest AI cars on the circuit.
  const near: { i: number; d: number }[] = [];
  for (let i = 0; i < OTHERS_MAX; i++) {
    const b = otherBodies[i];
    if (!b?.on) continue;
    near.push({ i, d: Math.hypot(b.x - carPose.x, b.z - carPose.z) });
  }
  near.sort((a, b) => a.d - b.d);
  for (let k = 0; k < r.others.length; k++) {
    const v = r.others[k];
    const n = near[k];
    if (!v) continue;
    if (n && active) v.set(otherPoses[n.i]?.speed ?? 0, n.d, now);
    else v.set(0, Infinity, now);
  }
}

function tick() {
  frame = 0;
  if (!rig || !soundOn()) return;
  const { ctx } = rig;
  const now = ctx.currentTime;
  const space = currentRoute().space;
  const moving = Math.abs(carPose.speed) > 0.5;
  const active = space === 'drive' || (space === 'landing' && moving);
  // The gears climb and change, the tone sweeps and the sub breathes, so a steady throttle
  // never drones (ADR 22).
  engineCycle(now, carPose.speed, cycle);
  const f = enginePitch(carPose.speed) * (carPose.airborne ? 1.25 : 1) * cycle.pitch;
  rig.osc1.frequency.setTargetAtTime(f, now, 0.05);
  rig.osc2.frequency.setTargetAtTime(f * cycle.detune, now, 0.05);
  rig.sub.frequency.setTargetAtTime(f / 2, now, 0.05);
  rig.subGain.gain.setTargetAtTime(cycle.sub, now, 0.1);
  rig.filter.frequency.setTargetAtTime(
    filterFor(carPose.speed, carPose.boost) * cycle.filter,
    now,
    0.05,
  );
  rig.filter.Q.setTargetAtTime(cycle.q, now, 0.1);
  rig.engineGain.gain.setTargetAtTime(
    (active ? SOUND.engine.gain : SOUND.engine.idle) * cycle.level,
    now,
    0.05,
  );
  // The slide whistle follows the car's height while it is in the air.
  const flying = active && carPose.airborne;
  rig.whistle.frequency.setTargetAtTime(whistleHz(carPose.y), now, 0.03);
  rig.whistleGain.gain.setTargetAtTime(
    flying ? SOUND.jump.whistle.gain : 0,
    now,
    flying ? 0.08 : 0.04,
  );
  rig.roadGain.gain.setTargetAtTime(
    active ? roadGain(carPose.speed, carPose.surface) : 0,
    now,
    0.05,
  );
  events(rig, now, active);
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
