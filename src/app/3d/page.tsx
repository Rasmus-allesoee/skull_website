import Link from "next/link";

import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { getModelCards, getModels } from "@/data/models";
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
      mainClassName="catalog-page model-catalog-page"
    >
      <header className="catalog-heading">
        <div>
          <h1>3D models</h1>
        </div>
        <p>
          Select a skull to rotate it, inspect its surface, and adjust the
          lighting.
        </p>
      </header>
      {cards.length > 0 ? (
        <ModelCatalogExplorer cards={cards} />
      ) : (
        <div className="catalog-empty-state">
          <h2>There are no published 3D models yet.</h2>
          <Link href="/species">Browse the Species catalog</Link>
        </div>
      )}
    </MuseumShell>
  );
}
