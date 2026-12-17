import { PhotoPair } from "@/features/contribute/PhotoPair";
import Image from "next/image";
import Link from "next/link";
import { createPageMetadata } from "@/config/metadata";
import { getCollection } from "@/data/collection";
import { canonicalViews, type CanonicalView } from "@/domain/content/types";
import { photoExamples, viewCopy } from "@/domain/submissions/photoViews";
import { photoRules } from "@/domain/submissions/rules/photos";
import { parseRulesConfig } from "@/domain/submissions/config";
import rules from "../../../../content/submissions/rules-config.json";
import { Guide, GuideIndex, type Topic } from "@/features/contribute/Guide";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

export const metadata = createPageMetadata({
  path: "/contribute/photo-guide",
  title: "Photo guide",
  description:
    "Compare six skull photographs with common mistakes and check focus, exposure, backgrounds and file requirements.",
});
const { photos } = parseRulesConfig(rules);
const { quality } = photos;
const shots: Record<
  CanonicalView,
  {
    label: string;
    hint: string;
    anchor?: string;
    rule: string;
    good: string;
    bad: string;
    tip: string;
    test: string;
  }
> = {
  lateral: {
    label: "Side",
    hint: "Focus · Required",
    anchor: "focus",
    rule: "IMG-SHARP",
    good: "Crisp teeth and sutures",
    bad: "Soft edges obscure the teeth",
    tip: "Keep the jaw in its resting position if present. Tap the bone to focus, brace the phone and use a timer. Zoom in afterwards to inspect the teeth. With a fixed camera, optional focus stacking can bring near and far edges into focus.",
    test:
      "The blur score exceeds " +
      quality.max_blur +
      ". Keep portrait mode and background blur off.",
  },
  frontal: {
    label: "Front",
    hint: "Exposure",
    anchor: "light",
    rule: "IMG-EXPOSURE",
    good: "Texture on pale bone",
    bad: "Flash washes out detail",
    tip: "Centre the nose between the eye sockets. Use soft window light and a white card to lift shadows. Turn off flash and lower exposure until you see texture. If even the brightest bone looks grey, add light. For orange or blue bone, check colour under the underside view.",
    test:
      "More than " +
      quality.max_clipped_share * 100 +
      "% of the skull clips to a bright extreme, or the highlight level falls below " +
      quality.min_highlight_level +
      " out of 255.",
  },
  oblique: {
    label: "Three-quarter",
    hint: "Framing",
    anchor: "framing",
    rule: "IMG-FRAMING",
    good: "Margin around every edge",
    bad: "Snout and braincase cut off",
    tip: "Turn the skull partway towards you. Show both the front and one cheek. Check the far canine, bill tip and back of the skull before taking the shot. Leave a strip of background all the way around.",
    test:
      "The estimated subject touches more than " +
      quality.max_edge_contact * 100 +
      "% of the frame border. Paper edges or a stand can trigger this too.",
  },
  dorsal: {
    label: "Top",
    hint: "Distance & zoom",
    anchor: "distance-and-zoom",
    rule: "IMG-SUBJECT-RES",
    good: "Skull fills most of the frame",
    bad: "Too few pixels on the skull",
    tip: "Point the lens straight down and line up the midline with your camera grid. Start about 50 cm away or farther. Use moderate optical zoom to fill the frame. A wide lens very close to the snout exaggerates its size.",
    test:
      "The skull itself spans fewer than " +
      photos.min_subject_long_edge_px.toLocaleString("en") +
      " pixels along its longest side. Cropping cannot restore missing detail.",
  },
  ventral: {
    label: "Underside",
    hint: "Colour balance",
    rule: "IMG-CAST",
    good: "Natural ivory and staining",
    bad: "Warm light turns bone orange",
    tip: "Turn the skull over and remove the lower jaw only if it separates freely. Keep the palate parallel to the camera. Use daylight alone or match your white balance to the light source. Leave natural staining visible.",
    test:
      "The colour differs from the reference by more than " +
      quality.max_cast_distance +
      " units in the Lab colour plane. Check the lighting before correcting anything.",
  },
  "mandible-dorsal": {
    label: "Lower jaw",
    hint: "Background",
    anchor: "background",
    rule: "IMG-CUTOUT",
    good: "One clear outline on matte paper",
    bad: "Reflections and clutter",
    tip: "Rest the detached jaw with teeth facing up. Use a single matte sheet that contrasts with the bone. Keep rulers, hands, labels and stands outside the shot. Skip this view if the jaw is fixed or missing.",
    test: "The preview may keep a reflection or a support. Check the outline around the teeth. If a retake is impossible, the curator reviews the cut-out.",
  },
};

