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
import { imageUrl, audioUrl } from "../media";

const shp = imageUrl("assets/shp");
const bard1 = imageUrl("assets/DND+NRS+Album+Cover");
const bard2 = imageUrl("assets/DND+ELM+Album+Cover");
const stalling = imageUrl("assets/STL+Album+Cover");
const missingTwin = imageUrl("assets/HMT+Album+Cover");
const alistair = imageUrl("assets/BXR+Album+Cover");
const ptps = imageUrl("assets/PTPS/PTPS Album Cover");
const dreamFactoryCover = imageUrl("assets/DreamFactory/TDF Album Cover");
const btrp = imageUrl("assets/BTRP");
const spell = imageUrl("assets/spell");
const tek = imageUrl("assets/ATAS-TEKHA Album Cover");
const rots = imageUrl("assets/ROTS Album Cover");
const sprout = imageUrl("assets/Sprout");
const afterlife = imageUrl("assets/AFTL Album Cover");
const broadway = imageUrl("assets/BWBL Album Cover");
const upstream = imageUrl("assets/upstream_69");
const tmsmsCover = imageUrl("assets/covers/TMSMS-Album-FULL");
const rrwwCover = imageUrl("assets/covers/RRWW_Album");
const reachCover = imageUrl("assets/covers/REACH-Cover-Credits");
const sereinCover = imageUrl("assets/covers/SRN_OSTAlbum_Export");
const startCover = imageUrl("assets/covers/START-Album-Cover-Credit");
const unicornCover = imageUrl("assets/covers/TMUT-Album-Cover-Credit");
const survivorsCover = imageUrl("assets/covers/SRVR-Album-Credits");
const puddleCover = imageUrl("assets/covers/PDDL-Album-Cover-Credit");
const mixedJamsCover = imageUrl("assets/covers/BTND-Album-Cover");
const shuriken = imageUrl("assets/covers/SHSG-Album-Cover");
const claws = imageUrl("assets/covers/CLA-Album-Cover");

