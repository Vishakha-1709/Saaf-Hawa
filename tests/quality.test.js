"use strict";
// Guards for design and security rules that are easy to break by accident.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const A = require("../lib/airquality.js");

const root = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const lum = (h) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const css = read("css/style.css");
const v = (name) => {
  const hex = css.match(new RegExp("--" + name + ":\\s*#([0-9a-fA-F]{3,6})\\s*;"))[1];
  return "#" + (hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex);
};

test("text colours meet WCAG AA (4.5:1) on every surface they appear on", () => {
  for (const fg of ["ink", "mute", "accent"])
    for (const bg of ["bg", "card", "accent2"]) {
      if (fg === "accent" && bg === "bg") continue;
      assert.ok(ratio(v(fg), v(bg)) >= 4.5, `${fg} on ${bg} = ${ratio(v(fg), v(bg)).toFixed(2)}`);
    }
  assert.ok(ratio("#ffffff", v("accent")) >= 4.5, "white on accent");
});
test("chart colours meet the 3:1 non-text contrast rule against white", () => {
  for (const b of A.BANDS) assert.ok(ratio(b.c, "#ffffff") >= 3, `${b.c} = ${ratio(b.c, "#ffffff").toFixed(2)}`);
});
test("no inline style attributes in markup or generated HTML, so the CSP can forbid them", () => {
  for (const f of ["index.html", ...fs.readdirSync(path.join(root, "js")).map((x) => "js/" + x)])
    assert.ok(!/style\s*=\s*["']/.test(read(f)), f + " contains an inline style attribute");
});
test("Content-Security-Policy is strict", () => {
  const csp = JSON.parse(read("vercel.json")).headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp));
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
});
test("no secrets are committed: .env is ignored and no key-like strings exist in source", () => {
  assert.match(read(".gitignore"), /^\.env$/m);
  for (const f of [
    "api/chat.js",
    "index.html",
    ...fs.readdirSync(path.join(root, "js")).map((x) => "js/" + x),
    ".env.example"
  ])
    assert.ok(
      !/AIza[0-9A-Za-z_-]{30,}|gsk_[0-9A-Za-z]{20,}|sk-ant-[0-9A-Za-z_-]{20,}/.test(read(f)),
      f + " looks like it contains a key"
    );
});
