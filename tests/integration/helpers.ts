import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const SECRET = "super-secret-jwt-key-with-at-least-32-chars";
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(claims: object) {
  const h = b64({ alg: "HS256", typ: "JWT" }), p = b64({ ...claims, exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
}
const mk = (claims: object) => { const t = jwt(claims); return createClient("http://localhost:3201", t, { global: { headers: { Authorization: `Bearer ${t}` } }, auth: { persistSession: false } }); };
export const ownerDb = () => mk({ role: "authenticated", email: "dono@exemplo.com", user_metadata: { email_verified: true } });
export const intruderDb = () => mk({ role: "authenticated", email: "intruso@gmail.com", user_metadata: { email_verified: true } });
export const anonDb = () => mk({ role: "anon" });
