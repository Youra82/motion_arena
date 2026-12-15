import { useEffect, useRef, useState } from "react";

const reduceMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Weich nachgeführter Zahlenwert für Drehregler: folgt dem Ziel Bild für Bild (exponentiell gedämpft), statt zu
 * springen. `rate` = Anteil des Restwegs je Bild (0–1); bei „Bewegung reduzieren“ sofort.
 */
export function useEased(target: number, rate = 0.25): number {
  const [shown, setShown] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (reduceMotion() || typeof requestAnimationFrame !== "function") {
      cur.current = target;
      setShown(target);
      return;
    }
    let raf = 0;
    const step = () => {
      const d = target - cur.current;
      if (Math.abs(d) < 0.15) {
        cur.current = target;
        setShown(target);
        return;
      }
      cur.current += d * rate;
      setShown(cur.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, rate]);
  return shown;
}
