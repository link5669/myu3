// The credits & awards page body, drawn from site content. Used by /credits and the editor preview.
import Container from "react-bootstrap/Container";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import Credit from "./Credit";
import SingleCreditBullet from "./SingleCreditBullet";
import Markdown from "./Markdown";
import { mediaSrc } from "../media";

const posterCaption = {
  color: "white",
  fontFamily: "Georgia",
  lineHeight: "20px",
  paddingTop: "10px",
  fontSize: "10pt",
};

const listText = { color: "white", fontFamily: "Georgia", fontSize: "1.1rem" };

function PosterColumn({ posters }) {
  return (
    <Col className="hideOnMobile" style={{ maxWidth: "15%", paddingTop: "12rem" }}>
      {posters.map((p, i) => (
        <div key={i}>
          {p.image && <img style={{ maxWidth: "100%" }} src={mediaSrc(p.image)} alt={p.title || "poster"} />}
          {(p.title || p.caption) && (
            <p style={posterCaption}>
              {p.title && (
                <u>
                  <i>{p.title}</i>
                </u>
              )}
              {p.title && p.caption && <br />}
              {p.caption && <Markdown inline>{p.caption}</Markdown>}
            </p>
          )}
        </div>
      ))}
    </Col>
  );
}

function Item({ item }) {
  switch (item.type) {
    case "break":
      return <br />;
    case "group":
      return <li style={{ ...listText, listStyleType: "none", fontWeight: "bold" }}>{item.text}</li>;
    case "text":
      return (
        <li style={listText}>
          <Markdown inline>{item.text}</Markdown>
        </li>
      );
    default:
      return item.detail ? <Credit title={item.title} from={item.detail} /> : <SingleCreditBullet title={item.title} />;
  }
}

/** Groups each top-level section with the sub-sections that follow it, as the page lays them out. */
function groupSections(sections) {
  const groups = [];
  for (const s of sections) {
    if (s.level !== 2 || !groups.length) groups.push([s]);
    else groups[groups.length - 1].push(s);
  }
  return groups;
}

export default function CreditsView({ credits }) {
  const posters = credits.posters || [];
  const groups = groupSections(credits.sections || []);
  return (
    <div style={{ width: "100%", background: "black", lineHeight: "1.9rem" }}>
      <Container>
        <Row>
          <PosterColumn posters={posters.filter((p) => p.side !== "right")} />
          <Col style={{ alignContent: "left" }}>
            {groups.map((group, gi) => (
              <div key={gi}>
                {gi > 0 && (
                  <>
                    <div style={{ paddingTop: "3%" }}></div>
                    <div style={{ height: "1px", backgroundColor: "white", width: "100%" }} />
                  </>
                )}
                <div className="textboxCredits">
                  {group.map((section, si) => (
                    <div key={si}>
                      {section.level === 2 ? (
                        <h3 className="subheadCredits2">
                          <b>{section.heading}</b>
                        </h3>
                      ) : (
                        <>
                          <h2 className="subheadCredits">{section.heading}</h2>
                          <br />
                        </>
                      )}
                      <ul style={{ paddingLeft: 0 }}>
                        {section.items.map((item, ii) => (
                          <Item key={ii} item={item} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </Col>
          <PosterColumn posters={posters.filter((p) => p.side === "right")} />
        </Row>
      </Container>
    </div>
  );
}
