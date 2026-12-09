// @vitest-environment node
import { describe, expect, it } from "vitest";

import { isSameSite, readJsonRequest, siteOrigin } from "./runtime";

const request = (headers: Record<string, string>, body = "{}") =>
  new Request("http://localhost:3000/api/submissions/code", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });

describe("intake requests", () => {
  it("accepts the site's own pages under any of its host names", () => {
    expect(
      isSameSite(
        request({ origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" }),
      ),
    ).toBe(true);
    expect(
      isSameSite(
        request({
          origin: "https://skullwebsite-xi.vercel.app",
          host: "internal",
          "x-forwarded-host": "skullwebsite-xi.vercel.app",
        }),
      ),
    ).toBe(true);
    expect(isSameSite(request({}))).toBe(true);
    expect(
      siteOrigin(
        request({ origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" }),
      ),
    ).toBe("http://127.0.0.1:3000");
  });

  it("links production emails to the configured address, whatever the headers say", () => {
    expect(
      siteOrigin(
        request({ origin: "https://evil.example", host: "evil.example" }),
        {
          VERCEL_ENV: "production",
          VERCEL_PROJECT_PRODUCTION_URL: "skullwebsite-xi.vercel.app",
        },
      ),
    ).toBe("https://skullwebsite-xi.vercel.app");
  });

  it("refuses other sites, other content types and bad JSON", async () => {
    const other = request({
      origin: "https://example.org",
      host: "localhost:3000",
    });
    expect(isSameSite(other)).toBe(false);
    expect(siteOrigin(other)).toBe("http://localhost:3000");
    const refused = await readJsonRequest(other);
    expect("response" in refused && refused.response.status).toBe(403);
    const text = await readJsonRequest(
      new Request("http://localhost:3000/x", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "{}",
      }),
    );
    expect("response" in text && text.response.status).toBe(415);
    const broken = await readJsonRequest(request({}, "[1"));
    expect("response" in broken && broken.response.status).toBe(400);
    const list = await readJsonRequest(request({}, "[1]"));
    expect("response" in list && list.response.status).toBe(400);
    const good = await readJsonRequest(request({}, '{"email":"a@b.cd"}'));
    expect("body" in good && good.body).toEqual({ email: "a@b.cd" });
  });
});
