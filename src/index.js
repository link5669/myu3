import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import { BrowserRouter, Routes, Route, HashRouter } from "react-router-dom";
import About from "./pages/About";
import Music from "./pages/Music";
import Credits from "./pages/Credits";
import Contact from "./pages/Contact";
import ZoomRedirect from "./pages/ZoomRedirect";
import DiscordRedirect from "./pages/DiscordRedirect";
import AlbumPage from "./pages/AlbumPage";
import ScrollIntoView from "./components/ScrollToTop";
import { config } from "react-spring";

// The editor is only for the site's editors: keep its code out of the public bundle.
const Editor = lazy(() => import("./pages/Editor"));

const root = ReactDOM.createRoot(document.getElementById("root"));
const state = {
  goToSlide: 0,
  offsetRadius: 2,
  showNavigation: true,
  config: config.gentle,
};
root.render(
  <BrowserRouter>
    <ScrollIntoView>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/about" element={<About />} />
        <Route path="/music" element={<Music />} />
        <Route path="/credits" element={<Credits />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/music/:slug" element={<AlbumPage />} />
        <Route
          path="/editor"
          element={
            <Suspense fallback={<div style={{ background: "black", minHeight: "100vh" }} />}>
              <Editor />
            </Suspense>
          }
        />
        <Route path="/zoom" element={<ZoomRedirect />} />
        <Route path="/discord" element={<DiscordRedirect />} />
      </Routes>
    </ScrollIntoView>
  </BrowserRouter>,
);