function Music() {

  const albums = [
    {id: "tmsms",
      img: tmsmsCover,
      file: [audioUrl("TMSMS-T03v1-M03-Run-Tiger-Run.mp3")],
      title: "The Moon Stole My Stripes",
      description: "Short Film / Animated Film",
      info: [{title: "The Moon Stole My Stripes"}],
    },
    {id: "rrww",
      img: rrwwCover,
      file: [audioUrl("RRWW-Preview.mp3")],
      title: "Roger Williams",
      description: "Video Game",
      info: [{title: "Roger Williams"}],
    },
    {id: "reach",
      img: reachCover,
      file: [audioUrl("REACH-Preview.mp3")],
      title: "Reach",
      description: "Short Film / Animated Film",
      info: [{title: "Reach"}],
    },
    {id: "serein",
      img: sereinCover,
      file: [audioUrl("SRIN-Preview.mp3")],
      title: "Serein",
      description: "Short Film / Animated Film",
      info: [{title: "Serein"}],
    },
    {id: "start",
      img: startCover,
      file: [audioUrl("START-Preview.mp3")],
      title: "Starting Line",
      description: "Short Film / Animated Film",
      info: [{title: "Starting Line"}],
    },
    {id: "upstream",
      img: upstream,
      file: ["https://www.dl.dropboxusercontent.com/scl/fi/cdf736k51yaoadk9yn7di/UPST-Preview.wav?rlkey=t83j6d454djnai9g29xhvo6h8&dl=0"],
      title: "Upstream",
      description: "Short Film / Animated Film",
      info: [{title: "Upstream"}]
    },{id: "unicorn",
      img: unicornCover,
      file: [audioUrl("TMUT-Preview.mp3")],
      title: "The Magical Unicorn Tales",
      description: "Short Film / Animated Comedy",
      info: [{title: "The Magical Unicorn Tales"}]
    },
    {id: "survivors",
      img: survivorsCover,
      file: ["https://www.dl.dropboxusercontent.com/scl/fi/kxfn6479hrnhe69m2kinu/SRVR-T01v1-M03-Don-t-Play-With-Knives.wav?rlkey=3kjarq8okyz8wq9tgmwogbl99&dl=0"],
      title: "Survivors",
      description: "Short Film / Animated Adventure",
      info: [{title: "Survivors"}]
    },
    {id: "puddle",
      img: puddleCover,
      file: [audioUrl("PDDL-Preview.mp3")],
      title: "Puddle",
      description: "Short Film / Stop Motion Comedy",
      info: [{title: "Puddle"}]
    },
    {id: "mix",
      img: mixedJamsCover,
      file: [audioUrl("Day-1-Track-4-Fast-n-Easy.mp3")],
      title: "Mixed Jams (from Beat Tender)",
      description: "EP / Jazz Fusion",
      info: [{title: "Mixed Jams (from Beat Tender)"}]
    },
    {
      id: "shu",
      img: shuriken,
      file: [
        "https://www.dl.dropboxusercontent.com/scl/fi/ieh8cmgjeu7qkyjhtakqw/SHSG-Preview.m4a?rlkey=ks0hneigkoottx0y1jlg1ocr8&dl=0",
      ],
      title: "Shuriken Saga",
      description: "Video Game / Japanese Adventure",
      info: [{ title: "Shuriken Saga" }],
    },
    {
      id: "cao",
      img: claws,
      file: [
        audioUrl("CLA-Preview.m4a"),
      ],
      title: "Claws and Order",
      description: "Short Film / Musical",
      info: [{ title: "Claws and Order" }],
    },
    {
      id: "afterlife",
      img: afterlife,
      file: [
        audioUrl("AFTL-Social-Media-Preview.m4a"),
      ],
      title: "Afterlife",
      description: "Short Film / Dark Comedy",
      info: [{ title: "Afterlife" }],
    },

    // Row 2
    {
      id: "rots",
      img: rots,
      file: [
        audioUrl("ROTS-DELTA-M01v2-Delta-Emblock-s-Theme.mp3"),
      ],
      title: "Resurgence of the Storm",
      description: "MOBA / Sci-Fi Fantasy",
      info: [{ title: "Resurgence of the Storm" }],
    },
    {
      id: "broadway",
      img: broadway,
      file: [
        audioUrl("BWBL-T01v1-S01-Like-It-s-A-Dream.mp3"),
      ],
      title: "Broadway Blues",
      description: "Short Film / Musical",
      info: [{ title: "Broadway Blues" }],
    },
    {
      id: "tekha",
      img: tek,
      file: [
        audioUrl("TEKHA-T01-Full-Character-Showcase.mp3"),
      ],
      title: "Across The Astral Sea: Tekha",
      description: "TTRPG / Adventure Pop Punk",
      info: [{ title: "Across The Astral Sea: Tekha" }],
    },

    // Row 3
    {
      id: "sprout",
      img: sprout,
      file: [
        audioUrl("SPRT-Social-Media-Preview.m4a"),
      ],
      title: "Sprout",
      description: "Short Film / Orchestral",
      info: [{ title: "Sprout" }],
    },
    {
      id: "dreamFactory",
      img: dreamFactoryCover,
      file: [
        audioUrl("TDF-Social-Media-Preview.mp3"),
      ],
      title: "The Dream Factory",
      description: "Short Film / Orchestral",
      info: [{ title: "The Dream Factory" }],
    },
    {
      id: "spell",
      img: spell,
      file: [audioUrl("ASTB Preview.m4a")],
      title: "A Spell To Break",
      description: "Short Film / Magical Fantasy",
      info: [{ title: "A Spell To Break" }],
    },

    // Row 4
    {
      id: "ptps",
      img: ptps,
      file: [
        audioUrl("PTPS ST01v1 M01v4 Main Menu.mp3"),
      ],
      title: "Potion Pushas",
      description: "Video Game / Fantasy, Noir, Electronic",
      info: [{ title: "Potion Pushas" }],
    },
    {
      id: "btrp",
      img: btrp,
      file: [
        audioUrl("ASTB-Preview.m4a"),
      ],
      title: "Beach Trip!",
      description: "Short Film / Country Comedy",
      info: [{ title: "Beach Trip!" }],
    },
    {
      img: bard2,
      title: "A Bard’s Tale: The Plane of Elemental Chaos Vol. 1",
      description: "Library Music / Contemporary",
    },

    // Row 5
    {
      id: "stalling",
      img: stalling,
      file: [audioUrl("STL+DEMO+M10+At+Shit_s+End.mp3")],
      title: "Stalling",
      description: "Short Film / Musical Comedy",
      info: [{ title: "Stalling" }],
    },
    {
      id: "shp",
      img: shp,
      file: [audioUrl("SHP_Soundtrack_Preview_v2.mp3")],
      title: "Shpilkes",
      description: "Short Film / Psychological Thriller",
      info: [{ title: "Shpilkes" }],
    },
    {
      img: missingTwin,
      title: "Missing Twin",
      description: "Feature Film / Drama, Thriller",
    },

    // Row 6 (extras)
    {
      id: "bard1",
      img: bard1,
      file: [audioUrl("NRS+DEMO+105+Pursuit.mp3")],
      title: "A Bard’s Tale: Norse Vol. 1",
      description: "Library Music / Norse, Folk, Metal",
      info: [{ title: "A Bard’s Tale: Norse Vol. 1" }],
    },
    {
      id: "bxr",
      img: alistair,
      file: [
        audioUrl("BXR-Preview.m4a"),
      ],
      title: "Alistair",
      description: "Video Game / Horror, Electronic",
      info: [{ title: "Alistair" }],
    },
  ];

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
                    info={a.info}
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
                      info={a.info}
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
