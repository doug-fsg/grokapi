"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[rgb(var(--background-color))] p-6">
      <form
        className="w-full max-w-[400px] space-y-5 rounded-xl border border-[rgb(var(--border-weak))] bg-[rgb(var(--card-color))] p-8 shadow-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          let res: Response;
          try {
            res = await fetch("/api/auth/login", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email: email.trim(), password }),
            });
          } catch {
            setError("Não foi possível contactar o servidor. Confira se o pnpm dev está rodando.");
            return;
          }
          const j = await res.json().catch(() => ({}));
          if (!res.ok) {
            setError(typeof j.error === "string" ? j.error : "Falha no login.");
            return;
          }
          router.push("/");
        }}
      >
        <div className="flex flex-col items-center gap-1">
          <BrandMark size="lg" className="flex-col items-center text-center" />
          <p className="text-center text-sm text-[rgb(var(--slate-11))]">
            Faça login no ManyTalks Bot
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Endereço de email</Label>
          <Input
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            required
            autoComplete="email"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Senha</Label>
          <Input
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            required
            autoComplete="current-password"
          />
        </div>
        {error ? <p className="text-sm text-[rgb(var(--ruby-11))]">{error}</p> : null}
        <Button className="w-full" type="submit">
          Entrar
        </Button>
      </form>
    </div>
  );
}