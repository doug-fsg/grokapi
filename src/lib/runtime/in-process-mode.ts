import type { ConversationRules } from "@/lib/types/manifest";

/** Runtime nesta instância: só relay (Grok externo). In-process xAI desligado. */
export function shouldRunInProcess(
  outboundConfigured: boolean,
  rules: ConversationRules,
  xaiAvailable = false,
): boolean {
  void outboundConfigured;
  void rules;
  void xaiAvailable;
  return false;
}

export function shouldRelayOnly(outboundConfigured: boolean): boolean {
  return outboundConfigured;
}

export function responsesPathReady(
  relayConfigured: boolean,
  relayAuthorized: boolean,
): boolean {
  return relayConfigured && relayAuthorized;
}