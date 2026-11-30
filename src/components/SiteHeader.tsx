import Link from "next/link";

import { siteConfig } from "@/config/site";
import { getModels } from "@/data/models";

export function SiteHeader({
  activePath,
  documentNavigation = false,
}: {
  activePath: string;
  documentNavigation?: boolean;
}) {
  const HomeLink = documentNavigation ? "a" : Link;
  const hasModels = getModels().some(({ poster }) => poster !== null);
  return (
    <header className="site-header" aria-label="Site header">
      <HomeLink className="wordmark" href="/">
        {siteConfig.name}
      </HomeLink>
      <DesktopNavigation
        activePath={activePath}
        documentNavigation={documentNavigation}
        hasModels={hasModels}
      />
      <details className="mobile-navigation">
        <summary>Menu</summary>
        <nav aria-label="Mobile navigation">
          <NavigationLinks
            activePath={activePath}
            documentNavigation={documentNavigation}
            hasModels={hasModels}
          />
        </nav>
      </details>
    </header>
  );
}

function DesktopNavigation({
  activePath,
  documentNavigation,
  hasModels,
}: {
  activePath: string;
  documentNavigation: boolean;
  hasModels: boolean;
}) {
  return (
    <nav className="desktop-navigation" aria-label="Primary navigation">
      <NavigationLinks
        activePath={activePath}
        documentNavigation={documentNavigation}
        hasModels={hasModels}
      />
    </nav>
  );
}

function NavigationLinks({
  activePath,
  documentNavigation,
  hasModels,
}: {
  activePath: string;
  documentNavigation: boolean;
  hasModels: boolean;
}) {
  return (
    <ul>
      {siteConfig.navigation
        .filter((item) => item.href !== "/3d" || hasModels)
        .map((item) => {
          const isCurrent =
            activePath === item.href ||
            (item.href !== "/" && activePath.startsWith(`${item.href}/`));
          return (
            <li key={item.href}>
              {documentNavigation || item.href === "/map" ? (
                // /map has a route-specific CSP for MapLibre/OpenFreeMap. A
                // native document navigation applies that header when entering
                // from another page instead of retaining the previous route's
                // stricter policy during an App Router transition.
                <a
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
    </ul>
  );
}
