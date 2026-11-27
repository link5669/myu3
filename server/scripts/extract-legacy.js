// One-off migration helper: reads the hand-written album pages, the music grid and the
// credits page from ../src and writes server/scripts/legacy-data.json, which seed.js loads
// into Firestore. Run from server/:  node scripts/extract-legacy.js
//
// Uses @babel/parser from the frontend's node_modules (installed by react-scripts).

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const { parse } = require(path.join(ROOT, "node_modules", "@babel", "parser"));

const parseFile = (file) =>
  parse(fs.readFileSync(file, "utf8"), { sourceType: "module", plugins: ["jsx"] });

// ---- tiny AST helpers ---------------------------------------------------------
function walk(node, fn, parent = null) {
  if (!node || typeof node.type !== "string") return;
  if (fn(node, parent) === false) return;
  for (const key of Object.keys(node)) {
    if (key === "loc" || key === "start" || key === "end") continue;
    const v = node[key];
    if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === "string" && walk(c, fn, node));
    else if (v && typeof v.type === "string") walk(v, fn, node);
  }
}

const tagName = (el) => el.openingElement && el.openingElement.name.name;
const attr = (el, name) => {
  const a = el.openingElement.attributes.find((x) => x.name && x.name.name === name);
  if (!a || !a.value) return undefined;
  if (a.value.type === "StringLiteral") return a.value.value;
  if (a.value.type === "JSXExpressionContainer") return a.value.expression;
  return undefined;
};
const kids = (el) => el.children.filter((c) => !(c.type === "JSXText" && !c.value.trim()));

const clean = (s) => s.replace(/\s+/g, " ");

/** Variables bound at any level: name -> init expression */
function bindings(ast) {
  const map = {};
  walk(ast, (n) => {
    if (n.type === "VariableDeclarator" && n.id.type === "Identifier" && n.init) map[n.id.name] = n.init;
  });
  return map;
}

/** Resolve an expression to a media reference: { object } for bucket files, { url } for external. */
function mediaRef(expr, vars, seen = 0) {
  if (!expr || seen > 5) return null;
  if (expr.type === "Identifier" && vars[expr.name]) return mediaRef(vars[expr.name], vars, seen + 1);
  if (expr.type === "CallExpression" && expr.callee.name && expr.arguments[0]?.type === "StringLiteral") {
    const arg = expr.arguments[0].value;
    if (expr.callee.name === "audioUrl") return { object: `audio/${arg}` };
    if (expr.callee.name === "imageUrl") return { object: `images/${arg}.webp` };
  }
  if (expr.type === "StringLiteral") return { url: expr.value };
  if (expr.type === "TemplateLiteral" && expr.expressions.length === 0) return { url: expr.quasis[0].value.cooked };
  if (expr.type === "ArrayExpression") return mediaRef(expr.elements[0], vars, seen + 1);
  return null;
}

/** Plain text of a JSX subtree (for headings, roles, names). */
function text(node) {
  if (!node) return "";
  if (node.type === "JSXText") return node.value;
  if (node.type === "JSXExpressionContainer") {
    const e = node.expression;
    if (e.type === "StringLiteral") return e.value;
    if (e.type === "TemplateLiteral") return e.quasis.map((q) => q.value.cooked).join("");
    return "";
  }
  if (node.type === "JSXElement" || node.type === "JSXFragment") {
    if (node.type === "JSXElement" && tagName(node) === "br") return "\n";
    return node.children.map(text).join("");
  }
  return "";
}

/** JSX subtree -> markdown (used for the synopsis). */
function md(node) {
  if (node.type === "JSXText") return node.value.replace(/\s+/g, " ");
  if (node.type === "JSXExpressionContainer") return text(node).replace(/\s+/g, " ");
  if (node.type !== "JSXElement" && node.type !== "JSXFragment") return "";
  const inner = () => node.children.map(md).join("");
  if (node.type === "JSXFragment") return inner();
  const t = tagName(node);
  const wrap = (mark) => {
    const s = inner();
    const m = /^(\s*)(.*?)(\s*)$/s.exec(s);
    return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : s;
  };
  switch (t) {
    case "br": return "\n";
    case "i": case "em": return wrap("*");
    case "b": case "strong": return wrap("**");
    case "a": {
      const href = attr(node, "href");
      return typeof href === "string" ? `[${inner().trim()}](${href})` : inner();
    }
    case "p": return inner() + "\n\n";
    case "li": return "- " + inner().trim() + "\n";
    case "ul": case "ol": return inner() + "\n";
    default: return inner();
  }
}

