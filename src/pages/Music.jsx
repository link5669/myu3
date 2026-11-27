import "../App.css";
import Container from "react-bootstrap/Container";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import MarcNavbar from "../components/Navbar";
import MarcFooter from "../components/Footer";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import Album from "../components/Album";
import MultilinePlayer from "../components/MultilinePlayer";
import { mediaSrc } from "../media";
import { getAlbums } from "../api";

function Music() {

  // Albums come from the site content API, in the order set in the editor.
  const [albums, setAlbums] = useState([]);
  const [albumsError, setAlbumsError] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    getAlbums({ signal: ctrl.signal })
      .then((list) =>
        setAlbums(
          list.map((a) => ({
            id: a.id,
            img: mediaSrc(a.cover),
            file: a.preview ? [mediaSrc(a.preview)] : undefined,
            title: a.title,
            description: a.subtitle,
            link: a.hasPage ? `/music/${a.slug}` : null,
          })),
        ),
      )
      .catch((err) => err.name !== "AbortError" && setAlbumsError(true));
    return () => ctrl.abort();
  }, []);

  // Below Bootstrap's lg breakpoint the three-across grid is unreadable, so the
  // albums render as one continuous column instead.
  const MOBILE_QUERY = "(max-width: 991.98px)";
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia(MOBILE_QUERY).matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_QUERY);
    const handleChange = (event) => setIsMobile(event.matches);
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const colStyles = [
      { padding: "3%", paddingLeft: "8%" },
      { padding: "3%" },
      { padding: "3%", paddingRight: "8%" },
    ];
  const numCols = 3;
    const chunkSize = Math.ceil(albums.length / numCols);

    // Split into [ [first 6], [next 6], [rest 5] ]
    const columns = albums.reduce(
      (acc, album, idx) => {
        const colIndex = idx % numCols;
        acc[colIndex].push(album);
        return acc;
      },
      Array.from({ length: numCols }, () => [])
    );

  return (
    <>
      <div style={{ width: "100vw", background: "black" }}>
        <MarcNavbar />
        <br />
        <br />
        <h2
          className="hideOnMobile"
          style={{ color: "white", textAlign: "center", paddingBottom: "15px" }}
        >
          SELECT TRACKS
        </h2>
        <p
          className="hideOnMobile"
          style={{
            textAlign: "center",
            color: "white",
            fontFamily: "Georgia",
            paddingBottom: "15px",
          }}
        >
          <i>
            Interested in music for your project?{" "}
            <Link style={{ color: "grey" }} to="/contact">
              Send a message
            </Link>{" "}
            to request a custom demo reel!
          </i>
        </p>
        <Container>
          <Row>
            <div className="hideOnMobile" style={{ width: "100%" }}>
              <MultilinePlayer style={{ paddingBottom: "100px" }} />
              <hr
                style={{
                  color: "white",
                  border: "2px solid white",
                }}
              />
            </div>
            <h2
              style={{
                color: "white",
                textAlign: "center",
                paddingBottom: "15px",
                paddingTop: "15px",
              }}
            >
              ALBUMS
            </h2>

            {albumsError && (
              <p style={{ color: "white", fontFamily: "Georgia", textAlign: "center" }}>
                The albums could not be loaded. Please try again in a moment.
              </p>
            )}
            {isMobile ? (
              <Col xs={12} style={{ padding: "3%" }}>
                {albums.map((a) => (
                  <Album
                    key={a.id ?? a.title}
                    id={a.id}
                    img={a.img}
                    file={a.file}
                    title={a.title}
                    description={a.description}
                    link={a.link}
                  />
                ))}
              </Col>
            ) : (
              columns.map((colAlbums, colIdx) => (
                <Col key={colIdx} style={colStyles[colIdx]}>
                  {colAlbums.map((a) => (
                    <Album
                      key={a.id ?? a.title}
                      id={a.id}
                      img={a.img}
                      file={a.file}
                      title={a.title}
                      description={a.description}
                      link={a.link}
                    />
                  ))}
                </Col>
              ))
            )}
          </Row>
          <div style={{ paddingTop: "5%" }}></div>
          <div
            style={{
              height: "3px",
              backgroundColor: "white",
              width: "100%",
            }}
          />
          <div style={{ paddingTop: "5%" }}></div>
          <Row>
            <Col></Col>
            <Col></Col>
          </Row>
          <br />
          <br />
          <br />
          <br />
        </Container>

        <MarcFooter />
        <br />
        <br />
        <br />
        <br />
      </div>
    </>
  );
}

export default Music;
