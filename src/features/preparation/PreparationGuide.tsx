import Image from "next/image";
import type { ReactNode } from "react";
import type {
  GuideBlock,
  GuideMediaAsset,
  PreparationGuide as Guide,
} from "@/domain/guides/guide";
import { CitationList } from "@/components/Citations";
import { GuideCitation } from "./GuideCitation";
import { GuideIcon } from "./GuideIcon";
import { GuideContents, type Chapter } from "./GuideContents";
import { PreparationConditionThumbnail } from "./PreparationConditionThumbnail";
import { PreparationImageLightbox } from "./PreparationImageLightbox";
export function PreparationGuide({ guide }: { guide: Guide }) {
  const numbers = new Map(
    guide.metadata.citations.map((c, i) => [c.key, i + 1]),
  );
  const stages = guide.metadata.stages;
  const destinations: Record<string, string> = {
    ...Object.fromEntries(
      stages.flatMap((stage) =>
        stage.methods.map((method) => [method.title, method.id]),
      ),
    ),
    "Clear dish detergent": "detergent",
    "Clear aqueous ammonia": "ammonia-method",
    Acetone: "acetone-method",
    "Plain 3% peroxide": "peroxide-bath",
    "Diluted 12% cream developer": "cream-developer",
  };
  function column(name: string) {
    const symbol = /drawback|tradeoff|watch-out/i.test(name)
      ? "warning"
      : /advantage|why choose|best feature/i.test(name)
        ? "good"
        : /time|expectation/i.test(name)
          ? "time"
          : "";
    return (
      <span className="prep-column" data-tone={symbol}>
        {symbol && <GuideIcon name={symbol} />}
        {name}
      </span>
    );
  }
  let citationOccurrence = 0;
  const inline = (text: string) => {
    const nodes: ReactNode[] = [];
    let cursor = 0;
    const tokens =
      /\[cite:([a-z0-9-]+)\]|!\[([^\]\n]+)\]\(asset:([a-z][a-z0-9-]*)\)|\[([^\]\n]+)\]\(asset:([a-z][a-z0-9-]*)\)|\[([^\]\n]+)\]\(#([a-z][a-z0-9-]*)\)/g;
    for (const match of text.matchAll(tokens)) {
      const index = match.index ?? 0;
      nodes.push(text.slice(cursor, index));
      if (match[1]) {
        const key = match[1];
        const number = numbers.get(key)!;
        const citation = guide.metadata.citations.find(
          (item) => item.key === key,
        )!;
        const popoverId = `prep-citation-${key}-${citationOccurrence++}`;
        nodes.push(
          <GuideCitation id={popoverId} key={popoverId} number={number}>
            <span className="prep-citation-number">Reference {number}</span>
            <span>
              {citation.authors} ({citation.year ?? "n.d."}).{" "}
              <cite>{citation.title}</cite>.
            </span>
            <a href={citation.url} target="_blank" rel="noreferrer">
              Open source{" "}
              <span className="visually-hidden">(external link)</span>
            </a>
          </GuideCitation>,
        );
      } else if (match[3]) {
        nodes.push(
          <PreparationConditionThumbnail
            key={`prep-media-${match[3]}-${index}`}
            asset={asset(match[3])}
          />,
        );
      } else if (match[5]) {
        nodes.push(
          <PreparationImageLightbox
            key={`prep-image-${match[5]}-${index}`}
            asset={asset(match[5])}
            label={match[4]!}
          />,
        );
      } else {
        nodes.push(
          <a
            key={`prep-link-${match[7]}-${index}`}
            className="prep-inline-link"
            href={`#${match[7]}`}
          >
            {match[6]}
          </a>,
        );
      }
      cursor = index + match[0].length;
    }
    nodes.push(text.slice(cursor));
    return nodes;
  };
  const asset = (id: string) => guide.media.find((a) => a.assetId === id)!;
  const chapters: Chapter[] = [];
  for (const heading of guide.headings) {
    if (heading.level === 2) {
      chapters.push({
        id: heading.id,
        title:
          stages.find((stage) => stage.id === heading.id)?.title ??
          heading.text.replace(/^0\. /, ""),
        topics: [],
      });
    } else {
      const method = stages
        .flatMap((stage) => stage.methods)
        .find((method) => method.id === heading.id);
      chapters
        .at(-1)!
        .topics.push({ ...heading, text: method?.title ?? heading.text });
    }
  }
  chapters[0]!.topics.push({
    level: 3,
    id: "starting-condition",
    text: "Where should I start?",
  });
  chapters.push({ id: "references", title: "References", topics: [] });
  const pairedMethods = new Map<
    string,
    { id: string; label: string; icon: string }
  >();
  for (const method of stages.find((stage) => stage.id === "defleshing")!
    .methods) {
    const trim =
      method.id === "above-ground" ? "prep-above" : "prep-" + method.id;
    pairedMethods.set(method.id, {
      id: trim,
      label: "How much tissue should I remove first?",
      icon: "preparation",
    });
    pairedMethods.set(trim, {
      id: method.id,
      label: "Continue to " + method.title.replace(/^\d+\. /, ""),
      icon: "defleshing",
    });
  }
  function render(block: GuideBlock, index: number): ReactNode {
    switch (block.kind) {
      case "paragraph":
        return <p key={index}>{inline(block.text)}</p>;
      case "heading": {
        const H = `h${block.level}` as "h2" | "h3" | "h4";
        return (
          <H key={index} id={block.id} tabIndex={-1} data-topic>
            <GuideIcon name={block.id} />
            {block.level === 2 ? block.text.replace(/^0\. /, "") : block.text}
            <a
              className="prep-heading-link"
              href={`#${block.id}`}
              aria-label={`Link to ${block.text}`}
            >
              <GuideIcon name="link" />
            </a>
          </H>
        );
      }
      case "figure":
        return <GuideFigure key={index} asset={asset(block.asset)} />;
      case "subheading":
        return (
          <h4 key={index} className="prep-details-heading">
            {block.text}
          </h4>
        );
      case "list": {
        const L = block.ordered ? "ol" : "ul";
        return (
          <L key={index}>
            {block.items.map((item, i) => (
              <li key={i}>{inline(item)}</li>
            ))}
          </L>
        );
      }
      case "table": {
        const isConditionTable = block.headers[0] === "Starting condition";
        return (
          <div
            key={index}
            className="prep-table"
            id={isConditionTable ? "starting-condition" : undefined}
            tabIndex={isConditionTable ? -1 : undefined}
            data-topic={isConditionTable || undefined}
          >
            <table>
              <caption className="visually-hidden">
                {block.headers.join(" · ")}
              </caption>
              <thead>
                <tr>
                  {block.headers.map((h) => (
                    <th key={h} scope="col">
                      {column(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, i) => (
                  <tr key={i} data-caution={row[1] === "Never" || undefined}>
                    {row.map((cell, j) =>
                      j === 0 ? (
                        <th key={j} scope="row">
                          {isConditionTable ? (
                            <span className="prep-condition-cell">
                              {inline(cell)}
                            </span>
                          ) : destinations[cell] ? (
                            <a
                              className="prep-row-link"
                              href={`#${destinations[cell]}`}
                            >
                              <GuideIcon name={destinations[cell]!} />
                              {cell}
                              <span aria-hidden="true">↗</span>
                            </a>
                          ) : (
                            inline(cell)
                          )}
                        </th>
                      ) : (
                        <td key={j}>
                          <span className="prep-cell-label" aria-hidden="true">
                            {column(block.headers[j]!)}
                          </span>
                          <span className="prep-cell-content">
                            {inline(cell)}
                          </span>
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      case "aside":
        return (
          <aside
            key={index}
            className="prep-note"
            data-complete={/^(Ready|Finished)/.test(block.title) || undefined}
          >
            <p className="prep-note-title">
              <GuideIcon
                name={/^(Ready|Finished)/.test(block.title) ? "good" : "info"}
              />
              {block.title}
            </p>
            {block.blocks.map(render)}
          </aside>
        );
      case "details":
        return (
          <div
            key={index}
            className={
              block.asset
                ? "prep-details-row prep-details-with-thumbnail"
                : undefined
            }
          >
            <details
              className="prep-details"
              id={"case-" + block.title.toLowerCase().replace(/[^a-z]+/g, "-")}
            >
              <summary>
                <span className="prep-details-title">{block.title}</span>
                <GuideIcon name="down" />
              </summary>
              <div>{block.blocks.map(render)}</div>
            </details>
            {block.asset && (
              <PreparationImageLightbox
                asset={asset(block.asset)}
                label={block.title}
                thumbnail
              />
            )}
          </div>
        );
      case "disclosure": {
        const H = `h${block.level}` as "h3" | "h4";
        const pair = pairedMethods.get(block.id);
        return (
          <details
            key={index}
            id={block.id}
            className={
              block.id === "maceration-troubleshooting"
                ? "prep-method prep-submethod"
                : "prep-method"
            }
            data-topic
          >
            <summary>
              <H>
                <GuideIcon name={block.id} />
                {block.title}
                <GuideIcon name="down" />
              </H>
            </summary>
            <div className="prep-method-body">
              {pair && (
                <a className="prep-pair" href={"#" + pair.id}>
                  <GuideIcon name={pair.icon} />
                  {pair.label}
                  <GuideIcon name="right" />
                </a>
              )}
              {block.blocks.map(render)}
            </div>
          </details>
        );
      }
    }
  }
  const pages = chapters.map(({ id }, i) => {
    if (id === "references")
      return (
        <div
          key={id}
          id={id}
          tabIndex={-1}
          className="prep-references"
          data-topic
        >
          <h2 id="prep-references-heading">
            <GuideIcon name="references" />
            References
          </h2>
          <CitationList
            citations={guide.metadata.citations}
            showHeading={false}
            headingId="prep-references-heading"
          />
        </div>
      );
    const start = guide.blocks.findIndex(
      (b) => b.kind === "heading" && b.id === id,
    );
    const end = guide.blocks.findIndex(
      (b, j) => j > start && b.kind === "heading" && b.level === 2,
    );
    const stage = stages.find((s) => s.id === id);
    const previous = chapters[i - 1],
      next = chapters[i + 1]!;
    const blocks = guide.blocks.slice(start, end < 0 ? undefined : end);
    const last = blocks.at(-1);
    return (
      <div key={id} className="prep-chapter">
        {blocks.map(render)}
        {stage && last?.kind !== "aside" && (
          <div className="prep-outcome">
            <GuideIcon name="good" />
            <strong>Move on when</strong> {stage.outcome}
          </div>
        )}
        <nav
          className="prep-paging"
          aria-label={`Navigation after ${chapters[i]!.title}`}
        >
          {previous && (
            <a href={"#" + previous.id}>
              <GuideIcon name="left" />
              {previous.title}
            </a>
          )}
          {id === "degreasing" && <a href="#assembly">Skip whitening</a>}
          <a href={"#" + next.id}>
            {next.title}
            <GuideIcon name="right" />
          </a>
        </nav>
      </div>
    );
  });
  return (
    <>
      <section
        id="workflow"
        className="prep-workflow"
        aria-labelledby="workflow-title"
        tabIndex={-1}
      >
        <h2 id="workflow-title" className="visually-hidden">
          The preparation process
        </h2>
        <ol>
          {stages.map((s, i) => {
            const media = asset(s.asset);
            return (
              <li key={s.id}>
                <a className="prep-stage" href={"#" + s.id}>
                  <Image
                    src={media.publicPath}
                    width={media.width}
                    height={media.height}
                    alt=""
                    sizes="(max-width: 640px) 46vw, (max-width: 1600px) 19vw, 300px"
                  />
                  <span className="prep-step-number">0{i + 1}</span>
                  {media.provenance === "ai-illustration" && (
                    <span className="prep-image-label">AI illustration</span>
                  )}
                  <span className="prep-stage-title">
                    {s.title.split(" · ")[0]}
                    {s.id === "whitening" && <small>Optional</small>}
                    <GuideIcon name="right" />
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </section>
      <GuideContents chapters={chapters}>{pages}</GuideContents>
    </>
  );
}
function GuideFigure({ asset }: { asset: GuideMediaAsset }) {
  return (
    <figure className={`prep-figure prep-figure-${asset.assetId}`}>
      <Image
        src={asset.publicPath}
        alt={asset.alt}
        width={asset.width}
        height={asset.height}
        sizes="(max-width: 760px) 90vw, 720px"
      />
      <figcaption>
        {asset.caption}{" "}
        <span>
          {asset.provenance === "owner-photograph"
            ? "Photo: "
            : "Illustration: "}
          {asset.credit}.
        </span>
      </figcaption>
    </figure>
  );
}
