import { loadEnvFile } from "../src/lib/load-env";
import { ensureOperatorsFromEnv } from "../src/lib/bootstrap";

async function main() {
  loadEnvFile();
  if (process.env.NODE_ENV === "production") {
    const hasSuper =
      process.env.SUPER_ADMIN_EMAIL?.trim() && process.env.SUPER_ADMIN_PASSWORD;
    const hasAdmin = process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD;
    if (!hasSuper && !hasAdmin) {
      throw new Error(
        "Defina SUPER_ADMIN_EMAIL/PASSWORD e/ou ADMIN_EMAIL/PASSWORD no seed de produção.",
      );
    }
    const pw = process.env.SUPER_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD ?? "";
    if (pw.length < 12 || pw === "admin1234") {
      throw new Error("Senha de operador em produção deve ter 12+ caracteres e não ser o default.");
    }
  }
  await ensureOperatorsFromEnv();
  console.log("seed ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});