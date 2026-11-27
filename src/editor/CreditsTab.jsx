// Credits & Awards tab: the sections of the credits page and the posters beside them.
import { useCallback, useEffect, useMemo, useState } from "react";
import CreditsView from "../components/CreditsView";
import { getEditorCredits, saveCredits } from "../api";
import {
  Collapsible,
  MediaField,
  RowControls,
  TextField,
  insertAt,
  moveItem,
  removeAt,
  replaceAt,
  stripKeys,
  useEditor,
  useUnsavedWarning,
  withKeys,
} from "./fields";

const ITEM_TYPES = [
  { type: "credit", label: "Credit", make: () => ({ type: "credit", title: "", detail: "" }) },
  { type: "text", label: "Plain line", make: () => ({ type: "text", text: "" }) },
  { type: "group", label: "Group title", make: () => ({ type: "group", text: "" }) },
  { type: "break", label: "Space", make: () => ({ type: "break" }) },
];
const makeItem = (type) => ITEM_TYPES.find((t) => t.type === type).make();

const toForm = (c) => ({
  sections: withKeys(c.sections).map((s) => ({ ...s, items: withKeys(s.items) })),
  posters: withKeys(c.posters),
});
const fromForm = (f) => ({
  sections: stripKeys(f.sections).map((s) => ({ ...s, items: stripKeys(s.items) })),
  posters: stripKeys(f.posters),
});

function ItemRow({ item, index, count, onChange, onMove, onInsert, onRemove }) {
  let body;
  if (item.type === "break") body = <div className="ed-spacer-row">Space between groups</div>;
  else if (item.type === "credit")
    body = (
      <>
        <input
          className="ed-input ed-grow"
          style={{ fontWeight: "bold" }}
          aria-label="Title"
          placeholder="Title, e.g. Missing Twin"
          value={item.title}
          onChange={(e) => onChange(index, { title: e.target.value })}
        />
        <input
          className="ed-input ed-grow"
          aria-label="Details"
          placeholder="Details, e.g. Feature Film | Composer (optional)"
          value={item.detail}
          onChange={(e) => onChange(index, { detail: e.target.value })}
        />
      </>
    );
  else
    body = (
      <input
        className="ed-input ed-grow"
        style={item.type === "group" ? { fontWeight: "bold" } : undefined}
        aria-label={item.type === "group" ? "Group title" : "Line"}
        placeholder={item.type === "group" ? "Group title, e.g. Notable Performances" : "A line of text (Markdown works: **bold**)"}
        value={item.text}
        onChange={(e) => onChange(index, { text: e.target.value })}
      />
    );
  return (
    <div className="ed-row">
      <span className="ed-badge" style={{ width: "6.5rem", textAlign: "center", marginTop: "0.55rem", flex: "none" }}>
        {ITEM_TYPES.find((t) => t.type === item.type)?.label}
      </span>
      {body}
      <RowControls
        index={index}
        count={count}
        onMove={onMove}
        onInsert={(at) => onInsert(at, makeItem(item.type === "break" ? "credit" : item.type))}
        onRemove={onRemove}
        insertLabel="Add another below"
      />
    </div>
  );
}

