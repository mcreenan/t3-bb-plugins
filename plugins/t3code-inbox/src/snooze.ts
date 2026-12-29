// Snoozed threads, as in T3 Code and sawyer-plugins' t3sidebar. A snooze hides a thread until its wake
// time. A new question, approval or failure wakes it early; finishing a run or working does not. A woken
// thread shows "Woke" on its card until the user opens it or dismisses it, which deletes the snooze.
import { z } from "zod";

export const snoozeSchema = z.object({
  /** Wake time (epoch ms). Absolute, so a snooze means the same on every device. */
  until: z.number().int().positive(),
  /** When the snooze was set: only attention after it wakes the thread early. */
  at: z.number().int().positive(),
});
export type Snooze = z.infer<typeof snoozeSchema>;
export const snoozesSchema = z.record(z.string(), snoozeSchema);
export type Snoozes = z.infer<typeof snoozesSchema>;

export function parseSnoozes(stored: unknown): Snoozes {
  const parsed = snoozesSchema.safeParse(stored);
  return parsed.success ? parsed.data : {};
}

export type SnoozeState = "snoozed" | "woke" | null;

export function snoozeState(
  snooze: Snooze | undefined,
  thread: { raisedHand: boolean; latestAttentionAt: number },
  now: number,
): SnoozeState {
  if (snooze === undefined) return null;
  if (snooze.until <= now) return "woke";
  // Snoozing a thread that already asks something means "ask me later": only a newer request wakes it.
  if (thread.raisedHand && thread.latestAttentionAt > snooze.at) return "woke";
  return "snoozed";
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Time until the wake: "5m", "2h", "3d". Minutes round up, so a hidden thread never reads "0m". */
export function snoozeWakeLabel(until: number, now: number): string {
  const remaining = until - now;
  if (remaining <= 0) return "now";
  if (remaining < HOUR_MS) return `${Math.max(1, Math.ceil(remaining / MINUTE_MS))}m`;
  if (remaining < DAY_MS) return `${Math.ceil(remaining / HOUR_MS)}h`;
  return `${Math.ceil(remaining / DAY_MS)}d`;
}

export interface SnoozePreset {
  label: string;
  until: number;
}

// Calendar days, not 24 h steps: a daylight-saving day is 23 or 25 hours long.
function atHour(base: Date, hour: number, addDays = 0): number {
  const next = new Date(base);
  next.setDate(next.getDate() + addDays);
  next.setHours(hour, 0, 0, 0);
  return next.getTime();
}

/** In 1 hour, This evening (while it is more than an hour away), Tomorrow 9:00, Next week (Monday 9:00). */
export function snoozePresets(now: Date): SnoozePreset[] {
  const presets: SnoozePreset[] = [{ label: "In 1 hour", until: now.getTime() + HOUR_MS }];
  const evening = atHour(now, 18);
  if (evening - now.getTime() > HOUR_MS) presets.push({ label: "This evening", until: evening });
  presets.push({ label: "Tomorrow", until: atHour(now, 9, 1) });
  presets.push({ label: "Next week", until: atHour(now, 9, (1 - now.getDay() + 7) % 7 || 7) });
  return presets;
}