const tidyMd = (s) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/ {2,}/g, " ")
    .trim();

function socialKind(href) {
  const h = href.toLowerCase();
  if (h.includes("music.apple.com")) return "appleMusic";
  if (h.includes("youtube.com") || h.includes("youtu.be")) return "youtube";
  if (h.includes("soundcloud.com")) return "soundcloud";
  if (h.includes("spotify.com")) return "spotify";
  if (h.includes("bandcamp.com")) return "bandcamp";
  if (h.includes("steampowered.com")) return "steam";
  if (h.includes("itch.io")) return "itch";
  return "website";
}

/** Which icon an <a> shows (the hover colour gives it away); a few pages reuse one URL for every icon. */
function iconKind(a) {
  let kind = null;
  walk(a, (n) => {
    if (kind) return false;
    if (n.type === "JSXElement" && tagName(n) === "img") kind = "appleMusic";
    if (n.type === "JSXAttribute" && n.name.name === "fill" && n.value && n.value.type === "StringLiteral") {
      const f = n.value.value.toUpperCase();
      if (f === "#FF0000") kind = "youtube";
      else if (f === "#F26F23") kind = "soundcloud";
      else if (f === "#1DB954") kind = "spotify";
    }
  });
  return kind;
}

// ---- album pages ----------------------------------------------------------------
function routesFromIndex() {
  const ast = parseFile(path.join(SRC, "index.js"));
  const imports = {}; // Component -> file
  walk(ast, (n) => {
    if (n.type === "ImportDeclaration" && n.source.value.startsWith("./pages/")) {
      imports[n.specifiers[0].local.name] = n.source.value.replace("./pages/", "") + ".jsx";
    }
  });
  const routes = [];
  walk(ast, (n) => {
    if (n.type === "JSXElement" && tagName(n) === "Route") {
      const p = attr(n, "path");
      const el = attr(n, "element");
      if (typeof p === "string" && p.startsWith("/music/") && el && el.type === "JSXElement") {
        routes.push({ slug: p.slice("/music/".length), file: imports[tagName(el)] });
      }
    }
  });
  return routes;
}

