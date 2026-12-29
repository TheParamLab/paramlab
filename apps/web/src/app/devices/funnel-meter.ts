// Accelerated illustration in ml and seconds. A finite transit time plus a
// linear response gives the same volume at inlet and outlet after draining.
export const transit = 0.18;
export const ramp = 0.8;
export const warningLead = transit + ramp / 2 + 0.55;
const response = (t: number) => Math.min(1, Math.max(0, t / ramp));
function integral(t: number) {
  if (t <= 0) return 0;
  return t < ramp ? (t * t) / (2 * ramp) : t - ramp / 2;
}
export function reading(
  time: number,
  until: number,
  rate: number,
  target: number,
) {
  const age = time - transit;
  const out = rate * (response(age) - response(age - until));
  const delivered = rate * (integral(age) - integral(age - until));
  const volume = Math.round(delivered);
  const held = Math.max(
    0,
    rate * Math.min(Math.max(0, age), until) - delivered,
  );
  const done = time >= until + transit + ramp;
  const warning = volume >= target - rate * warningLead;
  const excess = volume > target;
  const color = excess
    ? "#ff6558"
    : done && volume === target
      ? "#53efa2"
      : warning && !done
        ? "#ffb839"
        : "#77ecff";
  const status = done
    ? volume === target
      ? "Цель достигнута"
      : excess
        ? `Перелив на ${volume - target} мл`
        : `До цели ${target - volume} мл`
    : time >= until
      ? "Остаток стекает"
      : excess
        ? "Перелив!"
        : warning
          ? "Остановите заливку"
          : "Идёт заливка";
  return {
    time,
    until,
    rate,
    target,
    volume,
    out,
    held,
    done,
    warning,
    excess,
    color,
    status,
  };
}
export type Reading = ReturnType<typeof reading>;
export const litres = (ml: number) => (ml / 1000).toFixed(2).replace(".", ",");
