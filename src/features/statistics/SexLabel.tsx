import type { ReferenceSex } from "@/domain/statistics/types";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";

export const sexNames: Record<ReferenceSex, string> = {
  male: "Male",
  female: "Female",
  mixed: "Both sexes",
};
export const sexIcons = {
  male: "male",
  female: "female",
  mixed: "sex",
} as const;

/** A sex symbol in its chart colour, followed by its name. */
export function SexLabel({
  sex,
  children,
}: {
  sex: ReferenceSex;
  children: string;
}) {
  return (
    <span className={`sex-label is-${sex}`}>
      <ExhibitIcon name={sexIcons[sex]} />
      {children}
    </span>
  );
}
