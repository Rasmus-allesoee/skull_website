import { createPageMetadata } from "@/config/metadata";
import { getMeasurementReference } from "@/data/measurements";
import { MeasurementPage } from "@/features/methodology/MeasurementPage";

export function generateMetadata() {
  return createPageMetadata({
    title: "Bird measurements",
    description:
      "Explore nine bird skull measurements on a loon skull, with lateral, dorsal and mandible diagrams and instructions for placing calipers.",
    path: "/methodology/birds",
    image: getMeasurementReference("bird").diagrams.find(
      (diagram) => diagram.id === "lateral-skull",
    )?.publicPath,
  });
}

export default function BirdMethodologyPage() {
  return <MeasurementPage profile="bird" />;
}
