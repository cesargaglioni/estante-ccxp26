import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import offline from "./dist/offline-model.js";

const notesDirectory = new URL("./docs/releases/", import.meta.url);
const output = new URL("./dist/changelog.html", import.meta.url);
const groups = ["Novidades", "Correções", "Atualizações do catálogo", "Ação necessária"];
const headingPattern = /^# ((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)) — (\d{4}-\d{2}-\d{2})$/;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" });

function escapeHTML(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

// Notes use plain prose and Markdown links. Escape prose and link attributes separately.
function inlineHTML(text) {
  let html = "";
  let from = 0;
  const links = /\[([^\]\n]+)\]\((?:<([^>\s]+)>|((?:[^()<>\s]|\([^()\s]*\))+))\)/g;
  for (const match of text.matchAll(links)) {
    const href = match[2] ?? match[3];
    if (!/^\.\/#[\w=-]+$/.test(href) && !(/^https?:\/\//i.test(href) && URL.canParse(href))) {
      throw new Error(`Endereço inválido na nota: ${href}`);
    }
    html += escapeHTML(text.slice(from, match.index));
    html += `<a href="${escapeHTML(href)}">${escapeHTML(match[1])}</a>`;
    from = match.index + match[0].length;
  }
  return html + escapeHTML(text.slice(from));
}

function parseNote(file) {
  const path = new URL(encodeURIComponent(file), notesDirectory);
  const [firstLine, ...lines] = readFileSync(path, "utf8").trimEnd().split(/\r?\n/);
  const heading = headingPattern.exec(firstLine);
  if (!heading) throw new Error(`${file}: esperado o título "# X.Y.Z — AAAA-MM-DD".`);
  const [, version, date] = heading;
  const published = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(published.getTime()) || published.toISOString().slice(0, 10) !== date) {
    throw new Error(`${file}: data inválida (${date}).`);
  }

  const summary = [];
  const sections = new Map();
  let items;
  for (const line of lines) {
    if (!line.trim()) continue;
    if (line.startsWith("## ")) {
      const name = line.slice(3).trim();
      if (!groups.includes(name) || sections.has(name)) {
        throw new Error(`${file}: seção desconhecida ou repetida (${name}).`);
      }
      items = [];
      sections.set(name, items);
    } else if (/^- \S/.test(line) && items) {
      items.push(line.slice(2).trimEnd());
    } else if (/^ {2,}\S/.test(line) && items?.length) {
      items[items.length - 1] += " " + line.trim();
    } else if (!items && !/^(?:#|[-*+] |[0-9]+[.)] )/.test(line.trimStart())) {
      summary.push(line.trim());
    } else {
      throw new Error(`${file}: linha fora do formato da nota (${line}).`);
    }
  }
  if (!summary.length) throw new Error(`${file}: falta o resumo da versão.`);
  for (const [name, entries] of sections) {
    if (!entries.length) throw new Error(`${file}: a seção ${name} está vazia.`);
  }
  return { file, version, date, published, summary: summary.join(" "), sections };
}

function latestFirst(a, b) {
  const left = a.version.split(".").map(BigInt);
  const right = b.version.split(".").map(BigInt);
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return left[i] > right[i] ? -1 : 1;
  }
  return 0;
}

function releaseHTML(note) {
  const id = "v" + note.version.replaceAll(".", "-");
  const sections = [];
  for (const [name, items] of note.sections) {
    sections.push(`    <section>
      <h3>${name}</h3>
      <ul>
${items.map(item => `        <li>${inlineHTML(item)}</li>`).join("\n")}
      </ul>
    </section>`);
  }
  return `  <article class="release-note" id="${id}">
    <header class="release-heading">
      <h2><a href="#${id}">Versão ${note.version}</a></h2>
      <time datetime="${note.date}">${dateFormat.format(note.published)}</time>
    </header>
    <p class="release-summary">${inlineHTML(note.summary)}</p>
${sections.join("\n")}
  </article>`;
}

function buildPage() {
  const notes = readdirSync(notesDirectory).filter(file => file.endsWith(".md")).map(parseNote).sort(latestFirst);
  if (!notes.length) throw new Error("Nenhuma nota em docs/releases/.");
  const versions = new Set();
  for (const { version } of notes) {
    if (versions.has(version)) throw new Error(`Versão duplicada: ${version}.`);
    versions.add(version);
  }
  for (const { file, version } of notes) {
    if (file !== version + ".md") throw new Error(`${file}: o nome deve ser ${version}.md, conforme o título.`);
  }
  return `<!doctype html>
<html lang="pt-BR" data-guide-page="changelog" data-guide-generation="${offline.generation}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Notas de cada versão do guia Estante CCXP26.">
  <title>Histórico de versões · Estante CCXP26</title>
  <link rel="stylesheet" href="style.css?v=${offline.generation}">
</head>
<body class="changelog-page">
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header class="bar">
  <div class="wrap top">
    <a class="wordmark" href="./">ESTANTE <b>26</b></a>
    <a class="changelog-back" href="./#catalogo">Voltar ao catálogo</a>
  </div>
</header>
<main id="conteudo" tabindex="-1" class="wrap changelog">
  <h1>Histórico de versões</h1>
${notes.map(releaseHTML).join("\n")}
</main>
<footer class="wrap site-footer">ESTANTE 26 · Guia de pesquisa, sem vínculo com a CCXP</footer>
</body>
</html>
`;
}

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--check")) {
    throw new Error("Uso: node changelog.mjs [--check]");
  }
  const page = buildPage();
  if (args[0] === "--check") {
    if (readFileSync(output, "utf8") !== page) {
      throw new Error("dist/changelog.html está desatualizado. Execute node changelog.mjs.");
    }
  } else {
    writeFileSync(output, page);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
