import { createPageMetadata } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { contributorTermsVersion } from "@/domain/submissions/schema";
import { Guide, Acceptance } from "@/features/contribute/Guide";
export const metadata = createPageMetadata({
  path: "/contribute/terms",
  title: "Contributor terms",
  description:
    "Contributor rights, site licence, review and removal of specimen records and photographs.",
});
export default function Terms() {
  return (
    <Guide path="/contribute/terms" title="Contributor terms">
      <p className="guide-lead">
        Version 1 · {contributorTermsVersion} · contributor_licence_v1
      </p>
      <div className="terms-copy">
        <section>
          <h2>Before sending</h2>
          <div>
            <Acceptance />
            <p>
              For a correction, these permissions cover only the changes you
              propose. You do not need to own the specimen or its photographs.
              The existing credit and photo rights stay in place.
            </p>
            <p>
              For a new specimen, confirm that you can grant the permissions
              below for every file and answer. If another person took the
              photographs, obtain their agreement to these terms and their
              public credit first. Describe one real specimen as accurately as
              you can.
            </p>
          </div>
        </section>
        <section>
          <h2>What you grant</h2>
          <div>
            <p>
              You and any other rights holders keep your copyright. You grant
              Skull Collection a non-exclusive, worldwide, royalty-free licence
              to host, process, display and compare the submitted photographs
              and data on this site.
            </p>
            <p>
              We may use hosting and processing services to review and deliver
              the record, remove backgrounds, resize images and normalise
              colour. Visitors can compare specimens and export comparison
              images and measurements. This grants no general licence to
              redistribute your work.
            </p>
          </div>
        </section>
        <section>
          <h2>Credit and review</h2>
          <div>
            <p>
              The curator reviews the submission, may refine an identification
              or request changes and decides whether to publish. Community
              records show your selected credit or pseudonym. Approved
              photographs, specimen details, credits and public locations are
              visible worldwide. Public record data also enter the project’s
              public repository.
            </p>
            <p>
              Use a private note for review details. Read the{" "}
              <a href="/privacy#submissions">privacy notice</a> before sending.
              The submission records which version you accepted.
            </p>
          </div>
        </section>
        <section>
          <h2>Changing your mind</h2>
          <div>
            <p>
              Before publication, use the withdrawal option on your private
              status page when available. For a correction or removal, email{" "}
              <a href={"mailto:" + siteConfig.contactEmail}>
                {siteConfig.contactEmail}
              </a>{" "}
              with the specimen or submission ID. We may ask you to verify your
              connection to the record.
            </p>
            <p>
              We honour requests to take your contribution down from the
              website. We cannot recall existing exports, third-party copies or
              earlier public repository history. Private review evidence may
              remain as described in the privacy notice.
            </p>
          </div>
        </section>
      </div>
    </Guide>
  );
}
