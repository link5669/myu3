// Site content API (served by the backend in /server).
import { API_URL } from "./media";

async function request(path, { method = "GET", body, token, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw Object.assign(new Error("Can't reach the server. Check your connection and try again."), { status: 0 });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw Object.assign(new Error((data && data.error) || `Request failed (${res.status})`), { status: res.status });
  }
  return data;
}

// ---- public ----
export const getAlbums = (opts) => request("/api/albums", opts);
export const getAlbum = (slug, opts) => request(`/api/albums/${encodeURIComponent(slug)}`, opts);
export const getCredits = (opts) => request("/api/credits", opts);

// ---- editor ----
export const login = (password, code) => request("/api/editor/login", { method: "POST", body: { password, code } });
export const getSession = (token) => request("/api/editor/session", { token });
export const listAllAlbums = (token) => request("/api/editor/albums", { token });
export const createAlbum = (token, album) => request("/api/editor/albums", { method: "POST", token, body: { album } });
export const updateAlbum = (token, id, album, version) =>
  request(`/api/editor/albums/${encodeURIComponent(id)}`, { method: "PUT", token, body: { album, version } });
export const deleteAlbum = (token, id) => request(`/api/editor/albums/${encodeURIComponent(id)}`, { method: "DELETE", token });
export const reorderAlbums = (token, ids) => request("/api/editor/album-order", { method: "PUT", token, body: { ids } });
export const getEditorCredits = (token) => request("/api/editor/credits", { token });
export const saveCredits = (token, credits, version) =>
  request("/api/editor/credits", { method: "PUT", token, body: { credits, version } });

/** Uploads one file with progress. kind: "images" | "audio". Resolves to { object, contentType, size }. */
export function uploadFile(token, kind, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/api/editor/upload?kind=${kind}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(Object.assign(new Error((data && data.error) || `Upload failed (${xhr.status})`), { status: xhr.status }));
    };
    xhr.onerror = () => reject(Object.assign(new Error("The upload was interrupted. Try again."), { status: 0 }));
    const form = new FormData();
    form.append("file", file, file.name);
    xhr.send(form);
  });
}
