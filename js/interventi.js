/* =========================================================
   INTERVENTI.JS – inserimento, modifica ed eliminazione
   - il modulo si apre "a foglio" sopra la schermata
   - più luoghi in ordine (tappe intermedie)
   - suggerimenti dei luoghi già usati
   - le "card" degli interventi usate da Oggi e Calendario
   ========================================================= */

import {
  leggiImpostazioni, leggiGiornate, leggiInterventi,
  salvaIntervento, eliminaIntervento,
} from './storage.js';
import { infoGiorno } from './turni.js';
import { oggiISO, formatoLungo, maiuscola } from './date.js';
import { protezioneHtml, nuovoId, normalizza } from './utili.js';
import { chiediConferma } from './dialogo.js';
import { serve4me, htmlRiga4me, apriCopia4me } from './quattrome.js';

// Nomi da mostrare per i due tipi
export const NOMI_TIPO = {
  trasferta: 'Trasferta',
  indennita: 'Indennità di linea',
};

// ---- Stato del modulo ----
let moduloAperto = false;
let interventoInModifica = null;   // null = nuovo intervento

// =========================================================
// ELENCHI E CARD (usati da Oggi, Calendario e poi Storico)
// =========================================================

/** Gli interventi di un giorno, ordinati per ora di inizio */
export function interventiDelGiorno(iso) {
  return leggiInterventi()
    .filter((i) => i.data === iso)
    .sort((a, b) => a.oraInizio.localeCompare(b.oraInizio));
}

/**
 * Tutti i luoghi già usati, senza doppioni, in ordine alfabetico.
 * "Vigevano" e "vigevano" contano come lo stesso luogo.
 */
function luoghiUsati() {
  const perChiave = new Map();
  leggiInterventi().forEach((i) => i.luoghi.forEach((l) => {
    const chiave = l.toLowerCase();
    if (!perChiave.has(chiave)) perChiave.set(chiave, l);
  }));
  return [...perChiave.values()].sort((a, b) => a.localeCompare(b, 'it'));
}

// Luoghi già usati, calcolati all'apertura del modulo
let luoghiPerSuggerimenti = [];
const MAX_SUGGERIMENTI = 6;

/**
 * I luoghi che contengono il testo scritto.
 * Prima quelli che INIZIANO con il testo, poi gli altri.
 */
function trovaSuggerimenti(testo) {
  const cercato = testo.trim().toLowerCase();
  if (!cercato) return [];
  const trovati = luoghiPerSuggerimenti.filter((l) => {
    const minuscolo = l.toLowerCase();
    return minuscolo.includes(cercato) && minuscolo !== cercato;
  });
  trovati.sort((a, b) =>
    Number(!a.toLowerCase().startsWith(cercato)) - Number(!b.toLowerCase().startsWith(cercato)));
  return trovati.slice(0, MAX_SUGGERIMENTI);
}

/** Mostra (o nasconde) l'elenco suggerimenti sotto un campo luogo */
function mostraSuggerimenti(input) {
  const box = input.closest('.campo-luogo').querySelector('.suggerimenti');
  const trovati = trovaSuggerimenti(input.value);
  if (trovati.length === 0) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.innerHTML = trovati.map((l) => `
    <button type="button" class="suggerimento" data-valore="${protezioneHtml(l)}">📍 ${protezioneHtml(l)}</button>
  `).join('');
  box.hidden = false;
}

/** Chiude tutti gli elenchi suggerimenti aperti */
function chiudiSuggerimenti(foglio) {
  foglio.querySelectorAll('.suggerimenti').forEach((box) => {
    box.hidden = true;
    box.innerHTML = '';
  });
}

/**
 * L'HTML di una card intervento.
 * @param {boolean} mostraData - nello Storico mostriamo anche la data
 * @param {string} cercato - testo cercato (già normalizzato): i luoghi
 *                           che lo contengono vengono evidenziati
 */
