// Site content in Firestore: albums (collection "albums") and the credits page (doc "site/credits").
// Everything the editor sends is validated here; nothing else in Firestore is reachable from the API.

const { getFirestore, FieldValue } = require("firebase-admin/firestore");
require("./firebase"); // initialises the Firebase app

const db = getFirestore();
const albumsCol = db.collection("albums");
const creditsDoc = db.collection("site").doc("credits");

// ---- validation -------------------------------------------------------------------
class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}
const fail = (msg) => {
  throw new ValidationError(msg);
};

const SOCIAL_KINDS = ["appleMusic", "spotify", "youtube", "soundcloud", "bandcamp", "steam", "itch", "website"];

function str(v, field, max, { required = false } = {}) {
  if (v === undefined || v === null) v = "";
  if (typeof v !== "string") fail(`${field} must be text.`);
  const s = v.trim();
  if (required && !s) fail(`${field} is required.`);
  if (s.length > max) fail(`${field} is too long (at most ${max} characters).`);
  return s;
}

function httpUrl(v, field) {
  const s = str(v, field, 2000, { required: true });
  let u;
  try {
    u = new URL(s);
  } catch {
    fail(`${field} is not a valid link.`);
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") fail(`${field} must start with https://`);
  return s;
}

/** A media reference: { object: "images/…" | "audio/…" } in our bucket, or { url } elsewhere. */
function mediaRef(v, field, kind) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "object") fail(`${field} is invalid.`);
  if (v.object !== undefined) {
    const o = str(v.object, field, 500, { required: true });
    const segs = o.split("/");
    if (segs[0] !== kind || segs.length < 2 || segs.some((s) => !s || s === "." || s === "..")) fail(`${field} is invalid.`);
    return { object: o };
  }
  if (v.url !== undefined) return { url: httpUrl(v.url, field) };
  fail(`${field} is invalid.`);
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function list(v, field, max) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) fail(`${field} must be a list.`);
  if (v.length > max) fail(`${field} has too many entries (at most ${max}).`);
  return v;
}

function validateAlbum(input) {
  if (!input || typeof input !== "object") fail("Album data is missing.");
  const title = str(input.title, "Title", 200, { required: true });
  const slug = str(input.slug, "Page address", 80, { required: true }).toLowerCase();
  if (!SLUG_RE.test(slug)) fail("Page address may only use lowercase letters, numbers and single hyphens.");

  return {
    title,
    slug,
    subtitle: str(input.subtitle, "Subtitle", 300),
    visible: input.visible !== false,
    hasPage: input.hasPage !== false,
    cover: mediaRef(input.cover, "Album art", "images"),
    pageCover: mediaRef(input.pageCover, "Album page art", "images"),
    preview: mediaRef(input.preview, "Music preview", "audio"),
    tracks: list(input.tracks, "Tracks", 150).map((t, i) => ({
      title: str(t && t.title, `Track ${i + 1} title`, 300, { required: true }),
      length: str(t && t.length, `Track ${i + 1} length`, 12),
      audio: mediaRef(t && t.audio, `Track ${i + 1} audio`, "audio"),
    })),
    credits: list(input.credits, "Credits", 400).map((c, i) => {
      const type = c && c.type;
      if (type === "break") return { type: "break" };
      if (type === "heading") return { type: "heading", text: str(c.text, `Credit ${i + 1} heading`, 300, { required: true }) };
      if (type === "credit" || type === undefined) {
        const role = str(c && c.role, `Credit ${i + 1} title`, 400);
        const name = str(c && c.name, `Credit ${i + 1} name`, 600);
        if (!role && !name) fail(`Credit ${i + 1} is empty.`);
        return { type: "credit", role, name };
      }
      fail(`Credit ${i + 1} has an unknown type.`);
    }),
    synopsis: str(input.synopsis, "Synopsis", 20000),
    socials: list(input.socials, "Links", 20).map((s, i) => {
      const kind = s && s.kind;
      if (!SOCIAL_KINDS.includes(kind)) fail(`Link ${i + 1} has an unknown type.`);
      return { kind, url: httpUrl(s.url, `Link ${i + 1}`) };
    }),
  };
}

function validateCredits(input) {
  if (!input || typeof input !== "object") fail("Credits data is missing.");
  return {
    sections: list(input.sections, "Sections", 50).map((s, i) => {
      const n = i + 1;
      const level = s && s.level === 2 ? 2 : 1;
      return {
        heading: str(s && s.heading, `Section ${n} heading`, 200, { required: true }),
        level,
        items: list(s && s.items, `Section ${n} entries`, 500).map((it, j) => {
          const where = `Section ${n}, entry ${j + 1}`;
          const type = it && it.type;
          if (type === "break") return { type: "break" };
          if (type === "group") return { type: "group", text: str(it.text, `${where}`, 300, { required: true }) };
          if (type === "text") return { type: "text", text: str(it.text, `${where}`, 2000, { required: true }) };
          if (type === "credit") {
            return {
              type: "credit",
              title: str(it.title, `${where} title`, 400, { required: true }),
              detail: str(it.detail, `${where} details`, 600),
            };
          }
          fail(`${where} has an unknown type.`);
        }),
      };
    }),
    posters: list(input.posters, "Posters", 60).map((p, i) => ({
      side: p && p.side === "right" ? "right" : "left",
      image: mediaRef(p && p.image, `Poster ${i + 1} image`, "images"),
      title: str(p && p.title, `Poster ${i + 1} title`, 300),
      caption: str(p && p.caption, `Poster ${i + 1} caption`, 2000),
    })),
  };
}

