import { useRef, useState, useEffect } from "react";
import { ExhibitIcon } from "../exhibit/ExhibitIcon";
import { controls, original, type Edits } from "./fieldEdits";
export function LayerTools({
  label,
  edit,
  onEdit,
  onStack,
  onRemove,
  onClose,
  x,
  y,
  below,
  right,
}: {
  label: string;
  edit: Edits;
  onEdit: (edit: Edits) => void;
  onStack: (direction: 1 | -1) => void;
  onRemove: () => void;
  onClose: () => void;
  x: number;
  y: number;
  below: number;
  right: boolean;
}) {
  const [open, setOpen] = useState(false);
  const editor = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open && window.matchMedia("(max-width:48rem)").matches)
      editor.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const rotate = (delta: number) =>
    onEdit({ ...edit, rotation: ((edit.rotation + delta + 540) % 360) - 180 });
  return (
    <div
      className="comparison-layer-toolbar"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          if (open) setOpen(false);
          else onClose();
        }
      }}
    >
      <div
        className="layer-actions"
        style={{
          left: `clamp(4px, ${x}px - 76px, 100% - 156px)`,
          top: `clamp(4px, ${y < 40 ? below + 6 : y - 39}px, 100% - 38px)`,
        }}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-label={"Edit image · " + label}
          title="Edit image"
          onClick={() => setOpen(!open)}
        >
          <ExhibitIcon name="adjust" />
          Edit
        </button>
        <button
          type="button"
          title="Send to back"
          aria-label={"Send " + label + " to back"}
          onClick={() => onStack(-1)}
        >
          ↓
        </button>
        <button
          type="button"
          title="Bring to front"
          aria-label={"Bring " + label + " to front"}
          onClick={() => onStack(1)}
        >
          ↑
        </button>
        <button
          type="button"
          title="Remove view"
          aria-label={"Remove " + label + " view"}
          onClick={onRemove}
        >
          ×
        </button>
      </div>
      {open && (
        <section
          ref={editor}
          aria-label="Image edits"
          className="layer-editor"
          style={right ? { right: 6 } : { left: 6 }}
        >
          <header>
            <strong>{label}</strong>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close image edits"
            >
              ×
            </button>
          </header>
          {controls.map(([key, title, min, max, step, unit]) => (
            <label key={key}>
              <span>{title}</span>
              <input
                aria-label={title}
                type="range"
                min={min}
                max={max}
                step={step}
                value={edit[key]}
                title={`Double-click to reset ${title.toLowerCase()}`}
                onDoubleClick={() => onEdit({ ...edit, [key]: original[key] })}
                onKeyDown={(event) => {
                  if (event.key === "Delete" || event.key === "Backspace") {
                    event.preventDefault();
                    onEdit({ ...edit, [key]: original[key] });
                  }
                }}
                onChange={(event) =>
                  onEdit({ ...edit, [key]: event.target.valueAsNumber })
                }
              />
              <span>
                {edit[key]}
                {unit}
              </span>
            </label>
          ))}
          <footer>
            <button type="button" onClick={() => rotate(-90)}>
              ↶ 90°
            </button>
            <button type="button" onClick={() => rotate(90)}>
              ↷ 90°
            </button>
            <button type="button" onClick={() => onEdit(original)}>
              Reset edits
            </button>
          </footer>
        </section>
      )}
    </div>
  );
}
