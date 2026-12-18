import { createClient } from "@/lib/supabase/server";
import { body, failure, field, json, sameSite, Problem } from "@/lib/server/http";

export async function POST(req: Request) {
  try {
    const b = await body(req);
    const email = field(b.email, 254, "your email address", 3);
    const password = b.password;
    if (typeof password !== "string" || !password || password.length > 1024)
      throw new Problem("Enter your password.");
    const sb = await createClient();
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error?.status === 429)
      throw new Problem("Too many sign-in attempts. Try again in a few minutes.", 429);
    const denied = new Problem(
      "Check your email and password or ask the owner to approve your account.",
      403,
    );
    if (error) throw denied;
    const check = await sb.rpc("gaza_is_admin");
    if (check.error || check.data !== true) {
      await sb.auth.signOut({ scope: "local" });
      if (check.error)
        throw new Problem("Could not verify staff access. Check the Supabase setup.", 503);
      throw denied;
    }
    return json({ success: true });
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(req: Request) {
  try {
    sameSite(req);
    const sb = await createClient();
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (error) throw error;
    return json({ success: true });
  } catch (e) {
    return failure(e);
  }
}
