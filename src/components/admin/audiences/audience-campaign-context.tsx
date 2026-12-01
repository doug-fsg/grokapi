"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  assertRecoveryFilters,
  defaultRecoveryFilters,
  type RecoveryFilters,
} from "@/lib/recovery/filters";

type Inbox = { id: number; name: string | null };

export type CampaignView = {
  id: string;
  name?: string;
  status: string;
  scan_status: string | null;
  scan_error: string | null;
  merge_policy: string;
  relay_mode?: "exclusive" | "hybrid";
  stats: { total: number };
  preview: { members?: PreviewMember[] } | null;
};

export type PreviewMember = {
  conversation_id: string;
  contact_name: string;
  conv_status: string;
  loss_summary?: string;
  approach_hint?: string;
  conversation_url?: string;
};

type AudienceCampaignContextValue = {
  grokbotId: string;
  campaignId: string;
  botName: string;
  inboxes: Inbox[];
  accountLabels: string[];
  kanbanStages: string[];
  campaign: CampaignView | null;
  filters: RecoveryFilters;
  setFilters: (f: RecoveryFilters) => void;
  crmOn: boolean;
  setCrmOn: (v: boolean) => void;
  effectiveFilters: RecoveryFilters;
  audienceName: string;
  setAudienceName: (n: string) => void;
  relayMode: "exclusive" | "hybrid";
  setRelayMode: (m: "exclusive" | "hybrid") => void;
  mergePolicy: "merge" | "replace";
  setMergePolicy: (p: "merge" | "replace") => void;
  working: string | null;
  error: string;
  msg: string;
  filterErr: string | null;
  members: PreviewMember[];
  active: boolean;
  listReady: boolean;
  scanning: boolean;
  activeAudienceCount: number;
  reload: () => Promise<void>;
  post: (action: string, extra?: Record<string, unknown>) => Promise<boolean>;
};

const AudienceCampaignContext = createContext<AudienceCampaignContextValue | null>(null);

export function useAudienceCampaign() {
  const ctx = useContext(AudienceCampaignContext);
  if (!ctx) throw new Error("useAudienceCampaign fora do provider");
  return ctx;
}

export function AudienceCampaignProvider({
  grokbotId,
  campaignId,
  children,
}: {
  grokbotId: string;
  campaignId: string;
  children: ReactNode;
}) {
  const [botName, setBotName] = useState("");
  const [filters, setFilters] = useState<RecoveryFilters>(defaultRecoveryFilters());
  const [crmOn, setCrmOn] = useState(false);
  const [inboxes, setInboxes] = useState<Inbox[]>([]);
  const [accountLabels, setAccountLabels] = useState<string[]>([]);
  const [kanbanStages, setKanbanStages] = useState<string[]>([]);
  const [activeAudienceCount, setActiveAudienceCount] = useState(0);
  const [campaign, setCampaign] = useState<CampaignView | null>(null);
  const [audienceName, setAudienceName] = useState("Público");
  const [relayMode, setRelayMode] = useState<"exclusive" | "hybrid">("exclusive");
  const [mergePolicy, setMergePolicy] = useState<"merge" | "replace">("merge");
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const effectiveFilters = useMemo((): RecoveryFilters => {
    if (!crmOn) return { ...filters, loseLabels: [], loseStages: [] };
    return filters;
  }, [filters, crmOn]);

  const load = useCallback(async () => {
    const q = `?campaignId=${encodeURIComponent(campaignId)}`;
    const r = await fetch(`/api/admin/grokbots/${grokbotId}/recovery-campaign${q}`);
    const j = await r.json();
    if (!r.ok) {
      setError(j.error ?? "Falha ao carregar");
      return;
    }
    const f = j.filters ?? defaultRecoveryFilters();
    setBotName(String(j.bot_name ?? ""));
    setInboxes(j.inboxes ?? []);
    setAccountLabels(j.labels ?? []);
    setKanbanStages(j.kanban_stages ?? []);
    setFilters(f);
    setCrmOn((f.loseLabels?.length ?? 0) > 0 || (f.loseStages?.length ?? 0) > 0);
    setActiveAudienceCount(((j.active_audience_ids as string[]) ?? []).length);
    setCampaign(j.campaign);
    setAudienceName(j.campaign?.name ?? "Público");
    setRelayMode(j.campaign?.relay_mode === "hybrid" ? "hybrid" : "exclusive");
    setMergePolicy(j.campaign?.merge_policy === "replace" ? "replace" : "merge");
    setError("");
  }, [grokbotId, campaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  const scanning =
    campaign?.scan_status === "pending" || campaign?.scan_status === "running";

  useEffect(() => {
    if (!scanning) return;
    const t = setInterval(() => void load(), 2000);
    return () => clearInterval(t);
  }, [scanning, load]);

  async function post(action: string, extra?: Record<string, unknown>): Promise<boolean> {
    setWorking(action);
    setMsg("");
    setError("");
    try {
      const r = await fetch(`/api/admin/grokbots/${grokbotId}/recovery-campaign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          filters: effectiveFilters,
          mergePolicy:
            extra?.mergePolicy === "merge" || extra?.mergePolicy === "replace"
              ? extra.mergePolicy
              : mergePolicy,
          name: audienceName,
          relay_mode: relayMode,
          campaignId,
          ...extra,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Falha");
      const messages: Record<string, string> = {
        scan: "Buscando contatos… a página atualiza sozinha.",
        refresh: "Atualizando a lista com os filtros atuais.",
        save: j.synced
          ? "Salvo e enviado ao Grok."
          : "Salvo.",
        activate: "Público ligado. A lista foi enviada ao Grok.",
        pause: "Público pausado.",
      };
      setMsg(messages[action] ?? "Ok.");
      await load();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha");
      return false;
    } finally {
      setWorking(null);
    }
  }

  const filterErr = assertRecoveryFilters(effectiveFilters);
  const members = campaign?.preview?.members ?? [];
  const active = campaign?.status === "active";
  const listReady = (campaign?.stats?.total ?? 0) > 0;

  const value: AudienceCampaignContextValue = {
    grokbotId,
    campaignId,
    botName,
    inboxes,
    accountLabels,
    kanbanStages,
    campaign,
    filters,
    setFilters,
    crmOn,
    setCrmOn,
    effectiveFilters,
    audienceName,
    setAudienceName,
    relayMode,
    setRelayMode,
    mergePolicy,
    setMergePolicy,
    working,
    error,
    msg,
    filterErr,
    members,
    active,
    listReady,
    scanning,
    activeAudienceCount,
    reload: load,
    post,
  };

  return (
    <AudienceCampaignContext.Provider value={value}>{children}</AudienceCampaignContext.Provider>
  );
}