import Link from "next/link";

import { siteConfig } from "@/config/site";

export function SiteFooter({
  context,
  documentNavigation = false,
}: {
  context?: string;
  documentNavigation?: boolean;
}) {
  const FooterLink = documentNavigation ? "a" : Link;
  return (
    <footer className="site-footer">
      <div>
        <p className="footer-title">{siteConfig.name}</p>
        <p>
          {context ??
            "A visual archive built from reviewed collection records."}
        </p>
      </div>
      <nav aria-label="Footer navigation">
        <FooterLink href="/species">Browse species</FooterLink>
        <FooterLink href="/compare">Compare skulls</FooterLink>
        <FooterLink href="/statistics">Skull statistics</FooterLink>
        <FooterLink href="/methodology">Measurements</FooterLink>
        <FooterLink href="/guides/skull-preparation">
          Preparation guide
        </FooterLink>
        <FooterLink href="/privacy">Privacy and analytics</FooterLink>
        <a href={`mailto:${siteConfig.contactEmail}`}>Contact</a>
      </nav>
      <p className="footer-rights">{siteConfig.copyright}</p>
    </footer>
  );
}
