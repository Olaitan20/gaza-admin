import { createClient } from "@/lib/supabase/server";
import { sameSite, Problem } from "./http";

export function ready() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

export async function signedIn() {
  if (!ready()) return false;
  const sb = await createClient();
  const {
    data: { user },
    error,
  } = await sb.auth.getUser();
  if (error || !user) return false;
  const access = await sb.rpc("gaza_is_admin");
  return !access.error && access.data === true;
}

export async function staff(req: Request) {
  sameSite(req);
  if (req.headers.get("X-Gaza-Admin") !== "1") throw new Problem("Invalid request.", 403);
  if (!(await signedIn())) throw new Problem("Please sign in again.", 401);
}
