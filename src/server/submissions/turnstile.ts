import { turnstileTestKeys } from "./environment";

/**
 * Cloudflare Turnstile server check (plan section 10.1). A token is
 * single-use and valid for five minutes; the answer also names the action
 * the widget was rendered for, so a token from "Send code" cannot be reused
 * for Submit.
 */

export type TurnstileAction = "send-code" | "submit";

export interface TurnstileVerifier {
  verify(input: {
    token: string;
    action: TurnstileAction;
    remoteIp?: string | undefined;
  }): Promise<boolean>;
}

export function createTurnstileVerifier(
  secret: string,
  fetchImpl: typeof fetch = fetch,
): TurnstileVerifier {
  return {
    async verify({ token, action, remoteIp }) {
      if (!token || token.length > 2048) return false;
      // Cloudflare's always-passing test secret, used only outside
      // production: answer as Cloudflare would, without the network.
      if (secret === turnstileTestKeys.secret) return true;
      const body = new URLSearchParams({ secret, response: token });
      if (remoteIp) body.set("remoteip", remoteIp);
      try {
        const response = await fetchImpl(
          "https://challenges.cloudflare.com/turnstile/v0/siteverify",
          { method: "POST", body, signal: AbortSignal.timeout(10_000) },
        );
        if (!response.ok) return false;
        const result = (await response.json()) as {
          success?: boolean;
          action?: string;
        };
        // The widget echoes its action, so a "Send code" token cannot be
        // spent on Submit. (Test keys never reach this point.)
        return result.success === true && result.action === action;
      } catch {
        return false;
      }
    },
  };
}
