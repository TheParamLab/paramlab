import * as T from "three";
import { litres, type Reading } from "./funnel-meter";
import { cartridges } from "./funnel-parts";
// Concentric machining marks, hub and a witness mark on each end face.
export function rotorFinish() {
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 512;
  const ctx = sheet.getContext("2d");
  if (ctx) {
    ctx.translate(256, 256);
    const sheen = ctx.createConicGradient(0, 0, 0);
    for (let i = 0; i <= 12; i++)
      sheen.addColorStop(i / 12, i % 2 ? "#adb9c4" : "#fafcfc");
    ctx.fillStyle = sheen;
    ctx.fillRect(-256, -256, 512, 512);
    for (let r = 36; r < 238; r += 3) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.strokeStyle = r === 198 || r === 60 ? "#47535b" : "#293b4b22";
      ctx.lineWidth = r === 198 || r === 60 ? 4 : 1;
      ctx.stroke();
    }
    for (const [x, r] of [
      [0, 47],
      [135, 19],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, 0, r, 0, 2 * Math.PI);
      ctx.fillStyle = "#4a525b";
      ctx.fill();
      ctx.strokeStyle = "#f1f3f5";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
export function makeDisplay() {
  const display = document.createElement("canvas");
  display.width = 384;
  display.height = 448;
  const texture = new T.CanvasTexture(display);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  let previous = "";
  function draw(index: number, data: Reading | null, target = 3300) {
    const volume = data?.volume ?? 0;
    const color = data?.color ?? "#79ecff";
    const rate = ((data?.out ?? 0) * 0.06).toFixed(1);
    const key = [index, volume, rate, target, color, data?.status].join("/");
    if (key === previous) return;
    previous = key;
    const ctx = display.getContext("2d");
    if (!ctx) return;
    const module = cartridges[index];
    ctx.fillStyle = "#03101a";
    ctx.fillRect(0, 0, 384, 448);
    ctx.textAlign = "left";
    ctx.fillStyle = module?.color ?? "#fff";
    ctx.font = "bold 39px monospace";
    ctx.fillText(module?.id ?? "", 20, 53);
    ctx.fillStyle = "#cee4ed";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText("PARAMLAB", 126, 50);
    ctx.strokeStyle = "#b7d5e0";
    ctx.lineWidth = 4;
    ctx.strokeRect(312, 27, 48, 23);
    ctx.fillStyle = "#76f3ab";
    ctx.fillRect(316, 31, 33, 15);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.font = "bold 117px monospace";
    ctx.fillText(litres(volume), 162, 187, 276);
    ctx.font = "bold 60px sans-serif";
    ctx.fillText("л", 335, 185);
    ctx.fillStyle = "#263b4e";
    ctx.fillRect(20, 217, 344, 14);
    ctx.fillStyle = color;
    ctx.fillRect(20, 217, 344 * Math.min(1, volume / target), 14);
    ctx.fillStyle = "#daebf2";
    ctx.font = "bold 36px sans-serif";
    ctx.fillText(`Цель   ${litres(target)} л`, 192, 286);
    ctx.fillText(`Поток   ${rate.replace(".", ",")} л/мин`, 192, 342, 350);
    ctx.fillStyle = color;
    ctx.font = "bold 34px sans-serif";
    ctx.fillText(data?.status ?? "Готово", 192, 413, 350);
    texture.needsUpdate = true;
  }
  return { texture, draw };
}
