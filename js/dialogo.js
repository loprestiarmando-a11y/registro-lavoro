/* =========================================================
   DIALOGO.JS – finestre di conferma e di avviso dell'app
   Uso queste al posto di confirm() e alert() del browser,
   perché alcuni browser (e alcune app installate) le bloccano.
   ========================================================= */

import { protezioneHtml } from './utili.js';

// Come rispondere "no" alla finestra aperta (null = nessuna finestra)
let annullaAperta = null;

/** Chiude la finestra aperta come se toccassi Annulla. true = ce n'era una */
export function chiudiDialogo() {
  if (!annullaAperta) return false;
  annullaAperta();
  return true;
}

/**
 * Mostra una finestra con un messaggio e dei pulsanti.
 * Restituisce una "Promise": il risultato arriva quando tocchi un pulsante.
 */
function mostraDialogo({ titolo, messaggio, testoOk, testoAnnulla, pericolo }) {
  return new Promise((risolvi) => {
    const contenitore = document.getElementById('dialogo');
    contenitore.innerHTML = `
      <div class="dialogo-sfondo"></div>
      <div class="dialogo" role="alertdialog" aria-modal="true" aria-label="${protezioneHtml(titolo)}">
        <p class="dialogo-titolo">${protezioneHtml(titolo)}</p>
        ${messaggio ? `<p class="dialogo-testo">${protezioneHtml(messaggio)}</p>` : ''}
        <div class="riga-pulsanti ${testoAnnulla ? '' : 'singolo'}">
          ${testoAnnulla ? `<button type="button" class="pulsante-secondario" data-risposta="no">${protezioneHtml(testoAnnulla)}</button>` : ''}
          <button type="button" class="${pericolo ? 'pulsante-rosso' : 'pulsante-primario'}" data-risposta="si">${protezioneHtml(testoOk)}</button>
        </div>
      </div>
    `;
    contenitore.classList.add('aperto');
    annullaAperta = () => rispondi(false);
    // Il modulo sotto non si tocca finché non rispondi
    const foglio = document.getElementById('foglio-intervento');
    foglio.inert = true;
    contenitore.querySelector('[data-risposta="si"]').focus({ preventScroll: true });

    // Chiudo la finestra e restituisco la risposta (true = sì)
    function rispondi(risposta) {
      contenitore.classList.remove('aperto');
      contenitore.innerHTML = '';
      document.removeEventListener('keydown', conEsc, true);
      foglio.inert = false;
      annullaAperta = null;
      risolvi(risposta);
    }
    // Tasto Esc (sul computer) = annulla
    function conEsc(e) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      rispondi(false);
    }
    document.addEventListener('keydown', conEsc, true);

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

/** Conferma veloce in basso ("Intervento salvato"): sparisce da sola */
let timerMessaggio;
export function messaggioVeloce(testo) {
  const box = document.getElementById('messaggio-veloce');
  box.textContent = testo;
  box.classList.add('visibile');
  clearTimeout(timerMessaggio);
  timerMessaggio = setTimeout(() => box.classList.remove('visibile'), 2500);
}

/** Mostra un avviso con un solo pulsante "OK" */
export function avviso(titolo, messaggio = '') {
  return mostraDialogo({ titolo, messaggio, testoOk: 'OK', testoAnnulla: null, pericolo: false });
}
