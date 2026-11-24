import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  /** @deprecated ignorado — marcas grandes não usam glow */
  glow?: boolean;
  title?: string;
};

/**
 * Mark ManyTalks Bot — mascote (chat bubble + robô).
 * `<img>` estático evita bloqueio do middleware / otimizador do next/image.
 */
export function OrbitLogo({ className = "h-8 w-8", title }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- logo local em /public
    <img
      src="/brand/logo.png?v=2"
      alt={title ?? ""}
      width={128}
      height={128}
      className={cn("block shrink-0 object-contain object-center", className)}
      aria-hidden={title ? undefined : true}
      decoding="async"
    />
  );
}
