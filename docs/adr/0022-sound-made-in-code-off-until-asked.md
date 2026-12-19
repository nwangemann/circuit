# 22. Sound, synthesised and off until asked

- Status: accepted
- Date: 2026-12-19
- Extends [ADR 3](0003-rendering-stack.md): no files are downloaded for it.

## Context

The circuit has an engine, a road, a tunnel, works to pass and jumps. Sound adds to them, but a page that makes noise on its own is rude, and a browser will not start audio before a gesture anyway. Sound files would add weight and requests (ADR 3).

## Options

- **Recorded samples.** Better timbre, but downloads and licences.
- **Sound on by default.** Refused by browsers, and unwelcome.
- **Synthesised in the Web Audio API, started by a switch.**

## Decision

Everything is made in code. `core/sound.ts` holds the numbers (`SOUND`) and the pure maths (engine pitch, the engine's cycle, road level, which work was passed, which tunnel frame). `src/audio/engine.ts` and `voices.ts` build the graph: two saws and a sub octave and filtered noise through a master gain and a compressor, a pluck at each tunnel frame, a chord for each work, a rising two-note whoop at take-off and a quiet slide whistle that follows the car's height in the air, a thump on landing, a lap chord, and a quiet voice for each of the two nearest AI cars, capped at 24 live oscillators.

`state/sound.ts` is the switch and the only code the shell holds: it imports the audio engine lazily on the first press of the Sound button or the `M` key, so the page creates no `AudioContext` before then, and sound is off at every visit. The tab being hidden suspends the context. No file, worker or `media-src` is used, so the Content Security Policy (ADR 18) is unchanged.

## Consequences

- The audio code is its own chunk, loaded on demand, and counted in the total budget (ADR 23).
- Sound follows the car's state, not time: it stops when the car stops and plays only while driving (or moving on the landing).
- The one thing that follows time is the engine's cycle (`engineCycle`), so a held throttle keeps changing without a sample or a random source. A first drift of a few cents was too small to hear, and a steady throttle still droned. The cycle is meant to be heard: under way, the pitch climbs four semitones through each gear and drops back at a change, with a short dip in level, at gear lengths of 3.3 to 5.6 s that never fall into an even beat; the filter sweeps 0.7 of an octave either way with its resonance moving between 0.8 and 4.5; a triangle an octave down breathes in and out; and the second saw's detune swings so the beat between the saws slows and quickens. The slow parts are each two sines at unrelated rates. At rest the pitch holds; only the tone moves.
- The levels were measured in the page (peak 0.56 with the master at 0.5, 0.59 with the drift, at most 16 oscillators live), not by ear.
