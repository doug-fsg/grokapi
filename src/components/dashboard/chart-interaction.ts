import { useCallback, useState } from "react";

export type ChartSeriesId = string;

export function useChartFocus<TKey extends string>(defaultSeries: ChartSeriesId[] = []) {
  const [selectedKey, setSelectedKey] = useState<TKey | null>(null);
  const [hoverKey, setHoverKey] = useState<TKey | null>(null);
  const [activeSeries, setActiveSeries] = useState<Set<ChartSeriesId>>(
    () => new Set(defaultSeries),
  );

  const toggleSeries = useCallback((id: ChartSeriesId) => {
    setActiveSeries((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size === 1) return prev;
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const seriesOpacity = useCallback(
    (id: ChartSeriesId) => (activeSeries.has(id) ? 1 : 0.22),
    [activeSeries],
  );

  return {
    selectedKey,
    setSelectedKey,
    hoverKey,
    setHoverKey,
    activeSeries,
    toggleSeries,
    seriesOpacity,
    focusKey: hoverKey ?? selectedKey,
  };
}