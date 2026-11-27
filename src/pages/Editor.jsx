// /editor — sign in with the shared password and your Google Authenticator code, then edit
// the music page's albums and the credits page. Everything goes through the backend.
import "../App.css";
import "../editor/Editor.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import MarcNavbar from "../components/Navbar";
import { getSession, login } from "../api";
import { EditorContext } from "../editor/fields";
import AlbumsTab from "../editor/AlbumsTab";
import CreditsTab from "../editor/CreditsTab";

const STORAGE_KEY = "marcyu-editor-session";

function readSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return s && s.token && s.expiresAt > Date.now() ? s : null;
  } catch {
    return null;
  }
}

function SignIn({ onSignedIn, reason }) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const codeRef = useRef(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSignedIn(await login(password, code));
    } catch (err) {
      setError(err.message);
      setCode("");
      codeRef.current && codeRef.current.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ed-login" onSubmit={submit}>
      <h1 className="ed-title">Editor</h1>
      <p className="ed-muted">{reason || "Sign in to edit albums, credits and awards."}</p>
      <div className="ed-field">
        <label htmlFor="ed-password">Password</label>
        <input
          id="ed-password"
          className="ed-input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          required
        />
      </div>
      <div className="ed-field">
        <label htmlFor="ed-code">Code from Google Authenticator</label>
        <input
          id="ed-code"
          ref={codeRef}
          className="ed-input ed-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          required
        />
        <span className="ed-hint">The 6-digit code under “Marc Yu Editor” in the app. It changes every 30 seconds.</span>
      </div>
      {error && <p className="ed-error">{error}</p>}
      <button type="submit" className="ed-btn ed-btn-primary" style={{ width: "100%" }} disabled={busy || code.length !== 6 || !password}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

const TABS = [
  { id: "albums", label: "Albums" },
  { id: "credits", label: "Credits & Awards" },
];

export default function Editor() {
  const [session, setSession] = useState(readSession);
  const [expired, setExpired] = useState(false);
  const [tab, setTab] = useState("albums");
  const [dirty, setDirty] = useState(false);

  // Keep search engines away, and give the tab a clear title.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = "Editor | Marc Yu";
    return () => {
      meta.remove();
      document.title = prevTitle;
    };
  }, []);

  // Check a stored session is still accepted (e.g. after the server's secrets change).
  useEffect(() => {
    if (!session) return;
    getSession(session.token).catch((err) => err.status === 401 && setExpired(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signedIn = (s) => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    setSession(s);
    setExpired(false);
  };

  const signOut = () => {
    if (dirty && !window.confirm("You have unsaved changes. Sign out anyway?")) return;
    sessionStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setDirty(false);
  };

  const onAuthError = useCallback(() => setExpired(true), []);
  const ctx = useMemo(() => ({ token: session && session.token, onAuthError }), [session, onAuthError]);

  const switchTab = (id) => {
    if (id === tab) return;
    if (dirty && !window.confirm("You have unsaved changes. Leave this tab without saving?")) return;
    setDirty(false);
    setTab(id);
  };

  return (
    <div className="ed-page">
      <MarcNavbar />
      {!session ? (
        <SignIn onSignedIn={signedIn} />
      ) : (
        <EditorContext.Provider value={ctx}>
          <div className="ed-wrap">
            <div className="ed-btn-row" style={{ justifyContent: "space-between" }}>
              <h1 className="ed-title">Editor</h1>
              <span className="ed-btn-row">
                <span className="ed-muted">Signed in as {session.user}</span>
                <button type="button" className="ed-btn ed-btn-quiet" onClick={signOut}>
                  Sign out
                </button>
              </span>
            </div>
            <p className="ed-muted ed-small">
              Changes appear on the site as soon as you save. <Link style={{ color: "#b9bab9" }} to="/music">View the music page</Link>
            </p>
            <div className="ed-tabs" role="tablist">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" className="ed-tab" aria-selected={tab === t.id} onClick={() => switchTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div role="tabpanel">
              {tab === "albums" ? <AlbumsTab onDirtyChange={setDirty} /> : <CreditsTab onDirtyChange={setDirty} />}
            </div>
          </div>
          {expired && (
            // Signing in again keeps whatever is on screen, so unsaved work survives an expired session.
            <div className="ed-overlay">
              <SignIn onSignedIn={signedIn} reason="Your session ended. Sign in again to keep working; your changes are still here." />
            </div>
          )}
        </EditorContext.Provider>
      )}
    </div>
  );
}
