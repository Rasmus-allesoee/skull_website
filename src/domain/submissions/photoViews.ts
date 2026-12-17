import type { CanonicalView } from "@/domain/content/types";
export const viewCopy: Record<
  CanonicalView,
  { label: string; instruction: string }
> = {
  lateral: {
    label: "Lateral (side)",
    instruction:
      "The skull from the side, camera level with it and square to the midline.",
  },
  oblique: {
    label: "Oblique",
    instruction: "From the front and one side, at about 45 degrees.",
  },
  frontal: {
    label: "Frontal",
    instruction: "Straight at the face, camera level with the eye sockets.",
  },
  dorsal: {
    label: "Dorsal (top)",
    instruction: "From directly above, looking down on the top of the skull.",
  },
  ventral: {
    label: "Ventral (underside)",
    instruction: "From directly below, with the palate facing the camera.",
  },
  "mandible-dorsal": {
    label: "Lower jaw from above",
    instruction: "The mandible on its own, photographed from directly above.",
  },
};

// Editorial illustrations only. These are never specimen media.
export const photoExamples = {
  lateral: {
    good: "/media/contribute/lateral-good.webp",
    retake: "/media/contribute/lateral-retake.webp",
  },
  oblique: {
    good: "/media/contribute/oblique-good.webp",
    retake: "/media/contribute/oblique-retake.webp",
  },
  frontal: {
    good: "/media/contribute/frontal-good.webp",
    retake: "/media/contribute/frontal-retake.webp",
  },
  dorsal: {
    good: "/media/contribute/dorsal-good.webp",
    retake: "/media/contribute/dorsal-retake.webp",
  },
  ventral: {
    good: "/media/contribute/ventral-good.webp",
    retake: "/media/contribute/ventral-retake.webp",
  },
  "mandible-dorsal": {
    good: "/media/contribute/mandible-dorsal-good.webp",
    retake: "/media/contribute/mandible-dorsal-retake.webp",
  },
} as const satisfies Record<CanonicalView, { good: string; retake: string }>;
