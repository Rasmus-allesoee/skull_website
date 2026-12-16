import "@/features/catalog/species.css";
import Link from "next/link";

import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { getModelCards, getModels, getModelTree } from "@/data/models";
import { ModelCatalogExplorer } from "@/features/catalog/ModelCatalogExplorer";

export function generateMetadata() {
  const published = getModels().find((model) => !model.preview);
  return {
    ...createPageMetadata({
      title: "3D models",
      description:
        "Browse and inspect interactive 3D scans of skulls in the collection.",
      path: "/3d",
      image: published?.poster ?? undefined,
    }),
    ...(!published ? { robots: { index: false, follow: false } } : {}),
  };
}

export default function ModelCatalogPage() {
  const cards = getModelCards();
  return (
    <MuseumShell
      activePath="/3d"
      mainClassName="catalog-page species-catalog model-catalog-page"
    >
      {cards.length > 0 ? (
        <ModelCatalogExplorer cards={cards} branches={getModelTree(cards)} />
      ) : (
        <div className="catalog-empty-state">
          <h1>3D models</h1>
          <h2>There are no published 3D models yet.</h2>
          <Link href="/species">Browse the Species catalog</Link>
        </div>
      )}
    </MuseumShell>
  );
}
