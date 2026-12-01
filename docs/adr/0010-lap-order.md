# 10. Laps counted in time, opening at the last

- Status: accepted
- Date: 2026-12-01

## Context

The career is seven stops shown as laps, with numbered boards round the circuit, markers on a lap chart, start lamps and a "Lap 3 of 7" line. The rule for the site is that whatever is shown first is the most recent, most relevant experience. Until now that rule also set the numbering: lap 1 was the current role and the laps went back in time, so driving a lap passed the career backwards and the current role, the end of the story, was its start.

## Options

- **Lap 1 is the current role.** The first thing shown is lap 1, but the laps run against time, which reads oddly on a circuit, where laps add up.
- **Lap 1 is the first role, and Career opens at lap 1.** The numbers run with time, but the reader starts at the oldest, least relevant role.
- **Lap 1 is the first role, and Career opens at the last lap.** The numbers run with time, and the current role is both the last lap and the first thing shown.

## Decision

- Laps are counted in the order they happened: lap 1 is the first role and lap 7 the current one, the same order as `src/content` (`LAP_ORDER` in `src/state/known.ts`). The lap boards, the lap chart, the start lamps, the garage's screens and the status line all count this way.
- Career still opens at the current role: a bare address, the dock, the `2` key, the mini-map, a click on the garage and parking in it open lap 7 of 7. Previous goes back in time; Next is off at the last lap and Previous at the first.
- The lists a reader scans keep the current role at the top: the Career overview's list and the plain resume.

## Consequences

- Driving a lap passes the career in order and finishes at the current role.
- The first view lights all seven start lamps, since the current role is the last lap.
- `src/content` and the lap order are now the same order, so nothing reverses the content for the scene; only the two lists turn it round.
