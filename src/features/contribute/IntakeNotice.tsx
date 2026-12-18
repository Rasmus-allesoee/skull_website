"use client";

import { useEffect, useState } from "react";
import { fetchIntakeAvailability } from "../submission/availability";

export function IntakeNotice() {
  const [access, setAccess] = useState<"open" | "paused" | "unknown">(
    "unknown",
  );
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const result = await fetchIntakeAvailability();
      if (active)
        setAccess(
          !result ? "unknown" : result.access === "open" ? "open" : "paused",
        );
    };
    void refresh();
    window.addEventListener("pageshow", refresh);
    return () => {
      active = false;
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return (
    <span role="status">
      {access === "open" ? (
        <>
          <strong>Public submissions are open.</strong> Verify your email to
          send a skull for review.
        </>
      ) : access === "paused" ? (
        <>
          <strong>Public submissions are paused.</strong> Save a draft now and
          return to it later.
        </>
      ) : (
        <>
          Prepare a draft in this browser. The form checks whether you can send
          it for review.
        </>
      )}
    </span>
  );
}
