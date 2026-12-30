"use client";

import { cn } from "@paramlab/ui";
import { useReducedMotion, useSpring } from "motion/react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";

const numberFormatter = new Intl.NumberFormat("ru-RU");

/**
 * Счетчик цены с пружинной интерполяцией (stiffness: 300, damping: 26).
 * Обязателен `tabular-nums`, чтобы цифры не вызывали Layout Shift.
 */
export function SpringNumber({
  value,
  suffix = "",
  prefix = "",
  className,
}: {
  value: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const spring = useSpring(value, {
    stiffness: 300,
    damping: 26,
    mass: 0.8,
  });
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(value);
      spring.jump(value);
      return;
    }
    spring.set(value);
  }, [value, spring, prefersReducedMotion]);

  useEffect(() => {
    const unsubscribe = spring.on("change", (latest) => {
      setDisplayValue(Math.round(latest));
    });
    return unsubscribe;
  }, [spring]);

  return (
    <span className={cn("font-mono tabular-nums", className)}>
      {prefix}
      {numberFormatter.format(displayValue)}
      {suffix}
    </span>
  );
}

export function LayerReveal({
  children,
  delay = 0,
  className,
  as: Component = "div",
  onPointerEnter,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "li";
  onPointerEnter?: React.PointerEventHandler<HTMLElement>;
}) {
  return (
    <Component
      className={cn(
        "motion-safe:supports-[animation-timeline:view()]:layer-reveal",
        className,
      )}
      onPointerEnter={onPointerEnter}
      style={
        {
          "--layer-reveal-start": `${Math.round(delay * 100)}%`,
        } as CSSProperties
      }
    >
      {children}
    </Component>
  );
}
