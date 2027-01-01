import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Home from "./page";

// jsdom has media queries, so the field's effects run, but no observer.
beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("museum home", () => {
  it("renders the static museum entrance, canonical counts, and destination hub", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "A visual archive of animal skulls.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Explore the collection" }),
    ).toHaveAttribute("href", "/species");

    const summary = screen.getByRole("region", {
      name: "Collection summary",
    });
    expect(within(summary).getByText("14")).toBeInTheDocument();
    expect(within(summary).getByText("19")).toBeInTheDocument();
    expect(within(summary).getByText("Species")).toBeInTheDocument();
    expect(within(summary).getByText("Genera")).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: /^Species catalog\b/,
      }),
    ).toHaveAttribute("href", "/species");
    expect(
      screen.getByRole("link", {
        name: /^Collection map\b/,
      }),
    ).toHaveAttribute("href", "/map");
    expect(
      screen.getByRole("link", {
        name: /^Measurements .+/,
      }),
    ).toHaveAttribute("href", "/methodology");
    expect(
      screen.getByRole("link", {
        name: /^Preparation guide .+/,
      }),
    ).toHaveAttribute("href", "/guides/skull-preparation");

    expect(
      screen.getByRole("heading", { name: "Compare skulls" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /^Compare skulls .+/,
      }),
    ).toHaveAttribute("href", "/compare");
    expect(
      screen.getByRole("link", { name: /^Skull statistics .+/ }),
    ).toHaveAttribute("href", "/statistics");
    expect(screen.queryByText("Coming soon")).toBeNull();
  });

  it("keeps exact record links and independent scan links in the static field", () => {
    const { container } = render(<Home />);
    const links = container.querySelectorAll(".specimen-field-link");
    expect(links.length).toBe(16);
    for (const link of links) {
      expect(link.getAttribute("href")).toMatch(
        /^\/(species\/[a-z0-9-]+\/specimens\/SPEC-|3d\/MODEL-)\d{4,}$/,
      );
      expect(link.querySelector("img")).toBeTruthy();
    }
    expect(
      screen.getByRole("link", { name: /^Contribute a skull/ }),
    ).toHaveAttribute("href", "/contribute");
  });
});
