import { staff } from "@/lib/server/auth";
import { body, failure, json, limitBody } from "@/lib/server/http";
import { managePosts, savePost, updatePost } from "@/lib/server/publications";
export async function GET(req: Request) {
  try {
    await staff(req);
    return json(await managePosts());
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    await staff(req);
    limitBody(req, 4_050_000);
    return json(await savePost(await req.formData()));
  } catch (e) {
    return failure(e);
  }
}
export async function PATCH(req: Request) {
  try {
    await staff(req);
    await updatePost(await body(req), req.method === "DELETE");
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
export const DELETE = PATCH;
