import NewAudioPlayer from "./AudioPlayer";
import "react-h5-audio-player/lib/styles.css";
import { Link } from "react-router-dom";

/** One album on the music page. `link` is its page (/music/<slug>), when it has one. */
const Album = ({ title, link, img, file, description }) => {
  const cover = (
    <img
      style={{ width: "100%", paddingBottom: "5%" }}
      alt="album cover"
      loading="lazy"
      decoding="async"
      src={img}
    />
  );
  return (
    <div style={{ width: "100%", paddingBottom: "12%" }}>
      {link ? (
        <Link style={{ textDecoration: "none", color: "gray" }} to={link}>
          {cover}
        </Link>
      ) : (
        cover
      )}
      {file && (
        <div style={{ paddingBottom: "5%" }}>
          <NewAudioPlayer trackName={title} songs={file} trackInfo={[{ title }]} />
        </div>
      )}
      <p style={{ color: "white", fontFamily: "Georgia" }}>
        <b>
          {title}
          <br />
        </b>
        <i>{description}</i>
        <br />
        {link ? (
          <Link style={{ textDecoration: "none", color: "gray" }} to={link}>
            Learn more...
          </Link>
        ) : (
          <br />
        )}
      </p>
    </div>
  );
};

export default Album;
