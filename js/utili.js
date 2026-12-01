/* =========================================================
   UTILI.JS – piccole funzioni di aiuto usate in più file
   ========================================================= */

/**
 * Rende "innocuo" un testo scritto da te prima di metterlo nella pagina.
 * Esempio: se scrivi "<b>" in una motivazione, deve comparire
 * proprio così e non diventare grassetto o rompere la pagina.
 */
export function protezioneHtml(testo) {
  return String(testo ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Prepara un testo per il confronto: minuscolo e senza accenti.
 * Così "Città" e "citta" vengono trovati allo stesso modo.
 */
export function normalizza(testo) {
  return String(testo ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Crea un codice unico per ogni intervento */
export function nuovoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
