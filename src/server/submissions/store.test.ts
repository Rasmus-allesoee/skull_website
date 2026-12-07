import { describe, expect, it } from "vitest";

import { strongEtag } from "./store";

describe("the Blob store", () => {
  it("compares versions by the blob's own ETag, not a CDN's weak one", () => {
    // A compressed response's weak tag would never satisfy `ifMatch`, so
    // every conditional status write would conflict (seen on the preview).
    expect(strongEtag('W/"0x8DD3A9F2C1B4E7"')).toBe('"0x8DD3A9F2C1B4E7"');
    expect(strongEtag('"0x8DD3A9F2C1B4E7"')).toBe('"0x8DD3A9F2C1B4E7"');
  });
});
