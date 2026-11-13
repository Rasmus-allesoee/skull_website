import Link from "next/link";

import { siteConfig } from "@/config/site";

export function SiteHeader({
  activePath,
  documentNavigation = false,
}: {
  activePath: string;
  documentNavigation?: boolean;
}) {
  const HomeLink = documentNavigation ? "a" : Link;
  return (
    <header className="site-header" aria-label="Site header">
      <HomeLink className="wordmark" href="/">
        {siteConfig.name}
      </HomeLink>
      <DesktopNavigation
        activePath={activePath}
        documentNavigation={documentNavigation}
      />
      <details className="mobile-navigation">
        <summary>Menu</summary>
        <nav aria-label="Mobile navigation">
          <NavigationLinks
            activePath={activePath}
            documentNavigation={documentNavigation}
          />
        </nav>
      </details>
    </header>
  );
}

function DesktopNavigation({
  activePath,
  documentNavigation,
}: {
  activePath: string;
  documentNavigation: boolean;
}) {
  return (
    <nav className="desktop-navigation" aria-label="Primary navigation">
      <NavigationLinks
        activePath={activePath}
        documentNavigation={documentNavigation}
      />
    </nav>
  );
}

function NavigationLinks({
  activePath,
  documentNavigation,
}: {
  activePath: string;
  documentNavigation: boolean;
}) {
  return (
    <ul>
      {siteConfig.navigation.map((item) => {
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
              <a href={item.href} aria-current={isCurrent ? "page" : undefined}>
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
