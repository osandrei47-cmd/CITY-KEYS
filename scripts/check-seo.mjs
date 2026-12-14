import { createRequire } from "node:module";
const { parse } = createRequire(import.meta.url)("next/dist/compiled/node-html-parser");

const paths = process.argv.slice(2);
const from = paths[0] === "--from" ? paths.splice(0, 2)[1] : undefined;
const site = "https://city-keys.ru";
const local = new URL("http://127.0.0.1:" + (process.env.SEO_PORT || "3000"));
const titles = new Map();
const descriptions = new Map();

async function load(path) {
  const url = new URL(path, local);
  if (!path.startsWith("/") || url.origin !== local.origin || url.search || url.hash) {
    throw Error("Нужен локальный путь без параметров и якоря");
  }
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30000) });
  if (response.status !== 200) throw Error(path + " HTTP " + response.status);
  return { headers: response.headers, html: await response.text() };
}

// The project uses one wildcard group with literal prefix rules.
function readRules(text) {
  const lines = text.split(/\r?\n/).map(line => line.split("#")[0].trim()).filter(Boolean);
  const agents = lines.filter(line => /^user-agent:/i.test(line));
  if (agents.length !== 1 || !/^user-agent:\s*\*$/i.test(agents[0])) {
    throw Error("Проверьте группы роботов вручную и обновите проверку");
  }
  return lines.filter(line => /^(dis)?allow:/i.test(line)).map(line => {
    const prefix = line.slice(line.indexOf(":") + 1).trim();
    if (/[*$]/.test(prefix)) throw Error("Нужна ручная проверка шаблонов robots.txt");
    return { prefix, allow: /^allow:/i.test(line) };
  }).filter(rule => rule.prefix).sort((a,b) => b.prefix.length - a.prefix.length || Number(b.allow) - Number(a.allow));
}

async function main() {
  if (!paths.length) throw Error("Укажите пути, например npm run check:seo -- /zhk/yamburg");
  const [{html: robots}, {html: map}] = await Promise.all([load("/robots.txt"), load("/sitemap.xml")]);
  const rules = readRules(robots);
  const urls = new Set(Array.from(map.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi), m => m[1]));
  const links = from ? parse((await load(from)).html).querySelectorAll("a[href]").map(a => a.getAttribute("href")) : [];
  for (const path of new Set(paths)) {
    try {
      const {html, headers} = await load(path);
      const doc = parse(html);
      const errors = [];
      const check = (ok, reason) => { if (!ok) errors.push(reason); };
      function one(selector, attr) {
        const nodes = doc.querySelectorAll(selector);
        const value = (attr ? nodes[0]?.getAttribute(attr) : nodes[0]?.text)?.trim();
        check(nodes.length === 1 && value, "Проверьте " + selector);
        return value;
      }
      const canonical = new URL(path,site).href;
      check(urls.has(canonical), "Нет в sitemap.xml");
      check(rules.find(rule => path.startsWith(rule.prefix))?.allow !== false, "Запрещено в robots.txt");
      const directives = doc.querySelectorAll("meta[name]").filter(n => /^(robots|googlebot|yandex|oai-searchbot)$/i.test(n.getAttribute("name"))).map(n => n.getAttribute("content"));
      check(!/\b(noindex|none)\b/i.test([headers.get("x-robots-tag"),...directives].join(",")), "Запрет индексации");
      if (from) check(links.includes(path) || links.includes(canonical), "Нет прямой ссылки с " + from);
      one("h1");
      for (const [selector, attr, seen] of [["title", null, titles], ['meta[name="description"]', "content", descriptions]]) {
        const value = one(selector, attr);
        if (!value) continue;
        check(!seen.has(value), selector + " совпадает с " + seen.get(value));
        seen.set(value, path);
      }
      check(one('link[rel="canonical"]',"href") === canonical, "Неверный canonical");
      check(one('meta[property="og:url"]',"content") === canonical, "Неверный og:url");
      for (const key of ["og:title","og:description","og:image"]) one(`meta[property="${key}"]`, "content");
      one('meta[name="twitter:card"]', "content");
      const schemas = doc.querySelectorAll('script[type="application/ld+json"]').map(s => JSON.parse(s.rawText));
      const expected = path === "/zhk/yamburg" ? "ApartmentComplex" : /^\/zhk\/yamburg\/kvartira-\d+$/.test(path) ? "Apartment" : null;
      if (expected) check(schemas.some(s => s["@type"] === expected && s.url === canonical && s.address?.addressLocality === "Кингисепп"), "Проверьте разметку " + expected);
      if (errors.length) throw Error(errors.join(", "));
      console.log("OK", path, "JSON-LD:", schemas.length);
    } catch (error) {
      console.error(path, error.message);
      process.exitCode = 1;
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
