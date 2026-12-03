"use strict";
/* Reportar bug. Na página reportar.html, cuida do formulário; em qualquer página do guia, envia os
   relatos que ficaram na fila sem rede assim que a internet volta. Só sai do aparelho o que a pessoa
   escreveu, a parte do guia, o tipo de aparelho e navegador, o tamanho da tela e a geração do guia. */
const Relatos = (() => {
  const key = "estante26-relatos";
  const endpoint = "/api/reportar";
  const screens = ["hoje", "agenda", "autografos", "mapa", "rota", "busca-feira", "paradas", "descobrir", "lista", "ficha", "catalogo", "offline", "instalar", "outra"];

  const read = () => { try { const list = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(list) ? list : []; } catch { return []; } };
  const write = list => { try { list.length ? localStorage.setItem(key, JSON.stringify(list.slice(-5))) : localStorage.removeItem(key); return true; } catch { return false; } };
  const newId = () => crypto.randomUUID?.() ?? Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);

  // De qual parte do guia a pessoa veio, pelo fragmento da página do guia (sem os valores após "=").
  function screenFrom(hash) {
    const raw = String(hash || "").replace(/^#/, "");
    const base = raw.split("=")[0];
    if (!raw) return "";
    if (base === "feira") return "busca-feira";
    if (/^(evento|obra|artista)$/.test(base)) return "ficha";
    if (base === "catalogo" || base === "criterios") return "catalogo";
    return screens.includes(base) ? base : "";
  }

  function device() {
    const ua = navigator.userAgent;
    const os = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad"
      : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "outro";
    const pick = [[/SamsungBrowser\/(\d+)/, "Samsung Internet"], [/Edg\w*\/(\d+)/, "Edge"], [/OPR\/(\d+)/, "Opera"], [/Firefox\/(\d+)|FxiOS\/(\d+)/, "Firefox"],
      [/CriOS\/(\d+)|Chrome\/(\d+)/, "Chrome"], [/Version\/(\d+)[\d.]* .*Safari/, "Safari"]];
    for (const [pattern, name] of pick) { const m = pattern.exec(ua); if (m) return {aparelho: os, navegador: name + " " + (m[1] || m[2])}; }
    return {aparelho: os, navegador: "outro"};
  }

  async function offlineReady() {
    try {
      if (typeof OfflineGuide === "undefined" || !("caches" in window)) return null;
      const state = await OfflineGuide.status(caches, new URL("./", location.href).href);
      return Boolean(state?.current);
    } catch { return null; }
  }

  async function post(item) {
    try {
      const response = await fetch(endpoint, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(item), credentials: "same-origin"});
      const data = await response.json().catch(() => ({}));
      if (response.ok) return {sent: true, url: typeof data.url === "string" && data.url.startsWith("https://github.com/") ? data.url : ""};
      // Erro do próprio relato: não adianta tentar de novo.
      if (response.status === 400 || response.status === 403 || response.status === 413) return {rejected: data.erro || "formato"};
      return {retry: response.status === 429 ? "limite" : "servidor"};
    } catch { return {retry: "rede"}; }
  }

  let flushing;
  function flush() {
    if (flushing || !navigator.onLine || !read().length) return flushing;
    flushing = (async () => {
      let sent = 0;
      for (const item of read()) {
        const result = await post({...item, contexto: {...item.contexto, naFila: true}});
        if (result.retry) break;
        write(read().filter(other => other.id !== item.id));
        if (result.sent) sent++;
      }
      document.dispatchEvent(new CustomEvent("relatos:fila", {detail: {sent, pending: read().length}}));
      return sent;
    })().finally(() => { flushing = undefined; });
    return flushing;
  }

  function setupGuideLinks() {
    // O link leva a parte do guia aberta no momento, para o formulário já vir preenchido.
    document.addEventListener("click", event => {
      const link = event.target instanceof Element ? event.target.closest("a.report-link") : null;
      if (!link) return;
      const from = screenFrom(location.hash) || (document.body.classList.contains("fair-mode") ? "" : "catalogo");
      link.href = "reportar.html" + (from ? "#de=" + from : "");
    }, true);
  }

  function setupForm(form) {
    const opened = Date.now();
    const status = document.getElementById("report-status");
    const done = document.getElementById("report-done");
    const queueNote = document.getElementById("report-queue");
    const text = form.elements.texto;
    const select = form.elements.tela;
    const counter = document.getElementById("report-count");
    const back = document.getElementById("report-back");
    const from = /^#de=([a-z-]+)$/.exec(location.hash)?.[1];
    if (from && screens.includes(from)) {
      select.value = from;
      if (from !== "catalogo" && from !== "outra" && from !== "offline" && from !== "instalar") back.href = "./#" + (from === "ficha" ? "busca-feira" : from);
    }

    const showQueue = () => {
      const n = read().length;
      queueNote.hidden = !n;
      queueNote.textContent = n === 1 ? "1 relato está guardado neste aparelho e vai ser enviado sozinho quando a internet voltar."
        : `${n} relatos estão guardados neste aparelho e vão ser enviados sozinhos quando a internet voltar.`;
    };
    const say = (message, error) => { status.textContent = message; status.classList.toggle("report-error", Boolean(error)); };
    const count = () => { counter.textContent = `${text.value.trim().length}/1000`; };
    text.addEventListener("input", () => { count(); if (status.classList.contains("report-error")) say(""); });
    count();
    showQueue();
    document.addEventListener("relatos:fila", showQueue);

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const value = text.value.trim();
      if (value.length < 10) { say("Conta um pouquinho mais: o que você fez e o que aconteceu?", true); text.focus(); return; }
      const button = form.querySelector("button[type=submit]");
      button.disabled = true;
      say("Enviando…");
      const item = {
        id: newId(), texto: value, tela: select.value, site: form.elements.site.value,
        preenchimentoMs: Date.now() - opened, criadoEm: new Date().toISOString(),
        contexto: {
          geracao: Number(document.documentElement.dataset.guideGeneration) || null,
          offlinePronto: await offlineReady(),
          instalado: matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
          largura: Math.round(innerWidth), altura: Math.round(innerHeight), ...device()
        }
      };
      const result = navigator.onLine ? await post(item) : {retry: "rede"};
      button.disabled = false;
      if (result.rejected) {
        say(result.rejected === "curto" ? "Conta um pouquinho mais: o que você fez e o que aconteceu?"
          : result.rejected === "longo" ? "Ficou comprido demais. Tenta resumir em até 1000 caracteres."
          : "Não deu para enviar esse relato. Recarregue a página e tente de novo.", true);
        return;
      }
      if (result.retry) {
        if (!write([...read(), item])) { say("Não deu para enviar nem guardar o relato. Tente de novo quando tiver internet.", true); return; }
        if (result.retry === "limite") { finish("Recebemos muitos relatos agora. O seu ficou guardado e vai ser enviado sozinho mais tarde.", ""); return; }
        finish(result.retry === "rede"
          ? "Sem internet agora. Seu relato ficou guardado neste aparelho e vai ser enviado sozinho quando a rede voltar, com o guia aberto."
          : "Não conseguimos enviar agora. Seu relato ficou guardado neste aparelho e vai ser enviado sozinho mais tarde, com o guia aberto.", "");
        return;
      }
      finish("Valeu! Seu relato chegou. A gente confere e corrige o quanto antes.", result.url);
    });

    function finish(message, url) {
      form.hidden = true;
      done.hidden = false;
      say("");
      done.querySelector("p").textContent = message;
      const follow = done.querySelector("a.report-follow");
      follow.hidden = !url;
      if (url) follow.href = url;
      showQueue();
      done.querySelector("h2").focus();
    }
    document.getElementById("report-again").addEventListener("click", () => {
      form.reset();
      if (from && screens.includes(from)) select.value = from;
      count();
      done.hidden = true;
      form.hidden = false;
      text.focus();
    });
  }

  function start() {
    const form = document.getElementById("report-form");
    if (form) setupForm(form); else setupGuideLinks();
    addEventListener("online", flush);
    setTimeout(flush, 2000);
  }
  if (typeof document !== "undefined" && typeof window !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once: true}); else start();
  }
  return {screenFrom, flush, read, key};
})();
if (typeof module !== "undefined") module.exports = Relatos;
