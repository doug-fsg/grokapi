import { ensureDbPragmas } from "../src/lib/db";
import { drainJobs } from "../src/lib/jobs/process";
import { enqueueJob } from "../src/lib/jobs/queue";
import { loadEnvFile } from "../src/lib/load-env";

async function loop() {
  loadEnvFile();
  await ensureDbPragmas();
  console.log("GrokBot worker iniciado");
  const enqueueOverdueScan = () => {
    const minute = new Date().toISOString().slice(0, 16);
    void enqueueJob("scan_reply_overdue", {}, undefined, `scan_reply_overdue:${minute}`).catch(
      (err) => console.error("[worker] scan_reply_overdue:", err),
    );
  };
  enqueueOverdueScan();
  setInterval(enqueueOverdueScan, 60 * 1000);
  setInterval(() => {
    void enqueueJob("aggregate_dashboard_daily", { grokbotId: "*" }).catch((err) =>
      console.error("[worker] aggregate_dashboard_daily:", err),
    );
  }, 15 * 60 * 1000);
  for (;;) {
    try {
      const n = await drainJobs(8);
      if (!n) await new Promise((r) => setTimeout(r, 2000));
    } catch (err) {
      console.error(err);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

void loop();
