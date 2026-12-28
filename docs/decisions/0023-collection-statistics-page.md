# ADR 0023 — Collection statistics page

**Status** Accepted 2026-12-25.

## Context

Each specimen page compares one skull with its species. To find out which skulls are unusual, a visitor had to open every page. The owner asked for a standalone page in the main navigation that covers all common measurements, with filters and sorting, and left the rest of its content open.

## Decision

Add `/statistics`, prerendered like every other public route. One client island holds the picture, the filters and the table, because they share one state.

**One position per skull.** A skull with a recorded sex stands where its own sex puts it. A skull without one stands where males and females put it when both count equally, whatever their sample sizes. A young skull with references of its own age uses every printed age step equally, because its exact age is not known. The position never assigns a sex or an age. It uses the same reference groups as the specimen page, so ADR 0022 still decides those. This is a mix of two groups for one position, not a pooled average, and the page also shows the place among males and females alone. A skull inside the typical range of one counted sex or age step is typical, even where it is larger than nearly all skulls of the other. Its position therefore stops at the edge of the typical range (added 2026-12-26).

**Young skulls against adults** are drawn faded, never counted as unusual, and sorted after the others.

**Six measurements.** Skull length uses condylobasal length where a source prints it and total length otherwise. The others are skull, cranium, interorbital and postorbital width, and mandible length. Cranium height has references for one species, so it is left out. So has mandible height since 2026-12-28, when the other papers proved to use different end points ([plan](../plans/skull-statistics.md#mandible-height)).

**Weight** has no published references. The page compares it with a line fitted to this collection's own skulls of one class, without the young ones. A class needs five skulls for a line. Birds' skulls weigh about seven times less than mammals' of the same length, so every relative weight names the class it is compared with.

**A visitor's own measurements** stay in the page. They are never stored, sent or written to the address.

## Alternatives and consequences

An average over all measurements would give one “unusual” score per skull, but measurements of one skull rise and fall together, so the score would count size several times. A separate page per measurement would hide the pattern that several unusual values belong to one skull.

The layouts are pure functions in `src/domain/statistics/stage.ts` and are tested without a browser. They shrink photographs, then drop names, then overlap as the collection grows, so no arrangement needs a fixed limit.
