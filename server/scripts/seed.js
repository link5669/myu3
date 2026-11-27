// Loads the content that used to be hard-coded in the site (scripts/legacy-data.json, made by
// extract-legacy.js) into Firestore. Run once from server/:
//
//   node scripts/seed.js            refuses if Firestore already has albums or credits
//   node scripts/seed.js --force    replaces every album and the credits page with the legacy content
//
// Every record goes through the same validation as an editor save.

const path = require("path");
const fs = require("fs");
const { FieldValue } = require("firebase-admin/firestore");
const { db, albumsCol, creditsDoc, validateAlbum, validateCredits } = require("../src/content");

const data = JSON.parse(fs.readFileSync(path.join(__dirname, "legacy-data.json"), "utf8"));
const force = process.argv.includes("--force");

const slugify = (s) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const sameRef = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

function albumRecord(a) {
  return validateAlbum({
    title: a.title,
    slug: a.slug || slugify(a.gridTitle || a.title),
    subtitle: a.subtitle,
    visible: true,
    hasPage: a.hasPage,
    cover: a.cover,
    // only kept when the album page shows different art from the music page
    pageCover: a.pageCover && !sameRef(a.pageCover, a.cover) ? a.pageCover : null,
    preview: a.preview,
    tracks: a.tracks,
    credits: a.credits.map((c) => (c.type ? c : { type: "credit", role: c.role, name: c.name })),
    synopsis: a.synopsis,
    socials: a.socials,
  });
}

(async () => {
  const [existingAlbums, existingCredits] = await Promise.all([albumsCol.get(), creditsDoc.get()]);
  if ((!existingAlbums.empty || existingCredits.exists) && !force) {
    console.log(
      `Firestore already has ${existingAlbums.size} albums${existingCredits.exists ? " and the credits page" : ""}. ` +
        "Nothing was written. Run with --force to replace them with the legacy content.",
    );
    process.exit(1);
  }

  const records = data.albums.map((a, order) => ({ ...albumRecord(a), order }));
  const credits = validateCredits(data.credits);

  const slugs = new Set();
  for (const r of records) {
    if (slugs.has(r.slug)) throw new Error(`duplicate slug ${r.slug}`);
    slugs.add(r.slug);
  }

  const batch = db.batch();
  existingAlbums.docs.forEach((d) => batch.delete(d.ref));
  const now = FieldValue.serverTimestamp();
  for (const r of records) {
    batch.set(albumsCol.doc(), { ...r, createdAt: now, updatedAt: now, updatedBy: "Import" });
  }
  batch.set(creditsDoc, { ...credits, updatedAt: now, updatedBy: "Import" });
  await batch.commit();

  console.log(`Wrote ${records.length} albums (${records.filter((r) => r.hasPage).length} with pages) and the credits page.`);
  process.exit(0);
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
