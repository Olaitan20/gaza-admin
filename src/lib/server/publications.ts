import { randomUUID } from "node:crypto";

import sharp from "sharp";
import { sections, type Publication, type Section } from "@/lib/desk";
import { MENU_CATEGORIES } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { field, Problem } from "./http";
import { validNight } from "./entries";

const columns =
  "id,kind,title,description,starts,category,price,size,published,created,updated,mime,revision";

export async function managePosts(): Promise<Publication[]> {
  const sb = await createClient();
  const posts: Publication[] = [];
  while (true) {
    const { data, error } = await sb
      .from("gaza_content")
      .select(columns)
      .order("created", { ascending: false })
      .order("id")
      .range(posts.length, posts.length + 199);
    if (error) throw error;
    posts.push(...(data as Publication[]));
    if (data.length < 200) return posts;
  }
}

type Client = Awaited<ReturnType<typeof createClient>>;
const conflict = () => new Problem("This item changed. Refresh and try again.", 409);
async function discard(sb: Client, path: string) {
  if (!path) return;
  try {
    const { error } = await sb.storage.from("gaza-media").remove([path]);
    if (error) throw error;
  } catch {
    // An unreferenced object in this private bucket is inaccessible to visitors.
    console.warn("An unused file needs to be removed from Gaza media storage.");
  }
}

async function validateFile(file: File, kind: Section) {
  if (file.size > 4_000_000) throw new Problem("Choose a file up to 4 MB.", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (
    kind === "menu" &&
    file.type === "application/pdf" &&
    bytes.subarray(0, 5).toString() === "%PDF-" &&
    bytes.subarray(-2048).includes(Buffer.from("%%EOF"))
  )
    return { asset: bytes, mime: "application/pdf" };
  try {
    const image = sharp(bytes, { limitInputPixels: 36_000_000, failOn: "error" });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format || "")) throw new Error();
    const asset = await image
      .rotate()
      .resize({ width: 2400, height: 2800, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
    if (asset.length > 4_000_000) throw new Error();
    return { asset, mime: "image/webp" };
  } catch {
    throw new Problem(
      "Use a readable JPEG, PNG or WebP image up to 36 megapixels" +
        (kind === "menu" ? " or a valid PDF." : "."),
    );
  }
}

export async function savePost(f: FormData) {
  const id = field(f.get("id"), 36, "the item");
  const kind = String(f.get("kind")) as Section;
  if (!Object.hasOwn(sections, kind)) throw new Problem("Check the content type.");
  const title = field(f.get("title"), 120, "the title", 1);
  const description = field(f.get("description"), 1800, "the description");
  const starts = kind === "event" ? field(f.get("starts"), 16, "the date") : "";
  if (starts && (!validNight(starts.slice(0, 10)) || !/T([01]\d|2[0-3]):[0-5]\d$/.test(starts)))
    throw new Problem("Check the event date and time.");
  const category = kind === "item" ? field(f.get("category"), 50, "the menu category", 1) : "";
  if (kind === "item" && !MENU_CATEGORIES.some((c) => c === category))
    throw new Problem("Choose a menu category.");
  const price = kind === "item" && f.get("price") ? Number(f.get("price")) : null;
  if (price !== null && (!Number.isInteger(price) || price < 0 || price > 2000000000))
    throw new Problem("Enter a valid price in naira.");
  const size = kind === "item" ? field(f.get("size"), 45, "the portion size") : "";
  const published = Number(f.get("published") === "1");
  const file = f.get("file");
  const upload =
    kind !== "item" && file instanceof File && file.size ? await validateFile(file, kind) : null;
  const now = new Date().toISOString();

  if (!id && kind !== "item" && !upload) throw new Problem("Choose a file first.");
  const sb = await createClient();
  const revision = id ? Number(f.get("revision")) : 0;
  let prior = "";
  if (id) {
    if (!Number.isSafeInteger(revision) || revision < 1) throw conflict();
    const { data, error } = await sb
      .from("gaza_content")
      .select("asset_path")
      .eq("id", id)
      .eq("kind", kind)
      .eq("revision", revision)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw conflict();
    prior = data.asset_path;
  }
  let path = "";
  if (upload) {
    path = randomUUID() + (upload.mime === "application/pdf" ? ".pdf" : ".webp");
    const { error } = await sb.storage
      .from("gaza-media")
      .upload(path, upload.asset, { contentType: upload.mime, cacheControl: "0", upsert: false });
    if (error)
      throw new Problem("Upload failed. Check your connection and the Gaza media bucket.", 503);
  }
  const changes = {
    title,
    description,
    starts,
    category,
    price,
    size,
    published,
    updated: now,
    revision: revision + 1,
    ...(upload ? { asset_path: path, mime: upload.mime } : {}),
  };
  const table = sb.from("gaza_content");
  const write = id
    ? table.update(changes).eq("id", id).eq("kind", kind).eq("revision", revision)
    : table.insert({ ...changes, id: randomUUID(), kind, created: now });
  const { data, error, status } = await write.select(columns).maybeSingle();
  if (error || !data) {
    // A transport failure can leave the outcome unknown. Keep the private file in that case.
    if (path && status > 0 && status < 500) await discard(sb, path);
    if (error) throw error;
    throw conflict();
  }
  if (prior && upload) await discard(sb, prior);
  return data as Publication;
}

export async function updatePost(b: Record<string, unknown>, remove = false) {
  const id = field(b.id, 36, "the item", 36);
  if (typeof b.revision !== "number" || (!remove && typeof b.published !== "boolean"))
    throw new Problem("Invalid change.");
  const sb = await createClient();
  const table = sb.from("gaza_content");
  const write = remove
    ? table.delete()
    : table.update({
        published: Number(b.published),
        revision: b.revision + 1,
        updated: new Date().toISOString(),
      });
  const { data, error } = await write
    .eq("id", id)
    .eq("revision", b.revision)
    .select("asset_path")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw conflict();
  if (remove) await discard(sb, data.asset_path);
}
