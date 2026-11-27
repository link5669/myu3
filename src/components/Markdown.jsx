// Markdown for editor-written text (album synopses, credit captions). Raw HTML is not rendered.
// A single line break in the text is kept as a line break, the way people expect when they press Enter.
import ReactMarkdown from "react-markdown";

const hardBreaks = (text) => String(text || "").replace(/([^\n])\n(?!\n)/g, "$1  \n");

const link = ({ node, children, ...props }) => (
  <a {...props} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>
    {children}
  </a>
);

const blockComponents = {
  a: link,
  p: ({ node, ...props }) => <p style={{ marginBottom: "1.2em" }} {...props} />,
  img: () => null,
};

const inlineComponents = {
  a: link,
  p: ({ children }) => <>{children}</>,
  img: () => null,
};

export default function Markdown({ children, inline = false }) {
  return (
    <ReactMarkdown
      components={inline ? inlineComponents : blockComponents}
      skipHtml
      disallowedElements={inline ? ["h1", "h2", "h3", "h4", "h5", "h6", "table"] : []}
      unwrapDisallowed
    >
      {hardBreaks(children)}
    </ReactMarkdown>
  );
}
