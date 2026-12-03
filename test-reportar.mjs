// Reportar bug: regras do relato (api/_relato.js), a função /api/reportar com o GitHub simulado
// e o mapeamento de tela do cliente (dist/reportar.js).
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require = createRequire(import.meta.url);
const R = require("./api/_relato.js");
const handler = require("./api/reportar.js");
const Relatos = require("./dist/reportar.js");

const base = {id: "a1b2c3d4-0000", texto: "Toquei em Salvar na mesa N08 e nada aconteceu.", tela: "mapa", site: "", preenchimentoMs: 9000,
  criadoEm: "2026-12-03T15:00:00Z", contexto: {geracao: 20, offlinePronto: true, largura: 412, altura: 915, aparelho: "Android", navegador: "Chrome 131"}};

// Validação e anti-spam
assert.equal(R.normalize({...base, texto: "curto"}).error, "curto");
assert.equal(R.normalize({...base, texto: "x".repeat(1001)}).error, "longo");
assert.equal(R.normalize({...base, site: "http://spam"}).spam, true, "campo-isca preenchido é robô");
assert.equal(R.normalize({...base, preenchimentoMs: 300}).spam, true, "envio instantâneo é robô");
assert.equal(R.normalize({...base, id: "<x>"}).error, "formato");
assert.equal(R.normalize([]).error, "formato");
assert.equal(R.normalize({...base, tela: "__proto__"}).report.screen, "outra");

// Privacidade e Markdown
const leaky = R.normalize({...base, texto: "Meu e-mail é fulana@exemplo.com, cel (11) 98765-4321, CPF 123.456.789-09, insta @fulana ```fim``` N08 às 14h30"}).report;
const body = R.body(leaky, new Date("2026-12-03T15:01:00Z"));
for (const secret of ["fulana@exemplo.com", "98765-4321", "123.456.789-09"]) assert.ok(!body.includes(secret), secret + " some da issue");
assert.ok(body.includes("@​fulana"), "menção desarmada");
assert.equal(body.match(/```/g).length, 2, "o texto não fecha o bloco de código");
assert.ok(body.includes("N08 às 14h30"), "mesa e horário ficam");
assert.ok(body.includes("<!-- relato-id: a1b2c3d4-0000 -->"));
assert.ok(body.includes("03/12/2026, 12:00 (São Paulo)"));
const title = R.title(leaky);
assert.ok(title.startsWith("Relato: ") && title.endsWith("(Mapa)") && !title.includes("fulana@"));

// Limite e deduplicação
const now = Date.parse("2026-12-03T15:00:00Z");
const issue = (minutesAgo, id = "outro-relato") => ({created_at: new Date(now - minutesAgo * 60e3).toISOString(), body: `<!-- relato-id: ${id} -->`, html_url: "https://github.com/x/y/issues/" + minutesAgo});
assert.deepEqual(R.gate([issue(5)], "novo-relato", now), {});
assert.equal(R.gate([issue(5, "novo-relato")], "novo-relato", now).duplicate, "https://github.com/x/y/issues/5");
assert.equal(R.gate(Array.from({length: 20}, (_, i) => issue(i)), "novo-relato", now).limited, true);
assert.deepEqual(R.gate(Array.from({length: 20}, (_, i) => issue(61 + i)), "novo-relato", now), {});
assert.equal(R.gate(Array.from({length: 100}, (_, i) => issue(61 + i * 10)), "novo-relato", now).limited, true);

// Função com GitHub simulado
function call(body, {origin = "https://estante26.vercel.app", method = "POST", token = "t"} = {}) {
  if (token) process.env.RELATOS_GITHUB_TOKEN = token; else delete process.env.RELATOS_GITHUB_TOKEN;
  return new Promise(resolve => {
    const res = {headers: {}, statusCode: 0, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; },
      end(text) { resolve({status: this.statusCode, json: JSON.parse(text), headers: this.headers}); }};
    handler({method, headers: {host: "estante26.vercel.app", origin}, body}, res);
  });
}
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push({url, init});
  if (init.method === "POST") return new Response(JSON.stringify({html_url: "https://github.com/cesargaglioni/estante-ccxp26/issues/99"}), {status: 201});
  return new Response("[]", {status: 200});
};
let r = await call(base);
assert.equal(r.status, 201); assert.equal(r.json.url, "https://github.com/cesargaglioni/estante-ccxp26/issues/99");
const created = JSON.parse(calls.at(-1).init.body);
assert.deepEqual(created.labels, ["relato", "triagem pendente"]);
assert.equal(calls.at(-1).init.headers.Authorization, "Bearer t");
assert.equal((await call(base, {origin: "https://malicioso.example"})).status, 403);
assert.equal((await call(base, {method: "GET"})).status, 405);
assert.equal((await call({...base, texto: "oi"})).status, 400);
const before = calls.length;
assert.equal((await call({...base, site: "x"})).status, 202); assert.equal(calls.length, before, "robô não chega ao GitHub");
assert.equal((await call(base, {token: ""})).status, 503);
globalThis.fetch = async () => new Response("{}", {status: 500});
assert.equal((await call(base)).status, 502);

// Cliente: tela de origem sem os valores do fragmento
assert.equal(Relatos.screenFrom("#mapa=N08"), "mapa");
assert.equal(Relatos.screenFrom("#feira"), "busca-feira");
assert.equal(Relatos.screenFrom("#obra=abc"), "ficha");
assert.equal(Relatos.screenFrom("#lista=AAAA"), "lista");
assert.equal(Relatos.screenFrom("#agenda=2026-12-04"), "agenda");
assert.equal(Relatos.screenFrom("#qualquer"), "");
assert.deepEqual(Object.keys(R.SCREENS).sort(), [...new Set(["hoje", "agenda", "autografos", "mapa", "rota", "busca-feira", "paradas", "descobrir", "lista", "ficha", "catalogo", "offline", "instalar", "outra"])].sort(), "cliente e servidor conhecem as mesmas telas");
const {readFileSync} = await import("node:fs");
const page = readFileSync(new URL("./dist/reportar.html", import.meta.url), "utf8");
assert.deepEqual([...page.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]).sort(), Object.keys(R.SCREENS).sort(), "o formulário oferece exatamente as telas aceitas");
console.log("Reportar bug: validação, privacidade, limite, deduplicação, função e telas.");
