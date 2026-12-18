export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };
export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: privateHeaders });

export function failure(error: unknown) {
  if (error instanceof Problem) return json({ success: false, error: error.message }, error.status);
  console.error("Gaza request failed", (error as { code?: string })?.code || "service error");
  return json(
    { success: false, error: "The service is temporarily unavailable. Please try again." },
    503,
  );
}

export function sameSite(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    (origin &&
      origin !== new URL(req.url).origin &&
      origin !== "https://" + host &&
      origin !== "http://" + host)
  ) {
    throw new Problem("Open the site directly and try again.", 403);
  }
}
export function limitBody(req: Request, max: number) {
  if (Number(req.headers.get("content-length")) > max)
    throw new Problem("File or request is too large.", 413);
}
export async function body(req: Request) {
  sameSite(req);
  limitBody(req, 16000);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    throw new Problem("Expected JSON.", 415);
  const data = await req.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Problem("Invalid request.");
  return data as Record<string, unknown>;
}
export function field(value: unknown, max: number, label: string, min = 0) {
  const v = typeof value === "string" ? value.trim() : "";
  if (v.length < min || v.length > max || v.includes("\0"))
    throw new Problem("Please check " + label + ".");
  return v;
}
