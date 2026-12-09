/**
 * Shared criteria for the controlled answers that people choose: the specimen
 * page guides, the submission form's ⓘ popovers and the data guide render
 * from this one module, so visitors and contributors read identical
 * definitions (submission plan section 4.6).
 *
 * The age and condition texts are the published exhibit guides, moved here
 * unchanged. Texts marked "draft" in their doc comment are new form copy that
 * the owner reviews before the form opens (Gate 7).
 */

export interface Criterion<V extends string> {
  value: V;
  label: string;
  description: string;
}

export const ageClassCriteria = [
  {
    value: "neonate",
    label: "Neonate",
    description:
      "A newborn, hatchling or unborn young. Teeth are absent or only beginning to erupt, and tooth sockets may still be open grooves without bony walls between them. Many skull bones are separate or loosely joined, with wide sutures and open fontanelles, and the bone is thin and porous. The braincase is large relative to the face, and muscle-attachment ridges are absent.",
  },
  {
    value: "juvenile",
    label: "Juvenile",
    description:
      "Deciduous teeth present and/or permanent teeth unerupted or erupting. Cranial sutures are wide and clearly open; in very young animals, some skull elements may remain poorly fused or separate. Bone is relatively thin and delicate, and muscle-attachment ridges and crests are weakly developed.",
  },
  {
    value: "subadult",
    label: "Subadult",
    description:
      "Permanent teeth are replacing the deciduous dentition or have recently erupted and show essentially no wear. The skull is near adult size, but some sutures and synchondroses remain conspicuous. Muscle attachments become stronger and crests, such as sagittal or nuchal crests where present in the species, begin to develop.",
  },
  {
    value: "young_adult",
    label: "Young adult",
    description:
      "Complete permanent dentition with sharp cusps and little or no wear. The skull has essentially reached adult proportions and most developmental fusion is complete. Muscle-attachment areas and cranial crests are well defined but may continue to become more robust.",
  },
  {
    value: "adult",
    label: "Adult",
    description:
      "Complete permanent dentition with clear but moderate wear; cusps are becoming rounded or flattened. The skull is fully developed and robust, with strong muscle-attachment scars, ridges, and crests. Cranial sutures may become less distinct or partially fused.",
  },
  {
    value: "old_adult",
    label: "Old adult",
    description:
      "Heavy dental wear with strongly flattened or lost cusps, exposed dentine, and sometimes broken or ante-mortem missing teeth. Long-standing tooth loss may leave partially or completely resorbed or healed alveoli. Sutures may be extensively fused or difficult to distinguish, although complete fusion is not universal.",
  },
  {
    value: "indeterminate",
    label: "Indeterminate",
    description:
      "Dental development, wear, or cranial maturation cannot support a confident classification, or different indicators give conflicting results.",
  },
] as const satisfies readonly Criterion<string>[];

export type AgeClassAnswer = (typeof ageClassCriteria)[number]["value"];

export const ageClassNote =
  "Age classes are estimates based primarily on tooth development and wear, supported by cranial fusion and morphology. The timing and expression of these characteristics vary between species and individuals.";

export const conditionCriteria = [
  {
    value: "excellent",
    scale: 1,
    label: "Excellent",
    description:
      "The skull is essentially complete and intact. All or nearly all teeth are present, with no significant fractures, cracks, missing processes, or surface damage. Delicate structures such as zygomatic arches, nasal bones, and auditory bullae are intact.",
  },
  {
    value: "good",
    scale: 2,
    label: "Good",
    description:
      "The skull is mostly complete and well preserved. It may have a few missing teeth, small chips, minor cracks, or slight damage to delicate structures, but the overall skull morphology is intact and unaffected.",
  },
  {
    value: "fair",
    scale: 3,
    label: "Fair",
    description:
      "Noticeable damage or incompleteness is present. Several teeth may be missing, and one or more processes, arches, nasal elements, or other structures may be broken or absent. Cracks or moderate surface deterioration may be present, but most of the skull remains intact.",
  },
  {
    value: "poor",
    scale: 4,
    label: "Poor",
    description:
      "There is substantial damage or loss of bone. Major structures may be broken or missing, with extensive cracking, fragmentation, weathering, erosion, or numerous missing teeth. Important anatomical features may no longer be fully represented.",
  },
  {
    value: "fragmentary",
    scale: 5,
    label: "Fragmentary",
    description:
      "Only part of the skull remains, or the specimen consists of multiple incomplete fragments. Large portions of the cranium or facial skeleton are absent, and the original skull morphology cannot be reconstructed reliably.",
  },
] as const satisfies readonly (Criterion<string> & { scale: number })[];

export type ConditionAnswer = (typeof conditionCriteria)[number]["value"];

export const conditionNote =
  "Condition describes the physical preservation and completeness of the specimen. Natural abnormalities, age-related tooth loss, and developmental features are not considered damage.";

/** Draft form copy: "How sure are you?" (specimen identification confidence). */
export const identificationConfidenceCriteria = [
  {
    value: "high",
    label: "Sure",
    description:
      "The diagnostic features match a reliable reference, or the animal was identified before it was prepared, for example when it was found whole.",
  },
  {
    value: "medium",
    label: "Probably",
    description:
      "Most features fit, but you have not ruled out every similar species, or the identification rests on one feature or a general resemblance.",
  },
  {
    value: "low",
    label: "Not sure",
    description:
      "This is your best guess. Choosing the genus or family instead is often the more accurate answer.",
  },
] as const satisfies readonly Criterion<string>[];

export type ConfidenceAnswer =
  (typeof identificationConfidenceCriteria)[number]["value"];

/** Draft form copy: "How specific can you be?" Family is the minimum (OD3). */
export const identificationRankCriteria = [
  {
    value: "species",
    label: "Species",
    description:
      "You know the species, or the subspecies, for example red fox (Vulpes vulpes).",
  },
  {
    value: "genus",
    label: "Genus only",
    description:
      "You know the group but not the species, for example a large gull (Larus).",
  },
  {
    value: "family",
    label: "Family only",
    description:
      "You know the family but not the genus, for example the gull family (Laridae).",
  },
] as const satisfies readonly Criterion<string>[];

/** Draft form copy: how a measurement was taken. */
export const measurementMethodCriteria = [
  {
    value: "calipers",
    label: "Measured with calipers",
    description:
      "Taken with calipers between the defined landmarks. Recorded as measured.",
  },
  {
    value: "approximate",
    label: "Approximate (ruler or tape)",
    description:
      "Taken with a ruler or tape, or estimated. Recorded and shown as approximate.",
  },
] as const satisfies readonly Criterion<string>[];

export type MeasurementMethodAnswer =
  (typeof measurementMethodCriteria)[number]["value"];
