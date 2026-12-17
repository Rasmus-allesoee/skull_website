import Link from "next/link";
import { createPageMetadata } from "@/config/metadata";
import {
  Guide,
  GuideIndex,
  Acceptance,
  type Topic,
} from "@/features/contribute/Guide";
import { LengthFigure } from "@/features/contribute/LengthFigure";
import { getMeasurementReference } from "@/data/measurements";
import { methodologyHref } from "@/domain/methodology/links";
import {
  ageClassCriteria,
  ageClassNote,
  conditionCriteria,
  conditionNote,
  identificationConfidenceCriteria,
  identificationRankCriteria,
  measurementMethodCriteria,
  type Criterion,
} from "@/domain/vocabulary/criteria";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

export const metadata = createPageMetadata({
  path: "/contribute/data-guide",
  title: "Data guide",
  description:
    "Choose a defensible identification, measure skull length and document condition, age, origin and preparation.",
});

function Choices({ items }: { items: readonly Criterion<string>[] }) {
  return (
    <dl className="criteria">
      {items.map((item) => (
        <div key={item.value}>
          <dt>{item.label}</dt>
          <dd>{item.description}</dd>
        </div>
      ))}
    </dl>
  );
}
function Scale({ items }: { items: readonly Criterion<string>[] }) {
  return (
    <div className="criteria-scale">
      {items.map((item) => (
        <details key={item.value}>
          <summary>{item.label}</summary>
          <p>{item.description}</p>
        </details>
      ))}
    </div>
  );
}
function Measurements() {
  return (
    <>
      <p>
        Record the greatest length in millimetres. Keep the tool parallel to the
        long axis. Repeat the reading before you put the skull away.
      </p>
      <div className="guide-pair">
        {(["mammal", "bird"] as const).map((profile) => {
          const definition = getMeasurementReference(profile).definitions.find(
            (d) => d.number === 1,
          )!;
          return (
            <div key={profile} className="length-card">
              <a href={methodologyHref("skullLength", profile)}>
                <LengthFigure profile={profile} />
                <span>
                  {profile === "bird" ? "Bird" : "Mammal"} landmarks ↗
                </span>
              </a>
              <p>{definition.description}</p>
            </div>
          );
        })}
      </div>
      <Choices items={measurementMethodCriteria} />
      <p className="field-tip">
        <strong>Example</strong> A ruler reading of 8.4 cm becomes 84 mm,
        approximate. For a fragment, measure what remains and describe the loss
        under <a href="#condition">Condition</a>.
      </p>
    </>
  );
}
export default function DataGuide() {
  const topics: Topic[] = [
    {
      id: "identification",
      icon: <ExhibitIcon name="search" />,
      label: "Identification",
      hint: "Rank & confidence",
      title: "How far can you identify it?",
      content: (
        <>
          <p>
            Compare several views with a reliable reference. Check the tooth
            pattern or bill shape, then the skull’s proportions. Stop at the
            narrowest group you can support.
          </p>
          <Choices items={identificationRankCriteria} />
          <h3>How sure are you about that group?</h3>
          <Choices items={identificationConfidenceCriteria} />
          <p className="field-tip">
            <strong>Example</strong> You can recognise a gull but cannot place
            its genus. Choose Laridae and give your confidence in the family.
            Leave the species open.
          </p>
        </>
      ),
    },
    {
      id: "measurements",
      icon: <ExhibitIcon name="ruler" />,
      label: "Measurements",
      hint: "Mammal & bird",
      title: "Where to measure length",
      content: <Measurements />,
    },
    {
      id: "condition",
      icon: <ExhibitIcon name="condition" />,
      label: "Condition",
      hint: "Preservation scale",
      title: "What has survived?",
      content: (
        <>
          <p>{conditionNote}</p>
          <p>
            Inspect both sides, the palate and the base. Open two grades to
            compare them. For birds, consider the bill, eye sockets and delicate
            bone bridges.
          </p>
          <Scale items={conditionCriteria} />
          <p className="field-tip">
            <strong>Poor or fragmentary</strong> Measure only the greatest
            remaining length. Describe what is missing, for example “Back of
            braincase missing, both cheek arches broken.”
          </p>
        </>
      ),
    },
    {
      id: "age",
      icon: <ExhibitIcon name="age" />,
      label: "Age",
      hint: "Evidence & limits",
      title: "Which signs agree?",
      content: (
        <>
          <p>{ageClassNote}</p>
          <p>
            These dental criteria are for mammals. For a bird, rely on known
            history or a species-specific reference. Size alone is weak
            evidence.
          </p>
          <Scale items={ageClassCriteria} />
          <p className="field-tip">
            <strong>Unsure?</strong> Choose Indeterminate if the signs conflict.
            Leave age blank if you did not assess it.
          </p>
        </>
      ),
    },
    {
      id: "pathology-and-trauma",
      icon: <ExhibitIcon name="info" />,
      label: "Observations",
      hint: "Pathology & trauma",
      title: "Describe what you see",
      content: (
        <>
          <p>
            Record the side, part of the skull and visible change. Separate what
            you observed from a possible cause.
          </p>
          <dl className="criteria">
            <div>
              <dt>Pathology</dt>
              <dd>
                Signs of disease or unusual development, such as a malformed
                tooth. Describe the shape or surface without guessing a
                diagnosis.
              </dd>
            </div>
            <div>
              <dt>Trauma</dt>
              <dd>
                Signs of injury to the animal. A healed fracture belongs here. A
                break you caused while cleaning belongs under condition.
              </dd>
            </div>
            <div>
              <dt>Not assessed</dt>
              <dd>
                Use this if you could not check. Choose No only after looking
                for signs.
              </dd>
            </div>
          </dl>
          <p className="field-tip">
            <strong>Useful wording</strong> “Raised, rough bone around the left
            upper canine socket.” Include a clear view of that side if possible.
          </p>
        </>
      ),
    },
    {
      id: "location",
      icon: <ExhibitIcon name="pin" />,
      label: "Location",
      hint: "Precision & privacy",
      title: "Where was it found?",
      content: (
        <>
          <p>
            Record where the specimen came from, even if you acquired it
            elsewhere. Use Unknown when the country is uncertain. A pin is
            optional.
          </p>
          <dl className="criteria">
            <div>
              <dt>Exact</dt>
              <dd>
                Use a known find point only if it is safe to share publicly.
              </dd>
            </div>
            <div>
              <dt>Approximate</dt>
              <dd>
                Place the pin at the centre of the known area and choose a
                radius covering your uncertainty. The centre itself is public.
              </dd>
            </div>
            <div>
              <dt>Country only</dt>
              <dd>
                Leave the pin blank for a private address or sensitive site.
                Omit identifying details from the place name and public notes
                too.
              </dd>
            </div>
          </dl>
          <p className="field-tip">
            <strong>Before sharing</strong> The curator generalises community
            points for threatened species to about 10 km. Do not rely on this to
            conceal a location. The map never infers a point from a name or
            photo.
          </p>
          <p>
            Give the year alone if that is all you know. Record the acquisition
            method separately from the cause of death.
          </p>
        </>
      ),
    },
    {
      id: "preparation",
      icon: <ExhibitIcon name="preparation" />,
      label: "Preparation",
      hint: "Cleaning history",
      title: "Which steps were used?",
      content: (
        <>
          <p>
            Record each known stage separately. Leave unrecorded stages blank,
            even when the skull looks clean.
          </p>
          <dl className="criteria">
            <div>
              <dt>Defleshing</dt>
              <dd>
                How tissue was removed. Select every method used, such as burial
                followed by maceration.
              </dd>
            </div>
            <div>
              <dt>Degreasing</dt>
              <dd>
                How fats were removed. Include the method if known, even if some
                staining remains.
              </dd>
            </div>
            <div>
              <dt>Whitening</dt>
              <dd>
                How the colour was lightened. Natural ivory colour alone tells
                you little about treatment.
              </dd>
            </div>
          </dl>
          <p>
            Use cleaning notes for repairs, reattached teeth or a fixed jaw. See
            the{" "}
            <a href="/guides/skull-preparation">
              illustrated preparation guide ↗
            </a>{" "}
            for methods.
          </p>
        </>
      ),
    },
    {
      id: "what-we-accept",
      icon: <ExhibitIcon name="owner" />,
      label: "Eligibility",
      hint: "What we accept",
      title: "Can I contribute this skull?",
      content: (
        <>
          <Acceptance />
          <p>
            One specimen per record. Include the skull’s family, your
            confidence, a side photograph and its direction, skull length,
            condition and country. If the skull cannot be placed in a family,
            wait until you can narrow down the identification.
          </p>
          <Link href="/contribute/photo-guide">Check photo requirements →</Link>
        </>
      ),
    },
    {
      id: "credit",
      icon: <ExhibitIcon name="record" />,
      label: "Credit",
      hint: "Public & private",
      title: "What will people see?",
      content: (
        <>
          <dl className="criteria">
            <div>
              <dt>Public</dt>
              <dd>
                Your chosen display credit, photographer credit, approved
                photographs, identification, specimen details, locality and
                public notes. Check that nobody’s contact details or home
                address appear here.
              </dd>
            </div>
            <div>
              <dt>Private</dt>
              <dd>
                Your email and note to the curator. Use the private note to
                explain uncertainty or flag a sensitive detail. Keep your status
                link to yourself.
              </dd>
            </div>
          </dl>
          <p>
            Choose a public name or pseudonym. Credit any other photographer and
            confirm their permission. Keep personal contact details out of the
            public record.
          </p>
          <p>
            <a href="/contribute/terms">Contributor terms</a> ·{" "}
            <a href="/privacy#submissions">Submission privacy</a>
          </p>
        </>
      ),
    },
  ];
  return (
    <Guide path="/contribute/data-guide" title="Data guide">
      <p className="guide-lead">
        Choose a question from the form. Leave unknown optional values blank. A
        zero is a recorded observation.
      </p>
      <GuideIndex topics={topics} />
    </Guide>
  );
}
