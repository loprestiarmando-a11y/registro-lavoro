/* =========================================================
   PWA.JS – offline e installazione sul telefono
   - registra il service worker (sw.js)
   - quando esce una versione nuova, ricarica l'app da sola
   - gestisce il pulsante "Installa l'app" (Android/Chrome)
   ========================================================= */

import { avvisaCambiamento } from './storage.js';

// L'evento che Chrome ci dà per mostrare la finestra "Installa"
let eventoInstallazione = null;

/** Avvia il service worker (solo se il browser lo supporta) */
export function avviaServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  // C'era già una versione attiva? Se sì, quando cambia ricarico la pagina
  const avevaGiaVersione = Boolean(navigator.serviceWorker.controller);
  let ricaricata = false;
  // Ricarico solo quando non stai scrivendo niente: se il modulo di un
  // intervento è aperto o sei dentro un campo, aspetto e riprovo.
  const staiScrivendo = () => document.body.classList.contains('foglio-aperto')
    || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  const ricaricaQuandoPuoi = () => {
    if (ricaricata) return;
    if (staiScrivendo()) {
      setTimeout(ricaricaQuandoPuoi, 3000);
      return;
    }
    ricaricata = true;
    window.location.reload();   // carico i file della versione nuova
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (avevaGiaVersione) ricaricaQuandoPuoi();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((registrazione) => {
        avvisaCambiamento();    // aggiorno "Versione" nelle Impostazioni
        // L'app resta aperta in sottofondo per giorni: quando ci torni cerco se
        // c'è una versione nuova (al massimo ogni 15 minuti), senza doverla chiudere
        let ultimaRicerca = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible' || Date.now() - ultimaRicerca < 15 * 60000) return;
          ultimaRicerca = Date.now();
          registrazione.update().catch(() => {});   // senza campo: riprovo la prossima volta
        });
      })
      .catch((errore) => console.warn('Service worker non registrato:', errore));
  });
}

// Chrome/Android: l'app si può installare → tengo da parte l'evento
window.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault();
  eventoInstallazione = evento;
  avvisaCambiamento();   // così compare il pulsante "Installa"
});

// Installata → il pulsante sparisce
window.addEventListener('appinstalled', () => {
  eventoInstallazione = null;
  avvisaCambiamento();
});

/** Si può mostrare il pulsante "Installa l'app"? */
export function installazionePossibile() {
  return eventoInstallazione !== null;
}

/** Apre la finestra di installazione di Chrome */
export async function installaApp() {
  if (!eventoInstallazione) return;
  eventoInstallazione.prompt();
  await eventoInstallazione.userChoice;
  eventoInstallazione = null;
  avvisaCambiamento();
}

/** L'app è aperta come app installata (non dentro il browser)? */
export function appInstallata() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

/** È un iPhone/iPad? (lì si installa a mano con "Aggiungi a Home") */
export function eIPhone() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** La versione salvata per l'offline (es. "v1"), o null se non ancora pronta */
export async function versioneOffline() {
  if (!('caches' in window)) return null;
  const nomi = await caches.keys();
  const nostra = nomi.find((n) => n.startsWith('registro-lavoro-'));
  // "v2.13-r1" → "v2.13": la revisione non si mostra
  return nostra ? nostra.replace('registro-lavoro-', '').replace(/-r\d+$/, '') : null;
}
