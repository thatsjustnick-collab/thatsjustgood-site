// Runs daily: reminds organization contacts on day 3 and day 7, then marks unanswered
// requests "self-reported" after 14 days so they still count in the volunteer's own totals.
// Also sends the day 3 and day 10 follow-ups to people who asked about bringing their group or company.
import { runHubReminders, HUB_URL } from "../lib/hub.mjs";
import { runLeadFollowups } from "../lib/sales.mjs";
import { isConfigured } from "../lib/store.mjs";

export default async () => {
  if (!isConfigured()) return new Response("Hub not connected yet", { status: 200 });
  const result = { ...(await runHubReminders()), ...(await runLeadFollowups(new Date(), HUB_URL())) };
  console.log("hub reminders", result);
  return new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } });
};

export const config = { schedule: "0 15 * * *" };
