// Every Bulgarian text in the app must have an English translation, with the same {0} placeholders.
const fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), ts = require(path.join(root, "node_modules/typescript"));
const cyr = /[А-Яа-я]/, ok = (n, c, x = "") => { console.log(c ? "PASS" : "FAIL", n, c ? "" : x); if (!c) process.exitCode = 1; };
const load = (f, req = require) => { const m = { exports: {} }; new Function("exports", "module", "require", ts.transpileModule(fs.readFileSync(path.join(root, f), "utf8"), { compilerOptions: { module: "commonjs", target: "es2022" } }).outputText)(m.exports, m, req); return m.exports; };
const { en } = load("lib/i18n/en.ts"), { translator, chooseLang } = load("lib/i18n/index.ts", () => ({ en }));
const files = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
// JSX text the way React reads it
const jsx = (s) => { const l = s.split(/\r?\n/); return l.map((x, i) => { x = x.replace(/\t/g, " "); if (i > 0) x = x.replace(/^ +/, ""); if (i < l.length - 1) x = x.replace(/ +$/, ""); return x; }).filter(Boolean).join(" "); };

const missing = [], loose = [], used = new Set();
for (const f of ["app", "components", "lib"].flatMap(files)) {
  if (f === "lib/i18n/en.ts" || f === "components/Lang.tsx") continue;
  const sf = ts.createSourceFile(f, fs.readFileSync(path.join(root, f), "utf8"), 99, true, f.endsWith("x") ? 4 : 3);
  const need = (k) => { used.add(k); if (!(k in en)) missing.push(`${f}: ${k}`); };
  // a word placed inside a longer sentence must be translated on its own, or the sentence comes out mixed
  const mixed = (n) => { for (let p = n.parent; p && !ts.isStatement(p); p = p.parent) { if (ts.isCallExpression(p) && p.expression.getText(sf) === "tr") return false; if (ts.isTemplateExpression(p)) return true; } return false; };
  const visit = (n) => {
    if (ts.isStringLiteral(n) && cyr.test(n.text) && !n.text.trim().startsWith("## ") && mixed(n)) loose.push(`${f}: ${n.text}`);
    if (ts.isTemplateExpression(n)) {
      const own = n.head.text + n.templateSpans.map((s) => s.literal.text).join("");
      if (cyr.test(own)) {
        if (ts.isTaggedTemplateExpression(n.parent) && n.parent.tag.getText(sf) === "tr") need(n.head.text + n.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join(""));
        else if (/## /.test(own)) (own.match(/## [^"\n]+/g) || []).forEach((l) => need(l)); // AI prompts: the headings are translated
        else loose.push(`${f}: ${own.slice(0, 80)}`);
      }
    } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) { if (cyr.test(n.text)) need(n.text.trim().startsWith("## ") ? n.text.trim() : n.text); }
    else if (ts.isJsxText(n) && cyr.test(n.text)) loose.push(`${f}: ${jsx(n.text)}`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
ok(`i18n: all ${used.size} texts are translated`, !missing.length, "\n" + missing.join("\n"));
ok("i18n: no text skips the translator", !loose.length, "\n" + loose.join("\n"));
if (process.argv[2] === "unused") console.log(Object.keys(en).filter((k) => !used.has(k)).join("\n"));
const marks = (s) => (s.match(/\{\d+\}/g) || []).sort().join();
ok("i18n: placeholders match", Object.entries(en).every(([k, v]) => marks(k) === marks(v)), Object.entries(en).filter(([k, v]) => marks(k) !== marks(v)).join("\n"));
ok("i18n: no Bulgarian in the English text", !Object.values(en).some((v) => cyr.test(v)), Object.values(en).filter((v) => cyr.test(v)).join("\n"));
const t = translator("en"), b = translator("bg");
ok("i18n: values are filled in", t`преди ${3} дни` === "3 days ago" && b`преди ${3} дни` === "преди 3 дни" && t("Tesla") === "Tesla" && t("constructor") === "constructor");
ok("i18n: own choice, then saved, then browser", chooseLang("a=1; aurum-lang=en", "bg", "bg") === "en" && chooseLang("", "bg", "en") === "bg" && chooseLang(null, null, "bg-BG,bg;q=0.9") === "bg" && chooseLang(null, null, "de-DE") === "en");
