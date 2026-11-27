// URLs for site media, served by the Express backend in /server.
// The backend holds all Firebase credentials; nothing Firebase-specific lives in the frontend.
//
// REACT_APP_API_URL sets the backend's public address at build time (e.g. https://api.example.com).
// It is not a secret. In development it defaults to the local server on port 4000.
const API_URL = (
  process.env.REACT_APP_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000")
).replace(/\/+$/, "");

const encodePath = (p) => p.split("/").map(encodeURIComponent).join("/");

/** Image path relative to src/, without extension, e.g. imageUrl("assets/covers/CLA-Album-Cover") */
export const imageUrl = (key) => `${API_URL}/media/images/${encodePath(key)}.webp`;

/** Audio file name as stored in the bucket, e.g. audioUrl("TDF T01v1 M01 The Dream Factory.mp3") */
export const audioUrl = (name) => `${API_URL}/media/audio/${encodePath(name)}`;

export { API_URL };

/**
 * URL for a media reference stored in site content:
 *   { object: "images/…" | "audio/…" }  a file in the bucket, served by the backend
 *   { url: "https://…" }                 an external file
 */
export const mediaSrc = (ref) => {
  if (!ref) return "";
  if (ref.object) return `${API_URL}/media/${encodePath(ref.object)}`;
  return ref.url || "";
};
