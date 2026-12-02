"use strict";
importScripts("./offline-model.js?v=13");

const scope = self.registration.scope;
const entries = OfflineGuide.inventory(scope);
const resources = new Map(entries.map(entry => [new URL(entry.url).pathname, entry]));
const home = new URL("./", scope).href;
const indexPath = new URL("index.html", scope).pathname;
const recoverable = new Set([500, 502, 503, 504]);

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

async function download(entry) {
  const response = await fetch(entry.url, {credentials:"same-origin", cache:"reload"});
  if (!response.ok || response.redirected || response.type === "opaque") throw Error("Recurso indisponível");
  const sample = await response.clone().text();
  if (entry.kind === "index" || entry.kind === "changelog") {
    const html = sample.match(/<html\b[^>]*>/i)?.[0] ?? "";
    const expectedPage = entry.kind === "changelog" ? html.includes('data-guide-page="changelog"') : sample.includes('id="fair-stops"');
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

async function fallback(url, kind) {
  for (const copy of await OfflineGuide.copies(caches, scope)) {
    const hit = await caches.match(url, {cacheName:copy.name});
    if (!hit) continue;
    if (kind !== "catalog" && kind !== "fair") return hit;
    const headers = new Headers(hit.headers);
    headers.set(OfflineGuide.cacheHeader, String(copy.generation));
    return new Response(hit.body, {status:hit.status, statusText:hit.statusText, headers});
  }
}

async function serve(request, url, kind) {
  let response;
  let error;
  try {
    response = await fetch(request);
    if (response.redirected || !recoverable.has(response.status)) return response;
  } catch (failure) {
    error = failure;
  }
  const copy = await fallback(url, kind).catch(() => undefined);
  if (copy) return copy;
  if (response) return response;
  throw error;
}

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.hash = "";
  if (url.origin !== new URL(home).origin) return;
  const navigation = event.request.mode === "navigate" && (url.pathname === new URL(home).pathname || url.pathname === indexPath);
  const entry = resources.get(url.pathname);
  if (!navigation && (!entry || entry.kind === "index")) return;
  event.respondWith(serve(event.request, navigation ? home : url.href, navigation ? "index" : entry.kind));
});
