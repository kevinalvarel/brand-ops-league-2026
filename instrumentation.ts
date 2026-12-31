export async function register() {
  // Serverless instances do not stay alive for a timer; Vercel calls /api/cron/tick.
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    !process.env.VERCEL &&
    process.env.DATABASE_URL
  ) {
    const { startLocalScheduler } = await import("@/lib/publisher/scheduler");
    startLocalScheduler();
  }
}
