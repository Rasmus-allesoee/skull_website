# ADR 0022 — Published skull reference measurements

**Status** Accepted 2026-12-23.

## Context

The owner wants each specimen compared with its species. The GBIF museum records checked held no skull measurements for these mammals. The numbers are in papers, small online collections and a few open datasets, with different age groups, regions, landmarks and measures of spread.

## Decision

Keep one JSON file per source in `content/skull-references/`. Store values as printed: averages with exactly one of standard deviation, standard error or coefficient of variation, counts per size step, or individual skulls. The build converts them and rejects an implausible spread, a mean outside its range, and counts that do not reproduce the printed total and mean. Every group keeps its citation, sample size, region, age, definition match, licence and reading notes.

Never pool sources. Each lane shows one group, chosen by nearest population, then matching landmarks, then the size of the set, so both sexes come from one place when possible. Denmark counts as Central Europe because its land mammals share the mainland population. Always show both sexes. Use young skulls for a young specimen and fall back to adults with a note. Do not compare a skull identified only to genus or family.

Describe size in words. Give a rank only for twenty or more individual values. Never state a sex from size.

Render everything on the server as HTML and SVG. No client component or runtime request is added.

## Amendment, 2026-12-23

The owner reviewed the first version. Three decisions above changed:

- **Numbers replace words.** Each lane prints its average, typical range and the share of reference skulls that are smaller. The share is counted where every skull is known. Otherwise it assumes a normal spread around the printed average and carries ≈.
- **Ovals replace boxes.** A box suggests that long, narrow skulls are as likely as average ones. An oval holds about 95 in 100 skulls and tilts with the correlation between length and width. That correlation is measured from the skulls, or printed by the source, or estimated at 0.6. The estimate is the mean of the two species measured so far, weighted by skulls: 0.70 in 268 weasels and 0.30 in 90 badgers. The caption says when it is used.
- **Two client islands are allowed**, for tooltips and for filtering the reference table. The charts stay server-rendered.

The owner asked whether regions should be combined. They stay separate for now. Adult male badgers average 131 mm in continental Europe and 120 mm in south-western Norway, while the sexes differ by about 2 mm, so a combined average would describe no real population.

## Amendment, 2026-12-24

- **Denmark and southern Sweden are one area.** Counting Denmark as Central Europe would have compared a fox from Jutland with the Czech Republic instead of southern Sweden, which is half as far away. Central Europe still comes next for Danish skulls, before the rest of Scandinavia.
- **Separate sexes join a combined sample.** The Finnish raccoon dog paper combines the sexes and states ages. The Lithuanian one separates the sexes and states none. Both are shown, because both sexes must always be visible.
- The owner accepted that regions stay separate and are never averaged. The graph shows them all, with the nearest highlighted, and lets a visitor switch each one off. The graph is therefore a third client island. It is still prerendered, and hiding a region needs no request.

## Alternatives and consequences

Pooling all sources would give larger samples but mix populations that differ by more than the sexes do. Simulated dots would match the owner's sketch for every species and present invented skulls as data. Live database queries would break the static build.

Measurements are facts and are cited to their source. Text, figures and photographs from the sources are not copied. A source without an open licence contributes only cited values.
