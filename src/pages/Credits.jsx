import "../App.css";
import { useEffect, useState } from "react";
import MarcNavbar from "../components/Navbar";
import MarcFooter from "../components/Footer";
import CreditsView from "../components/CreditsView";
import { getCredits } from "../api";

function Credits() {
  const [credits, setCredits] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    getCredits({ signal: ctrl.signal })
      .then(setCredits)
      .catch((err) => err.name !== "AbortError" && setError(true));
    return () => ctrl.abort();
  }, []);

  return (
    <>
      <MarcNavbar />
      <div style={{ width: "100vw", background: "black", minHeight: "100vh" }}>
        {credits && <CreditsView credits={credits} />}
        {error && (
          <p style={{ color: "white", fontFamily: "Georgia", textAlign: "center", padding: "10% 0" }}>
            The credits could not be loaded. Please try again in a moment.
          </p>
        )}
        <br />
        <br />
        <br />
        <br />
        <MarcFooter />
        <br />
        <br />
        <br />
        <br />
      </div>
    </>
  );
}

export default Credits;