// ---- serialisation ----------------------------------------------------------------
const millis = (ts) => (ts && typeof ts.toMillis === "function" ? ts.toMillis() : null);

function albumOut(doc) {
  const d = doc.data();
  return {
    id: doc.id,
    title: d.title,
    slug: d.slug,
    subtitle: d.subtitle || "",
    visible: d.visible !== false,
    hasPage: d.hasPage !== false,
    order: d.order ?? 0,
    cover: d.cover || null,
    pageCover: d.pageCover || null,
    preview: d.preview || null,
    tracks: d.tracks || [],
    credits: d.credits || [],
    synopsis: d.synopsis || "",
    socials: d.socials || [],
    updatedAt: millis(d.updatedAt),
    updatedBy: d.updatedBy || null,
  };
}

const summary = (a) => ({
  id: a.id,
  slug: a.slug,
  title: a.title,
  subtitle: a.subtitle,
  cover: a.cover,
  preview: a.preview,
  hasPage: a.hasPage,
});

// ---- public reads (cached; every write clears the cache) ------------------------------
const CACHE_MS = 60 * 1000;
let cache = {};
const cached = async (key, load) => {
  const hit = cache[key];
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = await load();
  cache[key] = { value, at: Date.now() };
  return value;
};
const clearCache = () => {
  cache = {};
};

async function allAlbums() {
  const snap = await albumsCol.orderBy("order").get();
  return snap.docs.map(albumOut);
}

const publicAlbums = () => cached("albums", async () => (await allAlbums()).filter((a) => a.visible));

async function publicAlbumList() {
  return (await publicAlbums()).map(summary);
}

async function publicAlbum(slug) {
  const a = (await publicAlbums()).find((x) => x.slug === slug && x.hasPage);
  if (!a) return null;
  const { updatedBy, visible, order, ...rest } = a;
  return rest;
}

function creditsOut(snap) {
  if (!snap.exists) return { sections: [], posters: [], updatedAt: null, updatedBy: null };
  const d = snap.data();
  return {
    sections: d.sections || [],
    posters: d.posters || [],
    updatedAt: millis(d.updatedAt),
    updatedBy: d.updatedBy || null,
  };
}

const publicCredits = () =>
  cached("credits", async () => {
    const { updatedBy, ...rest } = creditsOut(await creditsDoc.get());
    return rest;
  });

// ---- editor writes ----------------------------------------------------------------
class ConflictError extends Error {
  constructor(message) {
    super(message);
    this.status = 409;
  }
}

async function assertSlugFree(slug, exceptId) {
  const snap = await albumsCol.where("slug", "==", slug).get();
  if (snap.docs.some((d) => d.id !== exceptId)) fail(`Another album already uses the page address "${slug}".`);
}

async function createAlbum(input, user) {
  const data = validateAlbum(input);
  await assertSlugFree(data.slug);
  // New albums go first on the music page, where the newest releases are today.
  const first = await albumsCol.orderBy("order").limit(1).get();
  const order = first.empty ? 0 : (first.docs[0].data().order ?? 0) - 1;
  const ref = await albumsCol.add({
    ...data,
    order,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: user,
  });
  clearCache();
  return albumOut(await ref.get());
}

/** `version` is the updatedAt the editor loaded; a newer one means someone else saved first. */
async function updateAlbum(id, input, version, user) {
  const data = validateAlbum(input);
  await assertSlugFree(data.slug, id);
  const ref = albumsCol.doc(id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      const e = new Error("This album no longer exists.");
      e.status = 404;
      throw e;
    }
    const current = snap.data();
    if (version != null && millis(current.updatedAt) !== version) {
      throw new ConflictError(
        `${current.updatedBy || "Someone"} saved changes to this album after you opened it. Reload it to see their version.`,
      );
    }
    tx.update(ref, { ...data, updatedAt: FieldValue.serverTimestamp(), updatedBy: user });
  });
  clearCache();
  return albumOut(await ref.get());
}

async function deleteAlbum(id) {
  await albumsCol.doc(id).delete();
  clearCache();
}

async function reorderAlbums(ids) {
  if (!Array.isArray(ids) || ids.some((x) => typeof x !== "string")) fail("Order must be a list of album ids.");
  const snap = await albumsCol.get();
  const existing = new Set(snap.docs.map((d) => d.id));
  if (ids.length !== existing.size || ids.some((id) => !existing.has(id))) {
    throw new ConflictError("The album list changed since you loaded it. Reload and try again.");
  }
  const batch = db.batch();
  ids.forEach((id, i) => batch.update(albumsCol.doc(id), { order: i }));
  await batch.commit();
  clearCache();
}

async function editorCredits() {
  return creditsOut(await creditsDoc.get());
}

async function saveCredits(input, version, user) {
  const data = validateCredits(input);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(creditsDoc);
    if (snap.exists && version != null && millis(snap.data().updatedAt) !== version) {
      throw new ConflictError(
        `${snap.data().updatedBy || "Someone"} saved the credits page after you opened it. Reload it to see their version.`,
      );
    }
    tx.set(creditsDoc, { ...data, updatedAt: FieldValue.serverTimestamp(), updatedBy: user });
  });
  clearCache();
  return creditsOut(await creditsDoc.get());
}

module.exports = {
  db,
  albumsCol,
  creditsDoc,
  validateAlbum,
  validateCredits,
  publicAlbumList,
  publicAlbum,
  publicCredits,
  allAlbums,
  createAlbum,
  updateAlbum,
  deleteAlbum,
  reorderAlbums,
  editorCredits,
  saveCredits,
  clearCache,
  SOCIAL_KINDS,
};
