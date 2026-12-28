"use client";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ScientificNameText } from "@/components/ScientificIdentification";
import { SubjectImage } from "@/components/SubjectImage";
import type { FieldSubject } from "@/data/home";
import {
  slots,
  arrangement,
  getHeroDepthPresentation,
  portraitCount,
} from "@/domain/home/depth";
import { ModelTurntablePreview } from "@/features/catalog/ModelTurntablePreview";
import { ModelControlIcon } from "@/features/catalog/CatalogControlIcons";
import {
  driftTransform,
  fieldTurntable,
  fieldFrames,
} from "@/domain/home/motion";
import { fieldInterval, onFieldFrame } from "./fieldClock";
import { ScanPreview } from "./ScanPreview";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";
import { siteConfig } from "@/config/site";

function pose(subject: FieldSubject, index: number) {
  const slot = slots[index]!;
  const d = getHeroDepthPresentation(slot.depth);
  const bounds = subject.image?.subjectBounds;
  const aspect = bounds ? bounds.width / bounds.height : 1000 / 580;
  // Compress the length range for discovery. Compare owns calibrated scale.
  const size =
    d.scale *
    Math.min(
      1.13,
      Math.max(0.78, Math.pow((subject.length ?? 120) / 130, 0.3)),
    );
  function position([x, y, w, h, angle]: typeof slot.wide, prefix: string) {
    return {
      [prefix + "x"]: x + "%",
      [prefix + "y"]: y + "%",
      [prefix + "angle"]: angle + "deg",
      [prefix + "width"]: `min(${size * w}cqw,${size * h * aspect}cqh)`,
    };
  }
  return {
    ...position(slot.wide, "--"),
    ...(slot.narrow ? position(slot.narrow, "--p-") : {}),
    "--aspect": aspect,
    "--level": d.zIndex,
    "--light": d.brightness,
    "--contrast": d.contrast,
    "--blur": d.blurPx + "px",
    "--opacity": d.opacity,
    "--travel-x": d.parallaxX + "px",
    "--travel-y": d.parallaxY + "px",
    "--push-x": (slot.wide[0] - 50) * 0.29 + "cqw",
    "--push-y": (slot.wide[1] - 50) * 0.24 + "cqh",
  } as CSSProperties;
}

function slotNearCentre(index: number, portrait: boolean) {
  const position = portrait ? slots[index]?.narrow : slots[index]?.wide;
  return !!position && Math.abs(position[0] - 50) < 21;
}

function Identity({ subject }: { subject: FieldSubject }) {
  return (
    <>
      <strong>{subject.commonName}</strong>
      <span>
        <ScientificNameText parts={subject.scientificParts} />
      </span>
    </>
  );
}

