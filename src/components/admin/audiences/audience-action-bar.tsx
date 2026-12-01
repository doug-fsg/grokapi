"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";

type AudienceActionBarContextValue = {
  footer: ReactNode;
  setFooter: (node: ReactNode) => void;
  clearFooter: () => void;
};

const AudienceActionBarContext = createContext<AudienceActionBarContextValue | null>(null);

export function AudienceActionBarProvider({ children }: { children: ReactNode }) {
  const [footer, setFooterState] = useState<ReactNode>(null);

  const setFooter = useCallback((node: ReactNode) => {
    setFooterState(node);
  }, []);

  const clearFooter = useCallback(() => {
    setFooterState(null);
  }, []);

  return (
    <AudienceActionBarContext.Provider value={{ footer, setFooter, clearFooter }}>
      {children}
    </AudienceActionBarContext.Provider>
  );
}

export function AudienceActionBarDock() {
  const ctx = useContext(AudienceActionBarContext);
  if (!ctx?.footer) return null;
  return (
    <div
      aria-label="Ações"
      className="sticky bottom-0 z-20 shrink-0 border-t border-border bg-[var(--grokbott-surface-1)] px-4 py-4 shadow-[0_-8px_24px_rgba(0,0,0,0.06)] md:px-8"
    >
      <div className="flex flex-wrap items-center justify-end gap-3">{ctx.footer}</div>
    </div>
  );
}

export function useAudiencePageActions(node: ReactNode, deps: unknown[]) {
  const ctx = useContext(AudienceActionBarContext);
  if (!ctx) throw new Error("useAudiencePageActions fora do AudienceActionBarProvider");

  useEffect(() => {
    ctx.setFooter(node);
    return () => ctx.clearFooter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}