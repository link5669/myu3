// Building blocks shared by the editor tabs.
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { uploadFile } from "../api";
import { mediaSrc } from "../media";

/** { token, onAuthError } for the signed-in editor. */
export const EditorContext = createContext({ token: null, onAuthError: () => {} });
export const useEditor = () => useContext(EditorContext);

// ---- list helpers (rows carry a client-only _key so React keeps inputs in place when rows move) ----
export const uid = () => Math.random().toString(36).slice(2, 10);
export const withKeys = (list) => (list || []).map((x) => ({ ...x, _key: uid() }));
export const stripKeys = (list) => (list || []).map(({ _key, ...x }) => x);
export const moveItem = (list, i, d) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = list.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};
export const insertAt = (list, i, item) => [...list.slice(0, i), { ...item, _key: uid() }, ...list.slice(i)];
export const removeAt = (list, i) => list.filter((_, k) => k !== i);
export const replaceAt = (list, i, patch) => list.map((x, k) => (k === i ? { ...x, ...patch } : x));

export const slugify = (s) =>
  String(s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export const formatDuration = (seconds) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Reads an audio file's length in the browser, before it is uploaded. */
export const audioDuration = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(formatDuration(a.duration));
    a.onerror = () => done("");
    a.src = url;
  });

/** "BXR T03v1 M22v5 Lily.mp3" -> "BXR T03v1 M22v5 Lily" (the person edits it from there). */
export const titleFromFilename = (name) => String(name || "").replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();

// ---- fields ----------------------------------------------------------------------------
export function TextField({ label, hint, value, onChange, multiline, ...rest }) {
  const id = useId();
  const Tag = multiline ? "textarea" : "input";
  return (
    <div className="ed-field">
      {label && <label htmlFor={id}>{label}</label>}
      <Tag
        id={id}
        className={multiline ? "ed-textarea" : "ed-input"}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
      {hint && <span className="ed-hint">{hint}</span>}
    </div>
  );
}

export function Checkbox({ label, hint, checked, onChange }) {
  return (
    <label className="ed-check">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className="ed-hint">{hint}</span>}
      </span>
    </label>
  );
}

export function RowControls({ index, count, onMove, onInsert, onRemove, insertLabel = "Add a row below", removeLabel = "Remove" }) {
  return (
    <div className="ed-row-controls">
      <button type="button" className="ed-icon-btn" title="Move up" aria-label="Move up" disabled={index === 0} onClick={() => onMove(index, -1)}>
        ↑
      </button>
      <button
        type="button"
        className="ed-icon-btn"
        title="Move down"
        aria-label="Move down"
        disabled={index === count - 1}
        onClick={() => onMove(index, 1)}
      >
        ↓
      </button>
      {onInsert && (
        <button type="button" className="ed-icon-btn" title={insertLabel} aria-label={insertLabel} onClick={() => onInsert(index + 1)}>
          +
        </button>
      )}
      <button type="button" className="ed-icon-btn" title={removeLabel} aria-label={removeLabel} onClick={() => onRemove(index)}>
        ✕
      </button>
    </div>
  );
}

// ---- uploads ----------------------------------------------------------------------------
/** Runs an upload with progress and session handling. Returns [state, start]. */
export function useUpload(kind) {
  const { token, onAuthError } = useEditor();
  const [state, setState] = useState({ busy: false, progress: 0, error: "" });
  const alive = useRef(true);
  useEffect(() => () => (alive.current = false), []);

  const start = async (file) => {
    setState({ busy: true, progress: 0, error: "" });
    try {
      const res = await uploadFile(token, kind, file, (p) => alive.current && setState((s) => ({ ...s, progress: p })));
      if (alive.current) setState({ busy: false, progress: 1, error: "" });
      return res;
    } catch (err) {
      if (err.status === 401) onAuthError();
      if (alive.current) setState({ busy: false, progress: 0, error: err.message });
      return null;
    }
  };
  return [state, start];
}

const ACCEPT = {
  images: "image/webp,image/jpeg,image/png,image/gif,image/avif",
  audio: "audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac",
};

/**
 * A picture or sound stored in Firebase Storage (uploaded here) or linked from elsewhere.
 * value: { object } | { url } | null.  onFile(file) runs when a file is picked (e.g. to read its length).
 */
export function MediaField({ label, hint, kind, value, onChange, onFile, compact = false, optional = true }) {
  const [state, start] = useUpload(kind);
  const [linkMode, setLinkMode] = useState(false);
  const [link, setLink] = useState("");
  const input = useRef(null);
  const src = mediaSrc(value);

  const pick = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (onFile) onFile(file);
    const res = await start(file);
    if (res) onChange({ object: res.object });
  };

  const applyLink = () => {
    const url = link.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) return;
    onChange({ url });
    setLinkMode(false);
    setLink("");
  };

  return (
    <div className={compact ? "" : "ed-field"}>
      {label && <span className="ed-label">{label}</span>}
      <div className="ed-media">
        {src && kind === "images" && <img src={src} alt="" />}
        {src && kind === "audio" && <audio controls preload="none" src={src} />}
        {!src && !state.busy && !compact && <span className="ed-muted ed-small">{optional ? "None yet." : "Required."}</span>}
        {state.busy && (
          <span className="ed-btn-row">
            <span className="ed-progress" aria-label="Upload progress">
              <div style={{ width: `${Math.round(state.progress * 100)}%` }} />
            </span>
            <span className="ed-muted ed-small">Uploading {Math.round(state.progress * 100)}%</span>
          </span>
        )}
        <span className="ed-btn-row">
          <input ref={input} type="file" accept={ACCEPT[kind]} hidden onChange={pick} />
          <button type="button" className="ed-btn" disabled={state.busy} onClick={() => input.current.click()}>
            {src ? "Replace…" : "Upload…"}
          </button>
          {!compact && (
            <button type="button" className="ed-btn ed-btn-quiet" disabled={state.busy} onClick={() => setLinkMode((v) => !v)}>
              Use a link
            </button>
          )}
          {src && optional && (
            <button type="button" className="ed-btn ed-btn-quiet" disabled={state.busy} onClick={() => onChange(null)}>
              Remove
            </button>
          )}
        </span>
      </div>
      {linkMode && (
        <div className="ed-row" style={{ marginTop: "0.6rem" }}>
          <input
            className="ed-input ed-grow"
            placeholder="https://…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyLink())}
          />
          <button type="button" className="ed-btn" onClick={applyLink} disabled={!/^https?:\/\/\S+$/i.test(link.trim())}>
            Use link
          </button>
        </div>
      )}
      {state.error && <span className="ed-hint ed-error">{state.error}</span>}
      {value && value.url && <span className="ed-hint">Linked from {new URL(value.url).hostname}</span>}
      {hint && <span className="ed-hint">{hint}</span>}
    </div>
  );
}

export function Collapsible({ title, summary, defaultOpen = false, children, actions }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="ed-card">
      <div className="ed-collapse-head">
        <div
          className="ed-collapse-head"
          style={{ flex: 1 }}
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen((v) => !v))}
        >
          <span className="ed-caret">{open ? "▾" : "▸"}</span>
          <span style={{ flex: 1 }}>
            {title}
            {summary && <span className="ed-muted ed-small"> · {summary}</span>}
          </span>
        </div>
        {actions}
      </div>
      {open && <div style={{ marginTop: "0.9rem" }}>{children}</div>}
    </div>
  );
}

/** Warns before leaving the page with unsaved changes. */
export function useUnsavedWarning(dirty) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}