function extractAlbum(file, slug) {
  const ast = parseFile(path.join(SRC, "pages", file));
  const vars = bindings(ast);
  const album = { slug, title: "", subtitle: "", cover: null, tracks: [], socials: [], credits: [], synopsis: "", extraSections: [] };
  const warnings = [];

  let h2 = null;
  walk(ast, (n) => {
    if (n.type === "JSXElement" && tagName(n) === "h2" && attr(n, "className") === "subheadAlbum" && !h2) h2 = n;
  });
  album.title = clean(text(h2)).trim();

  // subtitle: first <p> containing an <i> after the h2, in the same parent
  walk(ast, (n) => {
    if (album.subtitle || n.type !== "JSXElement" || tagName(n) !== "p") return;
    if (n.start < h2.end) return;
    const k = kids(n);
    if (k.length === 1 && k[0].type === "JSXElement" && tagName(k[0]) === "i") album.subtitle = clean(text(k[0])).trim();
  });

  walk(ast, (n) => {
    if (n.type === "JSXElement" && tagName(n) === "img" && attr(n, "alt") === "album cover" && !album.cover) {
      album.cover = mediaRef(attr(n, "src"), vars);
    }
  });

  // tracks: the trackInfo array
  const ti = vars.trackInfo;
  if (ti && ti.type === "ArrayExpression") {
    ti.elements.forEach((o, i) => {
      const get = (k) => o.properties.find((p) => (p.key.name || p.key.value) === k)?.value;
      const v = (k) => {
        const e = get(k);
        return e && (e.type === "StringLiteral" ? e.value : e.type === "NumericLiteral" ? String(e.value) : undefined);
      };
      const audio = mediaRef(get("track"), vars);
      if (!audio) warnings.push(`track ${i + 1}: could not resolve audio`);
      album.tracks.push({ title: v("title") || "", length: v("length") || "", audio });
    });
  } else warnings.push("no trackInfo array");

  // socials: every <a target=_blank href=...> before the CREDITS heading
  let creditsH3 = null;
  const h3s = [];
  walk(ast, (n) => {
    if (n.type === "JSXElement" && tagName(n) === "h3") h3s.push(n);
  });
  creditsH3 = h3s.find((h) => clean(text(h)).trim().toUpperCase() === "CREDITS");
  walk(ast, (n) => {
    if (n.type === "JSXElement" && tagName(n) === "a" && (!creditsH3 || n.end < creditsH3.start)) {
      const href = attr(n, "href");
      const style = attr(n, "style");
      const invisible =
        style && style.type === "ObjectExpression" &&
        style.properties.some((p) => p.key && p.key.name === "opacity" && p.value.value === 0);
      if (invisible) return; // spacer icons used to centre the visible ones
      if (typeof href === "string") album.socials.push({ kind: iconKind(n) || socialKind(href), url: href });
    }
  });

  // sections after each h3: walk the h3's siblings until the next h3
  walk(ast, (n) => {
    if (n.type !== "JSXElement") return;
    const children = n.children;
    children.forEach((c, idx) => {
      if (c.type !== "JSXElement" || tagName(c) !== "h3") return;
      const heading = clean(text(c)).trim();
      const body = [];
      for (let j = idx + 1; j < children.length; j++) {
        const s = children[j];
        if (s.type === "JSXElement" && tagName(s) === "h3") break;
        body.push(s);
      }
      if (heading.toUpperCase() === "CREDITS") {
        for (const b of body) {
          if (b.type !== "JSXElement" || tagName(b) !== "ul") continue;
          const items = kids(b);
          for (let k = 0; k < items.length; k++) {
            const li = items[k];
            if (li.type !== "JSXElement") continue;
            if (/^h[4-6]$/.test(tagName(li))) {
              // A heading inside the credits list (Upstream): what follows it is that section.
              const sub = clean(text(li)).trim();
              if (sub.toUpperCase() === "SYNOPSIS") {
                album.synopsis = tidyMd(items.slice(k + 1).map(md).join(""));
                break;
              }
              album.credits.push({ type: "heading", text: sub });
              continue;
            }
            if (tagName(li) === "br") { album.credits.push({ type: "break" }); continue; }
            if (tagName(li) !== "li") continue;
            const spans = li.children.filter((x) => x.type === "JSXElement" && tagName(x) === "span");
            const name = spans.map((s) => clean(text(s)).trim()).join(", ");
            const role = clean(li.children.filter((x) => !spans.includes(x)).map(text).join("")).trim();
            if (!name && !role) continue;
            album.credits.push({ role, name });
          }
        }
      } else {
        const content = tidyMd(body.map(md).join(""));
        if (heading.toUpperCase() === "SYNOPSIS") album.synopsis = content;
        else album.extraSections.push({ heading, content });
      }
    });
  });

  // drop leading/trailing/duplicate breaks
  album.credits = album.credits.filter((c, i, a) => !(c.type === "break" && (i === 0 || i === a.length - 1 || a[i - 1].type === "break")));
  if (!album.credits.length) warnings.push("no credits found");
  if (!album.synopsis) warnings.push("no synopsis found");
  if (album.extraSections.length) warnings.push(`extra sections: ${album.extraSections.map((s) => s.heading).join(", ")}`);
  return { album, warnings };
}

// ---- music grid -----------------------------------------------------------------
function extractGrid() {
  const ast = parseFile(path.join(SRC, "pages", "Music.jsx"));
  const vars = bindings(ast);
  const out = [];
  vars.albums.elements.forEach((o) => {
    const get = (k) => o.properties.find((p) => (p.key.name || p.key.value) === k)?.value;
    out.push({
      id: get("id")?.value,
      title: get("title")?.value,
      subtitle: get("description")?.value,
      cover: mediaRef(get("img"), vars),
      preview: get("file") ? mediaRef(get("file"), vars) : null,
    });
  });
  return out;
}