function SectionEditor({ section, index, count, onChange, onMove, onRemove }) {
  const items = (fn) => onChange(index, { items: fn(section.items) });
  const entries = section.items.filter((i) => i.type !== "break").length;
  return (
    <Collapsible
      title={<b>{section.heading || "Untitled section"}</b>}
      summary={`${section.level === 2 ? "Sub-section" : "Section"}, ${entries} ${entries === 1 ? "entry" : "entries"}`}
      actions={
        <RowControls
          index={index}
          count={count}
          onMove={onMove}
          onRemove={(i) => window.confirm(`Remove the “${section.heading}” section and everything in it?`) && onRemove(i)}
          removeLabel="Remove section"
        />
      }
    >
      <div className="ed-row">
        <div className="ed-grow">
          <TextField label="Heading" value={section.heading} onChange={(heading) => onChange(index, { heading })} />
        </div>
        <div className="ed-field" style={{ flex: "none", width: "14rem" }}>
          <label className="ed-label" htmlFor={`level-${section._key}`}>
            Heading size
          </label>
          <select
            id={`level-${section._key}`}
            className="ed-select"
            value={section.level}
            onChange={(e) => onChange(index, { level: Number(e.target.value) })}
          >
            <option value={1}>Large (e.g. Credits, Awards)</option>
            <option value={2}>Smaller (sub-section)</option>
          </select>
        </div>
      </div>
      <div className="ed-rows">
        {section.items.map((it, i) => (
          <ItemRow
            key={it._key}
            item={it}
            index={i}
            count={section.items.length}
            onChange={(idx, patch) => items((l) => replaceAt(l, idx, patch))}
            onMove={(idx, d) => items((l) => moveItem(l, idx, d))}
            onInsert={(at, item) => items((l) => insertAt(l, at, item))}
            onRemove={(idx) => items((l) => removeAt(l, idx))}
          />
        ))}
      </div>
      <div className="ed-btn-row">
        {ITEM_TYPES.map((t, k) => (
          <button
            key={t.type}
            type="button"
            className={k === 0 ? "ed-btn" : "ed-btn ed-btn-quiet"}
            onClick={() => items((l) => insertAt(l, l.length, t.make()))}
          >
            Add {t.label.toLowerCase()}
          </button>
        ))}
      </div>
      <span className="ed-hint">A credit shows its title in bold, then “| details”. New credits go at the bottom; use ↑ or + to place them.</span>
    </Collapsible>
  );
}

function PosterEditor({ poster, index, count, onChange, onMove, onRemove }) {
  return (
    <Collapsible
      title={<b>{poster.title || "Untitled poster"}</b>}
      summary={poster.side === "right" ? "Right column" : "Left column"}
      actions={<RowControls index={index} count={count} onMove={onMove} onRemove={onRemove} removeLabel="Remove poster" />}
    >
      <MediaField label="Poster" kind="images" value={poster.image} onChange={(image) => onChange(index, { image })} />
      <TextField
        label="Title"
        value={poster.title}
        onChange={(title) => onChange(index, { title })}
        placeholder="e.g. Ridley Jones (2021-2023)"
        hint="Underlined and in italics."
      />
      <TextField
        label="Caption (optional)"
        multiline
        rows={3}
        style={{ minHeight: "4.5rem" }}
        value={poster.caption}
        onChange={(caption) => onChange(index, { caption })}
        placeholder="e.g. *Winner of* Best Animation *at the 2022 Kidscreen Awards*"
        hint="Markdown works: *italic*, **bold**."
      />
      <div className="ed-field">
        <span className="ed-label">Column</span>
        <div className="ed-segment" role="group" aria-label="Column">
          <button type="button" aria-pressed={poster.side !== "right"} onClick={() => onChange(index, { side: "left" })}>
            Left
          </button>
          <button type="button" aria-pressed={poster.side === "right"} onClick={() => onChange(index, { side: "right" })}>
            Right
          </button>
        </div>
        <span className="ed-hint">Posters only show on wide screens, beside the lists.</span>
      </div>
    </Collapsible>
  );
}

