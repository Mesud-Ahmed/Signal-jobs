/**
 * One-time backfill script: Grants a 7-day free trial starting immediately
 * to all existing users who do not yet have trialEndsAt or subscriptionEndsAt set.
 *
 * Usage: npx tsx scripts/backfill-trials.ts
 */

import { db } from "../src/lib/db";
import { subscriptionService } from "../src/services/subscription/subscriptionService";

async function main() {
  console.log("Checking for users without an initial free trial...");
  const count = await subscriptionService.backfillMissingTrials();
  console.log(`Done! Granted 7-day free trial to ${count} existing user(s).`);
}

main()
  .catch((err) => {
    console.error("Backfill failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
