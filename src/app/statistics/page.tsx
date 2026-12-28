import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { getCatalog } from "@/data/catalog";
import { getCollectionStatistics } from "@/data/collectionStatistics";
import { CollectionStatistics } from "@/features/statistics/collection/CollectionStatistics";
import "@/features/statistics/statistics.css";
import "@/features/statistics/collection/collection.css";

export const metadata = createPageMetadata({
  title: "Skull statistics",
  description:
    "See which skulls in the collection are unusual for their species, how large they are at true scale, and how their weight and shape compare.",
  path: "/statistics",
});

export default function StatisticsPage() {
  return (
    <MuseumShell activePath="/statistics" mainClassName="statistics-page">
      <CollectionStatistics
        data={getCollectionStatistics()}
        classNodes={getCatalog().taxonomyNodes.filter(
          ({ rank }) => rank === "class",
        )}
      />
    </MuseumShell>
  );
}
