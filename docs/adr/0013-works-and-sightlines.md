# 13. Works are placed by what the chase camera shows, on flat ground

- Status: accepted
- Date: 2026-12-18

## Context

The lap had little to look at beyond the name on its hill: small signs along the straights that a driver passed in under a second, and on a phone not at all. A visitor drives a lap in about 23 seconds with the camera behind the car, looking along the road, so what they see of anything beside the track is what that camera shows, for as long as it shows it, at the size the window gives it. A work placed by eye can be large in the world and unreadable on the screen.

## Options

- **Place by eye and look at a few screenshots.** Quick, and how the first signs were placed. It missed the phone and the landscape window every time.
- **Place by a test of what the camera shows.** A pure function walks the lap with the chase camera at top speed and says how long a work is in frame, how much of the frame's height it fills and whether it ever hides the road.
- **Hills.** A crest built and driven as a trial looked and drove well and cost almost nothing to draw.

## Decision

- **A work earns its place by `sightline` (`src/core/sightline.ts`).** For a work as an upright rectangle it returns the seconds in frame, the largest share of the frame's height and the seconds it covers the road ahead or the interface's corners. It is run at three window shapes: desktop 16:9, a phone at 375 × 812 and a phone on its side at 812 × 375. A work passes at 2.5 s and 20% of the height on desktop and landscape and 1.5 s on the phone, with the road never hidden (`SIGHT_MINIMUM`, `earnsItsPlace`). The works' tests in `core/layout.test.ts` hold each to it.
- **Five rules hold for every work.**
  1. On the axis or over the road: it is in the camera's line of sight, not off to one side.
  2. Tall, few and far apart: each is large enough to read from a distance and has room round it.
  3. The road is a canvas: where paint will do, the work is paint.
  4. Motion is the medium: a work shows the car's presence (a flare as it passes, a ring from it, a pulse round the lap), and holds still under reduced motion.
  5. Never in the way: no collider within 3 m of the tarmac, nothing that hides a corner, a place area or its outline, nothing that flashes, and a still state under reduced motion.
- **The roles are paint, not objects.** The seven roles are their start years painted on the road, one mark each in lap order (`YEAR_MARKS`). Paint lies in the frame on every screen, so it needs no sightline test and no collider, and the lap passes the career in time order as ADR 10 sets out. Numbered boards beside the road, the first way the laps were marked, were in frame for 1 to 2 s on desktop and under 0.6 s on a phone, so they are gone. The career tower also carries each year in lit cubes, for a visitor looking at it rather than driving past.
- **The skills are one wall of type.** A line of 3 m letters along the road scored 2.3 s on desktop and filled 12% of a phone's height, and twelve names do not fit one line. Stacked as one 30 m poster outside the last corner, in 2 m capitals, the five names that fit whole score 4.6 s on desktop, 2.1 s on a phone and 5.1 s on its side. The low skill boards along the straights are gone.
- **The career tower stands in the south-west corner**, where the car points as it leaves the far sweep (6.3 s on desktop, 1.98 s on a phone, 6.7 s on its side, and never over the road). The infield's centre, the first idea, scores 1.6 s on desktop because the camera looks along the road and not across the infield. The field takes the infield, in the largest clear circle of grass, where it is seen across the road from the diagonal and the run to the tower.
- **There are no hills.** The wet tarmac draws the scene a second time, mirrored about one flat plane, and that mirror is the look's signature (ADR 12). On a slope the mirror smears into long vertical strokes, the trees, masts and the poster's posts that stand on it are buried, and every sightline assumes flat ground. A trial with one 4 m crest showed all three. The ground stays flat, and the jump (`core/jump.ts`) gives the lap its height instead.
- **Works wake up with the visit** (`core/works.ts`): each starts at 0.45 of its light and rises with the laps completed and the roles opened, and a pulse runs round them in lap order when a lap is completed. Nothing is stored between visits.

## Consequences

- A new work is added with a place in `core/layout.ts`, a sightline test at the three shapes, and a still state under reduced motion. A change to the chase camera, the interface's corners or the window shapes is checked against every work's test.
- The year marks and the tower slabs are not hidden from a visitor who only opens the roles from the dock: each lights fully once its role has been opened, so the career reads the same way on the road as in the panels.
- A visitor on a small phone sees the tower and the wall for under two seconds a lap. That is the minimum the test sets, and a longer view would need a bigger work or a different window.
- Anything placed beside the track must keep clear of the field, the tower, the wall and the tunnel's legs: the trees keep 6 m from each, and 54 of 60 remain.
