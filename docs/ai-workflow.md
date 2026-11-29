# How circuit is built with an AI agent

circuit is written by an AI coding agent (Claude Code), steered by a person.

- [The world document](world.md) is the design: the map, each object, the controls and the look. Scene work follows it, and it changes in the same commit as the scene.
- The roadmap is a list of session-sized steps kept as working notes outside the repository. Each step names its files and what "done" means. Every size, position and colour is decided before the step that draws it.
- [`AGENTS.md`](../AGENTS.md) holds the rules every change follows, and [`CLAUDE.md`](../CLAUDE.md) the routine for a session. A [project skill](../.claude/skills/circuit-dev/SKILL.md) records how to run, check and preview the project, and the tool behaviour that has caught the agent out before.
- Decisions that shape the code are written down as [ADRs](adr/) before the code that depends on them.
- Proven files are copied from the sibling projects with their tests, then adapted, instead of being rewritten.
- The pre-commit hook runs `npm run check`, so a commit that fails the checks does not land.

The work is split by difficulty. A more capable model made the decisions first: the design, the numbers, and the order of the steps. Smaller models then build step by step against those fixed points, which keeps each step short and checkable. The steps that everything else rests on (the track, the car's motion, the camera) go back to the more capable model.

The agent checks its own work with unit tests, Playwright browser tests of the production build, performance measurements on the GPU, and screenshots it takes and compares at three window sizes. What only a person can judge, such as how the car feels to drive, is listed separately and done last.
