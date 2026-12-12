import Image from "next/image";
import Link from "next/link";
import { getCollection } from "@/data/collection";
import { getModels } from "@/data/models";
import { formatMeasurement, humanizeToken } from "@/domain/content/display";
import type { SpecimenRecord, TaxonRecord } from "@/domain/content/types";
import { ExhibitIcon } from "./ExhibitIcon";

export function SpecimenSelector({
  taxon,
  specimens,
  selectedSpecimenId,
  exactSpecimen = false,
}: {
  taxon: TaxonRecord;
  specimens: SpecimenRecord[];
  selectedSpecimenId: string;
  exactSpecimen?: boolean;
}) {
  const models = specimens.length > 1 ? getModels() : [];
  const base = `/species/${taxon.slug}/specimens/`;
  return (
    <nav className="specimen-selector" aria-label="Specimen selector">
      <div className="specimen-id">
        <small>
          {exactSpecimen ? "Exact specimen record" : "Default taxon display"}
        </small>
        <Link
          href={base + selectedSpecimenId}
          scroll={false}
          aria-current={exactSpecimen ? "page" : undefined}
        >
          {selectedSpecimenId}
        </Link>
      </div>
      {specimens.length > 1 && (
        <>
          <button
            type="button"
            className="specimen-switch"
            popoverTarget="other-specimens"
          >
            <ExhibitIcon name="specimen" />
            {specimens.length} specimens
            <ExhibitIcon name="down" />
          </button>
          <div popover="auto" id="other-specimens" key={selectedSpecimenId}>
            <header>
              <strong>{specimens.length} published skulls</strong>
              <button
                type="button"
                aria-label="Close specimen selector"
                popoverTarget="other-specimens"
                popoverTargetAction="hide"
              >
                ×
              </button>
            </header>
            <ul>
              {specimens.map((specimen) => {
                const { specimenId: id, measurements } = specimen;
                const image = getCollection().media.find(
                  (asset) =>
                    asset.specimenId === id && asset.view === "lateral",
                );
                const model = models.find((entry) => entry.specimenId === id);
                const selected = id === selectedSpecimenId;
                return (
                  <li
                    key={id}
                    className={selected ? "current-specimen" : undefined}
                  >
                    <Link
                      href={base + id}
                      scroll={false}
                      aria-current={selected ? "true" : undefined}
                    >
                      {image ? (
                        <Image
                          src={image.publicPath}
                          width={image.width}
                          height={image.height}
                          sizes="92px"
                          alt=""
                        />
                      ) : (
                        <span />
                      )}
                      <span>
                        <strong>{id}</strong>{" "}
                        {selected
                          ? "· Selected"
                          : id === taxon.defaultSpecimenId
                            ? "· Default"
                            : ""}
                        <span>
                          {formatMeasurement(measurements.skullLength)} ·{" "}
                          {formatMeasurement(measurements.skullMass)}
                        </span>
                        <small>
                          {[specimen.ageClass, specimen.sex, specimen.condition]
                            .map(humanizeToken)
                            .join(" · ")}
                        </small>
                      </span>
                    </Link>
                    {model && (
                      <a aria-label={`3D model for ${id}`} href={model.href}>
                        3D <span aria-hidden="true">↗</span>
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </nav>
  );
}
