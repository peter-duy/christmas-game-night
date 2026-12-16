/* ==========================================================================
   The North Pole Games — sw.js
   The offline copy. After one load with a connection, the show runs with the
   router unplugged: the app shell, every backdrop and rendering that exists,
   Kaden's music, and any recorded announcer clips.

   Plain JavaScript on purpose: a service worker must be a real .js file at the
   site root so its scope covers the whole app. It has no build step.

   Three rules:
     1. App shell (html, css, js): network first with a 3 s limit, then the
        saved copy. A new push is live on the next load; no connection is fine.
        The shell is always asked for past the browser's own ten-minute
        memory, so a phone never runs new styles with old scripts.
     2. Pictures and data under assets/: saved copy at once, refreshed in the
        background. Replace a rendering upstream and the next load shows it.
     3. Audio under assets/: saved copy for good. The files are large and do
        not change.
   A file that is not there yet (a placeholder path) is never saved, so the
   moment it is delivered it is fetched for real.

   The page sends {type:'WARM', urls:[...]} once it has loaded. Those are the
   optional files, fetched one at a time so the show never competes with them.
   ========================================================================== */

const SHELL_CACHE = 'npg-shell-m2-20';
const ASSET_CACHE = 'npg-assets-20';
const SHELL = ['./', 'index.html', 'css/styles.css', 'src/main.js', 'src/state.js', 'src/games.js', 'src/announcer.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) =>(k.startsWith('npg-shell-') && k !== SHELL_CACHE) || (k.startsWith('npg-assets-') && k !== ASSET_CACHE)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Save a response only if it is a real, complete, same-origin file. Never a 404, never a partial range. */
async function keep(cacheName, request, response) {
  if (response && response.status === 200 && response.type === 'basic') {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  }
  return response;
}

function networkFirst(request) {
  const saved = () => caches.match(request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'));
  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => {
      if (!settled) {
        settled = true;
        resolve(r);
      }
    };
    const timer = setTimeout(() => saved().then((hit) => hit && done(hit)), 3000);
    // A page load is passed on as it is; a style sheet or script is revalidated with the server every time.
    (request.mode === 'navigate' ? fetch(request) : fetch(request.url, { cache: 'no-cache' }))
      .then((res) => keep(SHELL_CACHE, request, res))
      .then((res) => {
        clearTimeout(timer);
        done(res);
      })
      .catch(() => {
        clearTimeout(timer);
        saved().then((hit) => done(hit || Response.error()));
      });
  });
}

async function savedThenRefresh(request, event) {
  const hit = await caches.match(request);
  const refresh = fetch(request)
    .then((res) => keep(ASSET_CACHE, request, res))
    .catch(() => null);
  if (hit) {
    event.waitUntil(refresh);
    return hit;
  }
  return (await refresh) || Response.error();
}

async function savedForGood(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  try {
    return await keep(ASSET_CACHE, request, await fetch(request));
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // A range request (a media element seeking) goes straight to the network. The app itself loads audio whole.
  if (request.headers.has('range')) return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (path.startsWith('assets/')) {
    event.respondWith(/\.(mp3|m4a|wav|ogg)$/i.test(path) ? savedForGood(request) : savedThenRefresh(request, event));
    return;
  }
  if (request.mode === 'navigate' || path === '' || /\.(html|css|js)$/i.test(path)) event.respondWith(networkFirst(request));
});

/** Fetch the optional files the page lists, one at a time, and report progress back to it. */
async function warm(urls, client) {
  const cache = await caches.open(ASSET_CACHE);
  const list = [...new Set(urls)];
  let done = 0;
  let stored = 0;
  for (let i = 0; i < list.length; i++) {
    const url = list[i];
    try {
      if (await cache.match(url)) stored++;
      else {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.status === 200 && res.type === 'basic') {
          await cache.put(url, res.clone());
          stored++;
          // The clip manifest names the recorded announcer lines; they join the queue.
          if (/manifest\.json$/.test(url)) {
            const body = await res.json().catch(() => null);
            const base = url.replace(/manifest\.json$/, '');
            if (body && Array.isArray(body.clips)) for (const k of body.clips) if (typeof k === 'string') list.push(base + (/\.mp3$/i.test(k) ? k : `${k}.mp3`));
          }
        }
      }
    } catch {
      /* offline or missing: try again on the next load */
    }
    done++;
    if (client) client.postMessage({ type: 'WARM_PROGRESS', done, total: list.length, stored });
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'WARM' && Array.isArray(data.urls)) event.waitUntil(warm(data.urls, event.source));
});