function Example({
  view,
  retake = false,
  issue,
  caption,
}: {
  view: CanonicalView;
  retake?: boolean;
  issue?: string;
  caption: string;
}) {
  const file = photoExamples[view][retake ? "retake" : "good"];
  return (
    <figure className={retake || issue ? "retake" : "keep"}>
      <a
        href={file}
        target="_blank"
        aria-label={
          "Enlarge " + shots[view].label + " · " + caption + " (new tab)"
        }
      >
        <Image
          src={file}
          alt={viewCopy[view].label + " · " + caption}
          width={762}
          height={508}
          sizes="(max-width: 46rem) 46vw, 37vw"
        />
        <ExhibitIcon name="fullscreen" />
      </a>
      <figcaption>
        <strong>{issue ?? (retake ? "✕ Retake" : "✓ Keep")}</strong>
        {caption}
      </figcaption>
    </figure>
  );
}
function Check({ id, children }: { id: string; children: React.ReactNode }) {
  const rule = photoRules.find((entry) => entry.id === id)!;
  return (
    <div className="rule-check" data-rule={rule.id} data-level={rule.severity}>
      <strong>
        {{ block: "Fix needed", warn: "Check", tip: "Tip" }[rule.severity]}
      </strong>
      <span>{children}</span>
    </div>
  );
}
function Silhouette({ view }: { view: CanonicalView }) {
  const asset = getCollection().media.find(
    (item) => item.specimenId === "SPEC-0003" && item.view === view,
  );
  if (!asset?.hitPath) return <ExhibitIcon name="specimen" />;
  const { width, height } = asset.subjectBounds;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      width="44"
      height="32"
    >
      <path
        fill="currentColor"
        transform={`scale(${width / 100} ${height / 100})`}
        d={asset.hitPath}
      />
    </svg>
  );
}
export default function PhotoGuide() {
  const topics: Topic[] = canonicalViews.map((view) => {
    const shot = shots[view];
    return {
      id: view,
      aliases: shot.anchor ? [shot.anchor] : [],
      icon: <Silhouette view={view} />,
      label: shot.label,
      hint: shot.hint,
      title: viewCopy[view].label,
      content: (
        <>
          <PhotoPair
            view={view}
            instruction={viewCopy[view].instruction}
            good={shot.good}
            bad={shot.bad}
          >
            <Example view={view} caption={shot.good} />
            <Example view={view} retake caption={shot.bad} />
          </PhotoPair>
          <p>{shot.tip}</p>
          <Check id={shot.rule}>
            {shot.test}{" "}
            {view === "frontal" && <a href="#ventral">Colour cast →</a>}
          </Check>
        </>
      ),
    };
  });
  topics.push(
    {
      id: "files",
      icon: <ExhibitIcon name="record" />,
      label: "Files",
      hint: "Format & size",
      title: "Check the original file",
      content: (
        <>
          <div className="guide-pair">
            <Example view="lateral" caption="Side.jpg · 3,200 × 2,133 px" />
            <Example
              view="lateral"
              issue="✕ Replace"
              caption="Side.heic · 800 × 533 px"
            />
          </div>
          <Check id="IMG-TYPE">
            Use one still JPEG, PNG or WebP. Export HEIC as JPEG or choose Most
            Compatible on iPhone. Renaming a file does not convert it.
          </Check>
          <Check id="IMG-SIZE">
            An 800 × 533 thumbnail is too small. Use at least{" "}
            {photos.min_long_edge_px.toLocaleString("en")} px on the long edge,
            at most {photos.max_megapixels} megapixels and up to 100 MB per
            file. Choose original size when transferring photos. Use sRGB if
            your editor offers a colour profile. Names are up to you. Side.jpg
            and Top.jpg make the views easier to sort.
          </Check>
        </>
      ),
    },
    {
      id: "views",
      icon: <ExhibitIcon name="specimen" />,
      label: "View order",
      hint: "Missing or repeated",
      title: "One angle per slot",
      content: (
        <>
          <div className="guide-pair">
            <Example view="lateral" caption="Side slot · true profile" />
            <Example
              view="oblique"
              caption="Oblique slot · turned towards you"
            />
          </div>
          <div className="slot-example">
            <strong>✕ Repeated view</strong>
            <span>Side · Side.jpg</span>
            <span>Oblique · Side.jpg</span>
          </div>
          <Check id="IMG-LATERAL">
            Every record needs a side view. A three-quarter photo alone leaves
            the profile incomplete. Choose the snout direction as it appears in
            the photo.
          </Check>
          <Check id="IMG-DUP-SELF">
            Putting the side photo in both slots blocks submission. Leave
            optional angles empty until you have a separate shot.
          </Check>
        </>
      ),
    },
    {
      id: "own-photos",
      icon: <ExhibitIcon name="owner" />,
      label: "Originals",
      hint: "Collection matches",
      title: "When a photo matches",
      content: (
        <>
          <div className="guide-pair">
            <Example view="dorsal" caption="Your original, with permission" />
            <Example
              view="dorsal"
              issue="✕ Duplicate"
              caption="Same image already published"
            />
          </div>
          <Check id="IMG-DUP-PUBLISHED">
            A near-identical match to a published image blocks submission. Check
            the specimen ID and contact the curator if the match is wrong. Never
            reuse an image from the catalogue.
          </Check>
          <Check id="IMG-SIMILAR-PUBLISHED">
            Two skulls at the same angle can look very similar. Check the
            original file and confirm who photographed it. A crop or mirror
            image of a published shot is still the same photograph.
          </Check>
        </>
      ),
    },
  );
  return (
    <Guide path="/contribute/photo-guide" title="Photo guide">
      <p className="guide-lead">
        Start with the side view. The other five are optional. Select an angle
        or a check to see what to change.
      </p>
      <GuideIndex topics={topics} />
      <p className="guide-caption">
        AI-generated teaching examples based on{" "}
        <Link href="/species/domestic-cat/specimens/SPEC-0003">SPEC-0003</Link>.
        Use the original record for anatomy. File sizes and matches are
        illustrative. Fix blocking issues, review warnings and use tips as
        needed.
      </p>
    </Guide>
  );
}
