// Uploads converted media to Firebase Storage. Served to the site only via the Express backend.
//   <repo>/webp-export/**.webp -> images/<rel path>
//   <repo>/audio-export/*      -> audio/<name>     (files listed in audio-export/manifest.tsv)
//
// Usage (from server/):  npm run upload [-- images|audio|revoke-tokens]
// Objects are stored WITHOUT Firebase download tokens, so there are no public token URLs.
// `revoke-tokens` strips tokens from objects uploaded earlier.

const path = require("path");
const fs = require("fs");
const { bucket } = require("../src/firebase");

const REPO = path.join(__dirname, "..", "..");
const CONTENT_TYPES = { ".webp": "image/webp", ".mp3": "audio/mpeg", ".m4a": "audio/mp4" };

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith(".webp") ? [p] : [];
  });
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); }));
}

async function upload(file, objectPath) {
  await bucket.upload(file, {
    destination: objectPath,
    resumable: fs.statSync(file).size > 5 * 1024 * 1024,
    metadata: {
      contentType: CONTENT_TYPES[path.extname(file).toLowerCase()],
      cacheControl: "private, max-age=0",
      metadata: { firebaseStorageDownloadTokens: null },
    },
  });
  console.log("uploaded", objectPath);
}

async function uploadImages() {
  const dir = path.join(REPO, "webp-export");
  await pool(walk(dir), 6, (f) => upload(f, "images/" + path.relative(dir, f).split(path.sep).join("/")));
}

async function uploadAudio() {
  const dir = path.join(REPO, "audio-export");
  const names = new Set(
    fs.readFileSync(path.join(dir, "manifest.tsv"), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t")[1])
  );
  await pool([...names], 4, (n) => upload(path.join(dir, n), "audio/" + n));
}

async function revokeTokens() {
  const [files] = await bucket.getFiles();
  let n = 0;
  await pool(files, 8, async (f) => {
    if (f.metadata.metadata?.firebaseStorageDownloadTokens) {
      await f.setMetadata({ metadata: { firebaseStorageDownloadTokens: null } });
      n++;
    }
  });
  console.log(`removed download tokens from ${n} of ${files.length} objects`);
}

(async () => {
  const which = process.argv[2];
  if (which === "revoke-tokens") return revokeTokens();
  if (!which || which === "images") await uploadImages();
  if (!which || which === "audio") await uploadAudio();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
