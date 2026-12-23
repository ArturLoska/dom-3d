// Service worker aplikacji „Dom 3D”: działanie offline i szybkie uruchamianie.
// Strona (zaszyfrowana) – najpierw sieć, żeby każda publikacja była od razu widoczna; bez sieci albo przy bardzo wolnej
// (ponad 5 s) – ostatnia zapisana. three.js z CDN trzymane osobno: zostaje przy zmianie wersji strony.
const VERSION = '20261224-0056';
const LIBS = ["https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/environments/RoomEnvironment.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/math/SimplexNoise.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/objects/Sky.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/GTAOPass.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/MaskPass.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/OutputPass.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/Pass.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/RenderPass.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/ShaderPass.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/shaders/CopyShader.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/shaders/GTAOShader.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/shaders/LuminosityHighPassShader.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/shaders/OutputShader.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/shaders/PoissonDenoiseShader.js", "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js"];
const CACHE = 'dom3d-' + VERSION;
const LIB_CACHE = 'dom3d-lib';
const CORE = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

async function cacheLibs() {
  const c = await caches.open(LIB_CACHE);
  for (const req of await c.keys()) if (!LIBS.includes(req.url)) await c.delete(req);   // stara wersja biblioteki
  await Promise.all(LIBS.map(async u => { if (!await c.match(u)) await c.add(u); }));
}
self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))),
    cacheLibs(),
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('dom3d-') && k !== CACHE && k !== LIB_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
async function page(req) {
  const cache = await caches.open(CACHE);
  const net = fetch(req).then(res => { if (res.ok) cache.put('./', res.clone()); return res; });
  net.catch(() => {});
  const saved = await cache.match('./');
  if (!saved) return net;
  const slow = new Promise(r => setTimeout(() => r(saved), 5000));
  return Promise.race([net.catch(() => saved), slow]);
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('/index.html'))) {
    e.respondWith(page(req));
    return;
  }
  const lib = LIBS.includes(req.url);
  if (lib || url.origin === location.origin) {
    e.respondWith(caches.open(lib ? LIB_CACHE : CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
  }
});
