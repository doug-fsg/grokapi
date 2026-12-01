import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { grokbots, grokbotsManifestSnapshots } from "@/lib/db/schema";
import { compileManifest } from "./compile";
import { nowIso } from "@/lib/utils";

export async function publishManifest(grokbotId: string) {
  const db = getDb();
  const manifest = await compileManifest(grokbotId, { includeSecrets: true, publish: true });
  if (!manifest) throw new Error("Configuração incompleta para publicar.");
  const version = manifest.manifest_version;
  const publishedAt = nowIso();
  await db.transaction(async (tx) => {
    const [updated] = await tx.update(grokbots).set({ manifestVersion: version, updatedAt: publishedAt })
      .where(and(eq(grokbots.id, grokbotId), eq(grokbots.manifestVersion, version - 1)))
      .returning({ id: grokbots.id });
    if (!updated) throw new Error("Outra publicação foi concluída. Publique novamente.");
    await tx.insert(grokbotsManifestSnapshots).values({
      id: crypto.randomUUID(), grokbotId, version, etag: manifest.etag,
      compiledJson: JSON.stringify(manifest), publishedAt,
    });
  });
  return manifest;
}

export async function latestSnapshot(grokbotId: string) {
  const db = getDb();
  const [snapshot] = await db
    .select()
    .from(grokbotsManifestSnapshots)
    .where(eq(grokbotsManifestSnapshots.grokbotId, grokbotId))
    .orderBy(desc(grokbotsManifestSnapshots.version)).limit(1);
  return snapshot ?? null;
}
