import type {
  AcquisitionSource,
  CoordinateGeneralization,
  CutoutSource,
  IdentificationConfidence,
  IdentificationQualifier,
  Identifier,
  MediaQuality,
  RecordSource,
  RightsState,
  TaxonRank,
} from "./vocabulary";

export const publicationStatuses = [
  "draft",
  "review",
  "published",
  "archived",
] as const;

export const canonicalViews = [
  "lateral",
  "oblique",
  "frontal",
  "dorsal",
  "ventral",
  "mandible-dorsal",
] as const;

export const canonicalViewLabels: Record<CanonicalView, string> = {
  lateral: "Lateral",
  oblique: "Oblique",
  frontal: "Frontal",
  dorsal: "Dorsal",
  ventral: "Ventral",
  "mandible-dorsal": "Mandible — dorsal",
};

export const measurementDefinitions = {
  skullLength: {
    label: "Maximum skull length",
    unit: "mm",
    description:
      "The collection's maximum anteroposterior skull-length record.",
    profiles: ["mammal", "bird", "other"],
  },
  skullMass: {
    label: "Prepared skull mass",
    unit: "g",
    description:
      "Mass of the prepared skull configuration recorded for the specimen.",
    profiles: ["mammal", "bird", "other"],
  },
  craniumWidth: {
    label: "Cranium width",
    unit: "mm",
    description: "The recorded transverse width of the cranium.",
    profiles: ["mammal", "bird", "other"],
  },
  mandibleLength: {
    label: "Maximum mandible length",
    unit: "mm",
    description: "The greatest recorded length of the mandible.",
    profiles: ["mammal", "bird", "other"],
  },
  bodyMass: {
    label: "Animal body mass",
    unit: "g",
    description: "Recorded body mass of the animal before preparation.",
    profiles: ["mammal", "bird", "other"],
  },
  skullWidth: {
    label: "Maximum skull width",
    unit: "mm",
    description: "The greatest transverse width of the skull.",
    profiles: ["mammal"],
  },
  skullHeight: {
    label: "Skull height",
    unit: "mm",
    description: "The collection's approved vertical skull-height record.",
    profiles: ["mammal"],
  },
  condylobasalLength: {
    label: "Condylobasal length",
    unit: "mm",
    description:
      "The straight distance from the anterior premaxilla to the posterior occipital-condyle landmark.",
    profiles: ["mammal"],
  },
  rostrumWidth: {
    label: "Rostrum width",
    unit: "mm",
    description: "The recorded transverse width of the rostrum.",
    profiles: ["mammal"],
  },
  postorbitalWidth: {
    label: "Postorbital constriction",
    unit: "mm",
    description:
      "The minimum transverse width of the cranium immediately posterior to the orbits.",
    profiles: ["mammal"],
  },
  maxillaryToothRowLength: {
    label: "Maxillary tooth-row length",
    unit: "mm",
    description: "The recorded length of the tooth row in the upper jaw.",
    profiles: ["mammal"],
  },
  mandibularToothRowLength: {
    label: "Mandibular tooth-row length",
    unit: "mm",
    description: "The recorded length of the tooth row in the lower jaw.",
    profiles: ["mammal"],
  },
  mandibleRamusHeight: {
    label: "Mandibular ramus height",
    unit: "mm",
    description: "Straight-line height of the mandibular ramus.",
    profiles: ["mammal"],
  },
  mandibleBodyHeight: {
    label: "Mandibular body height",
    unit: "mm",
    description: "Height of the mandibular body at the final molar landmark.",
    profiles: ["mammal"],
  },
  maxillaryCanineLength: {
    label: "Maxillary canine length",
    unit: "mm",
    description: "The defined exposed upper-canine measurement.",
    profiles: ["mammal"],
  },
  mandibularCanineLength: {
    label: "Mandibular canine length",
    unit: "mm",
    description: "The defined exposed lower-canine measurement.",
    profiles: ["mammal"],
  },
  billLength: {
    label: "Bill length",
    unit: "mm",
    description: "The collection's approved bill-length landmark pair.",
    profiles: ["bird"],
  },
  billWidth: {
    label: "Bill width",
    unit: "mm",
    description: "The collection's approved transverse bill-width record.",
    profiles: ["bird"],
  },
  billHeight: {
    label: "Bill height",
    unit: "mm",
    description: "The collection's approved vertical bill-height record.",
    profiles: ["bird"],
  },
  craniumHeight: {
    label: "Cranium height",
    unit: "mm",
    description: "The collection's approved vertical cranium-height record.",
    profiles: ["bird"],
  },
  interorbitalWidth: {
    label: "Interorbital width",
    unit: "mm",
    description: "The recorded minimum width between the orbits.",
    profiles: ["mammal", "bird"],
  },
  orbitalWidth: {
    label: "Orbital width",
    unit: "mm",
    description:
      "The span between the outer tips of the left and right postorbital processes.",
    profiles: ["bird"],
  },
} as const;

