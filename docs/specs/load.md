# Loading

Every game of this plugin loads at once, in the app's sandbox, which gives it 3 seconds and then switches it off: on a
slower PC than ours too. Asked for on 2026-12-30, when a load took about 3 seconds on the dev machine and Resident Evil 3 was still to come.

- **LOAD-01** The plugin loads with a small, fixed amount of work, counted in the sandbox's own steps and not in time: less than
  half of what a load of 3 seconds took, so a PC half as fast still loads it. A new game is not a fault by being there.
- **LOAD-02** Which steps name a thing is asked in one way by every game (`plugin/texts-naming.ts`): each name once, and only in the texts
  that have its longest word. It finds just what the app's own search of every text would.
- **LOAD-03** What the plugin hands the app at the start is small enough to write out well inside the quarter of a second a call is given.
- **LOAD-04** A long condition that several things of a game wait for, or are over by, is told to the app once and named in each place
  (`plugin/named-conditions.ts`). The app reads back just what the game wrote. A game repeats one by using the same object again, not a copy.
