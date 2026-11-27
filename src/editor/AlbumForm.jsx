// Create or edit one album.
import { useEffect, useMemo, useRef, useState } from "react";
import AlbumView from "../components/AlbumView";
import { SOCIAL_KINDS } from "../components/SocialLinks";
import { createAlbum, deleteAlbum, updateAlbum } from "../api";
import {
  Checkbox,
  MediaField,
  RowControls,
  TextField,
  audioDuration,
  insertAt,
  moveItem,
  removeAt,
  replaceAt,
  slugify,
  stripKeys,
  titleFromFilename,
  uid,
  useEditor,
  useUnsavedWarning,
  useUpload,
  withKeys,
} from "./fields";

export const EMPTY_ALBUM = {
  title: "",
  slug: "",
  subtitle: "",
  visible: true,
  hasPage: true,
  cover: null,
  pageCover: null,
  preview: null,
  tracks: [],
  credits: [],
  synopsis: "",
  socials: [],
};

/** Album from the API -> form state (rows get keys). */
const toForm = (a) => ({
  ...EMPTY_ALBUM,
  ...a,
  tracks: withKeys(a.tracks),
  credits: withKeys(a.credits),
  socials: withKeys(a.socials),
});

/** Form state -> what the API stores. */
const fromForm = (f) => ({
  title: f.title,
  slug: f.slug,
  subtitle: f.subtitle,
  visible: f.visible,
  hasPage: f.hasPage,
  cover: f.cover,
  pageCover: f.pageCover,
  preview: f.preview,
  tracks: stripKeys(f.tracks),
  credits: stripKeys(f.credits),
  synopsis: f.synopsis,
  socials: stripKeys(f.socials),
});

// ---- tracks ------------------------------------------------------------------------------
function TrackRow({ track, index, count, onChange, onMove, onRemove }) {
  const readLength = async (file) => {
    const length = await audioDuration(file);
    const patch = {};
    if (length) patch.length = length;
    if (!track.title) patch.title = titleFromFilename(file.name);
    if (Object.keys(patch).length) onChange(index, patch);
  };
  return (
    <div className="ed-card">
      <div className="ed-row">
        <span className="ed-row-num">{index + 1}.</span>
        <input
          className="ed-input ed-grow"
          aria-label={`Track ${index + 1} title`}
          placeholder="Track title"
          value={track.title}
          onChange={(e) => onChange(index, { title: e.target.value })}
        />
        <input
          className="ed-input"
          style={{ width: "5.5rem", flex: "none" }}
          aria-label={`Track ${index + 1} length`}
          placeholder="0:00"
          value={track.length}
          onChange={(e) => onChange(index, { length: e.target.value })}
        />
        <RowControls index={index} count={count} onMove={onMove} onRemove={onRemove} removeLabel="Remove track" />
      </div>
      <div style={{ margin: "0.6rem 0 0 2.3rem" }}>
        <MediaField
          compact
          kind="audio"
          optional={false}
          value={track.audio}
          onChange={(audio) => onChange(index, { audio })}
          onFile={readLength}
        />
        {!track.audio && <span className="ed-hint">Upload this track's audio. Tracks without audio are not shown.</span>}
      </div>
    </div>
  );
}

/** "Add tracks from files…": one new track per file, uploaded one after another. */
function BulkTrackUpload({ onAdd, onPatch }) {
  const [state, start] = useUpload("audio");
  const [queue, setQueue] = useState(null); // { done, total }
  const input = useRef(null);

  const pick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setQueue({ done: 0, total: files.length });
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const key = uid();
      onAdd({ _key: key, title: titleFromFilename(file.name), length: await audioDuration(file), audio: null });
      const res = await start(file);
      if (res) onPatch(key, { audio: { object: res.object } });
      setQueue({ done: i + 1, total: files.length });
    }
    setQueue(null);
  };

  return (
    <>
      <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac" multiple hidden onChange={pick} />
      <button type="button" className="ed-btn" disabled={!!queue} onClick={() => input.current.click()}>
        Add tracks from files…
      </button>
      {queue && (
        <span className="ed-muted ed-small">
          Uploading {queue.done + 1} of {queue.total} ({Math.round(state.progress * 100)}%)
        </span>
      )}
      {state.error && <span className="ed-error ed-small">{state.error}</span>}
    </>
  );
}

