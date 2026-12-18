import { signedIn } from "@/lib/server/auth";
import { createClient } from "@/lib/supabase/server";
import { failure, json } from "@/lib/server/http";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!/^[a-f0-9-]{36}$/i.test(id)) return json({ error: "File unavailable." }, 404);
    if (!(await signedIn())) return json({ error: "Sign in required." }, 401);
    const sb = await createClient();
    const { data: media, error } = await sb
      .from("gaza_content")
      .select("asset_path,mime,revision")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!media?.asset_path) return json({ error: "File unavailable." }, 404);
    const headers = new Headers({
      "Content-Type": media.mime,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": "private, no-cache",
      ETag: '"' + id + "-" + media.revision + '"',
    });
    if (media.mime === "application/pdf")
      headers.set("Content-Disposition", 'attachment; filename="Gaza-Lagos-menu.pdf"');
    if (req.headers.get("if-none-match") === headers.get("ETag"))
      return new Response(null, { status: 304, headers });
    const file = await sb.storage.from("gaza-media").download(media.asset_path);
    if (file.error || !file.data) return json({ error: "File unavailable." }, 404);
    return new Response(file.data, { headers });
  } catch (e) {
    return failure(e);
  }
}
