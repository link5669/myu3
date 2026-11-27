// /music/:slug — an album page, from site content.
import "../App.css";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import MarcNavbar from "../components/Navbar";
import MarcFooter from "../components/Footer";
import AlbumView from "../components/AlbumView";
import { getAlbum } from "../api";

function AlbumPage() {
  const { slug } = useParams();
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ status: "loading" });
    getAlbum(slug, { signal: ctrl.signal })
      .then((album) => {
        setState({ status: "ready", album });
        document.title = `${album.title} | Marc Yu`;
      })
      .catch((err) => err.name !== "AbortError" && setState({ status: err.status === 404 ? "missing" : "error", error: err }));
    return () => ctrl.abort();
  }, [slug]);

  const message = (text) => (
    <p style={{ color: "white", fontFamily: "Georgia", textAlign: "center", padding: "10% 0" }}>
      {text}
      <br />
      <Link style={{ color: "gray" }} to="/music">
        Back to music
      </Link>
    </p>
  );

  return (
    <div style={{ width: "100vw", background: "black", minHeight: "100vh" }}>
      <MarcNavbar />
      {state.status === "ready" && <AlbumView album={state.album} />}
      {state.status === "loading" && <div style={{ minHeight: "60vh" }} />}
      {state.status === "missing" && message("This album could not be found.")}
      {state.status === "error" && message("This album could not be loaded. Please try again in a moment.")}
      <MarcFooter />
      <br />
      <br />
      <br />
      <br />
    </div>
  );
}

export default AlbumPage;
