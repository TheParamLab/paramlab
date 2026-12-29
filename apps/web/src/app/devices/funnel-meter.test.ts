import { expect, test } from "bun:test";
import { ramp, reading, transit, warningLead } from "./funnel-meter";

test("inlet volume is conserved as the bowl empties", () => {
  for (const rate of [150, 400, 600]) {
    for (const goal of [1000, 2000, 3300, 4000, 5000]) {
      const stop = goal / rate;
      const before = reading(transit / 2, stop, rate, goal);
      expect(before.volume).toBe(0);
      expect(before.out).toBe(0);
      const alert = reading(
        stop - warningLead + transit + ramp / 2,
        stop,
        rate,
        goal,
      );
      expect(alert.warning).toBe(true);
      expect(alert.excess).toBe(false);
      const tail = reading(stop + transit, stop, rate, goal);
      expect(tail.volume + tail.held).toBeCloseTo(goal, 5);
      const done = reading(stop + transit + ramp + 0.1, stop, rate, goal);
      expect(done.volume).toBe(goal);
      expect(done.out).toBe(0);
      expect(done.done).toBe(true);
    }
  }
});
test("manual short pours and overflow retain their actual readings", () => {
  expect(reading(2, 0.1, 400, 3300).volume).toBe(40);
  const over = reading(11, 10, 400, 3300);
  expect(over.excess).toBe(true);
  expect(over.volume).toBe(4000);
});
