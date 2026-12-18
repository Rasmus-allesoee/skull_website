import { GuideHeader } from "@/features/contribute/Guide";
import { getCollection } from "@/data/collection";
import Image from "next/image";
import type { Metadata } from "next";

import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { getSubmissionFormData } from "@/data/submissions";
import { contributorTermsVersion } from "@/domain/submissions/schema";
import { SubmissionForm } from "@/features/submission/SubmissionForm";

import "maplibre-gl/dist/maplibre-gl.css";
import "./submission.css";

export const metadata: Metadata = {
  ...createPageMetadata({
    title: "Submit a specimen",
    description:
      "Describe a mammal or bird skull, check it against the collection's rules, and send it to the curator for review.",
    path: "/contribute/submit",
  }),
  // The landing page is discoverable. Keep private form journeys out of search.
  robots: { index: false, follow: false },
};

export default function SubmitSpecimenPage() {
  const data = getSubmissionFormData();
  const examples = getCollection().media.filter(
    (asset) => asset.specimenId === "SPEC-0003",
  );
  return (
    <MuseumShell
      activePath="/contribute/submit"
      documentNavigation
      footerContext="Submit a specimen"
      mainClassName="submission-page submission-workspace"
    >
      <nav aria-label="Breadcrumb" className="site-breadcrumb">
        <ol>
          <li>
            <a href="/contribute">Contribute</a>
          </li>
          <li aria-current="page">Submit a specimen</li>
        </ol>
      </nav>
      <GuideHeader
        path="/contribute/submit"
        title="Submit a specimen"
        separate
      />
      <noscript>
        <p className="submission-noscript">
          The submission form needs JavaScript, because it checks photos and
          answers in your browser. To contribute without it, write to{" "}
          <a href={`mailto:${siteConfig.contactEmail}`}>
            {siteConfig.contactEmail}
          </a>
          .
        </p>
      </noscript>
      <SubmissionForm
        viewExamples={Object.fromEntries(
          examples.map((asset) => [
            asset.view,
            <Image
              key={asset.view}
              src={asset.publicPath}
              width={asset.width}
              height={asset.height}
              sizes="260px"
              alt=""
            />,
          ]),
        )}
        mode="package"
        termsVersion={contributorTermsVersion}
        {...data}
      />
    </MuseumShell>
  );
}
