// Albums tab: the music page's albums in order, and the form for the selected one.
import { useCallback, useEffect, useState } from "react";
import { listAllAlbums, reorderAlbums } from "../api";
import { mediaSrc } from "../media";
import AlbumForm, { EMPTY_ALBUM } from "./AlbumForm";
import { moveItem, useEditor } from "./fields";

export default function AlbumsTab({ onDirtyChange }) {
  const { token, onAuthError } = useEditor();
  const [albums, setAlbums] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null); // album id, or "new"
  const [dirty, setDirty] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [formVersion, setFormVersion] = useState(0);

  const load = useCallback(async () => {
    try {
      setError("");
      setAlbums(await listAllAlbums(token));
    } catch (err) {
      if (err.status === 401) onAuthError();
      setError(err.message);
    }
  }, [token, onAuthError]);

  useEffect(() => {
    load();
  }, [load]);

  const markDirty = useCallback(
    (d) => {
      setDirty(d);
      onDirtyChange(d);
    },
    [onDirtyChange],
  );

  const choose = (id) => {
    if (id === selected) return;
    if (dirty && !window.confirm("You have unsaved changes to this album. Leave without saving?")) return;
    markDirty(false);
    setSelected(id);
    window.scrollTo({ top: 0 });
  };

  const move = async (index, d) => {
    const next = moveItem(albums, index, d);
    if (next === albums) return;
    const before = albums;
    setAlbums(next);
    setOrderBusy(true);
    try {
      setAlbums(await reorderAlbums(token, next.map((a) => a.id)));
    } catch (err) {
      if (err.status === 401) onAuthError();
      setAlbums(before);
      setError(err.message);
    } finally {
      setOrderBusy(false);
    }
  };

  const reloadSelected = async () => {
    if (dirty && !window.confirm("Reloading replaces your unsaved changes with the saved version. Continue?")) return;
    markDirty(false);
    await load();
    setFormVersion((v) => v + 1);
  };

  const current = selected === "new" ? EMPTY_ALBUM : albums && albums.find((a) => a.id === selected);

  return (
    <div className="ed-columns">
      <aside>
        <div className="ed-btn-row" style={{ justifyContent: "space-between" }}>
          <span className="ed-h3" style={{ margin: 0 }}>
            Music page
          </span>
          <button type="button" className="ed-btn ed-btn-primary" onClick={() => choose("new")}>
            New album
          </button>
        </div>
        <p className="ed-muted ed-small" style={{ marginTop: "0.6rem" }}>
          In the order they appear on the music page. Use the arrows to move them.
        </p>
        {error && <p className="ed-error ed-small">{error}</p>}
        {!albums && !error && <p className="ed-muted">Loading albums…</p>}
        {albums && (
          <ul className="ed-list">
            {selected === "new" && (
              <li className="ed-list-item" aria-current="true">
                <span className="ed-thumb-empty" />
                <span className="ed-list-text">
                  <b>New album</b>
                  <span className="ed-badge">Not saved yet</span>
                </span>
              </li>
            )}
            {albums.map((a, i) => (
              <li
                key={a.id}
                className="ed-list-item"
                aria-current={a.id === selected}
                onClick={() => choose(a.id)}
                onKeyDown={(e) => e.key === "Enter" && choose(a.id)}
                tabIndex={0}
              >
                {a.cover ? <img src={mediaSrc(a.cover)} alt="" loading="lazy" /> : <span className="ed-thumb-empty" />}
                <span className="ed-list-text">
                  <b>{a.title}</b>
                  {!a.visible && <span className="ed-badge">Hidden</span>}
                  {a.visible && !a.hasPage && <span className="ed-badge">No page</span>}
                </span>
                <span className="ed-row-controls" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="ed-icon-btn"
                    aria-label={`Move ${a.title} up`}
                    title="Move up"
                    disabled={i === 0 || orderBusy}
                    onClick={() => move(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="ed-icon-btn"
                    aria-label={`Move ${a.title} down`}
                    title="Move down"
                    disabled={i === albums.length - 1 || orderBusy}
                    onClick={() => move(i, 1)}
                  >
                    ↓
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section>
        {current ? (
          <AlbumForm
            key={`${current.id || "new"}:${formVersion}`}
            album={current}
            onDirtyChange={markDirty}
            onReload={reloadSelected}
            onSaved={(saved) => {
              setAlbums((list) => {
                const exists = list.some((a) => a.id === saved.id);
                return exists ? list.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...list];
              });
              markDirty(false);
              setSelected(saved.id);
            }}
            onDeleted={(id) => {
              setAlbums((list) => list.filter((a) => a.id !== id));
              markDirty(false);
              setSelected(null);
            }}
          />
        ) : (
          <div className="ed-muted" style={{ paddingTop: "1rem" }}>
            {albums && "Choose an album to edit it, or start a new one."}
          </div>
        )}
      </section>
    </div>
  );
}
