import Link from "next/link";
import Image from "next/image";
import { photoExamples } from "@/domain/submissions/photoViews";
import { createPageMetadata } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { getCatalog } from "@/data/catalog";
import { Guide, Acceptance } from "@/features/contribute/Guide";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";
import { LengthFigure } from "@/features/contribute/LengthFigure";

export const metadata = createPageMetadata({
  path: "/contribute",
  title: "Contribute",
  description:
    "Prepare photographs and records for a curator-reviewed mammal or bird skull.",
});
export default function Contribute() {
  const { taxa } = getCatalog();
  const gaps = [
    ["Erinaceidae", "Erinaceus europaeus", "European hedgehog"],
    ["Corvidae", "Corvus corax", "Common raven"],
  ].flatMap(([family, species, name]) =>
    taxa.some(({ taxon }) => taxon.scientificName === species)
      ? []
      : [
          taxa.some(({ taxon }) => taxon.hierarchy.familyName === family)
            ? name
            : name + " (" + family + ")",
        ],
  );
  return (
    <Guide path="/contribute" title="Contribute a skull">
      <div className="intake-note">
        <ExhibitIcon name="info" />
        <span>
          <strong>Public submissions are closed.</strong> You can prepare a
          record now. Only the curator can send one.
        </span>
        <a href={"mailto:" + siteConfig.contactEmail}>Contact the curator ↗</a>
      </div>
      <div className="contribute-layout">
        <div>
          <div className="guide-pair">
            <Link href="/contribute/photo-guide" className="guide-entry">
              <Image
                src={photoExamples.oblique}
                alt="Example of a three-quarter view of a cat skull"
                width={762}
                height={508}
                sizes="(max-width: 46rem) 46vw, 29vw"
              />
              <strong>Photo guide ↗</strong>
              <span>Six views and how to fix common problems</span>
            </Link>
            <Link href="/contribute/data-guide" className="guide-entry">
              <LengthFigure profile="bird" />
              <strong>Data guide ↗</strong>
              <span>Identify, measure and describe a skull</span>
            </Link>
          </div>
          <section className="guide-block">
            <h2>What we accept</h2>
            <Acceptance />
            {gaps.length > 0 && (
              <p className="field-tip">
                <strong>Missing from the collection</strong> {gaps.join(" · ")}.
                Another skull of a species already here is just as welcome.
              </p>
            )}
          </section>
        </div>
        <section className="guide-block submission-steps">
          <h2>From skull to record</h2>
          <ol>
            {[
              [
                "Prepare one skull",
                "Identify it at least to family and say how sure you are. Take a side photo and record which way the snout points.",
              ],
              [
                "Describe it",
                "Measure skull length in millimetres, assess condition and give the country where it was found. Choose Unknown if needed.",
              ],
              [
                "Check and send",
                "Choose a public credit, verify your private email and confirm the terms. Fix blocking issues and check any warnings.",
              ],
              [
                "Follow the review",
                "Keep your private status link. The curator can request changes before publication. You can withdraw during review.",
              ],
            ].map(([heading, text]) => (
              <li key={heading}>
                <strong>{heading}</strong>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <p>
            You keep copyright. The <Link href="/contribute/terms">terms</Link>{" "}
            let us process, show and compare your work. You can request removal
            from the site.
          </p>
          <a className="form-entry" href="/contribute/submit#start">
            Start a submission <span>→</span>
          </a>
        </section>
      </div>
    </Guide>
  );
}
