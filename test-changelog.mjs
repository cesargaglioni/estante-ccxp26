import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import offline from "./dist/offline-model.js";

function fixture(t, notes) {
  const root = mkdtempSync(join(tmpdir(), "estante-changelog-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "docs/releases"), { recursive: true });
  mkdirSync(join(root, "dist"));
  for (const path of ["changelog.mjs", "dist/offline-model.js"]) {
    copyFileSync(new URL(path, import.meta.url), join(root, path));
  }
  for (const [filename, markdown] of Object.entries(notes)) {
    writeFileSync(join(root, "docs/releases", filename), markdown);
  }
  return {
    page: join(root, "dist/changelog.html"),
    run: (...args) => spawnSync(process.execPath, ["changelog.mjs", ...args], { cwd: root, encoding: "utf8" })
  };
}

test("gera notas estáticas em ordem SemVer, com datas, links, seções e âncoras permanentes", t => {
  const { page, run } = fixture(t, {
    "1.10.0.md": "# 1.10.0 — 2024-02-29\n\nVeja obras de Ana & Rui.\n\n## Atualizações do catálogo\n- Fonte da mesa: [Guia & mapa](https://example.org/guia_(SP)?mesa=1&dia=2).\n  Retirada no sábado.\n",
    "1.9.0.md": "# 1.9.0 — 2024-01-12\r\n\r\nUse [Minhas paradas](./#paradas) para guardar a ficha <antiga>.\r\n"
  });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const html = readFileSync(page, "utf8");
  assert.ok(html.indexOf('id="v1-10-0"') < html.indexOf('id="v1-9-0"'));
  for (const id of ["v1-9-0", "v1-10-0"]) {
    assert.ok(html.includes(`id="${id}"`));
    assert.ok(html.includes(`href="#${id}"`));
  }
  assert.ok(html.includes(`data-guide-generation="${offline.generation}"`));
  assert.ok(html.includes(`href="style.css?v=${offline.generation}"`));
  assert.match(html, /data-guide-page="changelog"/);
  assert.match(html, /<time datetime="2024-02-29">29 de fevereiro de 2024<\/time>/);
  assert.match(html, /href="\.\/#catalogo"/);
  assert.match(html, /Ana &amp; Rui/);
  assert.match(html, /href="https:\/\/example\.org\/guia_\(SP\)\?mesa=1&amp;dia=2">Guia &amp; mapa<\/a>\. Retirada no sábado/);
  assert.match(html, /href="\.\/#paradas">Minhas paradas<\/a>/);
  assert.match(html, /&lt;antiga&gt;/);
  assert.doesNotMatch(html, /<script|<h3>Novidades<\/h3>/);
  assert.equal(run().status, 0);
  assert.equal(readFileSync(page, "utf8"), html);
  assert.equal(run("--check").status, 0);

  writeFileSync(page, "HTML antigo");
  const stale = run("--check");
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /desatualizado/);
  assert.equal(readFileSync(page, "utf8"), "HTML antigo");
});

test("rejeita dois arquivos que declaram a mesma versão", t => {
  const note = "# 1.0.0 — 2024-02-29\n\nPrimeira edição.";
  const { run } = fixture(t, { "1.0.0.md": note, "1.2.0.md": note });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /duplicada/);
});

const invalidNotes = [
  ["a versão do nome diverge do título", "# 2.0.0 — 2024-03-01\n\nResumo.", /nome deve ser 2\.0\.0\.md/],
  ["a versão tem zero à esquerda", "# 01.0.0 — 2024-03-01\n\nResumo.", /título/],
  ["o dia não existe nesse mês", "# 1.0.0 — 2025-02-29\n\nResumo.", /data inválida/],
  ["falta o resumo", "# 1.0.0 — 2024-03-01\n\n## Novidades\n- Nova rota.", /falta o resumo/],
  ["uma seção foi repetida", "# 1.0.0 — 2024-03-01\n\nResumo.\n## Correções\n- Mesa.\n## Correções\n- Rota.", /seção desconhecida ou repetida/],
  ["uma seção está vazia", "# 1.0.0 — 2024-03-01\n\nResumo.\n## Novidades", /está vazia/],
  ["o link não abre uma página", "# 1.0.0 — 2024-03-01\n\nLeia a [fonte](data:text/plain,teste).", /Endereço inválido/]
];
for (const [description, markdown, expected] of invalidNotes) {
  test(`rejeita uma nota quando ${description}`, t => {
    const { run } = fixture(t, { "1.0.0.md": markdown });
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, expected);
  });
}
