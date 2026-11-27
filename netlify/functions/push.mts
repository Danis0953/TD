import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import webpush from "web-push";
import { runPush } from "../lib/push-core.mjs";

// Läuft jede Minute (Cron in UTC, minutengenau – unabhängig von Zeitzone/Sommerzeit).
export default async () => {
  const pub = Netlify.env.get("VAPID_PUBLIC_KEY");
  const priv = Netlify.env.get("VAPID_PRIVATE_KEY");
  const subject = Netlify.env.get("VAPID_SUBJECT") || "mailto:noreply@example.com";
  if (!pub || !priv) { console.log("VAPID-Schlüssel fehlen"); return; }
  webpush.setVapidDetails(subject, pub, priv);
  const res = await runPush({
    token: Netlify.env.get("GIST_TOKEN") || "",
    store: getStore("td-push"),
    webpush,
  });
  if (res.sent) console.log("Push gesendet:", res);
};

export const config: Config = { schedule: "* * * * *" };
