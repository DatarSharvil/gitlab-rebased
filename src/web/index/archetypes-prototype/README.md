PROTOTYPE for #575, throwaway, never merged. Every population is synthetic; no reports are read.

- `archetypes.prototype.html`: the first round, four rules side by side over one assumed population. Open it in a browser, or print it with `node print.mjs`.
- `refactorer.mjs`: how the Refactorer's share followed one guess, lines added per line removed, on line totals.
- `permr.mjs`: the same, with each merge request drawn on its own, comparing the Refactorer and the Pioneer on line totals and on the share of merge requests.
- `calibrate.mjs`: the search that picked the constants in `src/web/index/archetype.ts`, over a typical team and that team with each guess moved on its own. `FIXED='{...}' node calibrate.mjs` prints the shares of given constants.
