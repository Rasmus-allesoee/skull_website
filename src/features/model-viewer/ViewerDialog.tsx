"use client";

import { useId, useRef, type ReactNode } from "react";
import { ModelIcon } from "./ModelIcon";

/** Keep dialogs under the fullscreen element so native top-layer presentation works. */
export function ViewerDialog({
  title,
  label,
  icon,
  iconOnly = false,
  disabled,
  children,
}: {
  title: string;
  label: string;
  icon: "info" | "help";
  iconOnly?: boolean;
  disabled: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={iconOnly ? "model-icon-button" : undefined}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={() => {
          dialog.current?.showModal();
        }}
      >
        <ModelIcon name={icon} />
        <span className={iconOnly ? "sr-only" : "model-toolbar-label"}>
          {label}
        </span>
      </button>
      <dialog
        ref={dialog}
        className="model-dialog"
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onClose={() => {
          trigger.current?.focus();
        }}
      >
        <div className="model-dialog-frame">
          <header>
            <h2 id={titleId}>{title}</h2>
            <button
              type="button"
              className="model-icon-button"
              aria-label={`Close ${label.toLowerCase()}`}
              title="Close"
              autoFocus
              onClick={() => dialog.current?.close()}
            >
              <ModelIcon name="close" />
            </button>
          </header>
          <div
            className="model-dialog-content"
            tabIndex={0}
            role="region"
            aria-label={`${title} details`}
          >
            {children}
          </div>
        </div>
      </dialog>
    </>
  );
}
