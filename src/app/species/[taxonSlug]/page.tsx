import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { MuseumShell } from "@/components/MuseumShell";
import { getCollection } from "@/data/collection";
import { createPageMetadata } from "@/config/metadata";
import {
  getExhibit,
  getPublishedTaxa,
  getTaxonSlugResolution,
} from "@/data/collection";
import { ExhibitPage } from "@/features/exhibit/ExhibitPage";

interface TaxonPageProps {
  params: Promise<{ taxonSlug: string }>;
}

// Every page is pre-rendered; any other address is a 404.
export const dynamicParams = false;

function archivedTaxa() {
  const { taxa, specimens } = getCollection();
  const historical = new Set(
    specimens
      .filter((s) => s.publicationStatus === "published")
      .flatMap((s) => s.previousTaxonIds ?? []),
  );
  return taxa.filter(
    (t) => t.publicationStatus === "archived" && historical.has(t.taxonId),
  );
}

function archive(slug: string) {
  return archivedTaxa().find(
    (t) => t.slug === slug || t.previousSlugs.includes(slug),
  );
}

export function generateStaticParams() {
  return [...getPublishedTaxa(), ...archivedTaxa()].flatMap((taxon) =>
    [taxon.slug, ...taxon.previousSlugs].map((taxonSlug) => ({ taxonSlug })),
  );
}

export async function generateMetadata({
  params,
}: TaxonPageProps): Promise<Metadata> {
  const { taxonSlug } = await params;
  const resolution = getTaxonSlugResolution(taxonSlug);
  if (!resolution)
    return archive(taxonSlug)
      ? {
          title: "Archived identification",
          robots: { index: false, follow: true },
        }
      : {};
  const exhibit = getExhibit(resolution.taxon.slug);
  if (!exhibit) return {};
  const title = `${exhibit.taxon.names.english ?? exhibit.taxon.scientificName} skull`;
  const name = exhibit.taxon.names.english ?? exhibit.taxon.scientificName;
  const image = exhibit.media.find((asset) => asset.view === "lateral");
  return createPageMetadata({
    title,
    description: `Multi-view photography, measurements, and collection data for ${name} skull ${exhibit.specimen.specimenId}.`,
    path: `/species/${exhibit.taxon.slug}`,
    image: image?.publicPath,
  });
}

export default async function TaxonPage({ params }: TaxonPageProps) {
  const { taxonSlug } = await params;
  const resolution = getTaxonSlugResolution(taxonSlug);
  if (!resolution) {
    const former = archive(taxonSlug);
    if (!former) notFound();

    const { specimens, taxa } = getCollection();
    const current = new Map(
      taxa
        .filter((t) => t.publicationStatus === "published")
        .map((t) => [t.taxonId, t]),
    );
    const destinations = new Set(
      specimens
        .filter(
          (s) =>
            s.publicationStatus === "published" &&
            s.previousTaxonIds?.includes(former.taxonId),
        )
        .map((s) => s.taxonId),
    );
    if (destinations.size === 1)
      permanentRedirect("/species/" + current.get([...destinations][0]!)!.slug);
    if (former.slug !== taxonSlug) permanentRedirect("/species/" + former.slug);
    return (
      <MuseumShell
        activePath="/species"
        mainClassName="exhibit-shell"
        footerContext="Archived identification"
      >
        <nav className="site-breadcrumb" aria-label="Breadcrumb">
          <Link href="/species">Species</Link>
        </nav>
        <h1>{former.names.english ?? former.scientificName}</h1>
        <p>
          This identification is archived. Follow each specimen to its current
          record.
        </p>
        <ul>
          {specimens
            .filter(
              (s) =>
                s.publicationStatus === "published" &&
                s.previousTaxonIds?.includes(former.taxonId),
            )
            .map((s) => {
              const target = current.get(s.taxonId)!;
              return (
                <li key={s.specimenId}>
                  <a href={`/species/${target.slug}/specimens/${s.specimenId}`}>
                    {s.specimenId} ·{" "}
                    {target.names.english ?? target.scientificName}
                  </a>
                </li>
              );
            })}
        </ul>
      </MuseumShell>
    );
  }
  if (resolution.redirect) {
    permanentRedirect(`/species/${resolution.taxon.slug}`);
  }
  const exhibit = getExhibit(taxonSlug);
  if (!exhibit) notFound();
  return <ExhibitPage exhibit={exhibit} exactSpecimen={false} />;
}