export function htmlCardIntervento(i, mostraData = false, cercato = '') {
  const htmlLuogo = (l) => (cercato && normalizza(l).includes(cercato)
    ? `<mark>${protezioneHtml(l)}</mark>`
    : protezioneHtml(l));

  // Se l'ora di fine è "prima" dell'inizio, l'intervento è finito dopo mezzanotte
  const finisceDopo = i.oraFine < i.oraInizio ? ' <small>(+1)</small>' : '';
  const tag = [];
  if (i.reperibilita) tag.push('<span class="tag tag-rep">📞 Reperibilità</span>');
  if (i.mansioniSuperiori) tag.push('<span class="tag tag-mans">⭐ Mansioni sup.</span>');

  const card = `
    <button type="button" class="card-intervento" data-id="${i.id}">
      <div class="ci-testa">
        <span class="badge-tipo tipo-${i.tipo}">${NOMI_TIPO[i.tipo]}</span>
        <span class="ci-orario">${i.oraInizio} – ${i.oraFine}${finisceDopo}</span>
      </div>
      ${mostraData ? `<p class="ci-data">${maiuscola(formatoLungo(i.data))}</p>` : ''}
      <p class="ci-luoghi">📍 ${i.luoghi.map(htmlLuogo).join(' <span class="freccia">→</span> ')}</p>
      ${i.motivazione ? `<p class="ci-motivo">${protezioneHtml(i.motivazione)}</p>` : ''}
      ${tag.length ? `<div class="ci-tag">${tag.join('')}</div>` : ''}
    </button>
  `;

  // Trasferte con la funzione "Copia per 4me" attiva: sotto la card
  // compare lo stato verso 4me e il pulsante per copiare i dati
  if (!serve4me(i)) return card;
  return `<div class="blocco-intervento">${card}${htmlRiga4me(i)}</div>`;
}

/** Collega le card: toccandone una si apre il modulo di modifica */
export function attivaCardInterventi(contenitore) {
  contenitore.querySelectorAll('.card-intervento').forEach((card) => {
    card.addEventListener('click', () => {
      const intervento = leggiInterventi().find((i) => i.id === card.dataset.id);
      if (intervento) apriModulo({ intervento });
    });
  });
  // Pulsante "Copia per 4me" (solo trasferte, solo per chi ha la funzione)
  contenitore.querySelectorAll('[data-copia4me]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => apriCopia4me(pulsante.dataset.copia4me));
  });
}

// =========================================================
// IL MODULO (foglio a tutto schermo)
// =========================================================

/** Una riga "luogo" del modulo */
function htmlRigaLuogo(valore = '') {
  return `
    <div class="riga-luogo">
      <span class="numero-tappa"></span>
      <div class="campo-luogo">
        <input type="text" name="luogo" value="${protezioneHtml(valore)}"
               placeholder="Es. Firenze SMN" autocomplete="off">
        <div class="suggerimenti" hidden></div>
      </div>
      <button type="button" class="rimuovi-luogo" aria-label="Rimuovi tappa">✕</button>
    </div>
  `;
}

/** Rinumera le tappe (1, 2, 3…) e nasconde la ✕ se c'è un solo luogo */
function aggiornaNumeriTappe(foglio) {
  const righe = foglio.querySelectorAll('.riga-luogo');
  righe.forEach((riga, n) => {
    riga.querySelector('.numero-tappa').textContent = n + 1;
    riga.querySelector('.rimuovi-luogo').hidden = righe.length === 1;
  });
}

/** Scrive sotto la data che turno fai quel giorno e se sei reperibile */
function aggiornaInfoGiorno(foglio) {
  const data = foglio.querySelector('[name="data"]').value;
  const box = foglio.querySelector('#info-giorno-modulo');
  const imp = leggiImpostazioni();
  if (!data || !imp.squadra) { box.textContent = ''; return; }

  const info = infoGiorno(data, imp, leggiGiornate());
  box.innerHTML = `Turno: <b>${info.sigla}</b> · ${info.nome}` +
    (info.reperibile ? ' · <span class="testo-giallo">sei reperibile</span>' : '');
}

/**
 * Apre il modulo.
 * - apriModulo()                       → nuovo intervento di oggi
 * - apriModulo({ data: '2026-12-05' }) → nuovo intervento in quel giorno
 * - apriModulo({ intervento })         → modifica di un intervento esistente
 */
