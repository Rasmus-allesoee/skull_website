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
      "Describe a mammal or bird skull, check it against the collection's rules, and save a submission package for the curator.",
    path: "/contribute/submit",
  }),
  // Package mode is a preview for the curator; the public form opens with
  // hosted intake (submission plan, Gates 5 and 8).
  robots: { index: false, follow: false },
};

export default function SubmitSpecimenPage() {
  const data = getSubmissionFormData();
  return (
    <MuseumShell
      activePath=""
      documentNavigation
      footerContext="Submit a specimen"
      mainClassName="submission-page"
    >
      <nav aria-label="Breadcrumb" className="submission-breadcrumb">
        <ol>
          <li>
            <Link href="/" prefetch={false}>
              Home
            </Link>
          </li>
          <li aria-current="page">Submit a specimen</li>
        </ol>
      </nav>
      <header className="submission-intro">
        <p className="eyebrow">Preview · saves a package file</p>
        <h1>Submit a specimen.</h1>
        <p>
          Describe one skull: the animal, photos, measurements, condition, where
          it was found and how it was cleaned. Answers are checked as you go and
          saved in this browser. Online submission is not open yet: this preview
          saves a package file for the curator instead.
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
