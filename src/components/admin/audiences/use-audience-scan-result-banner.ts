"use client";

import { useCallback, useEffect, useRef, useState } from "react";

function dismissKey(campaignId: string) {
  return `audience-scan-dismiss:${campaignId}`;
}

export function useAudienceScanResultBanner(opts: {
  campaignId: string;
  scanning: boolean;
  scanStatus: string | null | undefined;
  lastScanAt: string | null | undefined;
  totalContacts: number;
}) {
  const [visibleScanAt, setVisibleScanAt] = useState<string | null>(null);
  const wasScanning = useRef(false);

  const tryShow = useCallback(
    (scanAt: string) => {
      if (typeof window === "undefined") return;
      const dismissed = sessionStorage.getItem(dismissKey(opts.campaignId));
      if (dismissed === scanAt) return;
      setVisibleScanAt(scanAt);
    },
    [opts.campaignId],
  );

  useEffect(() => {
    if (
      wasScanning.current &&
      !opts.scanning &&
      opts.scanStatus === "done" &&
      opts.lastScanAt &&
      opts.totalContacts > 0
    ) {
      tryShow(opts.lastScanAt);
    }
    wasScanning.current = opts.scanning;
  }, [
    opts.scanning,
    opts.scanStatus,
    opts.lastScanAt,
    opts.totalContacts,
    tryShow,
  ]);

  useEffect(() => {
    if (opts.scanning || opts.scanStatus !== "done" || !opts.lastScanAt) return;
    if (opts.totalContacts < 1) return;
    tryShow(opts.lastScanAt);
  }, [opts.scanning, opts.scanStatus, opts.lastScanAt, opts.totalContacts, tryShow]);

  const dismiss = useCallback(() => {
    if (!visibleScanAt) return;
    sessionStorage.setItem(dismissKey(opts.campaignId), visibleScanAt);
    setVisibleScanAt(null);
  }, [opts.campaignId, visibleScanAt]);

  return { showBanner: Boolean(visibleScanAt), dismiss };
}