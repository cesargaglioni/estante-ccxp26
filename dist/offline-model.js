"use strict";
const OfflineGuide = (() => {
  const generation = 21;
  const prefix = "estante26-offline-";
  const cacheHeader = "X-Estante-Offline-Generation";
  const versioned = file => "./" + file + "?v=" + generation;
  const workerPath = versioned("feira-sw.js");
  const dataPaths = {catalog:versioned("catalog.json"), fair:versioned("feira.json")};

  function validData(kind, json) {
    if (kind === "catalog") {
      return Array.isArray(json?.people) && json.people.every(person =>
        typeof person?.name === "string" && Array.isArray(person.works) &&
        person.works.every(work => typeof work?.title === "string"));
    }
    return kind === "fair" && Array.isArray(json?.events) &&
      json.events.every(event => typeof event?.id === "string") &&
      json.locations != null && typeof json.locations === "object" && !Array.isArray(json.locations) &&
      Object.values(json.locations).every(places =>
        Array.isArray(places) && places.every(place => typeof place?.place === "string"));
  }

  function inventory(scope) {
    const scripts = ["uso", "offline-model", "fair-model", "edition-model", "saved-stops", "app", "pocket-model", "pocket-ui", "fair-ui", "reportar"];
    const paths = [
      ["./", "index"], ["./changelog.html", "changelog"], ["./reportar.html", "report"],
      [dataPaths.catalog, "catalog"], [dataPaths.fair, "fair"],
      [versioned("style.css"), "style"], ["./capa-gibi.svg?v=3", "image"],
      [versioned("catalog-layout.css"), "style"],
      // Instalação na tela inicial: o manifesto e os ícones também abrem sem rede.
      ["./manifest.webmanifest", "manifest"], ["./icon-192.png", "image"],
      ["./icon-512.png", "image"], ["./apple-touch-icon.png", "image"],
      ...scripts.map(name => [versioned(name + ".js"), "script"])
    ];
    return paths.map(([path, kind]) => ({url:new URL(path, scope).href, kind}));
  }

  function nameFor(scope, savedAt) {
    return prefix + "v" + generation + "-" + savedAt + "@" + encodeURIComponent(new URL(scope).pathname);
  }

  function identify(name) {
    const legacy = /^estante26-offline-feira([1-4])$/.exec(name);
    if (legacy) {
      const revision = Number(legacy[1]);
      return {name, generation:4 + revision, revision, savedAt:null};
    }
    const version = /^estante26-offline-v(\d+)-(\d+)(?:@([^@]+))?$/.exec(name);
    if (!version) return null;
    const savedAt = Number(version[2]);
    if (!Number.isFinite(new Date(savedAt).getTime())) return null;
    return {name, generation:Number(version[1]), savedAt};
  }

  async function legacyComplete(storage, copy, scope) {
    // These workers wrote the index alongside the other files, so its presence alone is insufficient.
    const n = copy.revision;
    const required = ["./", "app.js?v=feira" + n, "style.css?v=feira" + n, "fair-model.js?v=1",
      "fair-ui.js?v=" + n, "feira.json?v=" + n, "catalog.json", "capa-gibi.svg"];
    if (n >= 2) required.push("pocket-model.js?v=1", "pocket-ui.js?v=1");
    if (n >= 3) required.push("edition-model.js?v=" + (n - 2));
    const cache = await storage.open(copy.name);
    const available = new Set((await cache.keys()).map(request => request.url));
    return required.every(path => available.has(new URL(path, scope).href));
  }

  async function copies(storage, scope) {
    const known = (await storage.keys()).map(identify).filter(Boolean);
    known.sort((a, b) => b.generation - a.generation || b.savedAt - a.savedAt);
    const complete = [];
    const home = new URL("./", scope).href;
    // A published copy has a home entry for this specific guide scope.
    for (const copy of known) {
      if (!await storage.match(home, {cacheName:copy.name})) continue;
      if (!copy.revision || await legacyComplete(storage, copy, scope)) complete.push(copy);
    }
    return complete;
  }

  async function status(storage, scope) {
    const [copy] = await copies(storage, scope);
    return copy && {current:copy.generation === generation, savedAt:copy.savedAt};
  }

  const fromCache = response => response.headers?.has(cacheHeader) ?? false;
  return {generation, workerPath, dataPaths, validData, inventory, nameFor, copies, status, cacheHeader, fromCache};
})();
if (typeof module !== "undefined") module.exports = OfflineGuide;