export const measurementProfileLayouts = {
  mammal: {
    primary: [
      "skullLength",
      "skullWidth",
      "skullHeight",
      "craniumWidth",
      "mandibleLength",
      "skullMass",
    ],
    additional: [
      "condylobasalLength",
      "rostrumWidth",
      "postorbitalWidth",
      "interorbitalWidth",
      "maxillaryToothRowLength",
      "mandibularToothRowLength",
      "mandibleRamusHeight",
      "mandibleBodyHeight",
      "maxillaryCanineLength",
      "mandibularCanineLength",
      "bodyMass",
    ],
  },
  bird: {
    primary: [
      "skullLength",
      "billLength",
      "billWidth",
      "billHeight",
      "craniumWidth",
      "craniumHeight",
      "orbitalWidth",
      "mandibleLength",
      "skullMass",
    ],
    additional: ["interorbitalWidth", "bodyMass"],
  },
  other: {
    primary: ["skullLength", "craniumWidth", "mandibleLength", "skullMass"],
    additional: ["bodyMass"],
  },
} as const;

export const comparisonMeasurementKeys = [
  "skullLength",
  "condylobasalLength",
  "maxillaryToothRowLength",
  "mandibleLength",
  "mandibularToothRowLength",
  "mandibleRamusHeight",
  "mandibleBodyHeight",
  "skullWidth",
  "craniumWidth",
  "postorbitalWidth",
  "interorbitalWidth",
  "rostrumWidth",
  "skullHeight",
  "maxillaryCanineLength",
  "mandibularCanineLength",
  "skullMass",
  "bodyMass",
  "billLength",
  "billWidth",
  "billHeight",
  "craniumHeight",
  "orbitalWidth",
] as const;

export type PublicationStatus = (typeof publicationStatuses)[number];
export type CanonicalView = (typeof canonicalViews)[number];
export type LateralOrientation = "left" | "right";
export type MeasurementKey = keyof typeof measurementDefinitions;
export type MeasurementProfile = keyof typeof measurementProfileLayouts;
export type MeasurementUnit = "mm" | "g" | "days" | "hours" | "percent";
export type MeasurementStatus =
  "measured" | "approximate" | "not_recorded" | "not_applicable";

export type ObservationStatus = "yes" | "no" | "not_recorded";

export type AgeClass =
  | "neonate"
  | "juvenile"
  | "subadult"
  | "young_adult"
  | "adult"
  | "old_adult"
  | "indeterminate"
  | "not_recorded";

export type SpecimenCondition =
  "excellent" | "good" | "fair" | "poor" | "fragmentary" | "not_recorded";

export type SkeletonCompleteness = "full" | "partial" | "none" | "not_recorded";

export type Measurement =
  | {
      status: "measured" | "approximate";
      value: number;
      unit: MeasurementUnit;
    }
  | {
      status: "not_recorded" | "not_applicable";
      value: null;
      unit: MeasurementUnit;
    };

export type PartialDate =
  | { value: string; precision: "year" | "month" | "day" }
  | { value: null; precision: "unknown" };

