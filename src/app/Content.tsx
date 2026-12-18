"use client";
import { visitor } from "@/lib/site";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  Utensils,
} from "lucide-react";
import { sections, fileUrl, type Publication, type Section } from "@/lib/desk";
import { formatNaira } from "@/lib/format";
import { MENU_CATEGORIES } from "@/lib/types";
import { api, ErrorText, issue, Modal, useNotice } from "./common";

const links = { gallery: "/gallery", event: "/events", menu: "/menu", item: "/menu" };
const add = {
  gallery: "Add photos",
  event: "Add event",
  menu: "Upload menu",
  item: "Add menu item",
};
const names = { gallery: "photo", event: "event", menu: "menu", item: "menu item" };
export default function Content() {
  const [section, setSection] = useState<Section>("gallery");
  const [posts, setPosts] = useState<Publication[]>();
  const [edit, setEdit] = useState<Publication | "new">();
  const [remove, setRemove] = useState<Publication>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { toast, notify } = useNotice();
  const load = useCallback(async () => {
    try {
      setPosts(await (await api("content")).json());
    } catch (e) {
      setError(issue(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const filtered = posts?.filter((p) => p.kind === section);
  async function change(post: Publication, del = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("content", del ? "DELETE" : "PATCH", {
        id: post.id,
        revision: post.revision,
        published: !post.published,
      });
      notify(del ? "Deleted" : post.published ? "Hidden from visitors" : "Published to the site");
      setRemove(undefined);
    } catch (e) {
      setError(issue(e));
    } finally {
      await load();
      setBusy(false);
    }
  }
  return (
    <>
      <div className="d-heading">
        <div>
          <h1>Site content</h1>
          <p>Publish directly to the visitor site or keep a draft.</p>
        </div>
        <button className="d-button primary" onClick={() => setEdit("new")}>
          <Plus />
          {add[section]}
        </button>
      </div>
      {!remove && <ErrorText message={error} />}
      <section className="d-sheet">
        <div className="d-tabs">
          {(Object.keys(sections) as Section[]).map((k) => (
            <button key={k} aria-pressed={section === k} onClick={() => setSection(k)}>
              {sections[k]}
            </button>
          ))}
        </div>
        <div className="d-content-head">
          <span>
            {filtered?.length ?? 0} {filtered?.length === 1 ? "item" : "items"} ·{" "}
            {filtered?.filter((p) => p.published).length ?? 0} published
          </span>
          <a href={visitor(links[section])} className="d-text" target="_blank" rel="noopener">
            View public page <ArrowUpRight size={16} />
          </a>
        </div>
        {!filtered?.length ? (
          <div className="d-empty">
            {section === "item" ? <Utensils /> : <ImagePlus />}
            <h2>{posts ? "No " + sections[section].toLowerCase() + " yet" : "Loading…"}</h2>
            <p>
              {section === "item"
                ? "Add individual drinks, sizes and prices in naira."
                : section === "menu"
                  ? "Upload a PDF or an image of your menu."
                  : section === "event"
                    ? "Choose a flyer and add the event details."
                    : "Upload one or more photos to the gallery."}
            </p>
            <button className="d-button" onClick={() => setEdit("new")}>
              <Plus />
              {add[section]}
            </button>
          </div>
        ) : (
          <div className="d-grid">
            {filtered.map((p) => (
              <article key={p.id} className="d-card">
                {p.mime && (
                  <a className="d-media" href={fileUrl(p)} target="_blank" rel="noopener">
                    {p.mime === "application/pdf" ? (
                      <>
                        <FileText />
                        Download PDF
                      </>
                    ) : (
                      <img src={fileUrl(p)} alt={p.title} loading="lazy" />
                    )}
                  </a>
                )}
                <div className="d-info">
                  <span className={"d-state " + (p.published ? "checked_in" : "revoked")}>
                    {p.published ? "Published" : "Draft"}
                  </span>
                  <h3>{p.title}</h3>
                  {p.kind === "item" && (
                    <p>
                      {p.category} {p.size} · {formatNaira(p.price)}
                    </p>
                  )}
                  {p.kind === "event" && (
                    <p>
                      {p.starts ? p.starts.replace("T", " · ") + " WAT" : "Date to be announced"}
                    </p>
                  )}
                </div>
                <div className="d-card-actions">
                  <button disabled={busy} onClick={() => setEdit(p)}>
                    <Pencil />
                    Edit
                  </button>
                  <button disabled={busy} onClick={() => void change(p)}>
                    {p.published ? (
                      <>
                        <EyeOff />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye />
                        Publish
                      </>
                    )}
                  </button>
                  <button
                    disabled={busy}
                    aria-label={"Delete " + p.title}
                    title="Delete"
                    onClick={() => setRemove(p)}
                  >
                    <Trash2 />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {edit && (
        <Editor
          kind={section}
          post={edit === "new" ? undefined : edit}
          close={() => {
            setEdit(undefined);
            void load();
          }}
          saved={(message) => {
            setEdit(undefined);
            setError("");
            notify(message);
            void load();
          }}
        />
      )}
      {remove && (
        <Modal
          title={"Delete " + names[section] + "?"}
          onClose={() => setRemove(undefined)}
          busy={busy}
        >
          <p>
            “{remove.title}” will be deleted permanently. Choose Hide instead if you want to keep a
            draft.
          </p>
          <ErrorText message={error} />
          <div className="d-actions">
            <button className="d-button" disabled={busy} onClick={() => setRemove(undefined)}>
              Cancel
            </button>
            <button
              className="d-button primary"
              disabled={busy}
              onClick={() => void change(remove, true)}
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
      {toast}
    </>
  );
}

function Editor({
  kind,
  post,
  close,
  saved,
}: {
  kind: Section;
  post?: Publication;
  close: () => void;
  saved: (message: string) => void;
}) {
  const [published, setPublished] = useState(post ? !!post.published : true);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [preview, setPreview] = useState("");
  const [completed, setCompleted] = useState(0);
  const item = kind === "item",
    gallery = kind === "gallery";
  useEffect(() => {
    const file = files[0];
    if (!file || !file.type.startsWith("image/")) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [files]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (progress) return;
    setError("");
    if (files.some((f) => f.size > 4_000_000)) {
      setError("Each file must be 4 MB or smaller.");
      return;
    }
    const form = new FormData(e.currentTarget);
    const title = String(form.get("title") || "").trim();
    const count = Math.max(1, files.length);
    form.set("published", published ? "1" : "0");
    form.set("kind", kind);
    if (post) {
      form.set("id", post.id);
      form.set("revision", String(post.revision));
    }
    let done = completed;
    try {
      for (let i = completed; i < count; i++) {
        setProgress(count > 1 ? "Saving " + (i + 1) + " of " + count + "…" : "Saving…");
        if (files[i]) form.set("file", files[i]);
        form.set("title", title ? (count > 1 ? title + " " + (i + 1) : title) : "Gaza Lagos");
        await api("content", "POST", form);
        done++;
        setCompleted(done);
      }
      saved(published ? "Published to the site" : "Saved to drafts");
    } catch (err) {
      setError((done ? done + " saved. Retry to continue. " : "") + issue(err));
    } finally {
      setProgress("");
    }
  }
  return (
    <Modal title={post ? "Edit " + names[kind] : add[kind]} busy={!!progress} onClose={close}>
      <form className="d-form" onSubmit={submit}>
        {!item && (
          <>
            <label>
              {post ? "Replace file (optional)" : gallery ? "Choose photos" : "Choose file"}
              <input
                type="file"
                required={!post}
                multiple={gallery && !post}
                disabled={!!progress}
                accept={
                  "image/jpeg,image/png,image/webp" + (kind === "menu" ? ",application/pdf" : "")
                }
                onChange={(e) => {
                  setFiles(Array.from(e.target.files || []));
                  setCompleted(0);
                  setError("");
                }}
              />
            </label>
            <p className="d-note">
              JPEG, PNG or WebP{kind === "menu" ? " or PDF" : ""} · Up to 4 MB each
            </p>
            {(preview || (!files.length && post?.mime === "image/webp")) && (
              <img
                className="d-preview"
                src={preview || (post && fileUrl(post))}
                alt="Upload preview"
              />
            )}
          </>
        )}
        <label>
          {gallery
            ? "Caption (optional)"
            : kind === "event"
              ? "Event name"
              : item
                ? "Item name"
                : "Menu title"}
          <input
            name="title"
            defaultValue={post?.title}
            required={!gallery}
            maxLength={110}
            placeholder={
              gallery
                ? "Gaza Lagos"
                : kind === "event"
                  ? "Name of the night"
                  : item
                    ? "Name of the drink"
                    : "Drinks menu"
            }
          />
        </label>
        {kind === "event" && (
          <label>
            Event date &amp; time in Lagos (optional)
            <input type="datetime-local" name="starts" defaultValue={post?.starts} />
          </label>
        )}
        {(kind === "event" || kind === "menu") && (
          <label>
            Description (optional)
            <textarea
              rows={3}
              maxLength={1800}
              name="description"
              defaultValue={post?.description}
              placeholder={
                kind === "event" ? "Lineup, dress code or entry details" : "Details for visitors"
              }
            />
          </label>
        )}
        {item && (
          <>
            <label>
              Category
              <select name="category" defaultValue={post?.category}>
                {MENU_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Price in naira
              <input
                name="price"
                type="number"
                min={0}
                max={2000000000}
                step={1}
                placeholder="Price on request"
                defaultValue={post?.price ?? ""}
              />
            </label>
            <label>
              Serving size (optional)
              <input name="size" maxLength={45} placeholder="75 cl" defaultValue={post?.size} />
            </label>
          </>
        )}
        <label className="d-check">
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
          />
          Visible to visitors
        </label>
        <p className="d-note">
          {kind === "item" ? "Publish to update the guest price list. Enter whole naira without commas." : "Publish to show this on the visitor page. Hide it to remove it from the live list."}
        </p>
        <ErrorText message={error} />
        <button className="d-button primary" disabled={!!progress}>
          {progress || (published ? (post ? "Save & publish" : "Publish") : "Save draft")}
        </button>
      </form>
    </Modal>
  );
}
