export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { loadEnvFile } = await import("@/lib/load-env");
  loadEnvFile();
  const { assertRuntimeEnv } = await import("@/lib/env");
  assertRuntimeEnv();
}
