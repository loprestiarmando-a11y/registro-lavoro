/* =========================================================
   SW.JS – service worker: fa funzionare l'app SENZA CAMPO
   La prima volta che apri l'app, salva una copia di tutti i
   file nel telefono (la "cache"). Dopo, l'app si apre sempre
   da quella copia, anche offline.

   ⚠️ IMPORTANTE: ogni volta che modifichi un file dell'app,
   AUMENTA il numero qui sotto (v1 → v2 → v3…).
   Così i telefoni capiscono che c'è una versione nuova,
   scaricano i file aggiornati e buttano quelli vecchi.
   ========================================================= */

const VERSIONE = 'v2.19';
// Per piccole correzioni senza cambiare versione: aumenta solo la REVISIONE
// (i telefoni scaricano i file nuovi, ma nell'app resta lo stesso numero)
const REVISIONE = 3;
const NOME_CACHE = `registro-lavoro-${VERSIONE}-r${REVISIONE}`;

// Tutti i file che servono all'app per funzionare offline
const FILE_APP = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/accesso.js',
  './js/app.js',
  './js/backup.js',
  './js/bustapaga.js',
  './js/bustapaga-vista.js',
  './js/saldoore.js',
  './js/ferie.js',
  './js/permessi.js',
  './js/cambiriposo.js',
  './js/gestione.js',
  './js/trasferimento.js',
  './js/calendario.js',
  './js/calendario-telefono.js',
  './js/codici.js',
  './js/date.js',
  './js/dialogo.js',
  './js/festivita.js',
  './js/home.js',
  './js/impostazioni.js',
  './js/impostazioni-turni.js',
  './js/interventi.js',
  './js/novita.js',
  './js/pwa.js',
  './js/quattrome.js',
  './js/recuperi.js',
  './js/riepilogo.js',
  './js/storage.js',
  './js/storico.js',
  './js/turni.js',
  './js/utili.js',
  './js/lettorebusta.js',
  './js/bustavera.js',
  './js/stazioni.js',
  './js/linea.js',
  './js/linee-dati.js',
  './js/lib/pdf.min.mjs',
  './js/lib/pdf.worker.min.mjs',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];

// 1) INSTALLAZIONE: scarico e salvo tutti i file.
//    { cache: 'reload' } = prendi i file freschi dal server,
//    non copie vecchie rimaste nel browser.
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(NOME_CACHE)
      .then((cache) => cache.addAll(FILE_APP.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),   // la nuova versione parte subito
  );
});

// 2) ATTIVAZIONE: cancello le cache delle versioni vecchie
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(
        nomi
          .filter((nome) => nome.startsWith('registro-lavoro-') && nome !== NOME_CACHE)
          .map((nome) => caches.delete(nome)),
      ))
      .then(() => self.clients.claim()),
  );
});

// 3) RICHIESTE: rispondo con la copia salvata (veloce e offline).
//    Se un file non è in cache, provo a prenderlo da internet.
self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== 'GET') return;
  if (new URL(richiesta.url).origin !== self.location.origin) return;

  evento.respondWith(
    caches.match(richiesta, { ignoreSearch: true }).then((salvata) => {
      if (salvata) return salvata;
      return fetch(richiesta).catch(() => {
        // Offline e pagina non trovata: mostro comunque l'app
        if (richiesta.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    }),
  );
});
