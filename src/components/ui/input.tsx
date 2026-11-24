import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-10 w-full rounded-lg border border-input bg-[rgb(var(--surface-2))] px-3 text-sm shadow-sm",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
