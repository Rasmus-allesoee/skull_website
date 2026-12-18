import { PhotoPair } from "@/features/contribute/PhotoPair";
import Image from "next/image";
import Link from "next/link";
import { createPageMetadata } from "@/config/metadata";
import { getCollection } from "@/data/collection";
import { canonicalViews, type CanonicalView } from "@/domain/content/types";
import {
  photoExamples,
  qualityExamples,
  viewCopy,
} from "@/domain/submissions/photoViews";
import { photoRules } from "@/domain/submissions/rules/photos";
import { parseRulesConfig } from "@/domain/submissions/config";
import rules from "../../../../content/submissions/rules-config.json";
import { Guide, GuideIndex, type Topic } from "@/features/contribute/Guide";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

export const metadata = createPageMetadata({
  path: "/contribute/photo-guide",
  title: "Photo guide",
  description:
    "Set up six skull views and learn how to control depth of field, framing, light, perspective, colour and backgrounds.",
});
const { photos } = parseRulesConfig(rules);
function Example({
  file,
  issue,
  caption,
}: {
  file: string;
  issue?: string;
  caption: string;
}) {
  return (
    <figure className={issue ? "retake" : "keep"}>
      <a
        href={file}
        target="_blank"
        aria-label={"Enlarge " + caption + " (new tab)"}
      >
        <Image
          src={file}
          alt={issue ? issue + " · " + caption : caption}
          width={762}
          height={508}
          sizes="(max-width: 46rem) 46vw, 37vw"
        />
        <ExhibitIcon name="fullscreen" />
      </a>
      <figcaption>
        <strong>{issue ?? "✓ Keep"}</strong>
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
        {{ block: "Required", warn: "Check", tip: "Tip" }[rule.severity]}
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

const angleNames: Record<CanonicalView, string> = {
  lateral: "Side",
  oblique: "Oblique",
  frontal: "Front",
  dorsal: "Top",
  ventral: "Underside",
  "mandible-dorsal": "Lower jaw",
};

function Views() {
  return (
    <>
      <p>
        Start with the side view. Add any of the other five angles you can
        photograph.
      </p>
      <div className="angle-picker">
        {canonicalViews.map((view) => (
          <div key={view} className="angle-choice">
            <a href={"#" + view} aria-controls={view}>
              <Silhouette view={view} />
              {angleNames[view]}
            </a>
            <div id={view} className="angle-shot" tabIndex={-1}>
              <Image
                src={photoExamples[view]}
                alt={"Cat skull · " + viewCopy[view].label}
                width={762}
                height={508}
                sizes="(max-width: 46rem) 92vw, 39vw"
              />
              <div>
                <span>
                  {view === "lateral" ? "Required" : "Optional"} ·{" "}
                  {["lateral", "oblique", "frontal"].includes(view)
                    ? "Eye level"
                    : "Overhead"}
                </span>
                <h3>{viewCopy[view].label}</h3>
                <p>{viewCopy[view].instruction}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="view-checks">
        <Check id="IMG-LATERAL">
          Include a true side profile and mark which way the snout points.
        </Check>
        <Check id="IMG-DUP-SELF">
          Use each photo once. Leave the slot empty if you lack that angle.
        </Check>
      </div>
    </>
  );
}

type Mistake = [key: keyof typeof qualityExamples, label: string, fix: string];

function Mistakes({ items }: { items: Mistake[] }) {
  return (
    <div className="guide-pair mistakes">
      {items.map(([key, label, fix]) => (
        <Example
          key={key}
          file={qualityExamples[key]}
          issue={label}
          caption={fix}
        />
      ))}
    </div>
  );
}

function FrontalPair({
  example,
  instruction,
  good,
  bad,
}: {
  example: string;
  instruction: string;
  good: string;
  bad: string;
}) {
  const original = getCollection().media.find(
    (asset) => asset.specimenId === "SPEC-0003" && asset.view === "frontal",
  )!.publicPath;
  return (
    <PhotoPair
      original={original}
      example={example}
      instruction={instruction}
      good={good}
      bad={bad}
    >
      <Example file={original} caption={good} />
      <Example file={example} issue="✕ Retake" caption={bad} />
    </PhotoPair>
  );
}

export default function PhotoGuide() {
  const topics: Topic[] = [
    {
      id: "views",
      label: "Views",
      hint: "Six angles",
      title: "Set up the view",
      icon: <ExhibitIcon name="specimen" />,
      content: <Views />,
    },
    {
      id: "focus",
      label: "Focus",
      hint: "Depth of field",
      title: "Check the teeth and the cheeks",
      icon: <ExhibitIcon name="coordinates" />,
      content: (
        <>
          <FrontalPair
            example={qualityExamples.shallow}
            instruction="From the front, the teeth can be sharp while the cheek arches fall outside the depth of field."
            good="Focus stack · sharp from front to back"
            bad="Simulated single frame · only the front teeth and nose are sharp"
          />
          <Check id="IMG-SHARP">
            Zoom in on the nearest tooth, then the far edge of the socket. If
            only one is sharp, back up a little, turn off portrait mode and
            focus partway between them.
          </Check>
          <p className="field-tip">
            <strong>Focus stacking</strong> · For frontal views, stacking helps
            keep the teeth and eye sockets sharp in the same picture. Fix the
            camera in place, take a series focused progressively farther back,
            then merge the sharp areas in stacking software. One shot often
            covers the top, underside or detached jaw.
          </p>
        </>
      ),
    },
    {
      id: "framing",
      label: "Framing",
      hint: "Size & edges",
      title: "Keep the whole skull in frame",
      icon: <ExhibitIcon name="fullscreen" />,
      content: (
        <>
          <p>
            A close crop is fine if the whole skull is visible. Centre it and
            follow the outline from the back of the skull to the tip of the nose
            or bill.
          </p>
          <Mistakes
            items={[
              [
                "small",
                "Too far away",
                "Use optical zoom so the teeth stay detailed.",
              ],
              [
                "offset",
                "Off-centre",
                "Move the skull to the middle of the grid.",
              ],
              [
                "cropped",
                "Cut off",
                "Include the back of the skull and every tooth or bill tip.",
              ],
            ]}
          />
          <div className="view-checks">
            <Check id="IMG-FRAMING">
              If you see an edge warning, check for missing bone. A stand or the
              edge of a sheet can also trigger it.
            </Check>
            <Check id="IMG-SUBJECT-RES">
              Aim for at least{" "}
              {photos.min_subject_long_edge_px.toLocaleString("en")} pixels
              along the skull itself.{" "}
              <a href="#distance-and-zoom">Choose your distance →</a>
            </Check>
          </div>
        </>
      ),
    },
    {
      id: "light",
      label: "Lighting",
      hint: "Exposure & shadows",
      title: "Keep texture in light and shade",
      icon: <ExhibitIcon name="sun" />,
      content: (
        <>
          <p>
            Start beside a bright window out of direct sun. A sheer curtain
            softens the light.
          </p>
          <Mistakes
            items={[
              [
                "bright",
                "Overexposed",
                "Lower exposure until you can see texture on the forehead.",
              ],
              [
                "dark",
                "Underexposed",
                "Move closer to the window or raise exposure.",
              ],
              [
                "flash",
                "Harsh flash",
                "Turn off direct flash to remove shiny white patches.",
              ],
              [
                "shadow",
                "Deep shadows",
                "Bounce light onto the dark side with a white card.",
              ],
              [
                "contrast",
                "Too much contrast",
                "Reduce contrast until you can see detail inside the socket and on the cheek.",
              ],
            ]}
          />
          <Check id="IMG-EXPOSURE">
            Inspect the palest bone and the deepest recesses. Retake if the bone
            looks flat white or the whole skull looks grey.
          </Check>
        </>
      ),
    },
    {
      id: "distance-and-zoom",
      label: "Distance & zoom",
      hint: "Perspective",
      title: "Step back before zooming",
      icon: <ExhibitIcon name="search" />,
      content: (
        <>
          <FrontalPair
            example={qualityExamples.wide}
            instruction="Compare the width of the nose with the space between the cheeks."
            good="From farther back · natural proportions"
            bad="Simulated close wide-angle shot · enlarged muzzle and small sockets"
          />
          <p>
            A phone’s wide lens lets you get very close. At that distance the
            nose is much nearer the lens than the eye sockets, so it looks
            disproportionately large. Zooming from the same spot keeps that
            distortion.
          </p>
          <p className="field-tip">
            <strong>Try 2×</strong> · Start about 50 cm away or farther. Use the
            phone’s 2× optical lens if available to restore the framing. With a
            single lens, shoot at full resolution and crop lightly.{" "}
            <a href="#framing">Check framing →</a>
          </p>
        </>
      ),
    },
    {
      id: "colour",
      label: "Colour balance",
      hint: "Tint & saturation",
      title: "Match the bone in daylight",
      icon: <ExhibitIcon name="adjust" />,
      content: (
        <>
          <p>
            Compare the screen with the actual skull under one light source.
            Keep natural yellowing and stains visible.
          </p>
          <Mistakes
            items={[
              [
                "saturated",
                "Oversaturated",
                "Turn off vivid mode if the bone looks bright orange.",
              ],
              [
                "muted",
                "Undersaturated",
                "Reset saturation if warm tones have turned grey.",
              ],
              [
                "blue",
                "Blue cast",
                "Warm the white balance or choose the shade setting.",
              ],
              [
                "red",
                "Red cast",
                "Switch off warm lamps and reset white balance in daylight.",
              ],
            ]}
          />
          <Check id="IMG-CAST">
            Take a test shot with a neutral grey card beside the skull. Use it
            to set white balance, then remove the card.
          </Check>
        </>
      ),
    },
    {
      id: "background",
      label: "Background",
      hint: "Clutter & reflections",
      title: "Choose a plain, matte background",
      icon: <ExhibitIcon name="overlay" />,
      content: (
        <>
          <div className="guide-pair">
            <Example
              file={photoExamples["mandible-dorsal"]}
              caption="Matte paper with a clear outline"
            />
            <Example
              file={qualityExamples.clutter}
              issue="✕ Retake"
              caption="Tools and reflections distract from the outline"
            />
          </div>
          <p>
            Use a single sheet of plain matte paper that contrasts with the
            bone. Move rulers, labels and tools out of the picture. Hide any
            support completely behind the specimen.
          </p>
          <Check id="IMG-CUTOUT">
            Check the entire outline in the cut-out preview, especially around
            teeth, thin bones and bill tips. If a reflection or support remains,
            change the surface and try again.
          </Check>
        </>
      ),
    },
    {
      id: "files",
      icon: <ExhibitIcon name="record" />,
      label: "Files",
      hint: "Format & size",
      title: "Check the original file",
      content: (
        <>
          <p>
            Open the photo’s Info or Details panel and look for the file type
            and pixel dimensions.
          </p>
          <dl className="criteria">
            <div>
              <dt>Keep</dt>
              <dd>
                <strong>Side.jpg · 3,200 × 2,133 px</strong>
                <br />
                The format and dimensions are suitable. Send the original size.
              </dd>
            </div>
            <div>
              <dt>Convert</dt>
              <dd>
                <strong>Top.heic · 3,200 × 2,133 px</strong>
                <br />
                Export as JPEG at full size. Changing the filename alone won’t
                convert it.
              </dd>
            </div>
            <div>
              <dt>Replace</dt>
              <dd>
                <strong>Front.jpg · 800 × 533 px</strong>
                <br />
                This thumbnail is too small. Retrieve the original from your
                camera or phone.
              </dd>
            </div>
          </dl>
          <Check id="IMG-TYPE">
            Use a still JPEG, PNG or WebP. On iPhone, choose Most Compatible for
            new photos. Select sRGB if your editor offers a colour profile.
          </Check>
          <Check id="IMG-SIZE">
            The longer side must be at least{" "}
            {photos.min_long_edge_px.toLocaleString("en")} px. Each file can be
            up to {photos.max_megapixels} megapixels and 100 MB.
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
            <Example
              file={photoExamples.dorsal}
              caption="Your original, with permission"
            />
            <Example
              file={photoExamples.dorsal}
              issue="✕ Duplicate"
              caption="Same image already published"
            />
          </div>
          <Check id="IMG-DUP-PUBLISHED">
            A near-identical match to a published image blocks submission. Check
            the specimen ID and contact us if the match is wrong. Never reuse an
            image from the catalogue.
          </Check>
          <Check id="IMG-SIMILAR-PUBLISHED">
            Two skulls at the same angle can look very similar. Check the
            original file and confirm who photographed it. A crop or mirror
            image of a published shot is still the same photograph.
          </Check>
        </>
      ),
    },
  ];
  return (
    <Guide path="/contribute/photo-guide" title="Photo guide">
      <p className="guide-lead">
        Choose a view to set up your camera, or select a photo problem to see
        how to fix it.
      </p>
      <GuideIndex topics={topics} />
      <p className="guide-caption">
        The focus and distance comparisons use the original frontal photograph.
        Other images are AI-generated illustrations based on{" "}
        <Link href="/species/domestic-cat/specimens/SPEC-0003">SPEC-0003</Link>.
        Use the original record for anatomy. File sizes and matches are
        illustrative. Fix blocking issues, review warnings and use tips as
        needed.
      </p>
    </Guide>
  );
}
