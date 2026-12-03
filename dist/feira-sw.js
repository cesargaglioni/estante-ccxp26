"use strict";
importScripts("./offline-model.js?v=21");

const scope = self.registration.scope;
const entries = OfflineGuide.inventory(scope);
const resources = new Map(entries.map(entry => [new URL(entry.url).pathname, entry]));
const start = entries.find(entry => entry.kind === "index");
const home = start.url;
const homeURL = new URL(home);
const indexPath = new URL("index.html", scope).pathname;
const recoverable = new Set([500, 502, 503, 504]);

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

// "no-cache" revalidates with the server (a cheap 304) and reuses what the page just downloaded,
// with the same freshness as "reload".
async function download(entry) {
  const response = await fetch(entry.url, {credentials:"same-origin", cache:"no-cache"});
  if (!response.ok || response.redirected || response.type === "opaque") throw Error("Recurso indisponível");
  const sample = await response.clone().text();
  if (entry.kind === "index" || entry.kind === "changelog" || entry.kind === "report") {
    const html = sample.match(/<html\b[^>]*>/i)?.[0] ?? "";
    const expectedPage = entry.kind === "index" ? sample.includes('id="fair-stops"')
      : html.includes('data-guide-page="' + (entry.kind === "report" ? "reportar" : "changelog") + '"');
    if (!expectedPage || !html.includes('data-guide-generation="' + OfflineGuide.generation + '"')) {
      throw Error("Página de outra edição");
    }
  } else if (entry.kind === "catalog" || entry.kind === "fair") {
    if (!OfflineGuide.validData(entry.kind, JSON.parse(sample))) throw Error("Dados inesperados");
  } else if (!sample.trim() || /^\s*(?:<!doctype html\b|<html\b)/i.test(sample)) {
    throw Error("Arquivo inesperado");
  }
  return [entry.url, response];
}

async function prepare() {
  const previous = await OfflineGuide.copies(caches, scope);
  const files = await Promise.all(entries.map(download));
  const savedAt = Math.max(Date.now(), ...previous.filter(copy => copy.generation === OfflineGuide.generation).map(copy => copy.savedAt + 1));
  const name = OfflineGuide.nameFor(scope, savedAt);
  const cache = await caches.open(name);
  try {
    // Publish only after every write succeeds. The index is the completion marker.
    for (const [url, response] of files) {
      if (url !== home) await cache.put(url, response);
    }
    await cache.put(...files.find(([url]) => url === home));
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
  // Only retire copies that predate this update and belong to the same scope.
  await Promise.allSettled(previous.filter(copy => copy.generation <= OfflineGuide.generation).map(copy => caches.delete(copy.name)));
  return savedAt;
}

let pending;
self.addEventListener("message", event => {
  if (event.data?.kind !== "PREPARE" || !event.ports?.[0]) return;
  pending ??= prepare().finally(() => { pending = undefined; });
  event.waitUntil(pending.then(
    savedAt => event.ports[0].postMessage({ok:true, generation:OfflineGuide.generation, savedAt}),
    () => event.ports[0].postMessage({ok:false})
  ));
});

async function fallback(url, kind, legacyOnly) {
  for (const copy of await OfflineGuide.copies(caches, scope)) {
    if (legacyOnly && copy.generation >= OfflineGuide.generation) continue;
    const hit = await caches.match(url, {cacheName:copy.name});
    if (!hit) continue;
    if (kind !== "catalog" && kind !== "fair") return hit;
    const headers = new Headers(hit.headers);
    headers.set(OfflineGuide.cacheHeader, String(copy.generation));
    return new Response(hit.body, {status:hit.status, statusText:hit.statusText, headers});
  }
}

// Agenda and catalog fixes reach the offline copy as soon as the network delivers them, without a new
// generation: the newest copy of this generation gets the validated file in place.
async function refreshData(url, kind, response) {
  if (!response?.ok || response.redirected || response.status !== 200) return;
  const [copy] = (await OfflineGuide.copies(caches, scope)).filter(copy => copy.generation === OfflineGuide.generation);
  if (!copy) return;
  if (!OfflineGuide.validData(kind, JSON.parse(await response.clone().text()))) return;
  await (await caches.open(copy.name)).put(url, response);
}
const keepData = (event, entry, url, response) => {
  if ((entry.kind === "catalog" || entry.kind === "fair") && url === entry.url && response?.status === 200 && !response.redirected) {
    event.waitUntil(refreshData(url, entry.kind, response.clone()).catch(() => undefined));
  }
};

// A network that connects but never answers (crowded venue) must not hide a ready copy.
// Opening the guide waits less than a data request.
const slowNetwork = 4000;
const slowNavigation = 2000;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Versioned files never change within a generation: a complete copy of the current generation answers
// them without waiting for the network. The copy is renewed as a whole by prepare(), never file by file,
// so an asset from another deployment cannot enter it.
const immutable = new Set(["script", "style", "image"]);
async function current(url) {
  const [copy] = (await OfflineGuide.copies(caches, scope)).filter(copy => copy.generation === OfflineGuide.generation);
  return copy && caches.match(url, {cacheName:copy.name});
}

async function serve(event, entry, url, navigation) {
  if (immutable.has(entry.kind) && url === entry.url) {
    const copy = await current(url).catch(() => undefined);
    if (copy) return copy;
  }
  let response;
  let error;
  try {
    const network = fetch(event.request);
    response = await Promise.race([network, wait(navigation ? slowNavigation : slowNetwork)]);
    if (!response) {
      const copy = await fallback(url, entry.kind, false).catch(() => undefined);
      if (copy) {
        event.waitUntil(network.then(late => keepData(event, entry, url, late)).catch(() => undefined));
        return copy;
      }
      response = await network;
    }
    if (response.redirected) return response;
    if (!recoverable.has(response.status)) {
      // The static host ignores cache-busting queries. An old HTML page needs its matching assets.
      if (response.status === 200 && url !== entry.url) {
        return await fallback(url, entry.kind, true).catch(() => undefined) ?? response;
      }
      keepData(event, entry, url, response);
      return response;
    }
  } catch (failure) {
    error = failure;
  }
  const copy = await fallback(url, entry.kind, false).catch(() => undefined);
  if (copy) return copy;
  if (response) return response;
  throw error;
}

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.hash = "";
  if (url.origin !== homeURL.origin) return;
  const navigation = event.request.mode === "navigate" && (url.pathname === homeURL.pathname || url.pathname === indexPath);
  const entry = navigation ? start : resources.get(url.pathname);
  if (!entry || (!navigation && entry.kind === "index")) return;
  event.respondWith(serve(event, entry, navigation ? home : url.href, event.request.mode === "navigate"));
});