export interface TaxonomicHierarchy {
  className: string;
  classSlug: string;
  orderName: string | null;
  orderSlug: string | null;
  familyName: string | null;
  familySlug: string | null;
  /** Null only for a family-level taxon (`rank = family`, qualifier `indet`). */
  genusName: string | null;
  genusSlug: string | null;
}

export interface TaxonRecord {
  taxonId: string;
  slug: string;
  scientificName: string;
  rank: TaxonRank;
  identificationQualifier: IdentificationQualifier;
  taxonomicStatus: "accepted" | "synonym" | "unresolved" | "not_checked";
  names: {
    english: string | null;
    danish: string | null;
    aliases: string[];
  };
  hierarchy: TaxonomicHierarchy;
  externalIds: {
    gbifTaxonKey: number | null;
    catalogueOfLifeTaxonId: string | null;
  };
  taxonomyCheckedOn: string | null;
  taxonomySnapshotId: string | null;
  defaultSpecimenId: string;
  previousSlugs: string[];
  publicationStatus: PublicationStatus;
  publishedOn: string | null;
  updatedOn: string | null;
}

export interface SpecimenLocation {
  label: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
  precision: "exact" | "approximate" | "unknown";
  uncertaintyM: number | null;
  /** Why the published point is coarser than the recorded one (P7), if it is. */
  generalization: CoordinateGeneralization | null;
}

export interface PreparationStep {
  method: string[];
  duration: Measurement;
}

export interface PreparationRecord {
  defleshing: PreparationStep;
  degreasing: PreparationStep;
  whitening: PreparationStep & {
    hydrogenPeroxidePercent: Measurement;
  };
  notes: string | null;
}

export interface RightsRecord {
  specimenCredit: string;
  dataRights: RightsState;
  mediaCredit: string;
  mediaRights: RightsState;
}

/** Who identified a specimen and how certain that identification is (schema 8). */
export interface SpecimenIdentification {
  confidence: IdentificationConfidence;
  identifiedBy: Identifier;
}

export interface SpecimenRecord {
  specimenId: string;
  taxonId: string;
  recordSource: RecordSource;
  /** The private review history's `SUB-` identifier, when the record came through a submission. */
  submissionId: string | null;
  previousTaxonIds?: string[];
  correctionIds?: string[];
  publicationStatus: PublicationStatus;
  isTypeOrReferenceSpecimen: boolean;
  identification: SpecimenIdentification;
  condition: SpecimenCondition;
  conditionDescription: string | null;
  sex: "female" | "male" | "intersex" | "unknown" | "not_recorded";
  ageClass: AgeClass;
  ageDetail: string | null;
  pathology: {
    status: ObservationStatus;
    description: string | null;
  };
  trauma: {
    status: ObservationStatus;
    description: string | null;
  };
  missingTeethCount: number | null;
  skeletonCompleteness: SkeletonCompleteness;
  acquisitionSource: AcquisitionSource;
  acquisitionDate: PartialDate;
  location: SpecimenLocation;
  collectorCredit: string | null;
  /** Public credit name of the contributor of a community record. */
  contributorCredit: string | null;
  ownerCredit: string;
  collectionHistory: string | null;
  preparation: PreparationRecord;
  photographedOn: PartialDate;
  uploadedOn: string | null;
  measurements: Record<MeasurementKey, Measurement>;
  rights: RightsRecord;
  publicNotes: string | null;
  sourceReferences: string[];
}

export interface SubjectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ComparisonCalibrationMeasurementKey =
  "skullLength" | "skullWidth" | "craniumWidth" | "mandibleLength";

export type ComparisonCalibrationSpan =
  | { kind: "subject-bounds-width" }
  | { kind: "subject-bounds-height" }
  | {
      kind: "landmark-span";
      start: { x: number; y: number };
      end: { x: number; y: number };
    };

export interface ComparisonViewCalibration {
  measurementKey: ComparisonCalibrationMeasurementKey;
  span: ComparisonCalibrationSpan;
  pixelSpan: number;
}

