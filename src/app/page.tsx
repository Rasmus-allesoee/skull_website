import Image from "next/image";
import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { getHomePageModel } from "@/data/home";
import { ModelControlIcon } from "@/features/catalog/CatalogControlIcons";
import { ExhibitIcon } from "@/features/exhibit/ExhibitIcon";
import { CollectionSummary } from "@/features/home/CollectionSummary";
import { SpecimenField } from "@/features/home/SpecimenField";
import "@/features/home/home.css";

export const metadata = createPageMetadata({
  description: siteConfig.description,
  path: "/",
});

const destinations = [
  [
    "species",
    "Species catalog",
    "Search by name, filter skulls or browse by family.",
    "/species",
    "species-catalog-thumbnail",
    "search",
  ],
  [
    "models",
    "3D models",
    "Turn a scan, change the lighting and inspect the bone surface.",
    "/3d",
    "3d-models-thumbnail",
    "source",
  ],
  [
    "comparison",
    "Compare skulls",
    "Overlay up to five skulls at true scale and measure differences.",
    "/compare",
    "skull-comparison-thumbnail",
    "overlay",
  ],
  [
    "statistics",
    "Skull statistics",
    "Find unusual skulls and compare size, weight and shape.",
    "/statistics",
    "skull-statistics-thumbnail",
    "scaleBar",
  ],
  [
    "map",
    "Collection map",
    "See where specimens were found and how precise each location is.",
    "/map",
    "map-thumbnail",
    "pin",
  ],
  [
    "measurements",
    "Measurements",
    "Find the landmarks for each mammal and bird measurement.",
    "/methodology",
    "measurements-thumbnail",
    "ruler",
  ],
  [
    "preparation",
    "Preparation guide",
    "Follow the steps from cleaning to reassembling the skull.",
    "/guides/skull-preparation",
    "preparation-guide-thumbnail",
    "preparation",
  ],
  [
    "contribute",
    "Contribute a skull",
    "Learn how to photograph and document a skull for review.",
    "/contribute",
    "contribute-thumbnail",
    "record",
  ],
] as const;

export default function Home() {
  const { subjects, homeMedia, counts, catalog } = getHomePageModel();
  return (
    <MuseumShell
      activePath="/"
      mainClassName="home-page"
      footerContext={`${catalog.taxonCount} published taxa · ${catalog.specimenCount} physical specimens`}
    >
      <SpecimenField subjects={subjects} />
      <CollectionSummary counts={counts} />
      <section className="home-hub" aria-labelledby="hub-title">
        <h2 id="hub-title">Explore the museum</h2>
        <div className="hub-directory">
          {destinations.map(([key, title, description, href, id, icon]) => {
            if (key === "models" && !counts.all.models) return null;
            const src = homeMedia.assets.find(
              (a) => a.assetId === id,
            )?.publicPath;
            if (!src) throw new Error("Missing Home preview " + id);
            return (
              <a
                key={key}
                href={href}
                className={`home-hub-card home-hub-card-${key}`}
              >
                {key === "models" ? (
                  <ModelControlIcon />
                ) : (
                  <ExhibitIcon name={icon} />
                )}
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
                <span aria-hidden="true">→</span>
                <div className="hub-picture">
                  <Image
                    src={src}
                    fill
                    alt=""
                    sizes="(max-width: 52rem) 25vw, 48vw"
                  />
                </div>
              </a>
            );
          })}
        </div>
      </section>
    </MuseumShell>
  );
}
