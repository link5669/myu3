// An album page body (cover, player, track list, links, credits, synopsis), drawn from site content.
// Used by /music/:slug and by the editor's preview, so both always look the same.
import { useEffect, useMemo, useState } from "react";
import Container from "react-bootstrap/Container";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import "react-h5-audio-player/lib/styles.css";
import NewAudioPlayer from "./AudioPlayer";
import TrackList from "./TrackList";
import SocialLinks from "./SocialLinks";
import Markdown from "./Markdown";
import { mediaSrc } from "../media";

function AlbumCredits({ credits }) {
  return (
    <ul style={{ listStyleType: "none", paddingLeft: "0", marginBottom: "1%", fontSize: "1.1rem" }}>
      {credits.map((c, i) => {
        if (c.type === "break") return <br key={i} />;
        if (c.type === "heading") return <h4 key={i}>{c.text}</h4>;
        return (
          <li key={i}>
            {c.role}
            {c.role && c.name ? " " : ""}
            {c.name && <span style={{ color: "#B9BAB9" }}>{c.name}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default function AlbumView({ album }) {
  const trackInfo = useMemo(
    () =>
      (album.tracks || [])
        .filter((t) => t.audio)
        .map((t, i) => ({ title: t.title, track: mediaSrc(t.audio), index: String(i + 1), length: t.length })),
    [album.tracks],
  );

  const [selectedTrack, setSelectedTrack] = useState(trackInfo[0] || null);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  // Keep the selection valid when the track list changes (the editor preview updates live).
  useEffect(() => {
    setSelectedTrack((cur) => trackInfo.find((t) => cur && t.title === cur.title && t.track === cur.track) || trackInfo[0] || null);
  }, [trackInfo]);

  const cover = mediaSrc(album.pageCover || album.cover);
  const credits = album.credits || [];

  return (
    <Container>
      <Row>
        <Col style={{ alignContent: "left", paddingLeft: "18%" }}>
          <h2
            className="subheadAlbum"
            style={{ paddingTop: "3%", textAlign: "center", paddingRight: "18%", fontWeight: 100 }}
          >
            {album.title}
          </h2>
          {album.subtitle && (
            <p
              style={{
                color: "white",
                fontFamily: "Georgia",
                textAlign: "center",
                paddingRight: "18%",
                paddingBottom: "1%",
              }}
            >
              <i>{album.subtitle}</i>
            </p>
          )}
          <Container>
            <Row>
              <Col xl={4}>
                {cover && <img style={{ width: "100%", borderRadius: "10px" }} alt="album cover" src={cover} />}
                <div style={{ paddingBottom: "5%" }}></div>
                {selectedTrack && (
                  <>
                    <NewAudioPlayer
                      key={selectedTrack.title + selectedTrack.track}
                      songs={[selectedTrack.track]}
                      trackName={selectedTrack.title}
                    />
                    <br />
                    <TrackList
                      trackInfo={trackInfo}
                      selectedTrack={selectedTrack}
                      onTrackClick={setSelectedTrack}
                      hoveredItem={hoveredIndex}
                      onHoverEnter={setHoveredIndex}
                      onHoverLeave={() => setHoveredIndex(null)}
                    />
                  </>
                )}
                <SocialLinks links={album.socials} />
              </Col>
              <Col style={{ paddingRight: "18%", paddingLeft: "2%" }}>
                <div style={{ color: "white", fontFamily: "Georgia" }}>
                  {credits.length > 0 && (
                    <>
                      <h3>CREDITS</h3>
                      <AlbumCredits credits={credits} />
                      <div style={{ paddingBottom: "5%" }}></div>
                    </>
                  )}
                  {album.synopsis && (
                    <>
                      <h3>SYNOPSIS</h3>
                      <div style={{ fontSize: "1.1rem", color: "#B9BAB9" }}>
                        <Markdown>{album.synopsis}</Markdown>
                      </div>
                    </>
                  )}
                </div>
              </Col>
            </Row>
          </Container>
        </Col>
      </Row>
      <br />
      <br />
      <br />
      <br />
    </Container>
  );
}
