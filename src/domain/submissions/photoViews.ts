import type { CanonicalView } from "@/domain/content/types";
export const viewCopy: Record<
  CanonicalView,
  { label: string; instruction: string }
> = {
  lateral: {
    label: "Lateral (side)",
    instruction:
      "Keep the lens at eye level, square to the side of the skull. Line up the near and far sides of the jaw.",
  },
  oblique: {
    label: "Oblique",
    instruction:
      "Keep the lens at eye level. Turn the skull about 45° towards you so you see the front and one cheek.",
  },
  frontal: {
    label: "Frontal",
    instruction:
      "Aim straight at the face at eye level. Centre the nose or bill between the eye sockets.",
  },
  dorsal: {
    label: "Dorsal (top)",
    instruction:
      "Point the lens straight down at the crown. Align the skull’s midline with your camera grid.",
  },
  ventral: {
    label: "Ventral (underside)",
    instruction:
      "Turn the skull upside down. Shoot straight down at the palate. Remove the lower jaw only if it separates freely.",
  },
  "mandible-dorsal": {
    label: "Lower jaw from above",
    instruction:
      "Rest the detached jaw with the teeth facing up. Shoot straight down. Skip this view if the jaw is fixed or missing.",
  },
};

// Editorial illustrations only. These are never specimen media.
export const photoExamples = {
  lateral: "/media/contribute/lateral-good.webp",
  oblique: "/media/contribute/oblique-good.webp",
  frontal: "/media/contribute/frontal-good.webp",
  dorsal: "/media/contribute/dorsal-good.webp",
  ventral: "/media/contribute/ventral-good.webp",
  "mandible-dorsal": "/media/contribute/mandible-dorsal-good.webp",
} as const satisfies Record<CanonicalView, string>;

export const qualityExamples = {
  bright: "/media/contribute/frontal-retake.webp",
  clutter: "/media/contribute/mandible-dorsal-retake.webp",
  small: "/media/contribute/small.webp",
  tight: "/media/contribute/tight.webp",
  offset: "/media/contribute/offset.webp",
  cropped: "/media/contribute/cropped.webp",
  dark: "/media/contribute/dark.webp",
  flash: "/media/contribute/flash.webp",
  shadow: "/media/contribute/shadow.webp",
  contrast: "/media/contribute/contrast.webp",
  saturated: "/media/contribute/saturated.webp",
  muted: "/media/contribute/muted.webp",
  blue: "/media/contribute/blue.webp",
  red: "/media/contribute/red.webp",
  shallow: "/media/contribute/shallow.webp",
  wide: "/media/contribute/wide.webp",
} as const;
