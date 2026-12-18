import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import PhotoGuide from "@/app/contribute/photo-guide/page";
import DataGuide from "@/app/contribute/data-guide/page";
import Terms from "@/app/contribute/terms/page";
import { fieldRegistry } from "@/domain/submissions/fields";
import { ruleRegistry } from "@/domain/submissions/rules/registry";
import { photoRules } from "@/domain/submissions/rules/photos";
import { contributorTermsVersion } from "@/domain/submissions/schema";
import { guideHref } from "@/features/submission/formContext";
import { canonicalViews } from "@/domain/content/types";

describe("contribution reference", () => {
  it("provides every field and finding destination, including all six views", () => {
    const { container } = render(
      <>
        <PhotoGuide />
        <DataGuide />
      </>,
    );
    for (const { guide } of [...fieldRegistry, ...ruleRegistry]) {
      if (
        !guide ||
        (guide.page !== "photo-guide" && guide.page !== "data-guide")
      )
        continue;
      const target = guideHref(guide, "mammal");
      expect(target).toBe(
        "/contribute/" + guide.page + (guide.anchor ? "#" + guide.anchor : ""),
      );
      if (guide.anchor)
        expect(container.querySelectorAll("#" + guide.anchor)).toHaveLength(1);
    }
    for (const view of canonicalViews) {
      const shot = container.querySelector("#" + view)!;
      expect(shot.querySelectorAll("img")).toHaveLength(1);
      expect(shot.closest("article")).toHaveAttribute("id", "views");
      expect(
        container.querySelector('a[aria-controls="' + view + '"]'),
      ).toHaveAttribute("href", "#" + view);
    }
    for (const [id, count] of Object.entries({
      focus: 2,
      framing: 3,
      light: 5,
      colour: 4,
      "distance-and-zoom": 2,
      background: 2,
    })) {
      expect(container.querySelectorAll("#" + id + " figure img")).toHaveLength(
        count,
      );
    }
    expect(
      container.querySelector("#focus figure a")?.getAttribute("href"),
    ).toContain("/SPEC-0003/frontal-");
    expect(container).not.toHaveTextContent(/blur score|too tight/i);
    const files = container.querySelector("#files")!;
    expect(files.querySelector("img")).toBeNull();
    expect(files.querySelectorAll("dt")).toHaveLength(3);
    for (const rule of photoRules)
      expect(
        container.querySelector('[data-rule="' + rule.id + '"]'),
      ).toHaveAttribute("data-level", rule.severity);
  });
  it.each(["focus", "distance-and-zoom"])(
    "lets a reader reveal the photo and return to the pair in %s",
    (id) => {
      const { container } = render(<PhotoGuide />);
      const topic = within(container.querySelector<HTMLElement>("#" + id)!);
      const toggle = topic.getByRole("button", { name: "Swipe comparison" });
      fireEvent.click(toggle);
      const slider = topic.getByRole("slider");
      fireEvent.change(slider, { target: { value: "82" } });
      expect(slider).toHaveAttribute("aria-valuetext", "82% keep, 18% retake");
      fireEvent.click(toggle);
      expect(topic.getAllByRole("figure")).toHaveLength(2);
    },
  );
  it("presents the terms version stored by the form and the published licence", () => {
    render(<Terms />);
    expect(
      screen.getByText(new RegExp(contributorTermsVersion)),
    ).toHaveTextContent("contributor_licence_v1");
  });
});
