#!/usr/bin/env node
/* ============================================================
   Inlines the stylesheet and every script into one HTML file,
   so the whole app can be opened, emailed or hosted as a single
   page. Run: node tools/build-single.js
   ============================================================ */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

let html = read("index.html");

/* local stylesheets → <style>; remote ones (the web font) stay as links */
html = html.replace(/[ \t]*<link rel="stylesheet" href="([^"]+)">\n?/g, (whole, href) =>
  /^https?:\/\//.test(href) ? whole : `<style>\n${read(href).trim()}\n</style>\n`);

/* scripts → inline, in the order the page declares them */
const scripts = [];
html = html.replace(/[ \t]*<script src="([^"]+)"><\/script>\n?/g, (_, src) => {
  scripts.push(read(src).trim());
  return "";
});
/* a replacer function, so "$$" and "$&" inside the source are not
   treated as replacement patterns and silently mangled */
const bundle = `<script>\n${scripts.join("\n\n")}\n</script>\n</body>`;
html = html.replace("</body>", () => bundle);

/* a note for anyone who opens the built file in an editor */
html = html.replace("<head>", () =>
  `<head>\n<!-- Built by tools/build-single.js — edit the sources in assets/, not this file. -->`);

fs.mkdirSync(path.join(root, "dist"), { recursive: true });
const out = path.join(root, "dist", "be-you.html");
fs.writeFileSync(out, html);

const kb = (fs.statSync(out).size / 1024).toFixed(0);
console.log(`dist/be-you.html — ${scripts.length} scripts inlined, ${kb} KB`);
