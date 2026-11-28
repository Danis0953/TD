import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { handleApi } from "../lib/api-core.mjs";

// Konten-API. CORS ist hier bewusst offen (Token im Header, keine Cookies), weil die App
// auch von GitHub Pages aus (andere Domain) auf diese API zugreift.
export default async (req: Request) =>
  handleApi(req, {
    store: getStore({ name: "td-accounts", consistency: "strong" }),
    env: { REGISTER_CODE: Netlify.env.get("REGISTER_CODE") || "" },
  });

export const config: Config = { path: "/api/*" };
