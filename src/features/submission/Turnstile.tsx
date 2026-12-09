"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Cloudflare Turnstile (submission plan section 10.1), loaded only when
 * hosted intake needs it. Managed mode is usually invisible; when it asks
 * for a click, the widget itself is keyboard accessible. Each token is
 * single-use, so callers bump `resetKey` after spending one.
 */

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: "flexible";
      theme: "auto";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const scriptUrl =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = scriptUrl;
      script.async = true;
      script.onload = () =>
        window.turnstile
          ? resolve(window.turnstile)
          : reject(new Error("Turnstile did not start"));
      script.onerror = () => {
        loading = null;
        script.remove();
        reject(new Error("Turnstile could not be loaded"));
      };
      document.head.append(script);
    });
  }
  return loading;
}

export function TurnstileWidget({
  siteKey,
  action,
  resetKey = 0,
  onToken,
}: {
  siteKey: string;
  action: "send-code" | "submit";
  resetKey?: number;
  onToken: (token: string | null) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    callback.current = onToken;
  });

  useEffect(() => {
    let widget: string | null = null;
    let api: TurnstileApi | null = null;
    let cancelled = false;
    callback.current(null);
    loadTurnstile()
      .then((loaded) => {
        if (cancelled || !container.current) return;
        api = loaded;
        widget = loaded.render(container.current, {
          sitekey: siteKey,
          action,
          size: "flexible",
          theme: "auto",
          callback: (token) => callback.current(token),
          "expired-callback": () => callback.current(null),
          "error-callback": () => callback.current(null),
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (api && widget) api.remove(widget);
    };
  }, [siteKey, action, resetKey]);

  return (
    <div className="turnstile">
      <div ref={container} />
      {failed ? (
        <p className="finding finding-block" role="alert">
          The bot check could not be loaded. Check your connection or any
          blocker, then reload the page.
        </p>
      ) : null}
    </div>
  );
}
