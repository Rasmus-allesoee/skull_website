"use client";
import { useRef, useState } from "react";
import { GuideIcon } from "./GuideIcon";

type Hit = { node: HTMLElement; id: string; title: string; text: string };
function indexGuide() {
  const hits: Hit[] = [];
  let heading: HTMLElement | null = null;
  const nodes = document.querySelectorAll<HTMLElement>(
    ".prep-article :is(h2,h3,summary,p,li,tbody tr,figcaption,h4.prep-details-heading)",
  );
  for (const node of nodes) {
    if (node.closest(".references") && !node.matches("li")) continue;
    if (node.parentElement?.matches("summary")) continue;
    if (node.matches("h2,h3")) heading = node;
    const context =
      node.closest<HTMLElement>("details,.references li,#starting-condition") ??
      heading;
    if (!context) continue;
    const title =
      context.querySelector("summary")?.textContent ??
      heading?.textContent ??
      "";
    const copy = node.cloneNode(true) as HTMLElement;
    copy
      .querySelectorAll(".prep-citation,.prep-cell-label,dialog")
      .forEach((el) => el.remove());
    const text = (
      node.matches("tr")
        ? Array.from(copy.children, (c) => c.textContent).join(" · ")
        : copy.textContent
    )
      .trim()
      .replace(/\s+/g, " ");
    hits.push({ id: context.id, node, title, text });
  }
  return hits;
}

export function GuideSearch({
  onChoose,
}: {
  onChoose: (node: HTMLElement) => void;
}) {
  const index = useRef<Hit[] | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const term = query.trim().toLowerCase();
  function change(value: string) {
    setQuery(value);
    const needle = value.trim().toLowerCase();
    index.current ??= indexGuide();
    setHits(
      needle
        ? index.current.filter((hit) => hit.text.toLowerCase().includes(needle))
        : [],
    );
    if (dialog.current) dialog.current.scrollTop = 0;
  }
  return (
    <>
      <button
        className="prep-search-button"
        onClick={() => {
          dialog.current?.showModal();
          input.current?.select();
        }}
        aria-haspopup="dialog"
        aria-label="Search guide"
      >
        <GuideIcon name="search" />
        <span>Search guide</span>
      </button>
      <dialog
        ref={dialog}
        className="prep-search"
        aria-label="Search guide"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <header>
            <GuideIcon name="search" />
            <input
              autoFocus
              ref={input}
              type="search"
              aria-label="Search all steps"
              placeholder="Search all steps"
              value={query}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter")
                  dialog.current?.querySelector("a")?.click();
              }}
            />
            <button
              aria-label="Close search"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </header>
          {!term ? (
            <div className="prep-suggestions">
              Try{" "}
              {["Adipocere", "Loose teeth", "Grease", "Peroxide"].map(
                (word) => (
                  <button
                    key={word}
                    onClick={() => {
                      change(word);
                      input.current?.focus();
                    }}
                  >
                    {word}
                  </button>
                ),
              )}
            </div>
          ) : (
            <>
              <p role="status">
                {hits.length
                  ? `${hits.length} matching passage${hits.length === 1 ? "" : "s"}`
                  : "No matches. Try a shorter word."}
              </p>
              <ol>
                {hits.map(({ id, title, text, node }, i) => {
                  const at = text.toLowerCase().indexOf(term);
                  const end = at + term.length;
                  return (
                    <li key={i}>
                      <a
                        href={"#" + id}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
                            return;
                          dialog.current?.close();
                          onChoose(node);
                        }}
                      >
                        {title !== text && <strong>{title}</strong>}
                        {at > 48 ? "…" : ""}
                        {text.slice(Math.max(0, at - 48), at)}
                        <mark>{text.slice(at, end)}</mark>
                        {text.slice(end, end + 72)}
                        {text.length > end + 72 ? "…" : ""}
                      </a>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