export function SpecimenField({ subjects }: { subjects: FieldSubject[] }) {
  const [index, setIndex] = useState(0);
  const { count, visible } = arrangement(subjects, index);
  const [hover, setHover] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [live, setLive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [inView, setInView] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const drift = useRef<number[]>([]);
  const focus = selected === null ? null : visible[selected];
  const motion = focus?.scan?.motion;
  const active = hover === null ? null : visible[hover];
  const hoveredSlot = hover === null ? null : slots[hover];
  const anchor = portrait ? hoveredSlot?.narrow : hoveredSlot?.wide;
  const visitKey = "skull-collection:home-field-state-v2";
  useEffect(() => {
    // Defer storage until hydration. Never rearrange beneath an active visitor.
    if (count < 2) return;
    const timer = requestAnimationFrame(() => {
      if (
        field.current?.matches(":focus-within") ||
        field.current?.querySelector("a:hover")
      )
        return;
      try {
        const cursor = Number(localStorage.getItem(visitKey));
        const start =
          Number.isSafeInteger(cursor) && cursor >= 0 ? cursor % count : 0;
        setIndex(start);
        localStorage.setItem(visitKey, String((start + 1) % count));
      } catch {
        /* Storage is optional. */
      }
    });
    return () => cancelAnimationFrame(timer);
  }, [count]);
  const playing = inView && !focus && !paused && !reduced;
  const dismiss = useCallback(() => {
    setSelected(null);
    setHover(null);
    setLive(false);
    if (selected !== null) {
      const link = links.current[selected];
      requestAnimationFrame(() => {
        if (link?.offsetWidth && !(portrait && selected >= portraitCount))
          link.focus({ preventScroll: true });
        else field.current?.focus({ preventScroll: true });
      });
    }
  }, [selected, portrait, setHover, setLive, setSelected]);
  useEffect(() => {
    const root = field.current;
    if (!root || !window.matchMedia) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 46rem)");
    const save = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    function update() {
      setReduced(preference.matches || !!save);
      setPortrait(small.matches);
    }
    update();
    small.addEventListener("change", update);
    preference.addEventListener("change", update);
    let intersecting = true;
    const visibility = () => setInView(intersecting && !document.hidden);
    // Rest once only a sliver of the field is left on screen.
    const sliver = 0.15;
    const observer = new IntersectionObserver(
      ([entry]) => {
        intersecting = !!entry && entry.intersectionRatio >= sliver;
        visibility();
      },
      { threshold: sliver },
    );
    observer.observe(root);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      small.removeEventListener("change", update);
      preference.removeEventListener("change", update);
    };
  }, []);
  // Written straight to each layer's transform, in the same frames as the
  // turning scans. The browser can then move the layers without repainting.
  useEffect(() => {
    if (!playing) return;
    const flights =
      field.current!.querySelectorAll<HTMLElement>(".field-flight");
    let waited = 0;
    return onFieldFrame((passed) => {
      // The drift is slower than the turning. Half the frames are enough.
      waited += passed;
      if (waited < 1.5 * fieldInterval) return;
      flights.forEach((flight, i) => {
        if (flight.parentElement!.dataset.active === "true") return;
        drift.current[i] = (drift.current[i] ?? 0) + waited;
        flight.style.transform = driftTransform(drift.current[i], i);
      });
      waited = 0;
    });
  }, [playing, index]);
  useEffect(() => {
    if (selected === null) return;
    closeButton.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    const message = (event: MessageEvent) => {
      if (
        event.origin === location.origin &&
        event.source === frame.current?.contentWindow &&
        event.data === "field-close"
      )
        dismiss();
    };
    document.addEventListener("keydown", escape);
    window.addEventListener("message", message);
    return () => {
      document.removeEventListener("keydown", escape);
      window.removeEventListener("message", message);
    };
  }, [selected, dismiss]);
  function clearParallax() {
    field.current?.style.removeProperty("--pointer-x");
    field.current?.style.removeProperty("--pointer-y");
  }
  if (!subjects.length) return <h1>{siteConfig.shortDescription}</h1>;
  return (
    <section className="home-exhibit" aria-label="Specimen field">
      <h1 className="visually-hidden">{siteConfig.shortDescription}</h1>
      <div
        ref={field}
        tabIndex={-1}
        className="specimen-field"
        data-arrangement={index}
        data-playing={playing}
        data-focus={!!focus}
        onPointerMove={(event) => {
          if (!playing) return;
          const rect = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty(
            "--pointer-x",
            String(1 - (2 * (event.clientX - rect.left)) / rect.width),
          );
          event.currentTarget.style.setProperty(
            "--pointer-y",
            String(1 - (2 * (event.clientY - rect.top)) / rect.height),
          );
        }}
        onPointerLeave={clearParallax}
        onPointerCancel={clearParallax}
        onPointerUp={(e) => {
          if (e.pointerType === "touch") clearParallax();
        }}
        onClick={(e) => {
          if (focus && e.target === e.currentTarget) dismiss();
        }}
      >
        {visible.map((subject, i) => {
          const isFocus = i === selected;
          const hidden = !!focus && !isFocus;
          return (
            <a
              key={subject.id}
              ref={(node) => {
                links.current[i] = node;
              }}
              className="specimen-field-link"
              data-extra={i >= portraitCount}
              data-selected={isFocus}
              data-active={i === hover}
              data-live={isFocus && (live || !!motion)}
              data-inner={slotNearCentre(i, portrait)}
              style={pose(subject, i)}
              href={subject.href}
              inert={hidden}
              aria-label={`View ${subject.commonName}, ${subject.scientificName}, ${subject.id}`}
              onFocus={() => {
                if (!focus) setHover(i);
              }}
              onBlur={() => setHover(null)}
              onPointerEnter={(e) => {
                if (!focus && e.pointerType !== "touch") setHover(i);
              }}
              onPointerLeave={() => setHover(null)}
              onKeyDown={(e) => {
                if (e.key === " ") {
                  e.preventDefault();
                  e.currentTarget.click();
                }
              }}
              onClick={(e) => {
                if (isFocus || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
                  return;
                e.preventDefault();
                setHover(null);
                clearParallax();
                setSelected(i);
              }}
            >
              <div
                className="field-flight"
                style={{ transform: driftTransform(0, i) }}
              >
                {subject.scan ? (
                  <ScanPreview
                    scan={subject.scan}
                    slot={i}
                    playing={
                      playing && hover !== i && (!portrait || i < portraitCount)
                    }
                  />
                ) : (
                  subject.image && (
                    <>
                      <SubjectImage
                        asset={subject.image}
                        priority={i < 3}
                        sizes={
                          isFocus
                            ? "(max-width: 46rem) 110vw, 65vw"
                            : "(max-width: 46rem) 65vw, 35vw"
                        }
                      />
                      <svg
                        className="field-hit"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <path
                          d={subject.image.hitPath ?? "M0 0H100V100H0Z"}
                          fill="transparent"
                        />
                      </svg>
                    </>
                  )
                )}
              </div>
            </a>
          );
        })}
        {active && anchor && !focus && (
          <div
            className="specimen-field-identity"
            style={{
              left: `clamp(min(7rem, 45%), ${anchor[0]}%, max(55%, 100% - 7rem))`,
              ...(anchor[1] > 50
                ? {
                    bottom: Math.min(69, 103 - anchor[1] + anchor[3] / 2) + "%",
                  }
                : { top: Math.min(69, anchor[1] + anchor[3] / 2 + 3) + "%" }),
            }}
          >
            <Identity subject={active} />
            <small>
              {active.scan ? "3D · " : ""}
              {active.id}
            </small>
          </div>
        )}
        {focus && (
          <>
            <button className="field-back" ref={closeButton} onClick={dismiss}>
              <span aria-hidden="true">×</span> Back to field
            </button>
            {!live && motion && focus.scan && selected !== null && (
              <div
                className="specimen-field-link field-focused-preview"
                data-selected="true"
                style={pose(focus, selected)}
              >
                <ModelTurntablePreview
                  poster={focus.scan.poster}
                  turntable={{
                    src: motion,
                    frames: fieldFrames,
                    columns: fieldTurntable.columns,
                    rows: fieldTurntable.rows,
                    frameWidth: fieldTurntable.frameWidth,
                    frameHeight: fieldTurntable.frameHeight,
                  }}
                  label={`${focus.commonName} turntable. Move the pointer, swipe horizontally, or use the arrow keys to turn the skull.`}
                />
              </div>
            )}
            {live && focus.scan && (
              <iframe
                ref={frame}

                className="field-viewer"
                title={focus.commonName + " interactive 3D model"}
                src={`/3d/${focus.scan.id}/embed`}
              />
            )}
            <div className="field-caption" aria-live="polite">
              <Identity subject={focus} />
              {!live && motion && (
                <small className="field-turntable-hint">
                  <span>Move across the skull to rotate</span>
                  <span>Swipe the skull to rotate</span>
                </small>
              )}
              <div>
                {focus.scan && (
                  <button onClick={() => setLive(!live)}>
                    <ModelControlIcon />
                    {live ? "Close 3D" : `Load 3D · ${focus.scan.mb} MB`}
                  </button>
                )}
                <a href={focus.href}>
                  {focus.id.startsWith("MODEL-")
                    ? "Model details"
                    : "View specimen"}{" "}
                  <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>
          </>
        )}
      </div>
      <div className="field-controls">
        <Link prefetch={false} className="field-browse" href="/species">
          Explore the collection <span aria-hidden="true">→</span>
        </Link>
        <p>
          {focus
            ? live
              ? "Drag to rotate · Scroll or pinch to zoom"
              : focus.id
            : "Select a skull to take a closer look"}
        </p>
        <div>
          {!focus && (
            <>
              {!reduced && (
                <button
                  title={paused ? "Resume motion" : "Pause motion"}
                  aria-label={paused ? "Resume motion" : "Pause motion"}
                  onClick={() => {
                    clearParallax();
                    setPaused(!paused);
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    fill="currentColor"
                  >
                    <path
                      d={
                        paused
                          ? "M3 1L15 8L3 15Z"
                          : "M3 2H6V14H3ZM10 2H13V14H10Z"
                      }
                    />
                  </svg>
                </button>
              )}
              {count > 1 && (
                <button
                  title="Shuffle specimens"
                  onClick={() => {
                    setHover(null);
                    setIndex((index + 1) % count);
                    try {
                      localStorage.setItem(
                        visitKey,
                        String((index + 2) % count),
                      );
                    } catch {
                      /* Storage is optional. */
                    }
                  }}
                >
                  <ExhibitIcon name="swap" />
                  <span>Shuffle</span>
                  <small aria-live="polite">
                    {index + 1}/{count}
                  </small>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
