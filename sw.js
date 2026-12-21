/* Cache simples para abrir offline e foco ao tocar na notificação. */
var CACHE = 'terco-v65';
var FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
var AUDIO = ["audio/la/anjo.mp3","audio/la/ave.mp3","audio/la/credo.mp3","audio/la/defuntos.mp3","audio/la/fatima.mp3","audio/la/gloria.mp3","audio/la/gracas.mp3","audio/la/invocacoes.mp3","audio/la/learn/ave/0.mp3","audio/la/learn/ave/1.mp3","audio/la/learn/ave/2.mp3","audio/la/learn/ave/3.mp3","audio/la/learn/ave/4.mp3","audio/la/learn/ave/5.mp3","audio/la/learn/ave/6.mp3","audio/la/learn/ave/7.mp3","audio/la/learn/credo/0.mp3","audio/la/learn/credo/1.mp3","audio/la/learn/credo/2.mp3","audio/la/learn/credo/3.mp3","audio/la/learn/credo/4.mp3","audio/la/learn/credo/5.mp3","audio/la/learn/credo/6.mp3","audio/la/learn/credo/7.mp3","audio/la/learn/credo/8.mp3","audio/la/learn/credo/9.mp3","audio/la/learn/fatima/0.mp3","audio/la/learn/fatima/1.mp3","audio/la/learn/fatima/2.mp3","audio/la/learn/fatima/3.mp3","audio/la/learn/gloria/0.mp3","audio/la/learn/gloria/1.mp3","audio/la/learn/gloria/2.mp3","audio/la/learn/gloria/3.mp3","audio/la/learn/gloria/4.mp3","audio/la/learn/pai/0.mp3","audio/la/learn/pai/1.mp3","audio/la/learn/pai/2.mp3","audio/la/learn/pai/3.mp3","audio/la/learn/pai/4.mp3","audio/la/learn/pai/5.mp3","audio/la/learn/pai/6.mp3","audio/la/learn/pai/7.mp3","audio/la/learn/pai/8.mp3","audio/la/learn/pelosinal/0.mp3","audio/la/learn/pelosinal/1.mp3","audio/la/learn/pelosinal/2.mp3","audio/la/learn/pelosinal/3.mp3","audio/la/learn/salve/0.mp3","audio/la/learn/salve/1.mp3","audio/la/learn/salve/2.mp3","audio/la/learn/salve/3.mp3","audio/la/learn/salve/4.mp3","audio/la/learn/salve/5.mp3","audio/la/learn/salve/6.mp3","audio/la/myst-dolorosos-0.mp3","audio/la/myst-dolorosos-1.mp3","audio/la/myst-dolorosos-2.mp3","audio/la/myst-dolorosos-3.mp3","audio/la/myst-dolorosos-4.mp3","audio/la/myst-gloriosos-0.mp3","audio/la/myst-gloriosos-1.mp3","audio/la/myst-gloriosos-2.mp3","audio/la/myst-gloriosos-3.mp3","audio/la/myst-gloriosos-4.mp3","audio/la/myst-gozosos-0.mp3","audio/la/myst-gozosos-1.mp3","audio/la/myst-gozosos-2.mp3","audio/la/myst-gozosos-3.mp3","audio/la/myst-gozosos-4.mp3","audio/la/myst-luminosos-0.mp3","audio/la/myst-luminosos-1.mp3","audio/la/myst-luminosos-2.mp3","audio/la/myst-luminosos-3.mp3","audio/la/myst-luminosos-4.mp3","audio/la/oferecimento.mp3","audio/la/pai.mp3","audio/la/pelosinal.mp3","audio/la/salve.mp3","audio/la/saopatricio.mp3","audio/la/sinal.mp3","audio/la/vint-0.mp3","audio/la/vint-1.mp3","audio/la/vint-2.mp3","audio/m/anjo.mp3","audio/m/ave.mp3","audio/m/credo.mp3","audio/m/defuntos.mp3","audio/m/fatima.mp3","audio/m/gloria.mp3","audio/m/gracas.mp3","audio/m/myst-dolorosos-0.mp3","audio/m/myst-dolorosos-1.mp3","audio/m/myst-dolorosos-2.mp3","audio/m/myst-dolorosos-3.mp3","audio/m/myst-dolorosos-4.mp3","audio/m/myst-gloriosos-0.mp3","audio/m/myst-gloriosos-1.mp3","audio/m/myst-gloriosos-2.mp3","audio/m/myst-gloriosos-3.mp3","audio/m/myst-gloriosos-4.mp3","audio/m/myst-gozosos-0.mp3","audio/m/myst-gozosos-1.mp3","audio/m/myst-gozosos-2.mp3","audio/m/myst-gozosos-3.mp3","audio/m/myst-gozosos-4.mp3","audio/m/myst-luminosos-0.mp3","audio/m/myst-luminosos-1.mp3","audio/m/myst-luminosos-2.mp3","audio/m/myst-luminosos-3.mp3","audio/m/myst-luminosos-4.mp3","audio/m/invocacoes.mp3","audio/m/saopatricio.mp3","audio/m/oferecimento.mp3","audio/m/pai.mp3","audio/m/pelosinal.mp3","audio/m/salve.mp3","audio/m/sinal.mp3","audio/m/vint-0.mp3","audio/m/vint-1.mp3","audio/m/vint-2.mp3","audio/m/examPresenca.mp3","audio/m/examEspirito.mp3","audio/m/examGracas.mp3","audio/m/examGeralDeus.mp3","audio/m/examGeralProximo.mp3","audio/m/examGeralEu.mp3","audio/m/examParticular.mp3","audio/m/examContricao.mp3","audio/m/examEntrega.mp3","audio/m/examSalmo.mp3","audio/m/dmEternal.mp3","audio/m/dmPassion.mp3","audio/m/dmHoly.mp3","audio/m/dmClose.mp3","audio/m/smOpening.mp3","audio/m/smClose.mp3","audio/m/smSalut-0.mp3","audio/m/smSalut-1.mp3","audio/m/smSalut-2.mp3","audio/m/smSalut-3.mp3","audio/m/smSalut-4.mp3","audio/m/smSalut-5.mp3","audio/m/smSalut-6.mp3","audio/m/smSalut-7.mp3","audio/m/smSalut-8.mp3","audio/m/comPai.mp3","audio/m/comPaz.mp3","audio/m/comCordeiro.mp3","audio/m/comDigno.mp3","audio/m/trindade.mp3","audio/la/trindade.mp3","audio/m/purgLonga.mp3"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES).then(function () {
      return Promise.all(AUDIO.map(function (u) { return c.add(u).catch(function () {}); }));
    });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return; // deixa a API de liturgia passar direto
  e.respondWith(fetch(e.request).then(function (r) {
    // só cacheia resposta boa (200, mesma origem, não-redirect) pra não envenenar o cache com erro
    if (r && r.ok && r.status === 200 && r.type === 'basic' && !r.redirected) {
      var copy = r.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    }
    return r;
  }).catch(function () { return caches.match(e.request); }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (cs) {
    return cs.length ? cs[0].focus() : self.clients.openWindow('./');
  }));
});
