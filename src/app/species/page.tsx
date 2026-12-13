import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { getSpeciesCatalog } from "@/data/catalog";
import { getModels } from "@/data/models";
import { CatalogExplorer } from "@/features/catalog/CatalogExplorer";
import { CatalogTaxonomyFallback } from "@/features/catalog/CatalogTaxonomy";
import "@/features/catalog/species.css";

export const metadata = createPageMetadata({
  title: "Species catalog",
  description:
    "Search and filter photographed animal skull taxa and physical specimens through reviewed names, taxonomy, and measurements.",
  path: "/species",
});

export default function SpeciesCatalogPage() {
  const { catalog, alternatives } = getSpeciesCatalog();
  return (
    <MuseumShell
      activePath="/species"
      footerContext="Species catalog · Published records only"
      mainClassName="catalog-page species-catalog"
    >
      <CatalogExplorer
        catalog={catalog}
        alternatives={alternatives}
        modelCatalogAvailable={getModels().some(
          ({ poster }) => poster !== null,
        )}
      />

      <noscript>
        <div className="catalog-no-script-note">
          <p>
            Interactive search and filters require JavaScript. Every published
            card and permanent record link remains available.
          </p>
          <CatalogTaxonomyFallback branches={catalog.taxonomyBrowserTree} />
        </div>
      </noscript>
    </MuseumShell>
  );
}
