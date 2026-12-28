# Skull statistics

**Status** Approved by the owner on 2026-12-23. Implemented on `agent/skull-statistics` and revised after the owner's first review the same day.

**Purpose** Show how each skull compares with published measurements of its species, so a visitor can see whether it is ordinary or unusual. [ADR 0022](../decisions/0022-published-skull-references.md) records the source and matching decisions. The [data model](../content_data_model.md) section 21 owns the fields.

## Owner decisions

- Always show both sexes, even when the specimen's sex is known.
- Compare a young skull with young skulls when they exist. Otherwise show adults and say so.
- Draw dots where single skulls are known, a range where only averages exist, and “No suitable reference yet” otherwise.
- Keep the source, sample size, measurement definition and licence of every number.
- Group by region where it works.
- Let charts and numbers answer. No sentences above the graph or verdicts beside the bars.
- Draw every reference skull as a small dot inside an oval instead of a box.
- Print the average and typical range on every bar, and open tooltips at once.
- Keep all values in a folded table with filters, grouping and sorting.

## What the panel shows

A graph plots length against width when a source reports both for the same skulls. Every region with data is drawn, the nearest highlighted, and each can be switched off. Each group is an oval that holds about 95 in 100 skulls, and each known skull is a dot. Each measurement then has a lane per sex with the typical range, the average, this skull, and the share of reference skulls that are smaller. A folded table lists every reference group with filters, and the source list explains how each table was read.

A typical range is the average plus or minus two standard deviations. Printed averages need four skulls and single skulls need ten. Counted percentages need twenty individual values. Others are estimated from the average and marked ≈.

Only the least weasel has many dots because it is the only species with a published dataset of single skulls that gives both length and width. Other papers print averages, so their ovals are drawn from those.

## Collection page

The owner asked on 2026-12-25 for a standalone page in the main navigation with every common measurement, filters and sorting, and gave a free hand for further ideas. [ADR 0023](../decisions/0023-collection-statistics-page.md) records the decisions. The page has:

- one picture with four questions: for its species, true size, weight, and shape;
- six measurements and a choice between the skull's own sex, males and females;
- a table with all measurements at once, or with recorded size and weight;
- the search, class and skull filters of the other catalogs;
- a row for the visitor's own skull.

Further statistics can become a fifth question. Add an arrangement to `stageLayout.ts` and a sort to `collectionState.ts`.

## Coverage on 2026-12-24

| Species | Sources | Gap |
| --- | --- | --- |
| Red fox | Sweden by age, Czech Republic by age, Norway, single skulls | Danish series (see below) |
| European badger | Europe, Fennoscandia, Switzerland, Slovakia, single skulls | Young skulls |
| Beech marten | Poland by age, Greece | Danish or German sample |
| Least weasel | Individual skulls from Europe, Poland by age | None pressing |
| European hare | Poland by age, Croatia | Width in a northern sample |
| Raccoon dog | Lithuania by sex, Finland, Japan | Young skulls, sexes in a sample of known age |
| European mole | Poland by sex and age | Width, mandible |
| Harbour seal | 303 single skull lengths and mandibles by age, German North Sea | Width |
| Harbour porpoise | Greenland, one British skull | Danish or Swedish skulls, calves |
| Domestic cat | Italy, Portugal (braincase width by sex), single skulls | Length and width by sex |
| Razorbill, guillemot, gannet | One or two single skulls | Any sample of cleaned skulls |
| Oystercatcher | Germany | Separate sexes |

Divers and gulls identified only to genus are not compared.

## Sources that need a person

These sites refuse automated reading. A copy opened by the owner can be added through the same checks.