export interface MediaAsset {
  specimenId: string;
  view: CanonicalView;
  width: number;
  height: number;
  bytes: number;
  subjectBounds: SubjectBounds;
  /**
   * Alpha-derived path in a normalized 0–100 viewBox for precise visual hit
   * testing in interactive specimen fields. It is generated from the public WebP,
   * not hand-authored content.
   */
  hitPath?: string;
  orientation: LateralOrientation | null;
  comparisonCalibration: ComparisonViewCalibration | null;
  alt: string;
  credit: string;
  rights: RightsState;
  /** `non_standard` photos carry a public note (plan section 11). */
  quality: MediaQuality;
  cutoutSource: CutoutSource;
  /** `method@version` of an automatic cut-out; null otherwise. */
  cutoutMethod: string | null;
  publicPath: string;
}

export type ComparisonMeasurementKey =
  (typeof comparisonMeasurementKeys)[number];

export interface ComparisonReferenceRecord {
  referenceId: string;
  label: string;
  isDefault: boolean;
  aliases: string[];
  note: string;
  measurementProfile: MeasurementProfile;
  measurements: Record<ComparisonMeasurementKey, Measurement>;
  media: {
    width: number;
    height: number;
    bytes: number;
    subjectBounds: SubjectBounds;
    /** Alpha-derived normalized pointer path for precise comparison-field selection. */
    hitPath?: string;
    orientation: LateralOrientation;
    comparisonCalibration: ComparisonViewCalibration;
    alt: string;
    credit: string;
    rights: "all_rights_reserved";
    publicPath: string;
  };
}

export interface Citation {
  key: string;
  title: string;
  authors: string;
  year: number;
  url: string;
  accessed: string;
}

export interface ProfileSection {
  heading:
    "Overview" | "Skull identification" | "Comparison notes" | "References";
  paragraphs: string[];
}

export interface TaxonProfile {
  taxonId: string;
  reviewStatus: "draft" | "reviewed";
  lastReviewed: string;
  summary: string;
  citations: Citation[];
  sections: ProfileSection[];
  allowedComponents: readonly string[];
}

export interface CompiledCollection {
  schemaVersion: 8;
  taxa: TaxonRecord[];
  specimens: SpecimenRecord[];
  media: MediaAsset[];
  comparisonReferences: ComparisonReferenceRecord[];
  profiles: TaxonProfile[];
}

export function resolveMeasurementProfile(
  classSlug: string,
  className?: string,
): MeasurementProfile {
  const normalizedSlug = classSlug.toLocaleLowerCase("en");
  const normalizedName = className?.toLocaleLowerCase("en");
  if (
    ["mammal", "mammals", "mammalia"].includes(normalizedSlug) ||
    normalizedName === "mammalia"
  ) {
    return "mammal";
  }
  if (
    ["bird", "birds", "aves"].includes(normalizedSlug) ||
    normalizedName === "aves"
  ) {
    return "bird";
  }
  return "other";
}

export function isMeasurementApplicable(
  key: MeasurementKey,
  profile: MeasurementProfile,
): boolean {
  return (measurementDefinitions[key].profiles as readonly string[]).includes(
    profile,
  );
}

export interface Diagnostic {
  source: string;
  row?: number;
  key?: string;
  field?: string;
  value?: unknown;
  rule: string;
  suggestion: string;
}

export class ValidationError extends Error {
  readonly diagnostics: Diagnostic[];

  constructor(message: string, diagnostics: Diagnostic[]) {
    super(message);
    this.name = "ValidationError";
    this.diagnostics = diagnostics;
  }
}

export function formatDiagnostics(diagnostics: Diagnostic[]): string {
  return diagnostics
    .map((diagnostic) => {
      const location = [
        diagnostic.source,
        diagnostic.row === undefined ? null : `row ${diagnostic.row}`,
        diagnostic.key === undefined ? null : `key ${diagnostic.key}`,
        diagnostic.field === undefined ? null : `field ${diagnostic.field}`,
      ]
        .filter(Boolean)
        .join(" · ");
      const value =
        diagnostic.value === undefined
          ? ""
          : ` Received ${JSON.stringify(diagnostic.value)}.`;

      return `${location}: ${diagnostic.rule}.${value} ${diagnostic.suggestion}`;
    })
    .join("\n");
}
