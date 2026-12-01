import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const options = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, options);
const encoder = new TextEncoder();
const key = crypto.subtle.importKey("raw", encoder.encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
const hour = 3600_000;

async function derive(purpose: "code" | "credential", email: string, serial: string) {
  const mac = await crypto.subtle.sign("HMAC", await key, encoder.encode(JSON.stringify(["employee-reset-v1", purpose, email, serial])));
  return Array.from(new Uint8Array(mac), byte => byte.toString(16).padStart(2, "0")).join("");
}

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, data: object) => Response.json(data, { status, headers });
const fail = (status: number, code: string) => reply(status, { error: { code } });

async function eligibleProfile(id: string) {
  const { data, error } = await admin.from("profiles").select("company_id, employees!profiles_employee_id_fkey!inner(status)")
    .eq("id", id).eq("role", "employee").eq("is_active", true)
    .neq("employees.status", "Đã nghỉ việc").maybeSingle();
  if (error) throw error;
  return data;
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return fail(405, "INVALID_REQUEST");
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail(400, "INVALID_REQUEST");
  try {
    if (body.action === "issue") {
      const jwt = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      if (!jwt) return fail(401, "UNAUTHENTICATED");
      const { data: { user: caller }, error } = await admin.auth.getUser(jwt);
      if (error || !caller) return fail(401, "UNAUTHENTICATED");
      const { data: actor } = await admin.from("profiles").select("company_id")
        .eq("id", caller.id).eq("role", "admin").eq("is_active", true).maybeSingle();
      if (!actor?.company_id) return fail(403, "FORBIDDEN");
      if (typeof body.profileId !== "string" || body.profileId === caller.id) return fail(400, "INVALID_REQUEST");
      const target = await eligibleProfile(body.profileId);
      if (!target || actor.company_id !== target.company_id) return fail(403, "FORBIDDEN");
      const { data: { user } } = await admin.auth.admin.getUserById(body.profileId);
      const email = user?.email?.toLowerCase();
      if (!email) return fail(409, "CONFLICT");
      const serial = Date.now().toString(36) + "." + crypto.randomUUID().replaceAll("-", "");
      const code = serial + "." + (await derive("code", email, serial)).slice(0, 32);
      // The handed-out code cannot open an Auth session directly.
      const password = "Aa1!" + await derive("credential", email, serial);
      const { error: auditError } = await admin.from("audit_logs").insert({
        company_id: actor.company_id, actor_profile_id: caller.id, action: "UPDATE",
        entity_type: "profile", entity_id: body.profileId, details: { operation: "employee_password_reset_requested" },
      });
      if (auditError) return fail(500, "INTERNAL_ERROR");
      const { error: resetError } = await admin.auth.admin.updateUserById(body.profileId, { password });
      if (resetError) return fail(409, "RESET_FAILED");
      return reply(200, { code, email });
    }

    if (body.action !== "redeem" || typeof body.email !== "string" || typeof body.code !== "string" ||
      typeof body.password !== "string" || body.password.length < 8 || encoder.encode(body.password).length > 72 ||
      body.password === body.code) return fail(400, "INVALID_REQUEST");
    const email = body.email.trim().toLowerCase();
    const parts = /^([0-9a-z]{8,10})\.([0-9a-f]{32})\.([0-9a-f]{32})$/.exec(body.code);
    if (!parts) return fail(400, "RESET_CODE_INVALID");
    const age = Date.now() - parseInt(parts[1], 36);
    const serial = parts[1] + "." + parts[2];
    if (age < 0 || age >= hour || parts[3] !== (await derive("code", email, serial)).slice(0, 32))
      return fail(400, "RESET_CODE_INVALID");
    const temporary = "Aa1!" + await derive("credential", email, serial);
    const client = createClient(url, anonKey, options);
    const { data, error } = await client.auth.signInWithPassword({ email, password: temporary });
    if (error || !data.user) return fail(400, "RESET_CODE_INVALID");
    try {
      if (!(await eligibleProfile(data.user.id))) return fail(403, "FORBIDDEN");
      const { error: changeError } = await client.auth.updateUser({ password: body.password, current_password: temporary });
      if (changeError) return fail(400, "RESET_PASSWORD_REJECTED");
      return reply(200, { changed: true });
    } finally {
      await client.auth.signOut({ scope: "local" });
    }
  } catch {
    return fail(500, "INTERNAL_ERROR");
  }
});