export function apriModulo({ intervento = null, data = null } = {}) {
  interventoInModifica = intervento;
  luoghiPerSuggerimenti = luoghiUsati();
  const d = intervento || {
    data: data || oggiISO(), oraInizio: '', oraFine: '', tipo: '',
    motivazione: '', luoghi: [''], mansioniSuperiori: false, reperibilita: false,
  };

  const foglio = document.getElementById('foglio-intervento');
  foglio.innerHTML = `
    <div class="foglio-sfondo" data-chiudi></div>
    <div class="foglio" role="dialog" aria-modal="true">
      <div class="foglio-testa">
        <button type="button" class="foglio-chiudi" data-chiudi aria-label="Chiudi">✕</button>
        <h2>${intervento ? 'Modifica intervento' : 'Nuovo intervento'}</h2>
        <span></span>
      </div>

      <form id="modulo-intervento" class="modulo" novalidate>
        <label class="campo">
          <span>Data</span>
          <input type="date" name="data" value="${d.data}" required>
        </label>
        <p class="info-giorno" id="info-giorno-modulo"></p>

        <div class="riga-due">
          <label class="campo">
            <span>Ora inizio</span>
            <input type="time" name="oraInizio" value="${d.oraInizio}" required>
          </label>
          <label class="campo">
            <span>Ora fine</span>
            <input type="time" name="oraFine" value="${d.oraFine}" required>
          </label>
        </div>

        <div class="campo">
          <span>Tipo</span>
          <div class="scelta-tipo-griglia">
            <label class="scelta-tipo">
              <input type="radio" name="tipo" value="trasferta" ${d.tipo === 'trasferta' ? 'checked' : ''}>
              <span>🚆 Trasferta</span>
            </label>
            <label class="scelta-tipo">
              <input type="radio" name="tipo" value="indennita" ${d.tipo === 'indennita' ? 'checked' : ''}>
              <span>🛤️ Indennità di linea</span>
            </label>
          </div>
        </div>

        <div class="campo">
          <span>Luogo del guasto (più tappe in ordine)</span>
          <div id="elenco-righe-luogo" class="elenco-luoghi">
            ${d.luoghi.map((l) => htmlRigaLuogo(l)).join('')}
          </div>
          <button type="button" class="pulsante-secondario largo" id="aggiungi-luogo">＋ Aggiungi tappa</button>
        </div>

        <label class="campo">
          <span>Motivazione del guasto</span>
          <textarea name="motivazione" rows="3" placeholder="Cosa è successo, cosa hai fatto…">${protezioneHtml(d.motivazione)}</textarea>
        </label>

        <label class="interruttore">
          <span>⭐ Mansioni superiori</span>
          <input type="checkbox" name="mansioniSuperiori" ${d.mansioniSuperiori ? 'checked' : ''}>
          <i class="levetta"></i>
        </label>
        <label class="interruttore">
          <span>📞 Chiamata in reperibilità</span>
          <input type="checkbox" name="reperibilita" ${d.reperibilita ? 'checked' : ''}>
          <i class="levetta"></i>
        </label>

        <p class="errore" id="errore-modulo" role="alert"></p>

        <button type="submit" class="pulsante-grande">Salva</button>
        ${intervento ? '<button type="button" class="pulsante-pericolo" id="elimina-intervento">Elimina intervento</button>' : ''}
      </form>
    </div>
  `;

  foglio.classList.add('aperto');
  document.body.classList.add('foglio-aperto');
  aggiornaNumeriTappe(foglio);
  aggiornaInfoGiorno(foglio);

  // Aggiungo un passo nella "cronologia": così il tasto Indietro
  // del telefono chiude il modulo invece di uscire dall'app
  if (!moduloAperto) history.pushState({ foglio: true }, '');
  moduloAperto = true;

  attivaModulo(foglio);
}

/**
 * Apre un foglio "generico" (usato da Copia per 4me), con lo stesso
 * comportamento del modulo: ✕, sfondo scuro e tasto Indietro lo chiudono.
 * @param {string} titolo
 * @param {string} corpo - HTML del contenuto
 * @param {function} attiva - collega i pulsanti del contenuto
 */
export function apriFoglio(titolo, corpo, attiva) {
  interventoInModifica = null;
  const foglio = document.getElementById('foglio-intervento');
  foglio.innerHTML = `
    <div class="foglio-sfondo" data-chiudi></div>
    <div class="foglio" role="dialog" aria-modal="true">
      <div class="foglio-testa">
        <button type="button" class="foglio-chiudi" data-chiudi aria-label="Chiudi">✕</button>
        <h2>${titolo}</h2>
        <span></span>
      </div>
      <div class="modulo">${corpo}</div>
    </div>
  `;
  foglio.classList.add('aperto');
  document.body.classList.add('foglio-aperto');
  if (!moduloAperto) history.pushState({ foglio: true }, '');
  moduloAperto = true;
  foglio.querySelectorAll('[data-chiudi]').forEach((el) => el.addEventListener('click', chiudiModulo));
  attiva(foglio);
}

/** Chiude il foglio aperto (modulo o foglio generico) */
export function chiudiFoglio() {
  chiudiModulo();
}

/** Chiude il modulo (passando dalla cronologia, vedi sopra) */
function chiudiModulo() {
  if (moduloAperto) history.back();   // fa scattare "popstate" qui sotto
}

/** Nasconde davvero il foglio */
function nascondiFoglio() {
  moduloAperto = false;
  interventoInModifica = null;
  const foglio = document.getElementById('foglio-intervento');
  foglio.classList.remove('aperto');
  document.body.classList.remove('foglio-aperto');
  foglio.innerHTML = '';
}

// Tasto Indietro (o history.back()) → chiudo il foglio
window.addEventListener('popstate', () => {
  if (moduloAperto) nascondiFoglio();
});

