import { BrandMark } from "@/components/brand/brand-mark";
import { cn } from "@/lib/utils";

/** @deprecated Preferir `BrandMark`. Mantido para telas que ainda importam este path. */
export function ChatwootLogo({
  className,
  showWordmark = true,
  size = "md",
}: {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <BrandMark
      className={cn(className)}
      size={size}
      markOnly={!showWordmark}
    />
  );
}
