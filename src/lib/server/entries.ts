import { randomUUID } from "node:crypto";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { makeRef, normalizePhone } from "@/lib/format";
import {
  invitationNight,
  isKind,
  isState,
  pageSize,
  transitions,
  type Entry,
  type Listing,
} from "@/lib/desk";
import { createClient } from "@/lib/supabase/server";
import { field, Problem } from "./http";

type Input = Record<string, unknown>;
export function validNight(night: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(night) &&
    !isNaN(Date.parse(night)) &&
    new Date(night).toISOString().slice(0, 10) === night
  );
}

export function prepareImport(b: Input): Entry {
  const v = field(b.phone, 40, "the phone number", 7);
  const digits = normalizePhone(v);
  const parsed = digits && parsePhoneNumberFromString("+" + digits);
  if (!/^[+\d() .-]+$/.test(v) || !parsed || !parsed.isValid())
    throw new Problem("Please enter a valid phone number.");
  const response = field(b.status, 12, "the invitation response", 1);
  if (!["Attending", "Declined"].includes(response)) throw new Problem("Select an RSVP response.");
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    ref: makeRef("RS"),
    kind: "rsvp",
    night: invitationNight,
    name: field(b.name, 150, "the guest name", 2).replace(/[\r\n\t]+/g, " "),
    phone: parsed.number,
    party: 1,
    arrival: "",
    preference: "",
    table_no: null,
    host: "",
    occasion: "",
    notes: "",
    birthday: "",
    consent_at: "",
    marketing: 0,
    response,
    state: response === "Attending" ? "confirmed" : "declined",
    created: now,
    updated: now,
    checked_at: "",
    revision: 1,
    imported: 1,
    delivery: "",
  };
}

export async function insert(rows: Entry[]) {
  if (!rows.length) return 0;
  const sb = await createClient();
  const { count, error } = await sb
    .from("gaza_entries")
    .upsert(rows, { onConflict: "kind,phone,night", ignoreDuplicates: true, count: "exact" });
  if (error || count == null) throw error ?? new Error("Missing import count");
  return count;
}

export async function list(b: Input, full = false): Promise<Listing> {
  if (b.kind && !isKind(b.kind)) throw new Problem("Unknown source.");
  if (b.state && !isState(b.state)) throw new Problem("Unknown status.");
  if (b.night && (typeof b.night !== "string" || !validNight(b.night)))
    throw new Problem("Invalid date.");
  let search = field(b.search, 120, "your search").toLowerCase();
  if (/^[+\d() -]+$/.test(search)) search = search.replace(/[^\d]/g, "").replace(/^0/, "234");
  const offset = (Math.min(100000, Math.max(1, Math.floor(Number(b.page) || 1))) - 1) * pageSize;
  const sb = await createClient();
  const { data, error } = await sb.rpc("gaza_list_entries", {
    p_kind: b.kind || "",
    p_state: b.state || "",
    p_night: b.night || "",
    p_search: search,
    p_offset: full ? 0 : offset,
    p_limit: full ? null : pageSize,
  });
  if (error) throw error;
  return data as Listing;
}

export async function change(b: Input) {
  const id = field(b.id, 36, "this reservation", 36);
  const sb = await createClient();
  const lookup = await sb.from("gaza_entries").select("*").eq("id", id).maybeSingle();
  if (lookup.error) throw lookup.error;
  const current = lookup.data as Entry | null;
  if (!current) throw new Problem("Reservation not found.", 404);
  if (b.revision !== current.revision)
    throw new Problem("This entry has changed. Review its new status and try again.", 409);
  if (!isState(b.state) || !transitions[current.state].includes(b.state))
    throw new Problem("That status change is unavailable.", 409);
  const now = new Date().toISOString();
  const checked = b.state === "checked_in" ? now : b.state === "revoked" ? current.checked_at : "";

  const { data, error } = await sb
    .from("gaza_entries")
    .update({ state: b.state, updated: now, checked_at: checked, revision: current.revision + 1 })
    .eq("id", id)
    .eq("revision", current.revision)
    .select()
    .maybeSingle();
  if (error?.code === "23505")
    throw new Problem("That table is already confirmed for this date.", 409);
  if (error) throw error;
  if (!data) throw new Problem("Another staff member updated this guest. Please refresh.", 409);
  return data as Entry;
}

const csvCell = (value: string | number | null) => {
  const raw = String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+@\-＝＋－＠]/u.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
};
export async function exportCsv(b: Input) {
  const { entries: rows } = await list(b, true);
  const columns = [
    "Reference",
    "Source",
    "Name",
    "Phone",
    "Date (Lagos)",
    "Arrival (Lagos)",
    "Party size",
    "Table",
    "Preference",
    "Invited by",
    "RSVP response",
    "Current status",
    "Submitted at (UTC)",
    "Checked in (UTC)",
    "Updated (UTC)",
    "Occasion",
    "Notes",
    "Birthday",
    "Marketing consent",
    "Imported",
  ];
  const lines = rows.map((e) =>
    [
      e.ref,
      e.kind,
      e.name,
      e.phone,
      e.night,
      e.arrival,
      e.party,
      e.table_no,
      e.preference,
      e.host,
      e.response,
      e.state,
      e.created,
      e.checked_at,
      e.updated,
      e.occasion,
      e.notes,
      e.birthday,
      e.marketing ? "Yes" : "No",
      e.imported ? "Yes" : "No",
    ]
      .map(csvCell)
      .join(","),
  );
  return "\ufeff" + [columns.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
}
