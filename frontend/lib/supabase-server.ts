import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client — full DB access. NEVER expose to the browser.
 * Use only in API routes / server actions, after the user's JWT is verified.
 */
export function createSupabaseService() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

/**
 * Verify a Supabase JWT and return the user (or null).
 * Used at the start of every API route that needs auth.
 */
export async function verifyJwt(authHeader: string | null): Promise<{ id: string; email: string | null } | null> {
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  // Use anon client to call /auth/v1/user with the user's token
  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data, error } = await anon.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}
