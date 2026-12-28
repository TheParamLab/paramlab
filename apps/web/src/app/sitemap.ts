import type { MetadataRoute } from "next";
import { SITE_URL } from "~/components/landing/data";
import { LEGAL_LINKS } from "~/lib/legal";

import { devices } from "./devices/catalog";
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/devices` },
    ...devices.map((device) => ({ url: `${SITE_URL}/devices/${device.slug}` })),
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}${LEGAL_LINKS.oferta}`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}${LEGAL_LINKS.privacy}`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];
}
