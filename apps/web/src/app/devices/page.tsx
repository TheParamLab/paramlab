import { photos } from "./photos";
import { Showcase } from "./showcase";

const title = "Готовые устройства ParamLab";
const description =
  "Устройства собственной разработки ParamLab. Посмотрите, как работает умная воронка, и узнайте о начале продаж по почте.";
export const metadata = {
  title,
  description,
  alternates: { canonical: "/devices" },
  openGraph: {
    title,
    description,
    url: "/devices",
    images: [photos["smart-funnel"].cover.src],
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
