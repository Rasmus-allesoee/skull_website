import Link from "next/link";

import { Guide } from "@/features/contribute/Guide";
import { createPageMetadata } from "@/config/metadata";
import { siteConfig } from "@/config/site";

export const metadata = createPageMetadata({
  title: "Privacy and analytics",
  description:
    "How Skull Collection handles contributor information, uploads, review, retention and production analytics.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <Guide path="/privacy" title="Privacy and analytics">
      <p className="guide-lead">
        Rasmus Allesøe Nielsen, based in Denmark, is the data controller for
        Skull Collection. Contact{" "}
        <a href={"mailto:" + siteConfig.contactEmail}>
          {siteConfig.contactEmail}
        </a>{" "}
        about your information or a specimen.
      </p>
      <nav className="notice-links" aria-label="On this page">
        <a href="#submissions">Submissions</a>
        <a href="#publication">Public records</a>
        <a href="#retention">Storage</a>
        <a href="#analytics">Analytics</a>
        <a href="#contact">Your rights</a>
      </nav>
      <div className="terms-copy">
        <section id="submissions" aria-labelledby="submissions-title">
          <h2 id="submissions-title">Submitting a skull</h2>
          <div>
            <p>
              Draft answers and photos are stored in this browser using local
              storage and IndexedDB. Clear your draft or site data on a shared
              device. Email confirmation can stay in this browser for 180 days.
              A downloaded package stays on your device until you delete it.
              Photo checks run locally before submission. Searching for an
              animal sends search text directly to GBIF and iNaturalist.
              Reference images can load from iNaturalist and its Amazon storage.
              OpenFreeMap receives map tile requests for the area you view.
              Those services receive network details including your IP address.
            </p>
            <p>
              Corrections prefill published facts. Your explanation stays in the
              private review history. Only accepted changes and the correction
              ID enter the public record.
            </p>
            <p>
              Hosted submissions use an email address for verification, review
              messages and removal requests. We cannot take an online submission
              without it. Keep the emailed status link private. The reviewer can
              see your private note, email and uploaded material. A human
              decides publication.
            </p>
          </div>
        </section>
        <section id="publication">
          <h2>Public records</h2>
          <div>
            <p>
              Your chosen public name or pseudonym, photographer credit,
              approved photos, specimen information and any public locality are
              visible worldwide. A pin is published where placed, even when
              approximate, except that community records for threatened species
              are generalised to about 10 km. Leave out sensitive places and
              personal details. Record data and credits enter public Git
              history. Private notes and email addresses stay out of public
              records.
            </p>
          </div>
        </section>
        <section id="grounds">
          <h2>Why we process data</h2>
          <div>
            <p>
              We use the information needed to review and publish a submission
              at your request under the{" "}
              <Link href="/contribute/terms">contributor terms</Link> (GDPR
              Article 6(1)(b)). We rely on legitimate interests (Article
              6(1)(f)) to prevent abuse, secure the service, keep evidence of
              permission, handle disputes and understand aggregate site use. See
              the{" "}
              <a href="https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/legal-grounds-processing-data_en">
                European Commission’s guide to legal grounds
              </a>
              .
            </p>
          </div>
        </section>
        <section id="retention" aria-labelledby="retention-heading">
          <h2 id="retention-heading">Storage and services</h2>
          <div>
            <p>
              Vercel hosts the site and temporary private uploads. GitHub
              handles processing, private review, publication and archiving.
              Cloudflare Turnstile checks for abuse and Cloudflare serves public
              media. Google’s Gmail delivers verification and status messages.
              GBIF also checks submitted names. These providers may handle data
              outside the European Economic Area, including in the United
              States. The private upload store and submission functions are in
              Frankfurt.
            </p>
            <p>
              For transfers to certified US recipients within the scope of their
              certification, the European Commission recognises the{" "}
              <a href="https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/eu-us-data-transfers_en">
                EU–US Data Privacy Framework
              </a>
              . Other transfers may use safeguards such as the Commission’s
              standard contractual clauses. See the transfer terms of{" "}
              <a href="https://vercel.com/legal/privacy-notice">Vercel</a>,{" "}
              <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
                GitHub
              </a>
              ,{" "}
              <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a>{" "}
              and{" "}
              <a href="https://policies.google.com/privacy/frameworks">
                Google
              </a>
              .<a href="#contact"> Contact us</a> for details or a copy of
              applicable safeguards.
            </p>
          </div>
        </section>
        <section id="cleanup">
          <h2>How long we keep data</h2>
          <div>
            <p>
              The scheduled cleanup applies to the private intake store.
              Unfinished uploads expire after two days. Processing removes
              originals when it has prepared review copies. Candidate photos are
              cleared on publication or seven days after rejection or
              withdrawal. Withdrawn submission details are cleared after seven
              days.
            </p>
            <p>
              For published or rejected records the private note is removed
              after 30 days and contact details, submission payload and status
              after 365 days. You may request earlier deletion. Requests for
              changes close after 90 days without a revision. The same seven-day
              cleanup applies as for withdrawals. A minimal withdrawal status
              remains for 365 days.
            </p>
            <p>
              The firewall limits requests. Daily cleanup removes verification
              counters once they are three hours old. We use a keyed hash of
              your address to limit simultaneous uploads. Daily cleanup releases
              reservations after closure or abandonment once they are at least
              three hours old.
            </p>
            <p>
              Published records and photo archives are kept for the collection.
              Private review history, including reduced previews, is kept
              indefinitely for provenance. Intake cleanup does not erase
              correspondence in mailboxes (including private notes forwarded for
              review), public repository history or copies already downloaded by
              others. You can request website removal at any time.
            </p>
          </div>
        </section>

        <section id="analytics" aria-labelledby="analytics-heading">
          <h2 id="analytics-heading">Production-only analytics</h2>
          <div>
            <p>
              The live Vercel production deployment uses Vercel Web Analytics to
              collect aggregated page-view information. Local development and
              Preview deployments do not send analytics data.
            </p>
            <p>
              The integration does not use third-party cookies, advertising
              profiles or custom event tracking. We do not intentionally send
              names, email addresses, free-form search text, or private
              collection notes as analytics fields.
            </p>
            <p>
              Page-view URLs are recorded without query parameters or fragments,
              so catalog searches, map selections, and other URL-backed controls
              are not included in the analytics URL.
            </p>
          </div>
        </section>

        <section aria-labelledby="data-heading">
          <h2 id="data-heading">Page-view data</h2>
          <div>
            <p>
              Vercel Web Analytics may process an anonymous page-view event with
              information such as the visited public path, timestamp, referrer,
              broad location, device type, operating system, and browser. The
              service is configured here for aggregated traffic insight rather
              than individual profiling.
            </p>
            <p>
              Read Vercel&apos;s current explanations of its Web Analytics
              privacy model in the{" "}
              <a
                href="https://vercel.com/docs/analytics/privacy-policy"
                rel="noreferrer"
                target="_blank"
              >
                Vercel Web Analytics privacy documentation
              </a>
              .
            </p>
          </div>
        </section>

        <section id="contact" aria-labelledby="contact-heading">
          <h2 id="contact-heading">Your rights</h2>
          <div>
            <p>
              For questions about this notice, the collection, or a rights
              concern, contact{" "}
              <a href={"mailto:" + siteConfig.contactEmail}>
                {siteConfig.contactEmail}
              </a>
              .
            </p>
            <p>
              You may request access, correction, erasure, restriction or
              portability where applicable, or object to processing based on
              legitimate interests. We may ask you to verify your request. Read
              about{" "}
              <a href="https://commission.europa.eu/law/law-topic/data-protection/information-individuals_en">
                your data rights
              </a>{" "}
              or{" "}
              <a href="https://www.datatilsynet.dk/english/file-a-complaint">
                complain to the Danish Data Protection Agency
              </a>
              .
            </p>
          </div>
        </section>
      </div>
    </Guide>
  );
}
