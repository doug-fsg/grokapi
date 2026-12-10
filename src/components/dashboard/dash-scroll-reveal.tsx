"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

const DashRevealVisibleContext = createContext(false);

export function useDashRevealVisible() {
  return useContext(DashRevealVisibleContext);
}

export function DashReveal({
  children,
  className,
  delay = 0,
  style,
}: {
  children: ReactNode;
  className?: string;
  /** Atraso após entrar na viewport (ms), para efeito em cascata */
  delay?: number;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setVisible(true);
      return;
    }

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <DashRevealVisibleContext.Provider value={visible}>
      <div
        ref={ref}
        className={cn("dash-reveal", visible && "is-visible", className)}
        style={{ ...style, transitionDelay: `${delay}ms` }}
      >
        {children}
      </div>
    </DashRevealVisibleContext.Provider>
  );
}