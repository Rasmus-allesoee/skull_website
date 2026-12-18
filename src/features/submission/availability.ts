export interface IntakeAvailability {
  access: "closed" | "owner" | "open";
  turnstile_site_key: string;
  /** Without a mailbox (outside production) the code is shown on the page. */
  code_on_page: boolean;
}

/** Whether hosted intake is open here, or null when it cannot be reached. */
export async function fetchIntakeAvailability(): Promise<IntakeAvailability | null> {
  try {
    const response = await fetch("/api/submissions/intake", {
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as IntakeAvailability;
  } catch {
    return null;
  }
}
