// The private invitation already on the site has one date. Keep it in sync with check-in.
export const invitationNight = "2026-12-14";
export const sources = { table: "Table", guest: "Guest list", rsvp: "Invitation RSVP" };
export const states = {
  pending: "Pending",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  declined: "Declined",
  revoked: "Revoked",
};
export type Kind = keyof typeof sources;
export type State = keyof typeof states;
export const transitions: Record<State, State[]> = {
  pending: ["confirmed", "checked_in", "declined", "revoked"],
  confirmed: ["checked_in", "declined", "revoked"],
  checked_in: ["confirmed", "revoked"],
  revoked: ["pending"],
  declined: ["pending"],
};
export const actions: Record<State, string> = {
  pending: "Restore to pending",
  confirmed: "Confirm",
  checked_in: "Check in",
  declined: "Decline",
  revoked: "Revoke",
};
export interface Entry {
  id: string;
  ref: string;
  kind: Kind;
  name: string;
  phone: string;
  night: string;
  arrival: string;
  party: number;
  preference: string;
  table_no: number | null;
  host: string;
  occasion: string;
  notes: string;
  birthday: string;
  consent_at: string;
  marketing: number;
  response: string;
  state: State;
  created: string;
  updated: string;
  checked_at: string;
  revision: number;
  delivery: string;
  imported: number;
}
export type Filters = {
  kind: Kind | "";
  state: State | "";
  night: string;
  search: string;
  page: number;
};
export const initialFilters: Filters = { kind: "", state: "", night: "", search: "", page: 1 };
export const pageSize = 20;
export type Listing = {
  entries: Entry[];
  total: number;
  pending: number;
  confirmed: number;
  checked: number;
  guests: number;
};
export const sections = { gallery: "Gallery", menu: "Menus", event: "Event flyers", item: "Menu items" };
export type Section = keyof typeof sections;
export interface Publication {
  id: string;
  kind: Section;
  title: string;
  description: string;
  starts: string;
  category: string;
  price: number | null;
  size: string;
  published: number;
  created: string;
  updated: string;
  mime: string;
  revision: number;
}
export const fileUrl = (p: Publication) => "/api/media/" + p.id + "?v=" + p.revision;
export const isState = (v: unknown): v is State => typeof v === "string" && Object.hasOwn(states, v);
export const isKind = (v: unknown): v is Kind => typeof v === "string" && Object.hasOwn(sources, v);
