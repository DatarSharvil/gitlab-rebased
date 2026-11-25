PROTOTYPE for the collaboration route, throwaway, never merged. Every population is invented; no report is read.

- `collaboration-archetypes.prototype.html`: open it in a browser. The verdict, six walkthroughs (designer, product
  manager, engineer who mostly reviews, private year, half code and half comments, community contributor), free
  play on one year, and the population tables, recomputed live.
- `calibrate.mjs`: the search that picked `COLLABORATION_CONSTANTS`, over a typical collaboration population and
  that population with each guess moved on its own, plus the route rules over readerPopulation.ts's code team.
  It reads the model from the HTML. `FIXED=1 node calibrate.mjs` prints without searching; `FAR=1` searches on
  guesses twice as far off.
