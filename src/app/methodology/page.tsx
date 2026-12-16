import { createPageMetadata } from "@/config/metadata";
import { MeasurementPage } from "@/features/methodology/MeasurementPage";

export const metadata = createPageMetadata({
  title: "Measurements",
  description:
    "Explore mammal and bird skull measurements with interactive diagrams and illustrated caliper landmarks.",
  path: "/methodology",
  image: "/media/methodology/lateral-skull.webp",
});

export default function MethodologyPage() {
  return <MeasurementPage profile="mammal" />;
}
