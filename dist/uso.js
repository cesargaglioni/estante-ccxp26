"use strict";
/* Medição de uso anônima: Vercel Web Analytics e Speed Insights, sem cookies e sem armazenamento no navegador.
   O plano Hobby da Vercel não aceita eventos customizados, então cada tela ou ação vira uma
   página virtual em /uso/… (por exemplo /uso/tela/mapa ou /uso/acao/salvar), contada uma vez
   por carregamento da página. Nunca envia termos buscados, mesas, paradas ou qualquer texto
   digitado. Sem rede (uso offline) nada é enviado nem guardado. */
const Uso = (() => {
  const host = location.hostname;
  const production = host === "estante26.vercel.app";
  const optOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  const active = production && !optOut;
  const sent = new Set();

  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  if (active) {
    const script = document.createElement("script");
    script.defer = true;
    script.src = "/_vercel/insights/script.js";
    // A visita é registrada aqui, antes das páginas virtuais, para que /uso/… nunca a substitua.
    script.dataset.disableAutoTrack = "1";
    window.va("pageview", {route: "/", path: "/"});
    document.head.append(script);

    // Speed Insights (Web Vitals reais dos visitantes). O endereço enviado é sempre a raiz: o fragmento
    // pode levar uma lista compartilhada (#lista=…) ou uma ficha, e nada disso sai do aparelho.
    window.siq = window.siq || [];
    window.siq.push(["beforeSend", data => ({...data, url: location.origin + "/"})]);
    const vitals = document.createElement("script");
    vitals.defer = true;
    vitals.src = "/_vercel/speed-insights/script.js";
    vitals.dataset.route = "/";
    vitals.dataset.softNavs = "false";
    document.head.append(vitals);
  }

  function send(kind, name) {
    if (!active || !/^[a-z0-9-]{1,40}$/.test(name)) return;
    const path = "/uso/" + kind + "/" + name;
    if (sent.has(path)) return;
    sent.add(path);
    window.va("pageview", {route: path, path});
  }

  // Mesmos nomes de tela do roteador por fragmento (fair-ui.js), sem os valores após "=".
  const screens = new Set(["hoje", "agenda", "autografos", "mapa", "rota", "descobrir", "paradas", "busca-feira", "feira"]);
  const shared = new Set(["evento", "obra", "artista"]);
  function screen() {
    const raw = location.hash.slice(1);
    if (!raw) return matchMedia("(max-width: 620px)").matches ? "hoje" : "catalogo";
    const base = raw.split("=")[0];
    if (screens.has(base)) return base === "feira" ? "busca-feira" : base;
    if (shared.has(base)) return "link-compartilhado";
    if (base === "lista") return "lista-compartilhada";
    return "";
  }
  const tela = () => { const name = screen(); if (name) send("tela", name); };

  // Ações por delegação, lidas antes dos próprios manipuladores (fase de captura).
  const clicks = [
    ["#offline-save, #offline-promo-save", "offline-pedido"],
    ["#export-stops", "exportar-paradas"],
    ["#download", "baixar-csv"],
    ["a.report-link", "reportar-bug"],
    ["#route-optimize", "rota-otimizar"],
    ["#route-import", "rota-importar-paradas"],
    ["#recent-list button", "busca-recente"],
    ["#zoom-in, #zoom-out", "mapa-zoom"]
  ];
  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const save = target.closest("[data-save-id]");
    if (save && save.getAttribute("aria-pressed") !== "true") send("acao", "salvar");
    for (const [selector, name] of clicks) if (target.closest(selector)) send("acao", name);
  }, true);
  document.addEventListener("input", event => {
    if (event.target?.id === "query" && event.target.value.trim().length >= 2) {
      send("acao", document.body.classList.contains("fair-search") ? "busca-feira" : "busca");
      // Só o fato de buscar por um código de mesa (como N08), nunca o código.
      if (/^[a-n]\s*\d{1,2}$/i.test(event.target.value.trim())) send("acao", "busca-mesa");
    }
  }, true);
  document.addEventListener("submit", event => {
    if (event.target?.id === "map-form") send("acao", "mapa-buscar-mesa");
    if (event.target?.id === "route-add") send("acao", "rota-adicionar-mesa");
  }, true);

  window.addEventListener("hashchange", tela);
  addEventListener("DOMContentLoaded", () => {
    tela();
    if (matchMedia("(display-mode: standalone)").matches) send("contexto", "app-instalado");
    if ("caches" in window) {
      caches.keys().then(names => {
        if (names.some(name => name.startsWith("estante26-offline-"))) send("contexto", "guia-offline-salvo");
      }).catch(() => {});
    }
  }, {once: true});

  return {acao: name => send("acao", name), tela};
})();
