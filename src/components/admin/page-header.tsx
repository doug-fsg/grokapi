import { ChatwootPageTitle } from "@/components/chatwoot/page-title";

export function PageHeader({
  title,
  lede,
  action,
}: {
  title: string;
  lede?: string;
  action?: React.ReactNode;
}) {
  return <ChatwootPageTitle title={title} description={lede} action={action} />;
}