// ---- credits ------------------------------------------------------------------------------
function CreditRow({ credit, index, count, onChange, onMove, onInsert, onRemove }) {
  let body;
  if (credit.type === "break") {
    body = <div className="ed-spacer-row">Space between groups</div>;
  } else if (credit.type === "heading") {
    body = (
      <input
        className="ed-input ed-grow"
        style={{ fontWeight: "bold" }}
        aria-label="Sub-heading"
        placeholder="Sub-heading, e.g. FEATURING"
        value={credit.text}
        onChange={(e) => onChange(index, { text: e.target.value })}
      />
    );
  } else {
    body = (
      <>
        <input
          className="ed-input ed-grow"
          aria-label={`Credit ${index + 1} title`}
          placeholder="Title, e.g. Mixing Engineer:"
          value={credit.role}
          onChange={(e) => onChange(index, { role: e.target.value })}
        />
        <input
          className="ed-input ed-grow"
          style={{ color: "#B9BAB9" }}
          aria-label={`Credit ${index + 1} name`}
          placeholder="Name"
          value={credit.name}
          onChange={(e) => onChange(index, { name: e.target.value })}
        />
      </>
    );
  }
  return (
    <div className="ed-row">
      {body}
      <RowControls
        index={index}
        count={count}
        onMove={onMove}
        onInsert={(at) => onInsert(at, credit.type === "credit" ? { type: "credit", role: "", name: "" } : { type: credit.type, text: "" })}
        onRemove={onRemove}
        insertLabel="Add another below"
      />
    </div>
  );
}

// ---- social links ---------------------------------------------------------------------------
function guessKind(url) {
  const u = url.toLowerCase();
  if (u.includes("music.apple.com")) return "appleMusic";
  if (u.includes("spotify.com")) return "spotify";
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "youtube";
  if (u.includes("soundcloud.com")) return "soundcloud";
  if (u.includes("bandcamp.com")) return "bandcamp";
  if (u.includes("steampowered.com")) return "steam";
  if (u.includes("itch.io")) return "itch";
  return null;
}

function SocialRow({ link, index, count, onChange, onMove, onRemove }) {
  return (
    <div className="ed-row">
      <select
        className="ed-select"
        style={{ width: "11rem", flex: "none" }}
        aria-label={`Link ${index + 1} type`}
        value={link.kind}
        onChange={(e) => onChange(index, { kind: e.target.value })}
      >
        {SOCIAL_KINDS.map((k) => (
          <option key={k.kind} value={k.kind}>
            {k.label}
          </option>
        ))}
      </select>
      <input
        className="ed-input ed-grow"
        aria-label={`Link ${index + 1} address`}
        placeholder="https://…"
        value={link.url}
        onChange={(e) => {
          const url = e.target.value;
          const kind = guessKind(url);
          onChange(index, kind ? { url, kind } : { url });
        }}
      />
      <RowControls index={index} count={count} onMove={onMove} onRemove={onRemove} removeLabel="Remove link" />
    </div>
  );
}

