import NewAudioPlayer from "./AudioPlayer";
import { useState, useEffect } from "react";
import { Container, Row, Col } from "react-bootstrap";
import { audioUrl } from "../media";

const MultilinePlayer = () => {
  const trackInfo = [
    {
      title: "Sister Journey",
      track: audioUrl("1 Sister Journey (Vietnamese Fantasy).mp3"),
      info: "Vietnamese Fantasy",
      index: "1",
      length: "1:32",
    },
    {
      title: "Run Tiger Run!",
      track: audioUrl("2 Run Tiger Run! (Jungle Pursuit).mp3"),
      info: "Jungle Pursuit",
      index: "2",
      length: "0:52",
    },
    {
      title: "Gladwell",
      track: audioUrl("3 Gladwell (JRPG Orchestral Rock).mp3"),
      info: "JRPG Orchestral Rock",
      index: "3",
      length: "2:06",
    },
    {
      title: "Across the Astral Sea",
      track: audioUrl("4 Across the Astral Sea (TTRPG Pop-Punk).mp3"),
      info: "TTRPG Pop-Punk",
      index: "4",
      length: "2:49",
    },
    {
      title: "Don't Play With Knives!",
      track: audioUrl("5 Don't Play With Knives! (Retro Electronic).mp3"),
      info: "Retro Electronic",
      index: "5",
      length: "0:33",
    },
    {
      title: "Kitty Conundrum",
      track: audioUrl("6 Kitty Conundrum (Slapstick Country).mp3"),
      info: "Slapstick Country",
      index: "6",
      length: "0:45",
    },
    {
      title: "Busy Hour",
      track: audioUrl("7 Busy Hour (Funk Fusion).mp3"),
      info: "Funk Fusion",
      index: "7",
      length: "1:55",
    },
    {
      title: "Be A Hero",
      track: audioUrl("8 Be A Hero (Anime Opening).mp3"),
      info: "Anime Opening",
      index: "8",
      length: "1:01",
    },
    {
      title: "Vignettes",
      track: audioUrl("9 Vignettes (Storybook Fantasy).mp3"),
      info: "Storybook Fantasy",
      index: "9",
      length: "0:47",
    },
  ];

  const [selectedTrack, setSelectedTrack] = useState({
    title: trackInfo[0].title,
    track: trackInfo[0].track,
    index: "1",
    length: trackInfo[0].length,
  });

  const handleClick = (track) => {
    setSelectedTrack(track);
  };

  const [hoveredIndex, setHoveredIndex] = useState(null);

  const handleHoverEnter = (item) => {
    setHoveredIndex(item);
  };

  const handleHoverLeave = () => {
    setHoveredIndex(null)
  };

  return (
    <div style={{ paddingBottom: "25px" }}>
      <div style={{ margin: "auto", width: "30%", paddingBottom: "30px" }}>
        <NewAudioPlayer
          key={selectedTrack.title}
          songs={[selectedTrack.track]}
          trackName={selectedTrack.title}
          trackInfo={trackInfo}
          onSelectTrack={setSelectedTrack}
        />
      </div>
      <Container>
        <Row>
          <Col>
            {trackInfo.slice(0, 3).map((track, index) => {
              return (
                <>
                  <p
                    style={{
                      color: "white",
                      marginBottom: "0",
                      padding: "4px",
                      fontSize: "1rem",
                      marginLeft: "1.1%",
                      fontFamily: "Georgia",
                      fontWeight:
                        hoveredIndex === track.index ? "bold" : "",
                      backgroundColor:
                        selectedTrack.index === track.index
                          ? "#313131"
                          : "black",
                      borderRadius: "6px",
                    }}
                    key={index}
                    onClick={() => handleClick(track)}
                    onMouseEnter={() => handleHoverEnter(track)}
                    onMouseLeave={handleHoverLeave}
                  >
                    <span style={{ float: "right" }}>{track.length}</span>
                    {track.index}. {track.title} <br />
                    <i>{track.info}</i>
                    {track.index == "a" ? (
                      <span style={{ fontSize: ".5rem" }}>
                        Themes by Jérôme Leroy; Orchestration by Victor Kong
                      </span>
                    ) : (
                      <></>
                    )}
                  </p>
                </>
              );
            })}
          </Col>
          <Col>
            {trackInfo.slice(3, 6).map((track, index) => {
              return (
                <>
                  <p
                    style={{
                      color: "white",
                      marginBottom: "0",
                      padding: "4px",
                      fontSize: "1rem",
                      marginLeft: "1.1%",
                      fontFamily: "Georgia",
                      fontWeight:
                        hoveredIndex === track.index ? "bold" : "",
                      backgroundColor:
                        selectedTrack.index === track.index
                          ? "#313131"
                          : "black",
                      borderRadius: "6px",
                    }}
                    key={index}
                    onClick={() => handleClick(track)}
                    onMouseEnter={() => handleHoverEnter(track)}
                    onMouseLeave={handleHoverLeave}
                  >
                    <span style={{ float: "right" }}>{track.length}</span>
                    <span style={{ cursor: 'default' }}>{track.index}. {track.title}<br />
                      <i>{track.info}</i></span>
                    <br />
                  </p>
                </>
              );
            })}
          </Col>
          <Col>
            {trackInfo.slice(6, 9).map((track, index) => {
              return (
                <>
                  <p
                    style={{
                      color: "white",
                      marginBottom: "0",
                      padding: "4px",
                      fontSize: "1rem",
                      marginLeft: "1.1%",
                      fontFamily: "Georgia",
                      fontWeight:
                        hoveredIndex === track.index ? "bold" : "",
                      backgroundColor:
                        selectedTrack.index === track.index
                          ? "#313131"
                          : "black",
                      borderRadius: "6px",
                    }}
                    key={index}
                    onClick={() => handleClick(track)}
                    onMouseEnter={() => handleHoverEnter(track)}
                    onMouseLeave={handleHoverLeave}
                  >
                    <span style={{ float: "right" }}>{track.length}</span>
                    {track.index}. {track.title} <br />
                    <i>{track.info}</i>
                    {track.index == "a" ? (
                      <>Themes by Jérôme Leroy; Orchestration by Victor Kong</>
                    ) : (
                      <></>
                    )}
                  </p>
                </>
              );
            })}
          </Col>
        </Row>
      </Container>
    </div>
  );
};

export default MultilinePlayer;
