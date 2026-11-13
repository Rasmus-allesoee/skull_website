import type { ReactNode } from "react";

import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

export function MuseumShell({
  activePath,
  children,
  footerContext,
  mainClassName,
  documentNavigation = false,
}: {
  activePath: string;
  children: ReactNode;
  footerContext?: string;
  mainClassName?: string;
  documentNavigation?: boolean;
}) {
  return (
    <div className="site-shell">
      <SiteHeader
        activePath={activePath}
        documentNavigation={documentNavigation}
      />
      <main id="main-content" className={mainClassName}>
        {children}
      </main>
      <SiteFooter
        context={footerContext}
        documentNavigation={documentNavigation}
      />
    </div>
  );
}
