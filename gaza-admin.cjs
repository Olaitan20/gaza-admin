// Gaza Lagos. Run from the project root with Node. No network calls or package installs.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const root = process.cwd();
const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n?/g, "\n");
const exists = (p) => fs.existsSync(p);
const apply = process.argv.includes("--apply");
const project = "admin";
const changes = new Map();
function stop(msg) {
  throw Error(msg + " No files were changed.");
}
if (
  !exists("package.json") ||
  !exists(
    project === "admin" ? "src/app/Reservations.tsx" : "src/app/menu/page.tsx",
  )
)
  stop("Open the Gaza Lagos " + project + " folder with package.json.");
function plan(p, text) {
  const full = path.resolve(p);
  let parent = full;
  while (!exists(parent)) parent = path.dirname(parent);
  if (
    !fs.realpathSync(parent).startsWith(fs.realpathSync(root) + path.sep) &&
    fs.realpathSync(parent) !== fs.realpathSync(root)
  )
    stop("Unexpected link at " + p);
  if (!exists(p) || read(p).trim() !== text.trim())
    changes.set(p, text.trimEnd() + "\n");
}
const types = "src/lib/types.ts";
const current = read(types);
const group =
  /export\s+const\s+MENU_CATEGORIES\s*=\s*\[([\s\S]*?)\]\s*as const\s*;?/;
if (!group.test(current)) stop("Could not find MENU_CATEGORIES in " + types);
const categories =
  'export const MENU_CATEGORIES = [\n  "Tequila", "Whiskey", "Champagne", "Soft and Juice", "Cognac", "Shisha",\n  "Bottles", "Spirits", "Wines", "Cocktails", "Beer", "Soft drinks", "Bottle service",\n] as const;';
const previous = [...current.match(group)[1].matchAll(/["']([^"']+)["']/g)].map(
  (m) => m[1],
);
if (previous.some((c) => !categories.includes(JSON.stringify(c))))
  stop("A custom category needs manual merging in " + types);
plan(
  types,
  current.replace(group, () => categories),
);
{
  const file = "src/app/Reservations.tsx";
  const before = 'Status changes are internal.{" "}',
    after =
      '{e.kind === "rsvp" ? "Status changes are internal." : "Guests can check this decision with their reference and number. WhatsApp messages are manual."}{" "}';
  const text = read(file);
  if (!text.includes(after) && text.includes(before))
    plan(
      file,
      text.replace(before, () => after),
    );
}
{
  const file = "src/app/Content.tsx";
  const before =
      "Publishing the first item replaces Coming Soon with the club homepage. Hiding all items\n          brings it back.",
    after =
      '{kind === "item" ? "Publish to update the guest price list. Enter whole naira without commas." : "Publish to show this on the visitor page. Hide it to remove it from the live list."}';
  const text = read(file);
  if (!text.includes(after) && text.includes(before))
    plan(
      file,
      text.replace(before, () => after),
    );
}

for (const [p] of changes)
  console.log((exists(p) ? "Update  " : "Create  ") + p);
if (!changes.size) {
  console.log("Already up to date.");
  process.exit(0);
}
if (!apply) {
  console.log("Preview only. Run again with --apply to write these changes.");
  process.exit(0);
}
const backup = fs.mkdtempSync(
  path.join(path.dirname(root), "gaza-" + project + "-backup-"),
);
for (const [p] of changes) {
  if (!exists(p)) continue;
  const copy = path.join(backup, p);
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.copyFileSync(p, copy);
}
fs.writeFileSync(
  path.join(backup, "new-files.txt"),
  [...changes.keys()].filter((p) => !exists(p)).join("\n"),
);
console.log("Original files saved in " + backup);
for (const [p, text] of changes) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, "utf8");
}
console.log(
  "Updated " + changes.size + " files in " + project + ". Restart this app.",
);
