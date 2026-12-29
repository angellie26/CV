// The password lives only in Netlify's settings (EDIT_PASSWORD), never in these files.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";

const HOURS = 12;
const secret = () => process.env.EDIT_PASSWORD || "";
export const ready = () => secret().length >= 10;
const hash = (s) => createHash("sha256").update(s).digest();
const sign = (s) => createHmac("sha256", "cv-site:" + secret()).update(s).digest("hex");

export const passwordOk = (given) => ready() && timingSafeEqual(hash(String(given)), hash(secret()));

export function makeToken() {
  const until = String(Date.now() + HOURS * 3600e3);
  return until + "." + sign(until);
}

export function tokenOk(req) {
  const [until, sig] = (req.headers.get("authorization") || "").replace("Bearer ", "").split(".");
  if (!ready() || !sig || !(Number(until) > Date.now())) return false;
  return timingSafeEqual(hash(sig), hash(sign(until)));
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
