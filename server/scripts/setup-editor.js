// Sets up sign-in for the /editor page. Run from server/ in a terminal:
//
//   npm run setup-editor                         password + a QR code for each person (first-time setup)
//   npm run setup-editor -- --person "Name"      a new QR code for one person (added, or replacing theirs)
//   npm run setup-editor -- --remove "Name"      takes a person's access away
//   npm run setup-editor -- --password           changes the shared password
//
// It writes EDITOR_PASSWORD_HASH, EDITOR_TOTP_SECRETS and EDITOR_SESSION_SECRET into server/.env
// and saves each person's QR code as server/editor-setup/<name>.png. Send each person only their own
// QR code, then delete the PNGs: anyone holding one can generate that person's codes.
// The deployed backend needs the same three variables (copy them to the host's environment).

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const readline = require("readline");
const QRCode = require("qrcode");
const { hashPassword, newTotpSecret, otpauthUrl } = require("../src/auth");

const ENV_PATH = path.join(__dirname, "..", ".env");
const OUT_DIR = path.join(__dirname, "..", "editor-setup");

// ---- .env editing -------------------------------------------------------------------
function readEnv() {
  return fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, "utf8") : "";
}

function getVar(text, name) {
  const m = new RegExp(`^${name}=(.*)$`, "m").exec(text);
  if (!m) return "";
  return m[1].trim().replace(/^(["'])(.*)\1$/, "$2");
}

function setVar(text, name, value) {
  const line = `${name}="${value}"`;
  const re = new RegExp(`^${name}=.*$`, "m");
  if (re.test(text)) return text.replace(re, () => line);
  return (text.endsWith("\n") || !text ? text : text + "\n") + line + "\n";
}

const parseUsers = (s) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((e) => {
      const i = e.lastIndexOf(":");
      return { name: e.slice(0, i).trim(), secret: e.slice(i + 1).trim() };
    });
const formatUsers = (users) => users.map((u) => `${u.name}:${u.secret}`).join(",");

// ---- prompts ------------------------------------------------------------------------------
function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => {
        if (s.includes(question)) rl.output.write(s);
        else if (s === "\r\n" || s === "\n") rl.output.write(s);
        else rl.output.write("*".repeat(s.length));
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function askPassword() {
  for (;;) {
    const p1 = await ask("Shared editor password (at least 12 characters): ", { hidden: true });
    if (p1.length < 12) {
      console.log("  Too short. Use at least 12 characters; a few random words works well.");
      continue;
    }
    const p2 = await ask("Type it again: ", { hidden: true });
    if (p1 !== p2) {
      console.log("  The two passwords did not match. Try again.");
      continue;
    }
    return p1;
  }
}

function validName(name) {
  return /^[\p{L}\p{N} .'-]{1,40}$/u.test(name);
}

async function askName(label) {
  for (;;) {
    const n = (await ask(`${label}: `)).trim();
    if (validName(n)) return n;
    console.log("  Use letters, numbers, spaces, dots, apostrophes or hyphens (up to 40 characters).");
  }
}

// ---- QR codes --------------------------------------------------------------------------------
async function writeQr(user) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const url = otpauthUrl(user.secret, user.name);
  const file = path.join(OUT_DIR, `${user.name.replace(/[^\w-]+/g, "_")}.png`);
  await QRCode.toFile(file, url, { width: 360, margin: 2 });
  console.log(`\n${user.name}: scan this in Google Authenticator (+ > Scan a QR code)`);
  console.log(await QRCode.toString(url, { type: "terminal", small: true }));
  console.log(`  Saved as ${path.relative(process.cwd(), file)}`);
  console.log(`  Can't scan? Enter this setup key instead: ${user.secret.match(/.{1,4}/g).join(" ")}`);
}

// ---- main ------------------------------------------------------------------------------------
(async () => {
  const args = process.argv.slice(2);
  let env = readEnv();
  let users = parseUsers(getVar(env, "EDITOR_TOTP_SECRETS"));

  const flag = (f) => {
    const i = args.indexOf(f);
    return i === -1 ? null : args[i + 1] || "";
  };

  if (!getVar(env, "EDITOR_SESSION_SECRET")) {
    env = setVar(env, "EDITOR_SESSION_SECRET", crypto.randomBytes(32).toString("hex"));
  }

  if (args.includes("--password")) {
    env = setVar(env, "EDITOR_PASSWORD_HASH", hashPassword(await askPassword()));
    console.log("Password changed.");
  } else if (flag("--remove") !== null) {
    const name = flag("--remove");
    if (!users.some((u) => u.name === name)) {
      console.log(`No one named "${name}". Current people: ${users.map((u) => u.name).join(", ") || "none"}`);
      process.exit(1);
    }
    users = users.filter((u) => u.name !== name);
    env = setVar(env, "EDITOR_TOTP_SECRETS", formatUsers(users));
    console.log(`${name} can no longer sign in.`);
  } else if (flag("--person") !== null) {
    const name = flag("--person") || (await askName("Person's name"));
    if (!validName(name)) {
      console.log("Use letters, numbers, spaces, dots, apostrophes or hyphens (up to 40 characters).");
      process.exit(1);
    }
    const user = { name, secret: newTotpSecret() };
    users = [...users.filter((u) => u.name !== name), user];
    env = setVar(env, "EDITOR_TOTP_SECRETS", formatUsers(users));
    await writeQr(user);
  } else {
    if (users.length) {
      const again = (await ask(`The editor is already set up for ${users.map((u) => u.name).join(" and ")}. Start over with new codes for everyone? [y/N] `)).trim();
      if (!/^y(es)?$/i.test(again)) {
        console.log("Nothing changed. Use --person, --remove or --password to change one thing.");
        process.exit(0);
      }
    }
    env = setVar(env, "EDITOR_PASSWORD_HASH", hashPassword(await askPassword()));
    const first = await askName("First person's name");
    let second = await askName("Second person's name");
    while (second === first) {
      console.log("  The two names must differ.");
      second = await askName("Second person's name");
    }
    users = [first, second].map((name) => ({ name, secret: newTotpSecret() }));
    env = setVar(env, "EDITOR_TOTP_SECRETS", formatUsers(users));
    for (const u of users) await writeQr(u);
  }

  fs.writeFileSync(ENV_PATH, env, { mode: 0o600 });
  console.log(`\nSaved to ${path.relative(process.cwd(), ENV_PATH)}.`);
  console.log("Next: restart the local server, and copy EDITOR_PASSWORD_HASH, EDITOR_TOTP_SECRETS and");
  console.log("EDITOR_SESSION_SECRET to the deployed backend's environment.");
  if (fs.existsSync(OUT_DIR)) console.log(`Send each person only their own QR code from ${path.relative(process.cwd(), OUT_DIR)}/, then delete it.`);
})();
