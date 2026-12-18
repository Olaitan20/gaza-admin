import { staff } from "@/lib/server/auth";
import { body, failure, privateHeaders } from "@/lib/server/http";
import { exportCsv } from "@/lib/server/entries";
import { lagosDateKey } from "@/lib/format";
export async function POST(req: Request) {
  try {
    await staff(req);
    const data = await exportCsv(await body(req));
    return new Response(data, {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="gaza-lagos-${lagosDateKey()}.csv"`,
      },
    });
  } catch (e) {
    return failure(e);
  }
}
