# How a subject's archetype is calculated and selected

**Status:** accepted
**Date:** 2026-11-23
**DRI:** @dmeister93
**Issue:** [#575](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues/575)

## Context

The archetype was the first match of a chain: reviewing more than twice what you write made a Guardian, more than
you write a Mentor, over 100 authored merge requests an Engine, adding more than twice what you remove a Pioneer,
removing more than you add a Refactorer, anything else an Artisan. The order and the fixed count decided more than
the year did: anyone over 100 who reviewed no more than they wrote stopped at Engine, and six archetypes were
decided on about two and a half measures.

The stored reports were out of reach for calibration, so the rule had to stand on a stated model of a typical year.

## Decision

`archetype()` in `src/web/index/archetype.ts` reads the subject's own figures and nothing else:

1. Each archetype has one signal, a ratio of two figures, and a typical value for it:

   | Archetype  | Signal                                         | Typical | Spread | Pseudo-count |
   | ---------- | ---------------------------------------------- | ------- | ------ | ------------ |
   | Guardian   | reviews per merge request opened               | 1.1     | 2.05   | 10           |
   | Mentor     | people per merge request opened or reviewed    | 0.3     | 1.7    | 40           |
   | Engine     | merged per active day                          | 0.55    | 2.15   | 20           |
   | Pioneer    | lines added per line removed                   | 2.2     | 1.5    | 400          |
   | Refactorer | share of merge requests removing more than add | 0.27    | 1.55   | 10           |
   | Artisan    | lines per merge request opened, fewer leans    | 120     | 1.9    | 10           |

2. Its lean is how many spreads the signal sits past typical:
   `±log((numerator / typical + pseudoCount) / (denominator + pseudoCount)) / log(spread)`. The pseudo-count adds
   that much typical activity, so a year with little in it reads as typical on everything and a handful of merge
   requests decides nothing.
3. The highest lean is the archetype. An exact tie, which in practice is an empty year, reads as the Artisan.
4. Withheld line counts read as no archetype.

The Refactorer counts merge requests, not lines (`shrinkingMRs`): on line totals it read the same figure as the
Pioneer from the other end, so one gained what the other lost, and one deleted vendored folder outweighed a year of
small removals.

The constants are absolute: the same for a GitLab engineer and a community contributor, with no population data
when a page renders. They were calibrated by search over a family of synthetic populations: a typical team, and that
team with each guess about it moved on its own (merge requests opened 50 to 160, reviews per merge request 0.7 to
1.4, active days 140 to 200, people per merge request 0.22 to 0.4, lines per merge request 35 to 70, lines added per
line removed 2 to 3). The model and the search are on
[`prototype/575-archetypes`](https://gitlab.com/gitlab-org/gitlab-rebased/-/tree/prototype/575-archetypes/src/web/index/archetypes-prototype).

`archetype.test.ts` holds the calibration with `src/web/testing/readerPopulation.ts`: every archetype between 8% and
30% of the typical team, and between 2% and 35% when any one guess is off. Beside it, four people per archetype one
might meet, each read as the archetype they are.

## Alternatives

- **Recalibrated thresholds on the chain.** The order still decides, and the shares swung hardest when the assumed
  population moved.
- **Strongest lean on the chain's own measures.** Guardian and Mentor share one axis, and Engine stays a count.
- **Relative, against the population being read.** Balanced by construction, but it needs population data at
  render time and a subject's archetype would change with who else ran.

## Consequences

- No fixed rule promises a ceiling on a population it was not calibrated on. Engine moves most with how busy a
  population is, from 2.5% where the typical person opens 50 merge requests to 30% at 160; moving every guess the
  same way at once puts one archetype past a third.
- Community contributors' thin years mostly read as Artisan or Mentor, and seldom as Guardian.
- The All archetypes panel on the card names each archetype's signal and the subject's figure on it, and explains
  this selection in a collapsible section.

## Revisiting

When the stored reports can be read, run the rule over them and move the typical values to the medians measured,
keeping the rule's shape. A failing share test after a constant changes is the calibration speaking.
