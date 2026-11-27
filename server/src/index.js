// Media backend: streams images and audio from Firebase Storage so the frontend
// never needs Firebase credentials, download tokens or the bucket name.
//
//   GET /api/health                 -> { ok: true }
//   GET /api/media/:kind            -> [{ path, size, contentType, updated }]   kind = images | audio
//   GET /media/:kind/<object path>  -> file bytes (supports Range for audio seeking, ETag/304)
//   /api/albums, /api/credits, /api/editor/*  -> site content and the editor (see routes.js)

// @google-cloud/storage's HTTP layer (teeny-request) attaches 11+ listeners to each download stream,
// tripping Node's default limit of 10 on every request. Memory is flat under load, so it's not a leak.
require("events").EventEmitter.defaultMaxListeners = 20;

const express = require("express");
const cors = require("cors");
const { bucket } = require("./firebase");
const contentRoutes = require("./routes");

const PORT = Number(process.env.PORT) || 4000;
const KINDS = new Set(["images", "audio"]);
const CACHE_MAX_AGE = Number(process.env.MEDIA_CACHE_SECONDS) || 86400; // browser/CDN cache for media
const META_TTL_MS = 10 * 60 * 1000; // server-side cache of object metadata

const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:3000")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
    methods: ["GET", "HEAD", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
    exposedHeaders: ["Content-Length", "Content-Range", "Accept-Ranges", "ETag"],
  })
);

// ---- metadata cache -------------------------------------------------------
const metaCache = new Map();
async function getMeta(objectPath) {
  const hit = metaCache.get(objectPath);
  if (hit && Date.now() - hit.at < META_TTL_MS) return hit.meta;
  const [meta] = await bucket.file(objectPath).getMetadata();
  metaCache.set(objectPath, { meta, at: Date.now() });
  return meta;
}

let listCache = {};
async function listKind(kind) {
  const hit = listCache[kind];
  if (hit && Date.now() - hit.at < META_TTL_MS) return hit.items;
  const [files] = await bucket.getFiles({ prefix: kind + "/" });
  const items = files
    .filter((f) => !f.name.endsWith("/"))
    .map((f) => ({
      path: f.name.slice(kind.length + 1),
      size: Number(f.metadata.size),
      contentType: f.metadata.contentType,
      updated: f.metadata.updated,
    }));
  listCache[kind] = { items, at: Date.now() };
  return items;
}

// ---- helpers ----------------------------------------------------------------
function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || "");
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start, end;
  if (m[1] === "") {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start > end || start >= size) return "invalid";
  return { start, end };
}

function isNotFound(err) {
  return err && (err.code === 404 || err.code === "404");
}

// ---- routes -----------------------------------------------------------------
app.get("/api/health", (req, res) => res.json({ ok: true }));

app.get("/api/media/:kind", async (req, res, next) => {
  if (!KINDS.has(req.params.kind)) return res.status(404).json({ error: "Unknown media kind" });
  try {
    res.set("Cache-Control", "public, max-age=300");
    res.json(await listKind(req.params.kind));
  } catch (err) {
    next(err);
  }
});

app.get("/media/:kind/*objectPath", async (req, res, next) => {
  const { kind } = req.params;
  const rel = [].concat(req.params.objectPath).join("/");
  if (!KINDS.has(kind) || !rel || rel.split("/").some((seg) => seg === ".." || seg === "." || seg === "")) {
    return res.status(404).end();
  }
  const objectPath = `${kind}/${rel}`;

  let meta;
  try {
    meta = await getMeta(objectPath);
  } catch (err) {
    if (isNotFound(err)) return res.status(404).end();
    return next(err);
  }

  const size = Number(meta.size);
  const etag = `"${meta.md5Hash || meta.generation}"`;
  res.set({
    "Content-Type": meta.contentType || "application/octet-stream",
    "Cache-Control": `public, max-age=${CACHE_MAX_AGE}`,
    "Accept-Ranges": "bytes",
    ETag: etag,
    "Last-Modified": new Date(meta.updated).toUTCString(),
  });

  if (req.headers["if-none-match"] === etag) return res.status(304).end();

  const range = req.headers.range ? parseRange(req.headers.range, size) : null;
  if (range === "invalid") {
    res.set("Content-Range", `bytes */${size}`);
    return res.status(416).end();
  }

  const opts = { validation: false };
  if (range) {
    opts.start = range.start;
    opts.end = range.end;
    res.status(206).set({
      "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
      "Content-Length": String(range.end - range.start + 1),
    });
  } else {
    res.status(200).set("Content-Length", String(size));
  }

  if (req.method === "HEAD") return res.end();

  const stream = bucket.file(objectPath).createReadStream(opts);
  stream.on("error", (err) => {
    console.error(`stream error ${objectPath}:`, err.message);
    if (!res.headersSent) res.status(502).end();
    else res.destroy(err);
  });
  // Stop downloading from storage when the visitor goes away. The storage library pipes its response
  // into `stream` right after emitting "response", and piping into an already-destroyed stream throws
  // outside any handler (crashing the server), so a visitor who leaves before that point is only
  // acted on once the response has arrived.
  let responded = false;
  let clientGone = false;
  stream.on("response", () => {
    responded = true;
    if (clientGone) setImmediate(() => stream.destroy());
  });
  res.on("close", () => {
    if (res.writableFinished) return;
    clientGone = true;
    if (responded) stream.destroy();
  });
  stream.pipe(res);
});

app.use(contentRoutes);

app.use((req, res) => res.status(404).json({ error: "Not found" }));

// Never leak internals (stack traces, bucket names) to clients.
app.use((err, req, res, _next) => {
  // Validation and conflict errors carry a status and a message written for the editor.
  if (err.status && err.status < 500) {
    if (!res.headersSent) res.status(err.status).json({ error: err.expose === false ? "Bad request" : err.message });
    return;
  }
  console.error(err);
  if (!res.headersSent) res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => console.log(`media server listening on http://localhost:${PORT}`));
