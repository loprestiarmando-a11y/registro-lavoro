/* =========================================================
   DIALOGO.JS – finestre di conferma e di avviso dell'app
   Uso queste al posto di confirm() e alert() del browser,
   perché alcuni browser (e alcune app installate) le bloccano.
   ========================================================= */

import { protezioneHtml } from './utili.js';

/**
 * Mostra una finestra con un messaggio e dei pulsanti.
 * Restituisce una "Promise": il risultato arriva quando tocchi un pulsante.
 */
function mostraDialogo({ titolo, messaggio, testoOk, testoAnnulla, pericolo }) {
  return new Promise((risolvi) => {
    const contenitore = document.getElementById('dialogo');
    contenitore.innerHTML = `
      <div class="dialogo-sfondo"></div>
      <div class="dialogo" role="alertdialog" aria-modal="true">
        <p class="dialogo-titolo">${protezioneHtml(titolo)}</p>
        ${messaggio ? `<p class="dialogo-testo">${protezioneHtml(messaggio)}</p>` : ''}
        <div class="riga-pulsanti ${testoAnnulla ? '' : 'singolo'}">
          ${testoAnnulla ? `<button type="button" class="pulsante-secondario" data-risposta="no">${protezioneHtml(testoAnnulla)}</button>` : ''}
          <button type="button" class="${pericolo ? 'pulsante-rosso' : 'pulsante-primario'}" data-risposta="si">${protezioneHtml(testoOk)}</button>
        </div>
      </div>
    `;
    contenitore.classList.add('aperto');

    // Chiudo la finestra e restituisco la risposta (true = sì)
    function rispondi(risposta) {
      contenitore.classList.remove('aperto');
      contenitore.innerHTML = '';
      risolvi(risposta);
    }

    contenitore.querySelector('[data-risposta="si"]').addEventListener('click', () => rispondi(true));
    const no = contenitore.querySelector('[data-risposta="no"]');
    if (no) no.addEventListener('click', () => rispondi(false));
    // Tocco fuori dalla finestra = annulla
    contenitore.querySelector('.dialogo-sfondo').addEventListener('click', () => rispondi(false));
  });
}

/**
 * Chiede una conferma. Uso:
 *   if (await chiediConferma('Eliminare?', 'Non si può annullare.', 'Elimina')) { … }
 */
export function chiediConferma(titolo, messaggio = '', testoOk = 'Conferma', pericolo = true) {
  return mostraDialogo({ titolo, messaggio, testoOk, testoAnnulla: 'Annulla', pericolo });
}

/** Mostra un avviso con un solo pulsante "OK" */
export function avviso(titolo, messaggio = '') {
  return mostraDialogo({ titolo, messaggio, testoOk: 'OK', testoAnnulla: null, pericolo: false });
}
