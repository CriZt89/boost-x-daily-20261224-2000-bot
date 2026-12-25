// Boost-X entry carrier: validates POSTS.json and copies it to /output.
// The posts themselves live on X; this program is the deterministic
// deliverable the bounty runner executes twice and compares byte for byte.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "POSTS.json");
const raw = readFileSync(source, "utf8");
const data: unknown = JSON.parse(raw);

function fail(message: string): never {
  console.error(`POSTS.json invalid: ${message}`);
  process.exit(1);
}

if (typeof data !== "object" || data === null || Array.isArray(data)) {
  fail("root must be an object");
}
const posts = (data as { posts?: unknown }).posts;
if (!Array.isArray(posts)) fail("posts must be an array");
if (posts.length > 4) fail("at most 4 posts allowed");

const ENTRY_HANDLE = "skiwmp";
const seen = new Set<string>();
const seenIds = new Set<string>();
let previousId: bigint | null = null;
for (const post of posts) {
  if (typeof post !== "string") fail("every post must be a string URL");
  let url: URL;
  try {
    url = new URL(post);
  } catch {
    fail(`not a URL: ${post}`);
  }
  if (url.protocol !== "https:" || url.hostname !== "x.com") {
    fail(`post must be an https x.com URL: ${post}`);
  }
  if (url.search !== "" || url.hash !== "") {
    fail(`post URL must be clean, no query or fragment: ${post}`);
  }
  const match = /^\/([A-Za-z0-9_]+)\/status\/(\d+)$/.exec(url.pathname);
  if (!match) fail(`not an X status URL: ${post}`);
  const [, handle, statusId] = match;
  if (handle.toLowerCase() !== ENTRY_HANDLE) {
    fail(`post must come from @${ENTRY_HANDLE}: ${post}`);
  }
  if (statusId.length < 10) fail(`status id looks too short: ${post}`);
  if (seen.has(post)) fail(`duplicate post: ${post}`);
  if (seenIds.has(statusId)) fail(`duplicate status id: ${statusId}`);
  // Deterministic order: status ids must be strictly ascending so the
  // carrier file has exactly one canonical arrangement.
  const numericId = BigInt(statusId);
  if (previousId !== null && numericId <= previousId) {
    fail(`posts must be sorted ascending by status id: ${post}`);
  }
  previousId = numericId;
  seen.add(post);
  seenIds.add(statusId);
}

const outDir = process.env.OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
copyFileSync(source, join(outDir, "POSTS.json"));
console.log(`boost-x entry: ${posts.length} post(s) copied to ${outDir}/POSTS.json`);