/** Album.jsx maps grid titles to page routes. */
function gridLinks() {
  const src = fs.readFileSync(path.join(SRC, "components", "Album.jsx"), "utf8");
  const map = {};
  const re = /info\[0\]\.title == "([^"]+)" \? \(\s*<Link[^>]*?to="\/music\/([^"]+)"/g;
  let m;
  while ((m = re.exec(src))) map[m[1]] = m[2];
  return map;
}

// ---- credits page ---------------------------------------------------------------
function extractCredits() {
  const ast = parseFile(path.join(SRC, "pages", "Credits.jsx"));
  const vars = bindings(ast);
  const sections = []; // { heading, level, items: [{title, detail}] }
  const posters = []; // { column, image, caption (markdown) }

  // Posters: the side columns (<Col className="hideOnMobile">) hold img + caption <p> pairs.
  let colIndex = 0;
  walk(ast, (n) => {
    if (n.type !== "JSXElement" || tagName(n) !== "Col") return;
    const cls = attr(n, "className");
    if (cls !== "hideOnMobile") return;
    const side = colIndex++ === 0 ? "left" : "right";
    const children = kids(n);
    for (let i = 0; i < children.length; i++) {
      const c = children[i];
      if (c.type === "JSXElement" && tagName(c) === "img") {
        const next = children[i + 1];
        let title = "";
        let caption = "";
        if (next && next.type === "JSXElement" && tagName(next) === "p") {
          // <p><u><i>Title (year)</i></u><br/>caption…</p>
          const parts = next.children;
          const u = parts.find((x) => x.type === "JSXElement" && tagName(x) === "u");
          title = u ? clean(text(u)).trim() : "";
          caption = tidyMd(parts.filter((x) => x !== u).map(md).join(""));
        }
        posters.push({ side, image: mediaRef(attr(c, "src"), vars), title, caption });
      }
    }
    return false;
  });

  // Sections: h2/h3 headings in document order. Items:
  //   { type: "credit", title, detail }  <Credit> / <SingleCreditBullet> (bold title, "| detail")
  //   { type: "text", text }             a plain <li>, markdown
  //   { type: "group", text }            a bold group title directly inside a <ul>
  //   { type: "break" }                  a <br/> between items
  let current = null;
  const strAttr = (n, k) => {
    const e = attr(n, k);
    return typeof e === "string" ? e : e && e.type === "StringLiteral" ? e.value : "";
  };
  walk(ast, (n, parent) => {
    if (n.type !== "JSXElement") return;
    const t = tagName(n);
    if ((t === "h2" || t === "h3") && /subheadCredits/.test(attr(n, "className") || "")) {
      current = { heading: clean(text(n)).trim(), level: t === "h2" ? 1 : 2, items: [] };
      sections.push(current);
      return false;
    }
    if (!current) return;
    if (t === "Credit") {
      current.items.push({ type: "credit", title: clean(strAttr(n, "title")).trim(), detail: clean(strAttr(n, "from")).trim() });
    } else if (t === "SingleCreditBullet") {
      current.items.push({ type: "credit", title: clean(strAttr(n, "title")).trim(), detail: "" });
    } else if (t === "li") {
      current.items.push({ type: "text", text: tidyMd(md({ ...n, openingElement: { ...n.openingElement, name: { name: "span" } } })) });
      return false;
    } else if (t === "b" && parent && parent.type === "JSXElement" && tagName(parent) === "ul") {
      current.items.push({ type: "group", text: clean(text(n)).trim() });
      return false;
    } else if (t === "br" && current.items.length) {
      const last = current.items[current.items.length - 1];
      if (last.type !== "break") current.items.push({ type: "break" });
    }
  });
  for (const s of sections) {
    while (s.items.length && s.items[s.items.length - 1].type === "break") s.items.pop();
  }
  return { sections, posters };
}

// ---- main -----------------------------------------------------------------------
const routes = routesFromIndex();
const pages = {};
for (const r of routes) {
  const { album, warnings } = extractAlbum(r.file, r.slug);
  pages[r.slug] = album;
  console.log(`${r.slug.padEnd(30)} tracks=${album.tracks.length} credits=${album.credits.length} socials=${album.socials.length}${warnings.length ? "  ! " + warnings.join("; ") : ""}`);
}

const links = gridLinks();
const albums = extractGrid().map((g, order) => {
  const slug = links[g.title] || (g.id === "shp" ? "shpilkes" : null);
  const page = slug && pages[slug];
  if (slug && !page) console.log(`! grid entry ${g.title} links to missing page ${slug}`);
  return {
    ...(page || { slug: null, tracks: [], socials: [], credits: [], synopsis: "", extraSections: [] }),
    slug: page ? page.slug : null,
    title: page ? page.title : g.title,
    gridTitle: g.title,
    subtitle: page?.subtitle || g.subtitle || "",
    cover: g.cover || page?.cover,
    pageCover: page?.cover || null,
    preview: g.preview,
    order,
    hasPage: !!page,
  };
});
const orphanPages = Object.keys(pages).filter((s) => !albums.some((a) => a.slug === s));
if (orphanPages.length) console.log("! pages not in the music grid:", orphanPages.join(", "));

const credits = extractCredits();
console.log(`credits: ${credits.sections.map((s) => `${s.heading}(${s.items.filter((i) => i.type !== "break").length})`).join(", ")}; posters=${credits.posters.length}`);

const out = path.join(__dirname, "legacy-data.json");
fs.writeFileSync(out, JSON.stringify({ albums, orphanPages: orphanPages.map((s) => pages[s]), credits }, null, 2));
console.log("wrote", out);
