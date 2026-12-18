"use client";
import { createClient } from "@/lib/supabase/browser";
import { visitor } from "@/lib/site";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  Ban,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  Download,
  Ellipsis,
  FileSpreadsheet,
  Inbox,
  RefreshCw,
  Search,
  Upload,
  Users,
  UserCheck,
  X,
} from "lucide-react";
import {
  actions,
  initialFilters,
  invitationNight,
  pageSize,
  sources,
  states,
  transitions,
  type Entry,
  type Filters,
  type Listing,
  type State,
} from "@/lib/desk";
import { lagosDateKey } from "@/lib/format";
import { api, ErrorText, issue, Modal, useNotice } from "./common";

const date = (s: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(s));
const time = (s: string) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(new Date(s));
function label(e: Entry) {
  return e.table_no
    ? "Table " + e.table_no + (e.preference.includes(" · ") ? " · " + e.preference.split(" · ")[0] : " (earlier plan)")
    : e.kind === "table"
      ? e.preference.toUpperCase()
      : sources[e.kind];
}
function Status({ state }: { state: State }) {
  return <span className={"d-state " + state}>{states[state]}</span>;
}
function Initials({ entry }: { entry: Entry }) {
  const parts = entry.name.split(/\s+/);
  return (
    <span className={"d-avatar c" + (entry.name.charCodeAt(0) % 4)} aria-hidden>
      {(parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()}
    </span>
  );
}

export default function Reservations() {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<Listing>();
  const [synced, setSynced] = useState("");
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Entry | null>(null);
  const [transfer, setTransfer] = useState<"export" | "import" | null>(null);
  const [changing, setChanging] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(true);
  const { toast, notify } = useNotice();
  const pending = useRef<AbortController | null>(null);
  const active = useRef(filters);
  active.current = filters;

  const refresh = useCallback(async (silent = false) => {
    if (silent && (pending.current || document.hidden)) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    if (!silent) setBusy(true);
    const f = active.current;
    try {
      const result: Listing = await (await api("entries", "POST", f, controller.signal)).json();
      if (controller.signal.aborted) return;
      if (f.page > 1 && !result.entries.length) {
        setFilters((prev) => ({ ...prev, page: 1 }));
        return;
      }
      setData(result);
      setDetail((old) => {
        if (!old) return null;
        return result.entries.find((e) => e.id === old.id) || old;
      });
      setError("");
      setSynced(time(new Date().toISOString()));
    } catch (e) {
      if (!controller.signal.aborted) setError(issue(e));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh, filters]);
  useEffect(() => {
    const poll = () => void refresh(true);
    const sb = createClient();
    let changed: ReturnType<typeof setTimeout>;
    const channel = sb
      .channel("gaza-desk")
      .on("postgres_changes", { event: "*", schema: "public", table: "gaza_entries" }, () => {
        clearTimeout(changed);
        changed = setTimeout(poll, 150);
      })
      .subscribe();
    const t = setInterval(poll, 5000);
    window.addEventListener("focus", poll);
    return () => {
      clearInterval(t);
      clearTimeout(changed);
      void sb.removeChannel(channel);
      window.removeEventListener("focus", poll);
      pending.current?.abort();
    };
  }, [refresh]);
  useEffect(() => {
    const t = setTimeout(
      () => setFilters((f) => (f.search === search ? f : { ...f, page: 1, search })),
      230,
    );
    return () => clearTimeout(t);
  }, [search]);
  function filter(update: Partial<Filters>) {
    setFilters((prev) => ({ ...prev, page: 1, ...update }));
  }
  function reset() {
    setSearch("");
    setFilters(initialFilters);
  }
  async function change(entry: Entry, state: State) {
    if (changing) return;
    setActionError("");
    setChanging(entry.id);
    try {
      await api("entries", "PATCH", { id: entry.id, state, revision: entry.revision });
      notify(entry.name + " · " + states[state]);
      setDetail(null);
    } catch (e) {
      setActionError(issue(e));
    } finally {
      await refresh();
      setChanging("");
    }
  }

  const stats = [
    { text: "Total entries", value: data?.total, Icon: Users },
    { text: "Pending", value: data?.pending, Icon: Clock3 },
    { text: "Confirmed", value: data?.confirmed, Icon: CircleCheck },
    { text: "Checked in", value: data?.checked, Icon: UserCheck },
  ];
  const hasFilters = !!(filters.kind || filters.state || filters.night || search);
  const pageCount = Math.max(1, Math.ceil((data?.total || 0) / pageSize));
  return (
    <>
      <div className="d-heading">
        <div>
          <h1>Reservations</h1>
          <div className="d-sync">
            <i className={error ? "bad" : synced ? "good" : ""} />
            {error ? "Updates paused" : synced ? "Live · " + synced + " WAT" : "Connecting…"}
            <button
              aria-label="Refresh guest list"
              className="d-icon"
              onClick={() => void refresh()}
            >
              <RefreshCw size={14} className={busy ? "d-spin" : ""} />
            </button>
          </div>
        </div>
        <div className="d-actions">
          <button className="d-button" onClick={() => setTransfer("import")}>
            <Upload />
            Import RSVPs
          </button>
          <button className="d-button primary" onClick={() => setTransfer("export")}>
            <Download />
            Export CSV
          </button>
        </div>
      </div>
      <ErrorText message={error} />
      {!detail && <ErrorText message={actionError} />}
      <section className="d-stats" aria-label="Current totals">
        {stats.map(({ text, value, Icon }) => (
          <div key={text}>
            <span>
              <Icon />
              {text}
            </span>
            <strong>{value?.toLocaleString() ?? "—"}</strong>
          </div>
        ))}
      </section>
      <section className="d-sheet">
        <div className="d-tabs" aria-label="Reservation type">
          {(
            [
              ["", "All entries"],
              ["table", "Tables"],
              ["guest", "Guest list"],
              ["rsvp", "RSVPs"],
            ] as const
          ).map(([key, title]) => (
            <button
              key={key}
              aria-pressed={filters.kind === key}
              onClick={() => filter({ kind: key })}
            >
              {title}
            </button>
          ))}
        </div>
        <div className="d-controls">
          <label className="d-search">
            <Search />
            <input
              type="search"
              placeholder="Name, phone or reference"
              aria-label="Search guests"
              value={search}
              maxLength={120}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter status"
            value={filters.state}
            onChange={(e) => filter({ state: e.target.value as Filters["state"] })}
          >
            <option value="">All statuses</option>
            {Object.entries(states).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
          <label className="d-date">
            <CalendarDays />
            <span>{filters.night ? date(filters.night) : "All dates"}</span>
            <input
              type="date"
              aria-label="Filter date"
              value={filters.night}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker();
                } catch {}
              }}
              onChange={(e) => filter({ night: e.target.value })}
            />
          </label>
          {hasFilters && (
            <button className="d-text" onClick={reset}>
              Clear
            </button>
          )}
        </div>
        {data && data.entries.length > 0 ? (
          <>
            <table className="d-table">
              <thead>
                <tr>
                  <th>Guest</th>
                  <th>Reservation</th>
                  <th>Date &amp; time</th>
                  <th>Party</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => {
                  const show = () => {
                    setActionError("");
                    setDetail(e);
                  };
                  return (
                    <tr key={e.id}>
                      <td className="d-person">
                        <button onClick={show}>
                          <Initials entry={e} />
                          <span>
                            <b>{e.name}</b>
                            <small>{e.phone}</small>
                          </span>
                        </button>
                      </td>
                      <td className="d-type">
                        {label(e)}
                        <small>{e.ref}</small>
                      </td>
                      <td className="d-when">
                        {date(e.night)}
                        <small>
                          {e.arrival
                            ? e.arrival + " WAT"
                            : e.kind === "rsvp"
                              ? e.response
                              : "Guest list"}
                        </small>
                      </td>
                      <td className="d-party">
                        <span>
                          <Users size={15} />
                          {e.party}
                        </span>
                      </td>
                      <td className="d-status-cell">
                        <Status state={e.state} />
                      </td>
                      <td className="d-row-actions">
                        <div>
                          {transitions[e.state].includes("checked_in") ? (
                            <button
                              className="d-button compact"
                              disabled={!!changing}
                              onClick={() => void change(e, "checked_in")}
                            >
                              <Check size={15} />
                              {changing === e.id ? "Saving…" : "Check in"}
                            </button>
                          ) : (
                            <button className="d-text" onClick={show}>
                              Details
                            </button>
                          )}
                          <button
                            className="d-icon"
                            aria-label={"Manage " + e.name}
                            title="Manage reservation"
                            onClick={show}
                          >
                            <Ellipsis />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="d-pages">
              <span>
                {data.total} {data.total === 1 ? "entry" : "entries"} · {data.guests} active{" "}
                {data.guests === 1 ? "guest" : "guests"}
              </span>
              <div>
                <button
                  className="d-icon"
                  aria-label="Previous page"
                  disabled={filters.page <= 1}
                  onClick={() => filter({ page: filters.page - 1 })}
                >
                  <ChevronLeft />
                </button>
                {filters.page} / {pageCount}
                <button
                  className="d-icon"
                  aria-label="Next page"
                  disabled={filters.page >= pageCount}
                  onClick={() => filter({ page: filters.page + 1 })}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="d-empty">
            <Inbox />
            <h2>
              {busy
                ? "Loading reservations…"
                : error
                  ? "Couldn’t load reservations"
                  : hasFilters
                    ? "No matches"
                    : "No reservations yet"}
            </h2>
            {!busy &&
              !error &&
              (hasFilters ? (
                <button className="d-text" onClick={reset}>
                  Clear filters
                </button>
              ) : (
                <>
                  <p>Table requests, guest list entries and invitation replies will appear here.</p>
                  <a className="d-button" href={visitor("/booking")} target="_blank" rel="noopener">
                    View booking form
                  </a>
                </>
              ))}
          </div>
        )}
      </section>
      {detail && (
        <GuestDetails
          key={detail.id + "-" + detail.revision}
          entry={detail}
          busy={!!changing}
          error={actionError}
          change={(s) => void change(detail, s)}
          close={() => {
            setDetail(null);
            setActionError("");
          }}
        />
      )}
      {transfer && (
        <Transfer
          mode={transfer}
          filters={{ ...filters, search }}
          close={() => setTransfer(null)}
          complete={(message) => {
            setTransfer(null);
            notify(message);
            void refresh();
          }}
        />
      )}
      {toast}
    </>
  );
}

function GuestDetails({
  entry: e,
  busy,
  error,
  change,
  close,
}: {
  entry: Entry;
  busy: boolean;
  error: string;
  change: (s: State) => void;
  close: () => void;
}) {
  const [confirm, setConfirm] = useState<State>();
  const details = [
    ["Reference", e.ref],
    ["Reservation", label(e)],
    ["Party size", String(e.party)],
    ["Visit", date(e.night) + (e.arrival ? " · " + e.arrival + " WAT" : "")],
    [e.table_no && e.preference.includes(" · ") ? "Section" : "Preference",
      e.table_no && e.preference.includes(" · ") ? e.preference.split(" · ").slice(1).join(" · ") : e.preference.toUpperCase()],
    ["Invited by", e.host],
    ["Original RSVP", e.response],
    ["Occasion", e.occasion],
    ["Birthday", e.birthday],
    ["Notes", e.notes],
    ["Submitted", date(e.created) + " · " + time(e.created) + " WAT"],
    ["Check-in", e.checked_at && date(e.checked_at) + " · " + time(e.checked_at) + " WAT"],
    [
      "Sheet sync",
      e.imported
        ? "Imported CSV"
        : e.delivery === "unconfirmed"
          ? "Unconfirmed. Check Make."
          : e.delivery,
    ],
  ];
  return (
    <Modal title="Reservation details" onClose={close} busy={busy}>
      <div className="d-profile">
        <Initials entry={e} />
        <div>
          <h3>{e.name}</h3>
          <a href={"tel:" + e.phone}>{e.phone}</a>
        </div>
        <Status state={e.state} />
      </div>
      <dl className="d-details">
        {details
          .filter((d) => d[1])
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <ErrorText message={error} />
      {confirm ? (
        <div className="d-warning">
          <b>{actions[confirm]} this reservation?</b>
          <p>
            The guest will be removed from active entries. Their record will stay in the list. No
            message will be sent.
          </p>
          <div className="d-actions">
            <button disabled={busy} className="d-button" onClick={() => setConfirm(undefined)}>
              Cancel
            </button>
            <button disabled={busy} className="d-button primary" onClick={() => change(confirm)}>
              {actions[confirm]} reservation
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="d-actions">
            {transitions[e.state].map((s) => (
              <button
                className={
                  "d-button " +
                  (s === "checked_in"
                    ? "dark"
                    : s === "revoked" || s === "declined"
                      ? "danger"
                      : "")
                }
                key={s}
                disabled={busy}
                onClick={() => (s === "declined" || s === "revoked" ? setConfirm(s) : change(s))}
              >
                {s === "revoked" ? <Ban /> : s === "declined" ? <X /> : <Check />}
                {s === "confirmed" && e.state === "checked_in" ? "Undo check-in" : actions[s]}
              </button>
            ))}
          </div>
          <p className="d-note">
            {e.kind === "rsvp" ? "Status changes are internal." : "Guests can check this decision with their reference and number. WhatsApp messages are manual."}{" "}
            <a target="_blank" rel="noopener noreferrer" href={"https://wa.me/" + e.phone.slice(1)}>
              Contact guest on WhatsApp
            </a>
          </p>
        </>
      )}
    </Modal>
  );
}

function Transfer({
  mode,
  filters,
  close,
  complete,
}: {
  mode: "import" | "export";
  filters: Filters;
  close: () => void;
  complete: (s: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(scope: string, b: object) {
    setBusy(true);
    setError("");
    try {
      const res = await api("export", "POST", b);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "gaza-lagos-" + scope + "-" + lagosDateKey() + ".csv";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      complete("CSV export ready");
    } catch (e) {
      setError(issue(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await (await api("import", "POST", new FormData(e.currentTarget))).json();
      complete(result.added + " imported · " + result.skipped + " duplicates skipped");
    } catch (err) {
      setError(issue(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={mode === "export" ? "Export CSV" : "Import invitation RSVPs"}
      onClose={close}
      busy={busy}
    >
      {mode === "export" ? (
        <div className="d-form">
          <p>Download the latest records, including every page of results.</p>
          {(
            [
              ["All invitation RSVPs", "rsvps", { kind: "rsvp" }],
              ["Current filters", "filtered", filters],
              ["All entries", "all", {}],
            ] as const
          ).map(([name, key, body]) => (
            <button
              className="d-button option"
              key={key}
              disabled={busy}
              onClick={() => void save(key, body)}
            >
              <FileSpreadsheet />
              {name}
              <ArrowDownToLine />
            </button>
          ))}
        </div>
      ) : (
        <form className="d-form" onSubmit={upload}>
          <p>
            Upload previous replies for the {date(invitationNight)} invitation. Include the columns{" "}
            <b>name, phone, status</b> and optionally <b>submittedAt</b>. Use Attending or Declined
            for status.
          </p>
          <label>
            CSV file
            <input type="file" name="file" accept=".csv,text/csv" required />
          </label>
          <p className="d-note">
            Up to 1,000 rows. Existing phone numbers are skipped. Imported replies won’t be sent to
            Make.
          </p>
          <button className="d-button primary" disabled={busy}>
            <Upload />
            {busy ? "Importing…" : "Import RSVPs"}
          </button>
        </form>
      )}
      <ErrorText message={error} />
    </Modal>
  );
}
