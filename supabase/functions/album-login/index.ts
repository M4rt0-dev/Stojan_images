// Solo el servidor puede consultar la cuenta asociada al editor.
// El navegador recibe una sesión de Supabase Auth con los permisos habituales del usuario.
const origin = "https://m4rt0-dev.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Max-Age": "600",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
  "Vary": "Origin",
};

function fail(status: number) {
  return Response.json({ error: status === 401 ? "invalid_credentials" : "unavailable" }, { status, headers });
}

function key(name: string, legacy: string) {
  const keys = JSON.parse(Deno.env.get(name) || "{}");
  return keys.default || Deno.env.get(legacy);
}

Deno.serve(async (req: Request) => {
  if (req.headers.has("origin") && req.headers.get("origin") !== origin) return fail(403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return fail(405);
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return fail(415);
  if (Number(req.headers.get("content-length")) > 2048) return fail(413);
  try {
    const base = Deno.env.get("SUPABASE_URL");
    const api = key("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const internal = key("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    if (!base || !api || !internal) return fail(503);
    if (req.headers.get("apikey") !== api) return fail(403);
    const input = await req.json().catch(() => null);
    if (typeof input?.username !== "string" || typeof input.password !== "string" ||
        !/^[a-zA-Z0-9_]{3,32}$/.test(input.username.trim()) ||
        !input.password || new TextEncoder().encode(input.password).length > 72) return fail(401);

    const upstream = { redirect: "error" as const, signal: AbortSignal.timeout(15000) };
    const admin: Record<string, string> = { apikey: internal };
    if (internal.startsWith("eyJ")) admin.Authorization = "Bearer " + internal;

    // Los dos destinos de administración dependen exclusivamente de la fila del propietario.
    const roster = await fetch(base + "/rest/v1/stojan_editor?id=eq.1&select=owner_id,login_name",
      { ...upstream, headers: admin });
    if (!roster.ok) return fail(503);
    const rows = await roster.json();
    if (rows?.length !== 1 || !rows[0].login_name) return fail(503);
    const owner = rows[0];
    if (owner.login_name.toUpperCase() !== input.username.trim().toUpperCase()) return fail(401);

    const account = await fetch(base + "/auth/v1/admin/users/" + encodeURIComponent(owner.owner_id),
      { ...upstream, headers: admin });
    if (!account.ok) return fail(503);
    const user = await account.json();
    if (user.id !== owner.owner_id || !user.email_confirmed_at || !user.email) return fail(401);

    // Auth valida la contraseña y aplica sus límites. La clave interna nunca firma la sesión.
    const result = await fetch(base + "/auth/v1/token?grant_type=password", {
      ...upstream,
      method: "POST",
      headers: { apikey: api, "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email, password: input.password }),
    });
    if (result.status === 429) return fail(429);
    if (!result.ok) return fail(result.status >= 500 ? 503 : 401);
    const session = await result.json();
    if (session.user?.id !== owner.owner_id || !session.access_token || !session.refresh_token) return fail(401);
    return Response.json({
      access_token: session.access_token, refresh_token: session.refresh_token,
      expires_at: session.expires_at, user: { id: owner.owner_id },
    }, { headers });
  } catch {
    return fail(503);
  }
});
