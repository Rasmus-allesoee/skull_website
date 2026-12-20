"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { GuideHeading } from "@/domain/guides/guide";
import { GuideIcon } from "./GuideIcon";
import { GuideSearch } from "./GuideSearch";

export type Chapter = { id: string; title: string; topics: GuideHeading[] };
const subscribe = () => () => {};
function jump(target: HTMLElement) {
  for (let node: HTMLElement | null = target; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true;
  }
  const focus =
    target instanceof HTMLDetailsElement
      ? target.querySelector("summary")
      : target;
  if (focus && !focus.hasAttribute("tabindex") && focus.tagName !== "SUMMARY") {
    focus.tabIndex = -1;
    focus.addEventListener("blur", () => focus.removeAttribute("tabindex"), {
      once: true,
    });
  }
  focus?.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: "instant" });
}

export function GuideContents({
  chapters,
  children,
}: {
  chapters: Chapter[];
  children: ReactNode[];
}) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [full, setFull] = useState(false);
  const [position, setPosition] = useState({ chapter: 0, topic: "" });
  const dialog = useRef<HTMLDialogElement>(null);
  // Keep the destination until React has revealed its chapter. A search result
  // can point deeper than the shareable section or method fragment.
  const next = useRef<HTMLElement | null>(null);
  const passage = useRef<HTMLElement | null>(null);
  const current = chapters[position.chapter]!;
  useEffect(() => {
    function visit(id: string) {
      const target = document.getElementById(id);
      const chapter = Number(
        target?.closest<HTMLElement>("[data-chapter]")?.dataset.chapter,
      );
      if (!target || !Number.isInteger(chapter)) return;
      next.current = passage.current ?? target;
      passage.current = null;
      setPosition({ chapter, topic: id });
    }
    function follow() {
      if (!location.hash) {
        setPosition({ chapter: 0, topic: "" });
      } else visit(location.hash.slice(1));
    }
    function sameHash(event: MouseEvent) {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>(".prep-page a[href^='#']")
          : null;
      if (
        link &&
        link.hash !== "#workflow" &&
        link.hash === location.hash &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey
      ) {
        event.preventDefault();
        follow();
      }
    }
    follow();
    window.addEventListener("hashchange", follow);
    document.addEventListener("click", sameHash);
    return () => {
      window.removeEventListener("hashchange", follow);
      document.removeEventListener("click", sameHash);
    };
  }, []);
  useEffect(() => {
    if (next.current) {
      jump(next.current);
      next.current = null;
    }
  }, [position, full]);
  useEffect(() => {
    if (!ready) return;
    let frame = 0;
    const targets = document.querySelectorAll<HTMLElement>(
      ".prep-article [data-topic]",
    );
    function update() {
      frame = 0;
      let chapter = 0,
        topic = "";
      for (const target of targets) {
        if (!target.getClientRects().length) continue;
        if (target.getBoundingClientRect().top > 110) break;
        chapter = Number(
          target.closest<HTMLElement>("[data-chapter]")!.dataset.chapter,
        );
        topic = target.id;
      }
      setPosition((prev) => {
        if (!full) chapter = prev.chapter;
        return prev.chapter === chapter && prev.topic === topic
          ? prev
          : { chapter, topic };
      });
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("toggle", schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("toggle", schedule, true);
    };
  }, [full, ready]);
  function links(expanded: boolean) {
    return (
      <nav aria-label="Guide contents">
        <ol>
          {chapters.map(({ id, title, topics }, i) => (
            <li key={id}>
              <a
                href={"#" + id}
                aria-current={current.id === id ? "step" : undefined}
              >
                <GuideIcon name={id} />
                {i > 0 && i < chapters.length - 1 && (
                  <span className="prep-index-number">0{i}</span>
                )}
                {title}
              </a>
              {(expanded || i === position.chapter) && topics.length > 0 && (
                <ol className="prep-method-links">
                  {topics.map((topic) => (
                    <li key={topic.id} data-level={topic.level}>
                      <a
                        href={"#" + topic.id}
                        aria-current={
                          position.topic === topic.id ? "location" : undefined
                        }
                      >
                        {topic.text}
                      </a>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ol>
      </nav>
    );
  }
  return (
    <div className="prep-reader">
      {ready ? (
        <div className="prep-rail">
          <div className="prep-nav-bar">
            <button
              className="prep-menu"
              aria-label={`${current.title} – Contents`}
              aria-haspopup="dialog"
              onClick={() => dialog.current?.showModal()}
            >
              <GuideIcon name="contents" />
              <span>{current.title}</span>
              <GuideIcon name="down" />
            </button>
            <GuideSearch
              onChoose={(node) => {
                passage.current = node;
              }}
            />
            <label>
              <input
                type="checkbox"
                checked={full}
                onChange={() => {
                  const anchor = document.getElementById(
                    position.topic || current.id,
                  );
                  if (
                    anchor &&
                    (position.chapter > 0 ||
                      anchor.getBoundingClientRect().top < 0)
                  ) {
                    const offset = anchor.getBoundingClientRect().top;
                    requestAnimationFrame(() =>
                      window.scrollBy({
                        top: anchor.getBoundingClientRect().top - offset,
                        behavior: "instant",
                      }),
                    );
                  }
                  setFull(!full);
                }}
              />
              Full guide
            </label>
          </div>
          {links(false)}
          <a className="prep-top" href="#workflow">
            ↑ Process overview
          </a>
          <dialog
            ref={dialog}
            className="prep-drawer"
            aria-labelledby="guide-contents-title"
            onClick={(e) => {
              if (
                e.target === e.currentTarget ||
                (e.target instanceof Element && e.target.closest("a"))
              )
                dialog.current?.close();
            }}
            onKeyDown={(e) => {
              if (e.key !== "Tab") return;
              const items =
                e.currentTarget.querySelectorAll<HTMLElement>("button,a");
              const first = items[0],
                last = items[items.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last?.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first?.focus();
              }
            }}
          >
            <div className="prep-drawer-frame">
              <header>
                <h2 id="guide-contents-title">Guide contents</h2>
                <button
                  autoFocus
                  aria-label="Close guide contents"
                  onClick={() => dialog.current?.close()}
                >
                  Close ×
                </button>
              </header>
              {links(true)}
            </div>
          </dialog>
        </div>
      ) : (
        <details className="prep-static-contents">
          <summary>Guide contents</summary>
          {links(true)}
        </details>
      )}
      <article className="prep-article" aria-label="Detailed preparation guide">
        {children.map((child, i) => (
          <section
            key={chapters[i]!.id}
            data-chapter={i}
            hidden={ready && !full && i !== position.chapter}
          >
            {child}
          </section>
        ))}
      </article>
    </div>
  );
}
