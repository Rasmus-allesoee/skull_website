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
  it("provides every field and finding destination, including all six pairs", () => {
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
      const examples = container.querySelectorAll("#" + view + " figure img");
      expect(examples).toHaveLength(2);
      expect(examples[0]?.getAttribute("src")).not.toBe(
        examples[1]?.getAttribute("src"),
      );
    }
    for (const rule of photoRules)
      expect(
        container.querySelector('[data-rule="' + rule.id + '"]'),
      ).toHaveAttribute("data-level", rule.severity);
  });
  it("lets a reader reveal the photo and return to the pair", () => {
    const { container } = render(<PhotoGuide />);
    const topic = within(container.querySelector<HTMLElement>("#lateral")!);
    const toggle = topic.getByRole("button", { name: "Swipe comparison" });
    fireEvent.click(toggle);
    const slider = topic.getByRole("slider");
    fireEvent.change(slider, { target: { value: "82" } });
    expect(slider).toHaveAttribute("aria-valuetext", "82% keep, 18% retake");
    fireEvent.click(toggle);
    expect(topic.getAllByRole("figure")).toHaveLength(2);
  });
  it("presents the terms version stored by the form and the published licence", () => {
    render(<Terms />);
    expect(
      screen.getByText(new RegExp(contributorTermsVersion)),
    ).toHaveTextContent("contributor_licence_v1");
  });
});
