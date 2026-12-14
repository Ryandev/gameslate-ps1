---
description: Shipping only the values a run backs (evidence groups), inventing nothing, and the tests that hold it; lessons of the v0.3.1 review
paths:
    - 'plugin/**'
    - 'verify/**'
---

# Ship what a run backs

This repo's own rule (not a template copy). Why: the v0.3.1 review (2026-12-14) found Chrono
Trigger, Xenogears and Final Fantasy Tactics shipping values read from a decomp or a guess with
no run behind them, and decoders inventing a leader, a position or an empty enemy list.

## Evidence groups

- Each game with values no run backs has `plugin/<game>/evidence.ts`: a const list of groups
  (`<G>_EVIDENCE_GROUPS`), the set shipped on (`<G>_TRACKED`) and every group (`<G>_ALL_GROUPS`).
  The state function takes `tracked` (default `<G>_TRACKED`) and leaves an untracked group's
  counters, flags and items **out** (never `0` or `false`). The addresses and decoders stay, so a
  run lifts a group by adding it to the set, with its evidence in the README, in one change.
- Decoder tests decode with every group on (a `decodeAll` helper); one test pins the shipped set
  and checks an untracked value is `undefined` in a shipped poll; one test checks the README's
  `### Untracked` table has a `| \`group\` |` row for each group still off, saying why and what run
  lifts it.
- A table turns on each group **alone** and checks only its counters appear and the inventory
  stays out; a test that decodes the shipped set alone can't fail while that set is empty, so
  tests of what a decoder omits decode with every group on.
- A group covers more than counters: a location, a phase split (World Map submenus, a
  deployment screen) or a flag that rests on its addresses stays out too. Leave the phase at
  what the backed reads say (a load, a cutscene), never at a stale field or `in_stage`.
- `inventory` is all or nothing: emit it only when every group that feeds it is tracked, or a
  `has` reads `unmet` for an item that was never read. On a loading or title screen leave it out.
- The README's `## Limitations` says so in a `**Not tracked:**` bullet (support enforces the
  label order: Not tracked, Not shown, Can be wrong, Not supported).

## Invent nothing

- No stand-ins: no first ally as the leader, no spawn tile as the position, no fallback place
  (`find…` returns `undefined`, `get…` throws), no `enemies: []` or `npcs: []` when they weren't
  read (leave them out), no label like "Party member" filled from a guess.
- No clamps: a value outside what the field can hold throws (`<g>Bounded(name, v, min, max)`)
  instead of `Math.max(1, v)`. A clock out of range is `null`.
- A decomp whose **target checksums** match the disc is not a decomp **build**: its symbols and
  probed offsets are leads until a run's screens back them, or a recorded build matches. Say
  "target hashes match", never "byte-identical", unless a build was recorded.
- Each run in a README quotes its `run.json` `dataTrackSha1` beside the pinned sha1; a pin with
  no run (a Disc 2) says it waits on one. `live_route` needs a recorded route run; RetroArch
  attract folders don't count.

## Tests that can fail

- Failed reads: `readsThatDontAbort(memory, decode)` (`plugin/fake-psx.ts`) blocks each address
  a decode reads, one at a time, and lists any whose failure didn't abort the sample. Assert its
  `survivors` are `[]`, and that `reads` contains the address under test.
- Seed two sources a decoder might read (a party record and a battle unit) with different
  values, so the test tells which one was read.
- A row asserting a flag is `undefined` first asserts the state isn't `null`: otherwise
  `null?.flags.x` passes on a broken decode.
- A gated snapshot test decodes every snapshot of the run, not only the frames it names.
- Expectations in gated tests come from the disc or the snapshot at test time: no positions,
  counts or triangle totals traced from the game written into the test.

## Game text

Boot recipes (`verify/*.steps`, `*.pokes`) describe the screen in our words ("dismiss the name
entry instruction box"), never quote a prompt, narration line or chapter title. Act and chapter
titles in packs are our own wording or "Chapter N"; the real title comes from the disc locally.
