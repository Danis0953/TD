import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import webpush from "web-push";
import { runPush } from "../lib/push-core.mjs";
import { runAccountsPush } from "../lib/push-accounts.mjs";

// Läuft jede Minute (Cron in UTC, minutengenau – unabhängig von Zeitzone/Sommerzeit).
export default async () => {
  const pub = Netlify.env.get("VAPID_PUBLIC_KEY");
  const priv = Netlify.env.get("VAPID_PRIVATE_KEY");
  const subject = Netlify.env.get("VAPID_SUBJECT") || "mailto:noreply@example.com";
  if (!pub || !priv) { console.log("VAPID-Schlüssel fehlen"); return; }
  webpush.setVapidDetails(subject, pub, priv);

  // 1) Konten (Server-Sync)
  const a = await runAccountsPush({ store: getStore({ name: "td-accounts", consistency: "strong" }), webpush });
  // 2) Ohne Konto (GitHub-Gist-Sync), nur wenn GIST_TOKEN gesetzt ist
  const token = Netlify.env.get("GIST_TOKEN") || "";
  const g = token ? await runPush({ token, store: getStore("td-push"), webpush }) : { sent: 0 };
  if (a.sent || g.sent) console.log("Push gesendet:", { konten: a.sent, gist: g.sent });
};

export const config: Config = { schedule: "* * * * *" };
