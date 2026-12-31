import { SITE_URL } from "~/components/landing/data";
import type { Device } from "./catalog";

const organizationId = `${SITE_URL}/#organization`;

export function deviceStructuredData(
  device: Device,
  images: readonly string[],
) {
  const url = `${SITE_URL}/devices/${device.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: device.name,
    description: device.description,
    category: device.category,
    url,
    image: images.map((image) => new URL(image, SITE_URL).toString()),
    brand: { "@type": "Brand", name: "ParamLab" },
    manufacturer: {
      "@type": "Organization",
      "@id": organizationId,
      name: "ParamLab",
      url: SITE_URL,
    },
    additionalProperty: [
      {
        "@type": "PropertyValue",
        name: "Статус",
        value: device.purchaseUrl ? "В продаже" : "В разработке",
      },
      {
        "@type": "PropertyValue",
        name: "Основной вопрос",
        value: device.lead,
      },
    ],
  };
}
