import { MIN_ORDER_RUB } from "@paramlab/validators";
import { LEGAL_ENTITY, LEGAL_LINKS } from "~/lib/legal";
import { FAQ, SITE_URL } from "./data";

const organizationId = `${SITE_URL}/#organization`;
const websiteId = `${SITE_URL}/#website`;
const serviceId = `${SITE_URL}/#service`;
const inStock = "https://schema.org/InStock";

/** Schema.org-граф главной страницы: организация, услуга, FAQ. */
export const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: "ParamLab",
      legalName: LEGAL_ENTITY.executor,
      taxID: LEGAL_ENTITY.inn,
      url: SITE_URL,
      description:
        "3D-печать готовых моделей STL/STEP/3MF и проверенных изделий ParamLab с доставкой по России.",
      areaServed: "RU",
      knowsAbout: [
        "FDM/FFF 3D-печать",
        "инженерные термопласты",
        "параметрические изделия",
        "малосерийное производство пластиковых деталей",
      ],
    },
    {
      "@type": "WebSite",
      "@id": websiteId,
      url: SITE_URL,
      name: "ParamLab",
      inLanguage: "ru-RU",
      publisher: { "@id": organizationId },
    },
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: SITE_URL,
      name: "3D-печать STL и готовых изделий с доставкой по России",
      description:
        "Печать готовых 3D-моделей STL/STEP/3MF и проверенных изделий ParamLab без моделирования по фото или описанию.",
      inLanguage: "ru-RU",
      isPartOf: { "@id": websiteId },
      about: { "@id": serviceId },
      mainEntity: { "@id": serviceId },
    },
    {
      "@type": "Service",
      "@id": serviceId,
      name: "3D-печать готовых STL-моделей и изделий ParamLab",
      serviceType: "FDM/FFF 3D-печать",
      description:
        "Печать инженерными пластиками PLA, PETG, ABS/ASA, TPU 95A, PA, PC и CF/GF-композитами вплоть до PPS-CF по готовому файлу STL/STEP/3MF или изделию из витрины. Без моделирования по фото и описаниям. Доставка в ПВЗ по России.",
      provider: { "@id": organizationId },
      areaServed: { "@type": "Country", name: "Россия" },
      termsOfService: `${SITE_URL}${LEGAL_LINKS.oferta}`,
      offers: {
        "@type": "AggregateOffer",
        lowPrice: MIN_ORDER_RUB.catalog,
        priceCurrency: "RUB",
        availability: inStock,
        seller: { "@id": organizationId },
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
  ],
};
