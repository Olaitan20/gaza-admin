import { staff } from "@/lib/server/auth";
import { body, failure, json } from "@/lib/server/http";
import { change, list } from "@/lib/server/entries";
export async function POST(req: Request) {
  try {
    await staff(req);
    return json(await list(await body(req)));
  } catch (e) {
    return failure(e);
  }
}
export async function PATCH(req: Request) {
  try {
    await staff(req);
    return json(await change(await body(req)));
  } catch (e) {
    return failure(e);
  }
}
