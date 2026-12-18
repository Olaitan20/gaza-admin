import { parse } from "csv-parse/sync";
import { staff } from "@/lib/server/auth";
import { failure, json, limitBody, Problem } from "@/lib/server/http";
import { insert, prepareImport } from "@/lib/server/entries";
import { isState, type Entry } from "@/lib/desk";

export async function POST(req: Request) {
  try {
    await staff(req);
    limitBody(req, 1_000_000);
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || file.size > 900000)
      throw new Problem("Choose a CSV file under 900 KB.");
    let rows: Record<string, string>[];
    try {
      rows = parse(await file.text(), {
        bom: true,
        trim: true,
        skip_empty_lines: true,
        columns: (header: string[]) => header.map((h) => h.toLowerCase().replace(/[^a-z]/g, "")),
      });
    } catch {
      throw new Problem("Unable to read this CSV. Check the headers and number of columns.");
    }
    if (!rows.length || rows.length > 1000)
      throw new Problem("Upload between 1 and 1,000 RSVPs at a time.");
    const entries = rows.map((r, i): Entry => {
      try {
        const status = (r.rsvpresponse || r.status || r.response || "").toLowerCase();
        if (!["attending", "declined"].includes(status))
          throw new Problem("Use Attending or Declined in the status column.");
        const row = prepareImport({
          name: r.name || r.fullname || r.guestname,
          phone: (r.phone || r.phonenumber || "").replace(/^'/, ""),
          status: status === "attending" ? "Attending" : "Declined",
        });
        const submitted = r.submittedat || r.submittedatutc;
        if (r.currentstatus) {
          if (!isState(r.currentstatus)) throw new Problem("Unknown current status.");
          row.state = r.currentstatus;
          if (r.checkedinutc && !isNaN(Date.parse(r.checkedinutc)))
            row.checked_at = new Date(r.checkedinutc).toISOString();
        }
        if (submitted) {
          if (isNaN(Date.parse(submitted))) throw new Problem("Invalid submittedAt timestamp.");
          row.created = new Date(submitted).toISOString();
        }
        return row;
      } catch (e) {
        throw new Problem(
          "Row " + (i + 2) + ". " + (e instanceof Problem ? e.message : "Invalid record."),
        );
      }
    });
    const added = await insert(entries);
    return json({ added, skipped: rows.length - added });
  } catch (e) {
    return failure(e);
  }
}
