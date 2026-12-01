import { describe, expect, it } from "vitest";

import { serializeContentTable } from "./table";

describe("content table export", () => {
  it("writes a BOM, CRLF rows and quoted cells", () => {
    expect(
      serializeContentTable(
        ["id", "name", "note"],
        [
          {
            id: "TAX-0001",
            name: "Mårhund",
            note: 'Said "hi", twice\nthen left',
          },
        ],
      ),
    ).toBe(
      '\uFEFFid,name,note\r\nTAX-0001,Mårhund,"Said ""hi"", twice\nthen left"\r\n',
    );
  });

  it("neutralizes formulas but keeps negative numbers numeric", () => {
    const text = serializeContentTable(
      ["a", "b", "c", "d"],
      [{ a: "=HYPERLINK(1)", b: "-3.25", c: "-not a number", d: "@x" }],
    );
    expect(text).toContain("'=HYPERLINK(1),-3.25,'-not a number,'@x");
  });

  it("leaves missing fields empty", () => {
    expect(serializeContentTable(["a", "b"], [{ a: "1" }])).toBe(
      "\uFEFFa,b\r\n1,\r\n",
    );
  });
});
