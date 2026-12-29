import { MIN_ORDER_RUB } from "@paramlab/validators";
import { LEGAL_ENTITY } from "~/lib/legal";
import { FAQ, SITE_URL } from "./data";

const organizationId = `${SITE_URL}/#organization`;
const inStock = "https://schema.org/InStock";

/** Schema.org-граф главной страницы: организация, услуга, FAQ. */
export const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["Organization", "ManufacturingBusiness"],
      "@id": organizationId,
      name: "ParamLab",
      legalName: LEGAL_ENTITY.executor,
      taxID: LEGAL_ENTITY.inn,
      url: SITE_URL,
      description:
        "3D-печать готовых моделей STL/STEP/3MF и проверенных изделий ParamLab с доставкой по России.",
      areaServed: "RU",
      priceRange: "от 890 ₽",
    },
    {
      "@type": "Product",
      name: "3D-печать готовых STL-моделей и изделий ParamLab",
      description:
        "Печать инженерными пластиками PLA, PETG, ABS/ASA, TPU 95A, PA, PC и CF/GF-композитами вплоть до PPS-CF по готовому файлу STL/STEP/3MF или изделию из витрины. Без моделирования по фото и описаниям. Доставка в ПВЗ по России.",
      brand: { "@id": organizationId },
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
