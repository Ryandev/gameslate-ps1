---
description: This repo's helpers for the evidence groups, bounded reads and failed-read tests the template rules ask for
paths:
    - 'plugin/**'
    - 'verify/**'
---

# Ship what a run backs: this repo's helpers

This repo's own rule (not a template copy). The rules themselves are in the template's copies:
evidence groups in the build skill (§4), "Invent nothing" in `fail-loud.md`, "Tests that can
fail" in `testing.md`, game text and run positions in `data-licensing.md`, target hashes and
`dataTrackSha1` in `memory-offsets.md`. Here is only where this repo keeps the tools for them.

- **Evidence groups:** `plugin/<game>/evidence.ts`; the README table test reads the
  `### Untracked` heading.
- **Bounded reads:** `<g>Bounded(name, v, min, max)` per game, never `Math.max(1, v)`; a clock
  out of range is `null`.
- **Failed reads:** `readsThatDontAbort(memory, decode)` (`plugin/fake-psx.ts`). Assert its
  `survivors` are `[]`, and that `reads` contains the address under test.
