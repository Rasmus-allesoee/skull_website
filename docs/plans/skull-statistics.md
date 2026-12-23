# Skull statistics

**Status** Approved by the owner on 2026-12-23. First version implemented on `agent/skull-statistics`.

**Purpose** Show how each skull compares with published measurements of its species, so a visitor can see whether it is ordinary or unusual. [ADR 0022](../decisions/0022-published-skull-references.md) records the source and matching decisions. The [data model](../content_data_model.md) section 21 owns the fields.

## Owner decisions

- Always show both sexes, even when the specimen's sex is known.
- Compare a young skull with young skulls when they exist. Otherwise show adults and say so.
- Draw dots where single skulls are known, a range where only averages exist, and “No suitable reference yet” otherwise.
- Keep the source, sample size, measurement definition and licence of every number.
- Group by region where it works.

## What the panel shows

One sentence gives the answer. A length-by-width chart follows when a source reports both for the same skulls. Each measurement then has a lane per sex with the typical range, the average and this skull. A folded table lists every reference group, and the source list explains how each table was read.

A typical range is the average plus or minus two standard deviations. Printed averages need four skulls and single skulls need ten. Ranks need twenty individual values.

## Coverage on 2026-12-23

| Species | Sources | Gap |
| --- | --- | --- |
| Red fox | Sweden, Norway, single skulls | Danish series (see below) |
| European badger | Europe, Fennoscandia, Switzerland, single skulls | Width by sex, young skulls |
| Beech marten | Poland by age, Greece | Danish or German sample |
| Least weasel | Individual skulls from Europe, Poland by age | None pressing |
| European hare | Poland by age, Croatia | Width in a northern sample |
| Raccoon dog | Lithuania | Ages, Finnish or German sample |
| European mole | Poland by sex and age | Width, mandible |
| Harbour seal | German North Sea mandibles | Skull length and width, adult females |
| Harbour porpoise | Greenland, one British skull | Danish or Swedish skulls, calves |
| Domestic cat | Italy, single skulls | Separate sexes |
| Razorbill, guillemot, gannet | One or two single skulls | Any sample of cleaned skulls |
| Oystercatcher | None | Any sample |

Divers and gulls identified only to genus are not compared.

## Sources that need a person

These sites refuse automated reading. A copy opened by the owner can be added through the same checks.

1. Yom-Tov et al. 2003, *Evolutionary Ecology Research* 5: 1037–1048. Danish foxes and badgers. The most relevant source for this collection. The site was down.
2. Börjesson & Berggren 1997, *Canadian Journal of Zoology* 75. 103 porpoises from the Swedish Baltic and Skagerrak ([repository copy](https://doi.org/10.25405/ncl.34261869)).
3. Kahle et al. 2023, *Anatomia, Histologia, Embryologia* ([article](https://onlinelibrary.wiley.com/doi/10.1111/ahe.12884)). Harbour seal skull length by sex and age.
4. Sexual dimorphism of badgers from the Western Carpathians, 2018 ([BioOne](https://bioone.org/journals/folia-zoologica/volume-67/issue-3-4/fozo.v67.i3-4.a11.2018/Sexual-dimorphism-of-craniological-characters-in-the-European-badger-Meles/10.25225/fozo.v67.i3-4.a11.2018.full)). Width by sex.
5. Skull identification key for Central European shorebirds, 2016 ([BioOne](https://bioone.org/journals/integrative-systematics-stuttgart-contributions-to-natural-history/volume-9/issue-1/sbna.v9.a16/Skull-identification-key-for-Central-European-shorebirds-Aves--Charadriiformes/10.18476/sbna.v9.a16.pdf)). Oystercatcher.

## Adding a source

1. Read the original table. Check scanned pages as images because extracted text misplaces digits and columns.
2. Compare the landmarks with [Measurements](../../content/methodology/measurement-definitions.csv). Leave out a measurement whose end points differ.
3. Enter the printed values in a new `content/skull-references/REF-####.json`. Record what was left out and why.
4. Verify authors, year and DOI against the registry.
5. Run `pnpm validate:content`, then check the affected specimen pages.

Known traps from the first round: a badger table whose printed row labels are shifted by one line, a fox table with standard deviations in centimetres, and a raccoon dog table with impossible jaw lengths.

## Findings to check in the collection

The comparison also tests our own records. These values fall far outside the references:

- `SPEC-0008` beech marten: skull width 40 mm against 47–56 mm in Polish adults, and cranium width 41 mm against averages of 35–37 mm in Greek adults. Check for damaged arches or a recording error.
- `SPEC-0019` harbour porpoise: recorded as a neonate at 218 mm, close to a 225 mm adult. Check the age class.
- `SPEC-0020` raccoon dog: skull width 59 mm against an average of 67 mm in females (smallest 57 mm). This may simply reflect its age.

## Later

An identification helper (“Which skull did I find?”) can reuse this database once more species have width and length by sex.

Update this plan, the coverage table and [project status](../project_status.md) when a source is added.
