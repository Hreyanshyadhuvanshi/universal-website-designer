/**
 * Old requests are deleted when the owner asked for it (KEEP_REQUESTS_MONTHS in the server's settings;
 * 0, the default, keeps everything). Only requests that are over are deleted, measured from their last
 * change, so a request that is still open is never lost. Orders, bookings and invoices are not touched.
 */
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";

const DAY = 86_400_000;
const EVERY = 6 * 3_600_000;
let lastRun = 0;

export const keepMonths = (app: AppContext) => envNumber(app.config, "KEEP_REQUESTS_MONTHS", 0, 120);

/** Delete what is old enough; returns how many requests were deleted. `force` skips the wait between runs. */
export async function clearOldRequests(app: AppContext, force = false): Promise<number> {
  const months = keepMonths(app);
  const now = app.now();
  if (!months || (!force && now - lastRun < EVERY)) return 0;
  lastRun = now;
  let deleted = 0;
  for (const module of app.modules) {
    if (!module.requests?.done.length) continue;
    const { table, done } = module.requests;
    // The table and the statuses are fixed in the module's code, never from a visitor.
    const result = await app.db.run(`DELETE FROM ${table} WHERE updated_at < ? AND status IN (${done.map(() => "?").join(", ")})`, now - months * 30 * DAY, ...done);
    deleted += result.changes;
  }
  if (deleted) await audit(app.db, null, "retention.deleted", `${deleted} finished requests older than ${months} months`, now);
  return deleted;
}
