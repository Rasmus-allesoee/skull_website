import Link from "next/link";
import type { ReactNode, CSSProperties } from "react";
import { MuseumShell } from "@/components/MuseumShell";
import "./guide.css";

const pages = {
  "/contribute": "Overview",
  "/contribute/photo-guide": "Photo guide",
  "/contribute/data-guide": "Data guide",
  "/contribute/terms": "Terms",
  "/privacy": "Privacy",
};
export function Guide({
  path,
  title,
  children,
}: {
  path: keyof typeof pages;
  title: string;
  children: ReactNode;
}) {
  return (
    <MuseumShell
      activePath={path}
      mainClassName="contribution"
      footerContext={title}
    >
      {path !== "/contribute" && (
        <nav aria-label="Breadcrumb" className="site-breadcrumb">
          <ol>
            <li>
              <Link href="/contribute">Contribute</Link>
            </li>
            <li aria-current="page">{pages[path]}</li>
          </ol>
        </nav>
      )}
      <GuideHeader path={path} title={title} />
      {children}
    </MuseumShell>
  );
}

export function GuideHeader({
  path,
  title,
  separate = false,
}: {
  path: keyof typeof pages | "/contribute/submit";
  title: string;
  separate?: boolean;
}) {
  return (
    <header className="guide-head">
      <h1>{title}</h1>
      <nav aria-label="Contribution resources">
        {Object.entries(pages).map(([href, name]) =>
          separate ? (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener"
              aria-label={name + " (new tab)"}
            >
              {name}
            </a>
          ) : (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
            >
              {name}
            </Link>
          ),
        )}
      </nav>
    </header>
  );
}

export interface Topic {
  id: string;
  aliases?: string[];
  icon: ReactNode;
  label: string;
  hint?: string;
  title: string;
  content: ReactNode;
}

// The native fragment selects one spread. Print and older browsers expose
// the full reference. Every deep link works before JavaScript runs.
export function GuideIndex({ topics }: { topics: Topic[] }) {
  return (
    <div
      className="guide-index"
      style={{ "--topics": topics.length } as CSSProperties}
    >
      {topics.map(
        ({ id, aliases, icon, label, hint, title, content }, index) => {
          const next = topics[index + 1],
            previous = topics[index - 1];
          return (
            <div key={id} className="guide-topic">
              {aliases?.map((alias) => (
                <span className="guide-anchor" key={alias} id={alias} />
              ))}
              <a className="topic-link" href={"#" + id} aria-controls={id}>
                {icon}
                <span>
                  {label}
                  {hint && <small>{hint}</small>}
                </span>
              </a>
              <article
                className="guide-sheet"
                id={id}
                tabIndex={-1}
                aria-labelledby={id + "-title"}
              >
                <header>
                  <span>
                    {String(index + 1).padStart(2, "0")} /{" "}
                    {String(topics.length).padStart(2, "0")}
                  </span>
                  <h2 id={id + "-title"}>{title}</h2>
                </header>
                {content}
                <nav aria-label="Adjacent topics">
                  {previous && (
                    <a href={"#" + previous.id}>← {previous.label}</a>
                  )}
                  {next && (
                    <a className="next-topic" href={"#" + next.id}>
                      {next.label} →
                    </a>
                  )}
                </nav>
              </article>
            </div>
          );
        },
      )}
    </div>
  );
}

export function Acceptance() {
  return (
    <>
      <p>
        We accept mammal and bird skulls you hold legally, including incomplete
        skulls, roadkill and legally hunted specimens. Use your own photographs
        or obtain the photographer’s permission.
      </p>
      <p>
        We decline human remains, specimens held illegally, photos taken from
        the internet, living or freshly killed animals and anything obtained by
        harming an animal for this project. The curator may decline a submission
        with a short explanation.
      </p>
    </>
  );
}
