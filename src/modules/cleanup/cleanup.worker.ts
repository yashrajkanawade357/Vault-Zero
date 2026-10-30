import type { CleanupService, CleanupStats } from "./cleanup.service";

const errorType = (error: unknown): string => error instanceof Error ? error.name : "UnknownError";

export class CleanupWorker {
  private timer: ReturnType<typeof setInterval> | undefined;
  private currentRun: Promise<void> | undefined;
  private stopping = false;

  constructor(private readonly service: CleanupService, private readonly intervalMs: number) {}

  start(): void {
    if (this.timer) return;
    this.stopping = false;
    console.info("Cleanup worker started", { intervalMs: this.intervalMs });
    void this.runCycle();
    this.timer = setInterval(() => { void this.runCycle(); }, this.intervalMs);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    if (this.currentRun) await this.currentRun;
    console.info("Cleanup worker stopped");
  }

  private async runCycle(): Promise<void> {
    if (this.stopping || this.currentRun) return;
    this.currentRun = this.executeCycle();
    try {
      await this.currentRun;
    } finally {
      this.currentRun = undefined;
    }
  }

  private async executeCycle(): Promise<void> {
    console.info("Cleanup cycle started");
    try {
      const stats: CleanupStats = await this.service.runOnce();
      console.info("Cleanup cycle completed", stats);
    } catch (error: unknown) {
      console.error("Cleanup cycle failed", { errorType: errorType(error) });
    }
  }
}
