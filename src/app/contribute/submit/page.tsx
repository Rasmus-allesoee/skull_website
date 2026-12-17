import Link from "next/link";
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
  return (
    <MuseumShell
      activePath="/contribute/submit"
      documentNavigation
      footerContext="Submit a specimen"
      mainClassName="submission-page"
    >
      <nav aria-label="Breadcrumb" className="site-breadcrumb">
        <ol>
          <li>
            <Link href="/contribute" prefetch={false}>
              Contribute
            </Link>
          </li>
          <li aria-current="page">Submit a specimen</li>
        </ol>
      </nav>
      <header className="submission-intro">
        <p className="eyebrow">Contribute</p>
        <h1>Submit a specimen.</h1>
        <p>
          Describe one skull: the animal, photos, measurements, condition, where
          it was found and how it was cleaned. Answers are checked as you go and
          saved in this browser until you send them. When online submission is
          paused, the form saves a package file for the curator instead.
        </p>
      </header>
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
        mode="package"
        termsVersion={contributorTermsVersion}
        {...data}
      />
    </MuseumShell>
  );
}
