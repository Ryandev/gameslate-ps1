# Discs

The app reads a game only from a disc whose sha1 the plugin pins. A copy made another way differs in bytes no game reads, and is
refused all the same. Asked for on 2026-12-31, when our Suikoden turned out not to be the copy most people have.

- **DISC-01** Every disc of every game has the standard copy's sha1 pinned beside ours, or a line in `plugin/standard-discs.test.ts`
  saying why not. The standard copy is the one Redump lists. A sum is pinned only when a copy with it was read here, or ours was
  turned into it exactly, and the game's README says which.
- **DISC-02** A game's maps are built only from the discs it names, by the program on them, never from another game's disc in
  the same folder, whose own files would be read as this game's. (2027-01-02: Xenogears took Parasite Eve for its first
  disc, and a build lost rooms, chest names and the World Map)