/** Collega tutti i pulsanti e i campi del modulo */
function attivaModulo(foglio) {
  // Chiudi (✕ o tocco sullo sfondo scuro)
  foglio.querySelectorAll('[data-chiudi]').forEach((el) => el.addEventListener('click', chiudiModulo));

  // Cambio data → aggiorno l'info sul turno
  foglio.querySelector('[name="data"]').addEventListener('change', () => aggiornaInfoGiorno(foglio));

  // Aggiungi tappa
  foglio.querySelector('#aggiungi-luogo').addEventListener('click', () => {
    const elenco = foglio.querySelector('#elenco-righe-luogo');
    elenco.insertAdjacentHTML('beforeend', htmlRigaLuogo());
    aggiornaNumeriTappe(foglio);
    elenco.lastElementChild.querySelector('input').focus();
  });

  // Un solo "ascoltatore" per tutte le righe luogo, anche quelle aggiunte dopo
  const elencoRighe = foglio.querySelector('#elenco-righe-luogo');

  elencoRighe.addEventListener('click', (evento) => {
    // ✕ = rimuovi tappa
    const rimuovi = evento.target.closest('.rimuovi-luogo');
    if (rimuovi) {
      rimuovi.closest('.riga-luogo').remove();
      aggiornaNumeriTappe(foglio);
      return;
    }
    // Tocco su un suggerimento = lo scrivo nel campo
    const suggerimento = evento.target.closest('.suggerimento');
    if (suggerimento) {
      const input = suggerimento.closest('.campo-luogo').querySelector('input');
      input.value = suggerimento.dataset.valore;
      chiudiSuggerimenti(foglio);
    }
  });

  // Mentre scrivi in un luogo → mostro i suggerimenti
  elencoRighe.addEventListener('input', (evento) => {
    if (evento.target.name === 'luogo') mostraSuggerimenti(evento.target);
  });

  // Il suggerimento non deve "rubare" il fuoco al campo prima del tocco
  elencoRighe.addEventListener('pointerdown', (evento) => {
    if (evento.target.closest('.suggerimento')) evento.preventDefault();
  });

  // Esci dal campo → chiudo i suggerimenti
  elencoRighe.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!elencoRighe.contains(document.activeElement)) chiudiSuggerimenti(foglio);
    }, 150);
  });

  // Salva
  foglio.querySelector('#modulo-intervento').addEventListener('submit', (evento) => {
    evento.preventDefault();   // non ricaricare la pagina
    salvaDalModulo(foglio);
  });

  // Elimina (solo in modifica)
  const pulsanteElimina = foglio.querySelector('#elimina-intervento');
  if (pulsanteElimina) {
    pulsanteElimina.addEventListener('click', async () => {
      const conferma = await chiediConferma(
        'Eliminare questo intervento?',
        'Non si potrà recuperare.',
        'Elimina',
      );
      if (conferma) {
        eliminaIntervento(interventoInModifica.id);
        chiudiModulo();
      }
    });
  }
}

/** Legge i campi, controlla che siano completi e salva */
function salvaDalModulo(foglio) {
  const modulo = foglio.querySelector('#modulo-intervento');
  const campo = (nome) => modulo.elements[nome];

  const dati = {
    data: campo('data').value,
    oraInizio: campo('oraInizio').value,
    oraFine: campo('oraFine').value,
    tipo: (modulo.querySelector('[name="tipo"]:checked') || {}).value || '',
    motivazione: campo('motivazione').value.trim(),
    // tolgo le righe vuote e gli spazi in più
    luoghi: [...modulo.querySelectorAll('[name="luogo"]')]
      .map((input) => input.value.trim())
      .filter((testo) => testo !== ''),
    mansioniSuperiori: campo('mansioniSuperiori').checked,
    reperibilita: campo('reperibilita').checked,
  };

  // ---- Controlli ----
  const errori = [];
  if (!dati.data) errori.push('la data');
  if (!dati.oraInizio) errori.push("l'ora di inizio");
  if (!dati.oraFine) errori.push("l'ora di fine");
  if (!dati.tipo) errori.push('il tipo (Trasferta o Indennità)');
  if (dati.luoghi.length === 0) errori.push('almeno un luogo');

  const boxErrore = foglio.querySelector('#errore-modulo');
  if (errori.length) {
    boxErrore.textContent = `Manca ${errori.join(', ')}.`;
    boxErrore.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  // ---- Salvataggio ----
  const adesso = new Date().toISOString();
  salvaIntervento({
    // In modifica tengo i dati extra già salvati (es. "inserita su 4me")
    ...(interventoInModifica || {}),
    id: interventoInModifica ? interventoInModifica.id : nuovoId(),
    ...dati,
    creato: interventoInModifica ? interventoInModifica.creato : adesso,
    modificato: adesso,
  });
  chiudiModulo();
}
