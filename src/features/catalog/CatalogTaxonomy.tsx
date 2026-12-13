"use client";

import { useLayoutEffect, useId, useRef, useState } from "react";
import Link from "next/link";

import {
  taxonomyHref,
  type CatalogTaxonomyBranch,
  type TaxonomyNode,
} from "@/domain/catalog/queries";
import { formatScientificIdentification } from "@/domain/content/display";

import { ClassIcon, ResetControlIcon } from "./CatalogControlIcons";
import type { CatalogScope } from "./catalogState";

export function CatalogTaxonomyDrawer({
  branches,
  selectedScope,
  classSlug,
  onClose,
  onSelect,
}: {
  branches: CatalogTaxonomyBranch[];
  selectedScope: CatalogScope | null;
  classSlug: string | null;
  onClose: () => void;
  onSelect: (node: TaxonomyNode) => void;
}) {
  const headingId = useId();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(() => {
    const keys = new Set(branches.map(({ node }) => nodeKey(node)));
    // A group reached by search or breadcrumb should be visible on opening.
    function reveal(branch: CatalogTaxonomyBranch): boolean {
      if (
        selectedScope &&
        (nodeKey(branch.node) === nodeKey(selectedScope) ||
          branch.children.some(reveal))
      ) {
        keys.add(nodeKey(branch.node));
        return true;
      }
      return false;
    }
    branches.some(reveal);
    return keys;
  });

  useLayoutEffect(() => {
    const drawer = drawerRef.current!;
    const narrow = window.matchMedia("(max-width: 64rem)");
    function present() {
      drawer.close();
      if (narrow.matches) drawer.showModal();
      else drawer.show();
      drawer
        .querySelector<HTMLElement>(".catalog-taxonomy-close")
        ?.focus({ preventScroll: true });
    }
    present();
    narrow.addEventListener("change", present);
    function escape(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector(":modal, :popover-open")
      )
        onClose();
    }
    document.addEventListener("keydown", escape);
    return () => {
      narrow.removeEventListener("change", present);
      document.removeEventListener("keydown", escape);
      drawer.close();
    };
  }, [onClose]);

  return (
    <dialog
      ref={drawerRef}
      className="catalog-taxonomy-drawer"
      aria-labelledby={headingId}
      onCancel={onClose}
      onClick={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <header>
        <h2 id={headingId}>Browse taxonomy</h2>
        <button
          type="button"
          className="catalog-taxonomy-reset"
          title="Collapse all taxonomy branches"
          disabled={expanded.size === 0}
          onClick={() => setExpanded(new Set())}
        >
          <ResetControlIcon /> Reset
        </button>
        <button
          type="button"
          className="catalog-taxonomy-close"
          aria-label="Close taxonomy drawer"
          onClick={onClose}
        >
          <svg
            viewBox="0 0 24 24"
            className="catalog-control-icon"
            aria-hidden="true"
          >
            <path d="m6 6 12 12M6 18 18 6" />
          </svg>
        </button>
      </header>
      <nav aria-label="Published collection taxonomy">
        <ul className="catalog-taxonomy-list">
          {branches.map((branch) => (
            <TaxonomyBranch
              key={nodeKey(branch.node)}
              branch={branch}
              expanded={expanded}
              selectedScope={selectedScope}
              classSlug={classSlug}
              onToggle={(node) => {
                setExpanded((current) => {
                  const next = new Set(current);
                  const key = nodeKey(node);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                });
              }}
              onSelect={onSelect}
            />
          ))}
        </ul>
      </nav>
    </dialog>
  );
}

export function CatalogTaxonomyFallback({
  branches,
}: {
  branches: CatalogTaxonomyBranch[];
}) {
  return (
    <details className="catalog-no-script-taxonomy">
      <summary>Browse the complete taxonomy list</summary>
      <p>
        Interactive filtering needs JavaScript. These stable links reach every
        published rank and taxon without it.
      </p>
      <nav aria-label="Complete no-JavaScript taxonomy">
        <ul>
          {branches.map((branch) => (
            <FallbackBranch key={nodeKey(branch.node)} branch={branch} />
          ))}
        </ul>
      </nav>
    </details>
  );
}

function TaxonomyBranch({
  branch,
  expanded,
  selectedScope,
  classSlug,
  onToggle,
  onSelect,
}: {
  branch: CatalogTaxonomyBranch;
  expanded: Set<string>;
  selectedScope: CatalogScope | null;
  classSlug: string | null;
  onToggle: (node: TaxonomyNode) => void;
  onSelect: (node: TaxonomyNode) => void;
}) {
  const key = nodeKey(branch.node);
  const childId = `taxonomy-children-${key.replace(":", "-")}`;
  const isExpanded = expanded.has(key);
  const hasChildren = branch.children.length > 0 || branch.taxa.length > 0;
  const selected =
    (branch.node.rank === "class" && branch.node.slug === classSlug) ||
    (selectedScope?.rank === branch.node.rank &&
      selectedScope.slug === branch.node.slug);

  return (
    <li>
      <div className="catalog-taxonomy-node" data-rank={branch.node.rank}>
        {hasChildren ? (
          <button
            type="button"
            className="catalog-taxonomy-expand"
            aria-expanded={isExpanded}
            aria-controls={childId}
            onClick={() => onToggle(branch.node)}
          >
            <svg
              viewBox="0 0 24 24"
              className="catalog-control-icon"
              aria-hidden="true"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
            <span className="visually-hidden">
              {isExpanded ? "Collapse" : "Expand"} {branch.node.name}
            </span>
          </button>
        ) : (
          <span className="catalog-taxonomy-indent" aria-hidden="true" />
        )}
        <button
          type="button"
          className="catalog-taxonomy-filter"
          aria-pressed={selected}
          title={`${selected ? "Clear" : "Filter by"} ${branch.node.rank} · ${branch.node.name}`}
          onClick={() => onSelect(branch.node)}
        >
          {branch.node.rank === "class" && (
            <ClassIcon slug={branch.node.slug} />
          )}
          <span>{branch.node.name}</span>
          <span className="taxonomy-rank" aria-hidden="true">
            {branch.node.rank}
          </span>
          <small>
            {branch.node.taxonCount}{" "}
            {branch.node.taxonCount === 1 ? "taxon" : "taxa"}
          </small>
        </button>
      </div>
      {hasChildren ? (
        <ul id={childId} hidden={!isExpanded}>
          {branch.children.map((child) => (
            <TaxonomyBranch
              key={nodeKey(child.node)}
              branch={child}
              expanded={expanded}
              selectedScope={selectedScope}
              classSlug={classSlug}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
          {branch.taxa.map((card) => (
            <li key={card.taxon.taxonId} className="catalog-taxonomy-taxon">
              <Link href={card.href}>
                <span>
                  {card.taxon.names.english ?? card.taxon.scientificName}
                </span>
                <small>{formatScientificIdentification(card.taxon)}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function FallbackBranch({ branch }: { branch: CatalogTaxonomyBranch }) {
  return (
    <li>
      <Link href={taxonomyHref(branch.node.rank, branch.node.slug)}>
        {branch.node.name} ({branch.node.taxonCount})
      </Link>
      {branch.children.length > 0 || branch.taxa.length > 0 ? (
        <ul>
          {branch.children.map((child) => (
            <FallbackBranch key={nodeKey(child.node)} branch={child} />
          ))}
          {branch.taxa.map((card) => (
            <li key={card.taxon.taxonId}>
              <Link href={card.href}>
                {card.taxon.names.english ?? card.taxon.scientificName}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function nodeKey(node: CatalogScope): string {
  return `${node.rank}:${node.slug}`;
}
