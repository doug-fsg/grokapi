import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "gb-press inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border-0 text-sm font-medium outline-none disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:enabled:brightness-110",
        secondary:
          "border border-border bg-[rgb(var(--solid-1))] text-foreground hover:enabled:bg-[rgb(var(--slate-3))]",
        outline:
          "border border-[rgb(var(--border-strong))] bg-transparent text-[rgb(var(--blue-11))] hover:enabled:bg-[rgb(var(--blue-3)/0.35)]",
        ghost: "text-[rgb(var(--blue-11))] hover:enabled:bg-[rgb(var(--slate-3)/0.6)]",
        danger: "bg-[var(--grokbott-danger)] text-white hover:enabled:brightness-110",
        success: "bg-[var(--grokbott-success)] text-white hover:enabled:brightness-110",
      },
      size: {
        default: "h-10 px-4",
        sm: "h-9 px-3 text-xs",
        lg: "h-11 px-6",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";