1. Yom-Tov et al. 2003, *Evolutionary Ecology Research* 5: 1037–1048. Danish foxes and badgers. The most relevant source for this collection. The site was down.
2. Börjesson & Berggren 1997, *Canadian Journal of Zoology* 75. 103 porpoises from the Swedish Baltic and Skagerrak ([repository copy](https://doi.org/10.25405/ncl.34261869)).

The owner supplied the 2018 badger, 2023 harbour seal and 2016 shorebird papers on 2026-12-23 (`REF-0019` to `REF-0021`), and the 2010 Czech fox and 1998 raccoon dog papers on 2026-12-24 (`REF-0022` and `REF-0023`).

Two cat datasets were considered and dropped on 2026-12-24. The owner approved both downloads, but each site put a bot check in front of its files, and that is not bypassed. Dryad `10.5061/dryad.zgmsbccc5` would not have helped: [its paper](https://doi.org/10.1098/rsos.210477) measures length to the front of the foramen magnum, palate length and brain volume, none of which we record. Mendeley Data `fntx8pt8fv` covers wild cats worldwide, and its description does not mention domestic cats.

## Adding a source

1. Read the original table. Check scanned pages as images because extracted text misplaces digits and columns.
2. Compare the landmarks with [Measurements](../../content/methodology/measurement-definitions.csv). Look at the paper’s own figure, because papers use one name for different end points. Leave out a measurement whose end points differ.
3. Enter the printed values in a new `content/skull-references/REF-####.json`. Record what was left out and why.
4. Verify authors, year and DOI against the registry.
5. Run `pnpm validate:content`, then check the affected specimen pages.

Known traps from the first round: a badger table whose printed row labels are shifted by one line, a fox table with standard deviations in centimetres, and a raccoon dog table with impossible jaw lengths. The shorebird table prints variances under the heading SD. The Czech fox table has a 57.1 mm interorbital width among young females, where every other group stays below 36 mm.

## Findings to check in the collection

The comparison also tests our own records. These values fall far outside the references:

- `SPEC-0020` raccoon dog: skull width 59 mm against an average of 67 mm in females (smallest 57 mm). This may simply reflect its age.

Three earlier doubts were settled on 2026-12-28. The records were right:

- `SPEC-0019` harbour porpoise: 218 mm fits a first-year animal. In 76 North Sea skulls ([Noldus & De Klerk 1984](https://repository.naturalis.nl/pub/319036), Figure 16a) the fitted length starts near 205 mm in males and 223 mm in females without a growth layer, and reaches about 270 mm. The British adult of 225 mm is a small one. That paper prints regression lines, not group averages, so it is not a reference here.
- `SPEC-0005` oystercatcher: its photograph confirms 6 mm at the narrowest point. The skull on skullsite.com measures about 7 mm there at 120 mm long. The 9.4–12.1 mm in `REF-0021` must be taken elsewhere, so that value was removed.
- Mandible height: see below.

## Mandible height

The papers end this measurement at three different points, checked in their figures on 2026-12-28:

| Source | Lower end point | Same as our diagram |
| --- | --- | --- |
| `REF-0006` beech marten | Lower edge of the jaw, just in front of the angular process | Yes, kept |
| `REF-0009` weasel, `REF-0022` red fox | Tip of the angular process | No, removed |
| `REF-0023` raccoon dog | Tip of the angular process, measured at a slant | No, removed |
| `REF-0019` badger | Lowest point of the whole jaw body | No, removed |

This explains why the marten was the only one of five adults that did not stand at or above 95% of its species. With one species left, the measurement was also taken off `/statistics`. The removed values are in `5ca319b`.

[Our definition](../../content/methodology/measurement-definitions.csv) names the angular process, while the diagram ends in front of it, where the owner finds no clear landmark. Ending at the tip of the angular process would match the fox and weasel papers, but every jaw would have to be measured again. The owner decides.

The owner corrected `SPEC-0008` on 2026-12-23. Its photographs agree with the new skull width: at 81 mm long, the dorsal and ventral outlines are 47–48 mm wide.

## Regions

Every region found is kept, and each specimen is compared with the nearest one. Combining regions into one average is not recommended, because [ADR 0022](../decisions/0022-published-skull-references.md) shows that places can differ more than the sexes. The owner agreed on 2026-12-24.

The graph draws every region with data and highlights the nearest, so a Danish and a Japanese raccoon dog share one picture. The owner approved this on 2026-12-24 on the condition that it stays uncluttered, and asked for regions to be switched off from the legend or by clicking an oval. The measurement lanes keep using only the nearest region.

The fox, beech marten and least weasel have the most, with three regions and six ovals each. For a young specimen, distant regions show only its own age.

## Later

An identification helper (“Which skull did I find?”) can reuse this database once more species have width and length by sex.

Update this plan, the coverage table and [project status](../project_status.md) when a source is added.
