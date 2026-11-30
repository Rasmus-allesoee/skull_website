import Link from "next/link";

import { MuseumShell } from "@/components/MuseumShell";
import { createPageMetadata } from "@/config/metadata";
import { siteConfig } from "@/config/site";
import { getHomePageModel } from "@/data/home";
import { getModels } from "@/data/models";
import {
  ComparisonCardPreview,
  HomeMapPreview,
  MeasurementCardPreview,
  ModelCardPreview,
  PreparationCardPreview,
  SpeciesCardPreview,
} from "@/features/home/HomePreviews";
import { SpecimenField } from "@/features/home/SpecimenField";

export const metadata = createPageMetadata({
  description: siteConfig.description,
  path: "/",
});

// Open the catalog at its heading even from the bottom of Home.
const CatalogDocumentLink = "a";

export default function Home() {
  const model = getHomePageModel();
  const { catalog } = model;
  const getHomeAsset = (assetId: string) => {
    const asset = model.homeMedia.assets.find(
      (candidate) => candidate.assetId === assetId,
    );
    if (!asset) {
      throw new Error(`Missing required Home media asset: ${assetId}`);
    }
    return asset;
  };
  const speciesThumbnail = getHomeAsset("species-catalog-thumbnail");
  const mapThumbnail = getHomeAsset("map-thumbnail");
  const measurementsThumbnail = getHomeAsset("measurements-thumbnail");
  const preparationThumbnail = getHomeAsset("preparation-guide-thumbnail");
  const comparisonThumbnail = getHomeAsset("skull-comparison-thumbnail");
  const hasModels = getModels().some(({ poster }) => poster !== null);

  return (
    <MuseumShell
      activePath="/"
      footerContext={`${catalog.taxonCount} published ${catalog.taxonCount === 1 ? "taxon" : "taxa"} · ${catalog.specimenCount} physical ${catalog.specimenCount === 1 ? "specimen" : "specimens"}`}
      mainClassName="home-page"
    >
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="eyebrow">Online natural-history museum</p>
          <h1 id="home-title">{siteConfig.shortDescription}</h1>
          <p>
            Explore real animal skulls through high-resolution photography,
            stable taxonomy, physical measurements, and transparent collection
            records.
          </p>
          <Link className="primary-link home-primary-link" href="/species">
            Explore the collection <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-hero-field" aria-label="Published specimen field">
          <SpecimenField states={model.heroStates} />
        </div>
      </section>

      <section className="collection-summary" aria-label="Collection summary">
        <div>
          <strong>{catalog.rankCounts.species}</strong>
          <span>Published species</span>
        </div>
        <div>
          <strong>{catalog.specimenCount}</strong>
          <span>
            Physical {catalog.specimenCount === 1 ? "specimen" : "specimens"}
          </span>
        </div>
        <div>
          <strong>{catalog.rankCounts.classes}</strong>
          <span>Represented classes</span>
        </div>
        <div>
          <strong>{catalog.rankCounts.orders}</strong>
          <span>Represented orders</span>
        </div>
        <div>
          <strong>{catalog.rankCounts.families}</strong>
          <span>Represented families</span>
        </div>
        <div>
          <strong>{catalog.rankCounts.genera}</strong>
          <span>Represented genera</span>
        </div>
      </section>

      <section className="home-explore" aria-labelledby="home-explore-title">
        <header className="home-explore-heading">
          <p className="section-kicker">Explore the collection</p>
          <h2 id="home-explore-title">Choose how you want to look.</h2>
          <p>
            Browse the photography, trace reviewed locations, or open the
            collection’s measurement and preparation references.
          </p>
        </header>

        <div
          className={
            hasModels ? "home-hub-grid home-hub-with-models" : "home-hub-grid"
          }
        >
          <article className="home-hub-card home-hub-card-species">
            <Link href="/species">
              <div className="home-hub-copy">
                <p className="card-overline">Primary collection</p>
                <h3>Species catalog</h3>
                <p>
                  Search scientific, English, and Danish names, or browse the
                  published taxonomy and physical specimens.
                </p>
                <span className="home-card-action">
                  Explore species <span aria-hidden="true">→</span>
                </span>
              </div>
              <SpeciesCardPreview asset={speciesThumbnail} />
            </Link>
          </article>

          <article className="home-hub-card home-hub-card-map">
            <a href="/map">
              <div className="home-hub-copy">
                <p className="card-overline">Geographic records</p>
                <h3>Collection map</h3>
                <p>
                  Connect physical specimens with their reviewed public
                  locations and recorded geographic precision.
                </p>
                <span className="home-card-action">
                  Open collection map <span aria-hidden="true">→</span>
                </span>
              </div>
              <HomeMapPreview asset={mapThumbnail} />
            </a>
          </article>

          <article className="home-hub-card home-hub-card-measurements">
            <Link href="/methodology">
              <div className="home-hub-copy">
                <p className="card-overline">Illustrated reference</p>
                <h3>Measurements</h3>
                <p>
                  Match the collection’s measurement vocabulary to exact
                  landmarks across five real-skull views.
                </p>
                <span className="home-card-action">
                  View measurements <span aria-hidden="true">→</span>
                </span>
              </div>
              <MeasurementCardPreview asset={measurementsThumbnail} />
            </Link>
          </article>

          <article className="home-hub-card home-hub-card-preparation">
            <Link href="/guides/skull-preparation">
              <div className="home-hub-copy">
                <p className="card-overline">From recovery to record</p>
                <h3>Preparation guide</h3>
                <p>
                  Explore the methods and practical steps for turning a
                  recovered skull into a documented collection specimen.
                </p>
                <span className="home-card-action">
                  Open preparation guide <span aria-hidden="true">→</span>
                </span>
              </div>
              <PreparationCardPreview asset={preparationThumbnail} />
            </Link>
          </article>

          <article className="home-hub-card home-hub-card-comparison">
            <Link href="/compare">
              <div className="home-hub-copy">
                <p className="card-overline">Calibrated comparison</p>
                <h3>Skull Comparison</h3>
                <p>
                  Compare up to five skulls at one physical scale, arrange
                  calibrated views, and inspect class-aware differences.
                </p>
                <span className="home-card-action">
                  Open workbench <span aria-hidden="true">→</span>
                </span>
              </div>
              <ComparisonCardPreview asset={comparisonThumbnail} />
            </Link>
          </article>
          {hasModels && (
            <article className="home-hub-card home-hub-card-models">
              <CatalogDocumentLink href="/3d">
                <div className="home-hub-copy">
                  <p className="card-overline">Interactive inspection</p>
                  <h3>3D models</h3>
                  <p>
                    Rotate scanned skulls, zoom in on fine details, and adjust
                    the lighting to examine the bone surface.
                  </p>
                  <span className="home-card-action">
                    Browse 3D models <span aria-hidden="true">→</span>
                  </span>
                </div>
                <ModelCardPreview asset={getHomeAsset("3d-models-thumbnail")} />
              </CatalogDocumentLink>
            </article>
          )}
        </div>
      </section>
    </MuseumShell>
  );
}
