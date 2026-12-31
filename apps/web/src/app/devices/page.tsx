import { photos } from "./photos";
import { Showcase } from "./showcase";

const title = "Готовые устройства ParamLab";
const description =
  "Охранная система ParamLab Рой, монитор двигателя Guard и умная воронка для автосервиса. Выберите устройство и получите письмо, когда оно появится в продаже.";
export const metadata = {
  title,
  description,
  alternates: {
    canonical: "/devices",
    types: {
      "text/markdown": [
        {
          url: "/devices/index.md",
          title: "Markdown-версия каталога устройств ParamLab",
        },
      ],
    },
  },
  openGraph: {
    title,
    description,
    url: "/devices",
    images: [photos.roy.cover.src],
  },
};
export default function Catalog() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-semibold tracking-tight md:text-6xl">
        Готовые устройства
      </h1>
      <p className="mb-9 max-w-2xl text-lg text-lab-muted">
        Здесь мы показываем собственные разработки ParamLab. Выберите
        устройство, чтобы узнать подробности и подписаться на старт продаж.
      </p>
      <Showcase />
    </>
  );
}
