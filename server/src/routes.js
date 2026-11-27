// Content API.
//
// Public (read-only, used by the site):
//   GET  /api/albums                -> [{ id, slug, title, subtitle, cover, preview, hasPage }]  (music page order)
//   GET  /api/albums/:slug          -> full album for its page
//   GET  /api/credits               -> { sections, posters }
//
// Editor (Authorization: Bearer <token> from /api/editor/login):
//   POST   /api/editor/login        { password, code } -> { token, user, expiresAt }
//   GET    /api/editor/session      -> { user, expiresAt }
//   GET    /api/editor/albums       -> every album, hidden ones included
//   POST   /api/editor/albums       -> create
//   PUT    /api/editor/albums/:id   { album, version } -> update (409 if someone saved since `version`)
//   DELETE /api/editor/albums/:id
//   PUT    /api/editor/album-order  { ids }
//   GET    /api/editor/credits
//   PUT    /api/editor/credits      { credits, version }
//   POST   /api/editor/upload?kind=images|audio   multipart, one field "file" -> { object, contentType, size }

const express = require("express");
const crypto = require("crypto");
const path = require("path");
const Busboy = require("busboy");
const { bucket } = require("./firebase");
const content = require("./content");
const { login, requireEditor } = require("./auth");

const router = express.Router();
const json = express.json({ limit: "1mb" });

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---- public ---------------------------------------------------------------------
router.get(
  "/api/albums",
  wrap(async (req, res) => {
    res.set("Cache-Control", "no-cache");
    res.json(await content.publicAlbumList());
  }),
);

router.get(
  "/api/albums/:slug",
  wrap(async (req, res) => {
    const album = await content.publicAlbum(String(req.params.slug).toLowerCase());
    if (!album) return res.status(404).json({ error: "Album not found" });
    res.set("Cache-Control", "no-cache");
    res.json(album);
  }),
);

router.get(
  "/api/credits",
  wrap(async (req, res) => {
    res.set("Cache-Control", "no-cache");
    res.json(await content.publicCredits());
  }),
);

// ---- editor: session ------------------------------------------------------------------
router.post("/api/editor/login", json, (req, res) => {
  const { password, code } = req.body || {};
  const result = login(typeof password === "string" ? password : "", typeof code === "string" ? code : "", req.ip);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

router.use("/api/editor", requireEditor);
router.use("/api/editor", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/api/editor/session", (req, res) => res.json(req.editor));

// ---- editor: albums --------------------------------------------------------------------
router.get(
  "/api/editor/albums",
  wrap(async (req, res) => res.json(await content.allAlbums())),
);

router.post(
  "/api/editor/albums",
  json,
  wrap(async (req, res) => res.status(201).json(await content.createAlbum(req.body && req.body.album, req.editor.user))),
);

router.put(
  "/api/editor/albums/:id",
  json,
  wrap(async (req, res) => {
    const { album, version } = req.body || {};
    res.json(await content.updateAlbum(req.params.id, album, typeof version === "number" ? version : null, req.editor.user));
  }),
);

router.delete(
  "/api/editor/albums/:id",
  wrap(async (req, res) => {
    await content.deleteAlbum(req.params.id);
    res.status(204).end();
  }),
);

router.put(
  "/api/editor/album-order",
  json,
  wrap(async (req, res) => {
    await content.reorderAlbums(req.body && req.body.ids);
    res.json(await content.allAlbums());
  }),
);

// ---- editor: credits --------------------------------------------------------------------
router.get(
  "/api/editor/credits",
  wrap(async (req, res) => res.json(await content.editorCredits())),
);

router.put(
  "/api/editor/credits",
  json,
  wrap(async (req, res) => {
    const { credits, version } = req.body || {};
    res.json(await content.saveCredits(credits, typeof version === "number" ? version : null, req.editor.user));
  }),
);

// ---- editor: uploads ----------------------------------------------------------------------
const UPLOAD_RULES = {
  images: {
    maxBytes: 20 * 1024 * 1024,
    types: { "image/webp": ".webp", "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/avif": ".avif" },
  },
  audio: {
    maxBytes: 300 * 1024 * 1024,
    types: {
      "audio/mpeg": ".mp3",
      "audio/mp3": ".mp3",
      "audio/mp4": ".m4a",
      "audio/x-m4a": ".m4a",
      "audio/aac": ".aac",
      "audio/wav": ".wav",
      "audio/x-wav": ".wav",
      "audio/wave": ".wav",
      "audio/ogg": ".ogg",
      "audio/flac": ".flac",
      "audio/x-flac": ".flac",
    },
  },
};

/** Keeps the original name readable but safe as a storage path segment. */
function safeName(filename, ext) {
  const base = path
    .basename(String(filename || "upload"), path.extname(String(filename || "")))
    .normalize("NFKD")
    .replace(/[^\w .()+-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${base || "upload"}${ext}`;
}

router.post("/api/editor/upload", (req, res, next) => {
  const kind = req.query.kind;
  const rules = UPLOAD_RULES[kind];
  if (!rules) return res.status(400).json({ error: "kind must be images or audio" });

  let bb;
  try {
    bb = Busboy({ headers: req.headers, limits: { files: 1, fileSize: rules.maxBytes, fields: 0 } });
  } catch {
    return res.status(400).json({ error: "Expected a file upload." });
  }

  let handled = false;
  let fileSeen = false;
  const finish = (status, body) => {
    if (handled) return;
    handled = true;
    res.status(status).json(body);
  };

  bb.on("file", (field, stream, info) => {
    fileSeen = true;
    const ext = rules.types[String(info.mimeType || "").toLowerCase()];
    if (field !== "file" || !ext) {
      stream.resume();
      return finish(415, {
        error: kind === "images" ? "Album art must be a WebP, JPEG, PNG, GIF or AVIF image." : "Audio must be MP3, M4A, AAC, WAV, OGG or FLAC.",
      });
    }
    const object = `${kind}/uploads/${new Date().toISOString().slice(0, 10)}-${crypto.randomBytes(4).toString("hex")}-${safeName(info.filename, ext)}`;
    const file = bucket.file(object);
    const out = file.createWriteStream({
      resumable: kind === "audio",
      metadata: { contentType: info.mimeType, cacheControl: "private, max-age=0" },
    });
    let size = 0;
    let tooBig = false;
    stream.on("data", (chunk) => (size += chunk.length));
    stream.on("limit", () => {
      tooBig = true;
      out.destroy(new Error("file too large"));
    });
    out.on("error", (err) => {
      file.delete({ ignoreNotFound: true }).catch(() => {});
      if (tooBig) return finish(413, { error: `That file is too large (at most ${rules.maxBytes / 1024 / 1024} MB).` });
      console.error("upload failed:", err.message);
      finish(502, { error: "The upload did not reach storage. Try again." });
    });
    out.on("finish", () => {
      if (tooBig) return;
      console.log(`upload by ${req.editor.user}: ${object} (${size} bytes)`);
      finish(201, { object, contentType: info.mimeType, size });
    });
    stream.pipe(out);
  });
  bb.on("error", (err) => next(err));
  bb.on("close", () => {
    if (!fileSeen) finish(400, { error: "No file was sent." });
  });
  req.pipe(bb);
});

module.exports = router;
