"use strict";
/* POST /api/reportar: recebe um relato da página reportar.html e abre uma issue com os rótulos
   "relato" e "triagem pendente". O token fica só na Vercel (RELATOS_GITHUB_TOKEN, fine-grained,
   permissão Issues: read and write apenas neste repositório). Nada de IP, cookie ou contato é guardado. */
const {normalize, title, body, gate} = require("./_relato.js");

const REPO = process.env.RELATOS_REPO || "cesargaglioni/estante-ccxp26";
const API = "https://api.github.com/repos/" + REPO + "/issues";

function send(res, status, payload) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.status(status).end(JSON.stringify(payload));
}

async function github(path, token, init = {}) {
  const response = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "estante26-relatos",
      ...(init.body ? {"Content-Type": "application/json"} : {})
    },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw Error("GitHub " + response.status);
  return response.json();
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return send(res, 405, {ok: false}); }
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!req.headers.origin || req.headers.origin !== "https://" + host) return send(res, 403, {ok: false, erro: "origem"});
  let input = req.body;
  if (typeof input === "string") { try { input = JSON.parse(input); } catch { input = null; } }
  if (JSON.stringify(input ?? null).length > 6000) return send(res, 413, {ok: false, erro: "longo"});

  const {report, error, spam} = normalize(input);
  // Robô (campo escondido preenchido ou envio instantâneo): responde como sucesso e descarta.
  if (spam) return send(res, 202, {ok: true});
  if (error) return send(res, 400, {ok: false, erro: error});

  const token = process.env.RELATOS_GITHUB_TOKEN;
  if (!token) return send(res, 503, {ok: false, erro: "indisponivel"});
  try {
    const since = new Date(Date.now() - 86400e3).toISOString();
    const recent = await github(`?labels=relato&state=all&sort=created&direction=desc&per_page=100&since=${since}`, token);
    const checked = gate(recent, report.id, Date.now());
    if (checked.duplicate) return send(res, 200, {ok: true, url: checked.duplicate});
    if (checked.limited) return send(res, 429, {ok: false, erro: "limite"});
    const issue = await github("", token, {method: "POST", body: JSON.stringify({
      title: title(report), body: body(report, new Date()), labels: ["relato", "triagem pendente"]
    })});
    return send(res, 201, {ok: true, url: issue.html_url});
  } catch (failure) {
    console.error("relato não enviado:", failure.message);
    return send(res, 502, {ok: false, erro: "github"});
  }
};
