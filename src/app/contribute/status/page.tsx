import Link from "next/link";
import type { Metadata } from "next";

import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { SubmissionStatusView } from "@/features/submission/SubmissionStatusView";

import "../submit/submission.css";

export const metadata: Metadata = {
  ...createPageMetadata({
    title: "Submission status",
    description: "Follow a specimen submission from receipt to publication.",
    path: "/contribute/status",
  }),
  // Every status link is private; the page itself says nothing on its own.
  robots: { index: false, follow: false },
};

/**
 * A submission's status (plan section 4.7). The signed token travels in the
 * link's fragment, which browsers never send to a server, so it stays out
 * of logs and analytics; the page posts it to the status API.
 */
export default function SubmissionStatusPage() {
  return (
    <MuseumShell
      activePath="/contribute/status"
      documentNavigation
      footerContext="Submission status"
      mainClassName="submission-page"
    >
      <nav aria-label="Breadcrumb" className="site-breadcrumb">
        <ol>
          <li>
            <Link href="/contribute" prefetch={false}>
              Contribute
            </Link>
          </li>
          <li aria-current="page">Submission status</li>
        </ol>
      </nav>
      <header className="submission-intro">
        <p className="eyebrow">Contribute</p>
        <h1>Submission status.</h1>
      </header>
      <noscript>
        <p className="submission-noscript">
          This page needs JavaScript to read the status link. To ask about a
          submission, write to{" "}
          <a href={`mailto:${siteConfig.contactEmail}`}>
            {siteConfig.contactEmail}
          </a>{" "}
          with its ID.
        </p>
      </noscript>
      <SubmissionStatusView />
    </MuseumShell>
  );
}