export default function CreditsTab({ onDirtyChange }) {
  const { token, onAuthError } = useEditor();
  const [loaded, setLoaded] = useState(null); // what the server has: { sections, posters, updatedAt, updatedBy }
  const [form, setForm] = useState(null);
  const [view, setView] = useState("edit");
  const [status, setStatus] = useState({ busy: false, error: "", conflict: false, message: "" });

  const load = useCallback(async () => {
    try {
      const c = await getEditorCredits(token);
      setLoaded(c);
      setForm(toForm(c));
      setStatus({ busy: false, error: "", conflict: false, message: "" });
    } catch (err) {
      if (err.status === 401) onAuthError();
      setStatus({ busy: false, error: err.message, conflict: false, message: "" });
    }
  }, [token, onAuthError]);

  useEffect(() => {
    load();
  }, [load]);

  const payload = useMemo(() => form && fromForm(form), [form]);
  const savedJson = useMemo(() => loaded && JSON.stringify(fromForm(toForm(loaded))), [loaded]);
  const dirty = !!form && JSON.stringify(payload) !== savedJson;
  useUnsavedWarning(dirty);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  if (!form) {
    return status.error ? <p className="ed-error">{status.error}</p> : <p className="ed-muted">Loading the credits page…</p>;
  }

  const sections = (fn) => setForm((f) => ({ ...f, sections: fn(f.sections) }));
  const posters = (fn) => setForm((f) => ({ ...f, posters: fn(f.posters) }));

  const save = async () => {
    setStatus({ busy: true, error: "", conflict: false, message: "" });
    try {
      const c = await saveCredits(token, payload, loaded.updatedAt);
      setLoaded(c);
      setForm(toForm(c));
      setStatus({ busy: false, error: "", conflict: false, message: "Saved. The site shows it now." });
    } catch (err) {
      if (err.status === 401) onAuthError();
      setStatus({ busy: false, error: err.message, conflict: err.status === 409, message: "" });
    }
  };

  const reload = () => {
    if (dirty && !window.confirm("Reloading replaces your unsaved changes with the saved version. Continue?")) return;
    load();
  };

  return (
    <div>
      <div className="ed-btn-row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <div>
          <h2 className="ed-h2">Credits &amp; Awards</h2>
          {loaded.updatedBy && (
            <span className="ed-muted ed-small">
              Last saved by {loaded.updatedBy}
              {loaded.updatedAt ? ` on ${new Date(loaded.updatedAt).toLocaleString()}` : ""}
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
          <CreditsView credits={payload} />
        </div>
      ) : (
        <>
          <div className="ed-section" style={{ borderTop: "none", paddingTop: 0 }}>
            <h3>Sections</h3>
            <p className="ed-muted ed-small">Top to bottom, as they appear on the credits page. Open a section to edit it.</p>
            <div className="ed-rows">
              {form.sections.map((s, i) => (
                <SectionEditor
                  key={s._key}
                  section={s}
                  index={i}
                  count={form.sections.length}
                  onChange={(idx, patch) => sections((l) => replaceAt(l, idx, patch))}
                  onMove={(idx, d) => sections((l) => moveItem(l, idx, d))}
                  onRemove={(idx) => sections((l) => removeAt(l, idx))}
                />
              ))}
            </div>
            <button
              type="button"
              className="ed-btn"
              onClick={() => sections((l) => insertAt(l, l.length, { heading: "New section", level: 1, items: [] }))}
            >
              Add section
            </button>
          </div>

          <div className="ed-section">
            <h3>Posters</h3>
            <p className="ed-muted ed-small">The images in the columns either side of the lists, top to bottom.</p>
            <div className="ed-rows">
              {form.posters.map((p, i) => (
                <PosterEditor
                  key={p._key}
                  poster={p}
                  index={i}
                  count={form.posters.length}
                  onChange={(idx, patch) => posters((l) => replaceAt(l, idx, patch))}
                  onMove={(idx, d) => posters((l) => moveItem(l, idx, d))}
                  onRemove={(idx) => posters((l) => removeAt(l, idx))}
                />
              ))}
            </div>
            <button type="button" className="ed-btn" onClick={() => posters((l) => insertAt(l, l.length, { side: "left", image: null, title: "", caption: "" }))}>
              Add poster
            </button>
          </div>
        </>
      )}

      <div className="ed-savebar">
        <div className="ed-status" aria-live="polite">
          {status.error && (
            <span className="ed-error">
              {status.error}{" "}
              {status.conflict && (
                <button type="button" className="ed-btn ed-btn-quiet" onClick={reload}>
                  Reload
                </button>
              )}
            </span>
          )}
          {!status.error && status.message && !dirty && <span className="ed-muted">{status.message}</span>}
          {!status.error && dirty && <span className="ed-muted">Unsaved changes</span>}
        </div>
        {dirty && (
          <button
            type="button"
            className="ed-btn ed-btn-quiet"
            disabled={status.busy}
            onClick={() => window.confirm("Discard your unsaved changes to the credits page?") && setForm(toForm(loaded))}
          >
            Discard changes
          </button>
        )}
        <button type="button" className="ed-btn ed-btn-primary" disabled={status.busy || !dirty} onClick={save}>
          {status.busy ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