// ---- the form ----------------------------------------------------------------------------------
export default function AlbumForm({ album, onSaved, onDeleted, onDirtyChange, onReload }) {
  const { token, onAuthError } = useEditor();
  const isNew = !album.id;
  const [form, setForm] = useState(() => toForm(album));
  const [saved, setSaved] = useState(() => JSON.stringify(fromForm(toForm(album))));
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [view, setView] = useState("edit");
  const [status, setStatus] = useState({ busy: false, error: "", conflict: false, message: "" });

  const payload = useMemo(() => fromForm(form), [form]);
  const dirty = JSON.stringify(payload) !== saved;
  useUnsavedWarning(dirty);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setList = (key) => (fn) => setForm((f) => ({ ...f, [key]: fn(f[key]) }));
  const tracks = setList("tracks");
  const credits = setList("credits");
  const socials = setList("socials");

  const fail = (err) => {
    if (err.status === 401) onAuthError();
    setStatus({ busy: false, error: err.message, conflict: err.status === 409, message: "" });
  };

  const save = async () => {
    if (!form.title.trim()) return setStatus({ busy: false, error: "Give the album a title first.", conflict: false, message: "" });
    setStatus({ busy: true, error: "", conflict: false, message: "" });
    try {
      const result = isNew ? await createAlbum(token, payload) : await updateAlbum(token, album.id, payload, album.updatedAt);
      setSaved(JSON.stringify(fromForm(toForm(result))));
      setStatus({ busy: false, error: "", conflict: false, message: "Saved. The site shows it now." });
      onSaved(result);
    } catch (err) {
      fail(err);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete “${album.title}”? It disappears from the site straight away, and this cannot be undone.`)) return;
    setStatus({ busy: true, error: "", conflict: false, message: "" });
    try {
      await deleteAlbum(token, album.id);
      onDeleted(album.id);
    } catch (err) {
      fail(err);
    }
  };

  const discard = () => {
    if (!window.confirm("Discard your unsaved changes to this album?")) return;
    setForm(toForm(album));
    setStatus({ busy: false, error: "", conflict: false, message: "" });
  };

  const pageUrl = `${window.location.origin}/music/${form.slug || "…"}`;

  return (
    <div>
      <div className="ed-btn-row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <div>
          <h2 className="ed-h2">{form.title || (isNew ? "New album" : "Untitled")}</h2>
          {!isNew && album.updatedBy && (
            <span className="ed-muted ed-small">
              Last saved by {album.updatedBy}
              {album.updatedAt ? ` on ${new Date(album.updatedAt).toLocaleString()}` : ""}
            </span>
          )}
        </div>
        <div className="ed-segment" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
            Edit
          </button>
          <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>
            Preview
          </button>
        </div>
      </div>

      {view === "preview" ? (
        <div className="ed-preview">
          {form.hasPage ? (
            <AlbumView album={payload} />
          ) : (
            <p className="ed-muted" style={{ padding: "0 1rem" }}>
              This album has no page of its own: it only appears on the music page.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="ed-section" style={{ borderTop: "none", paddingTop: 0 }}>
            <h3>Details</h3>
            <TextField
              label="Title"
              value={form.title}
              onChange={(title) => set(slugTouched ? { title } : { title, slug: slugify(title) })}
              placeholder="e.g. The Dream Factory"
            />
            <TextField
              label="Subtitle"
              value={form.subtitle}
              onChange={(subtitle) => set({ subtitle })}
              placeholder="e.g. Short Film / Orchestral"
              hint="Shown in italics under the title."
            />
            <TextField
              label="Page address"
              value={form.slug}
              onChange={(v) => {
                setSlugTouched(true);
                set({ slug: slugify(v) });
              }}
              hint={`The album's page: ${pageUrl}${!isNew ? " · Changing it breaks links people already have." : ""}`}
            />
            <Checkbox
              label="Show on the site"
              hint="Unticked, the album is hidden from the music page and its page, but stays here to finish later."
              checked={form.visible}
              onChange={(visible) => set({ visible })}
            />
            <Checkbox
              label="Has its own album page"
              hint="Unticked, the album only appears on the music page, with no “Learn more…” link."
              checked={form.hasPage}
              onChange={(hasPage) => set({ hasPage })}
            />
          </div>

          <div className="ed-section">
            <h3>Album art &amp; preview</h3>
            <MediaField
              label="Album art"
              kind="images"
              value={form.cover}
              onChange={(cover) => set({ cover })}
              hint="Square images look best. WebP or JPEG, under 1 MB, keeps the site fast."
            />
            <MediaField
              label="Album page art (optional)"
              kind="images"
              value={form.pageCover}
              onChange={(pageCover) => set({ pageCover })}
              hint="Only if the album's page should show different art from the music page."
            />
            <MediaField
              label="Music preview"
              kind="audio"
              value={form.preview}
              onChange={(preview) => set({ preview })}
              hint="Plays from the music page."
            />
          </div>

          {form.hasPage && (
            <>
              <div className="ed-section">
                <h3>Tracks</h3>
                <div className="ed-rows">
                  {form.tracks.map((t, i) => (
                    <TrackRow
                      key={t._key}
                      track={t}
                      index={i}
                      count={form.tracks.length}
                      onChange={(idx, patch) => tracks((l) => replaceAt(l, idx, patch))}
                      onMove={(idx, d) => tracks((l) => moveItem(l, idx, d))}
                      onRemove={(idx) => tracks((l) => removeAt(l, idx))}
                    />
                  ))}
                  {!form.tracks.length && <span className="ed-muted ed-small">No tracks yet.</span>}
                </div>
                <div className="ed-btn-row">
                  <BulkTrackUpload
                    onAdd={(track) => tracks((l) => [...l, track])}
                    onPatch={(key, patch) => tracks((l) => l.map((t) => (t._key === key ? { ...t, ...patch } : t)))}
                  />
                  <button type="button" className="ed-btn ed-btn-quiet" onClick={() => tracks((l) => insertAt(l, l.length, { title: "", length: "", audio: null }))}>
                    Add an empty track
                  </button>
                </div>
              </div>

              <div className="ed-section">
                <h3>Credits</h3>
                <p className="ed-muted ed-small">
                  Each line shows its title, then the name in grey, e.g. “Mixing Engineer: <span style={{ color: "#B9BAB9" }}>Max Jaime</span>”.
                  Include the colon in the title when you want one.
                </p>
                <div className="ed-rows">
                  {form.credits.map((c, i) => (
                    <CreditRow
                      key={c._key}
                      credit={c}
                      index={i}
                      count={form.credits.length}
                      onChange={(idx, patch) => credits((l) => replaceAt(l, idx, patch))}
                      onMove={(idx, d) => credits((l) => moveItem(l, idx, d))}
                      onInsert={(at, item) => credits((l) => insertAt(l, at, item))}
                      onRemove={(idx) => credits((l) => removeAt(l, idx))}
                    />
                  ))}
                </div>
                <div className="ed-btn-row">
                  <button type="button" className="ed-btn" onClick={() => credits((l) => insertAt(l, l.length, { type: "credit", role: "", name: "" }))}>
                    Add credit
                  </button>
                  <button type="button" className="ed-btn ed-btn-quiet" onClick={() => credits((l) => insertAt(l, l.length, { type: "heading", text: "" }))}>
                    Add sub-heading
                  </button>
                  <button type="button" className="ed-btn ed-btn-quiet" onClick={() => credits((l) => insertAt(l, l.length, { type: "break" }))}>
                    Add space
                  </button>
                </div>
              </div>

              <div className="ed-section">
                <h3>Synopsis</h3>
                <TextField
                  multiline
                  value={form.synopsis}
                  onChange={(synopsis) => set({ synopsis })}
                  placeholder="What the project is about, who made it…"
                  hint="Markdown works: *italic*, **bold**, [link text](https://…). Leave an empty line between paragraphs. Check it under Preview."
                />
              </div>

              <div className="ed-section">
                <h3>Links</h3>
                <div className="ed-rows">
                  {form.socials.map((s, i) => (
                    <SocialRow
                      key={s._key}
                      link={s}
                      index={i}
                      count={form.socials.length}
                      onChange={(idx, patch) => socials((l) => replaceAt(l, idx, patch))}
                      onMove={(idx, d) => socials((l) => moveItem(l, idx, d))}
                      onRemove={(idx) => socials((l) => removeAt(l, idx))}
                    />
                  ))}
                  {!form.socials.length && <span className="ed-muted ed-small">No links yet.</span>}
                </div>
                <button type="button" className="ed-btn" onClick={() => socials((l) => insertAt(l, l.length, { kind: "spotify", url: "" }))}>
                  Add link
                </button>
                <span className="ed-hint">Paste a Spotify, Apple Music, YouTube or SoundCloud link and its icon is picked for you.</span>
              </div>
            </>
          )}
        </>
      )}

      <div className="ed-savebar">
        <div className="ed-status" aria-live="polite">
          {status.error && (
            <span className="ed-error">
              {status.error}{" "}
              {status.conflict && (
                <button type="button" className="ed-btn ed-btn-quiet" onClick={onReload}>
                  Reload album
                </button>
              )}
            </span>
          )}
          {!status.error && status.message && !dirty && <span className="ed-muted">{status.message}</span>}
          {!status.error && dirty && <span className="ed-muted">Unsaved changes</span>}
        </div>
        {!isNew && (
          <button type="button" className="ed-btn ed-btn-danger" disabled={status.busy} onClick={remove}>
            Delete album
          </button>
        )}
        {dirty && !isNew && (
          <button type="button" className="ed-btn ed-btn-quiet" disabled={status.busy} onClick={discard}>
            Discard changes
          </button>
        )}
        <button type="button" className="ed-btn ed-btn-primary" disabled={status.busy || (!dirty && !isNew)} onClick={save}>
          {status.busy ? "Saving…" : isNew ? "Create album" : "Save"}
        </button>
      </div>
    </div>
  );
}
