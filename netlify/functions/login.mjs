import { json, makeToken, passwordOk, ready } from "../lib/auth.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Not allowed" }, 405);
  if (!ready())
    return json({ error: "The password isn't set up yet. Add EDIT_PASSWORD in Netlify (at least 10 characters), then deploy again." }, 503);
  const body = await req.json().catch(() => ({}));
  if (!passwordOk(body.password ?? "")) return json({ error: "That password isn't right. Please try again." }, 401);
  return json({ token: makeToken() });
};

// At most 8 tries a minute from one place, so nobody can guess the password by trying many.
export const config = {
  path: "/api/login",
  rateLimit: { windowLimit: 8, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
