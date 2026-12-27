import { useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type Props = { value: number; format?: (value: number) => string; className?: string };

const whole = (value: number) => Math.round(value).toLocaleString("en-IN");

export function Counter({ value, format = whole, className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  const target = useMotionValue(0);
  const spring = useSpring(target, { damping: 60, stiffness: 180 });
  const seen = useInView(ref, { once: true });

  useEffect(() => {
    if (seen) target.set(value);
  }, [seen, value, target]);

  useMotionValueEvent(spring, "change", (latest) => {
    if (ref.current && !still) ref.current.textContent = format(latest);
  });

  return (
    <span className={cn("tabular-nums", className)}>
      <span aria-hidden="true" ref={ref}>
        {format(still ? value : 0)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
