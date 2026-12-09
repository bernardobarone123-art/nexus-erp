/* Nexus One — service worker mínimo e seguro.
 * NUNCA guarda páginas autenticadas, API ou dados: só arquivos estáticos do app (_next/static, ícones)
 * e uma página offline. Navegações sempre vão à rede. */
const VERSION = "nexus-one-v1";
const STATIC = ["/offline.html", "/brand/icon-192.png", "/brand/icon-512.png"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(STATIC)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (req.mode === "navigate") { // páginas: sempre rede; offline mostra aviso (sem dados privados em cache)
    e.respondWith(fetch(req).catch(() => caches.match("/offline.html"))); return;
  }
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/")) { // imutáveis: cache-first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res; })));
  }
});
