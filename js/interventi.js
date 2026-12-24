/* =========================================================
   INTERVENTI.JS – inserimento, modifica ed eliminazione
   - il modulo si apre "a foglio" sopra la schermata
   - più luoghi in ordine (tappe intermedie)
   - suggerimenti dei luoghi già usati
   - le "card" degli interventi usate da Oggi e Calendario
   ========================================================= */

import {
  leggiImpostazioni, leggiGiornate, leggiInterventi,
  salvaIntervento, eliminaIntervento, leggiBozze, salvaBozza, avvisaCambiamento,
} from './storage.js';
import { infoGiorno } from './turni.js';
import { oggiISO, formatoLungo, maiuscola } from './date.js';
import { protezioneHtml, nuovoId, normalizza } from './utili.js';
import { chiediConferma, chiudiDialogo, messaggioVeloce } from './dialogo.js';
import { serve4me, htmlRiga4me, cambiaStato4me } from './quattrome.js';
import { STAZIONI } from './stazioni.js';

// Nomi da mostrare per i due tipi
export const NOMI_TIPO = {
  trasferta: 'Trasferta',
  indennita: 'Indennità di linea',
  formazione: 'Corso',
};

// ---- Stato del modulo ----
let moduloAperto = false;
let staChiudendo = false;          // la chiusura arriva un attimo dopo il tocco: intanto ignoro i doppi tocchi
let datiPartenza = null;           // com'era il modulo appena aperto: se non cambia niente, niente bozza
let interventoInModifica = null;   // null = nuovo intervento
let dataRichiesta = null;          // giorno toccato nel Calendario (null = oggi)
let chiamante = null;              // il pulsante che ha aperto il modulo: alla chiusura ci torno
let salvaBozzaOra = null;          // salva subito la bozza in attesa (null = niente da salvare)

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
let luoghiRecenti = [];   // gli ultimi usati: li propongo appena tocchi il campo vuoto
const MAX_SUGGERIMENTI = 6;

/**
 * I luoghi che contengono il testo scritto.
 * Prima quelli che INIZIANO con il testo, poi gli altri.
 */
/** Gli ultimi luoghi usati, dal più recente, senza doppioni */
function ultimiLuoghi() {
  const visti = new Map();
  const recenti = [...leggiInterventi()].sort((a, b) => (b.data + b.oraInizio).localeCompare(a.data + a.oraInizio));
  for (const l of recenti.flatMap((i) => i.luoghi)) {
    if (!visti.has(normalizza(l))) visti.set(normalizza(l), l);
    if (visti.size === MAX_SUGGERIMENTI) break;
  }
  return [...visti.values()];
}

/** "Milano C.le" → ['milano', 'c.le']: parole minuscole, senza accenti */
const parole = (nome) => normalizza(nome).replace(/[-/'’]/g, ' ').split(/\s+/).filter(Boolean);

/**
 * Un luogo che hai già scritto è la stessa stazione, anche se abbreviato?
 * Stesso numero di parole, e ogni tua parola è l'inizio di quella della stazione
 * ("Mi" → "Milano") oppure un'abbreviazione con il punto ("C.le" → "Centrale").
 * Es. "Milano C.le" = "Milano Centrale", "S. Donato Milanese" = "San Donato Milanese".
 */
function stessoLuogo(usato, stazione) {
  const a = parole(usato);
  const b = parole(stazione).map((w) => w.replace(/\./g, ''));
  return a.length === b.length && a.every((t, i) => {
    const [inizio, ...resto] = t.split('.');
    const fine = resto.join('');
    return b[i].startsWith(inizio) && b[i].endsWith(fine);
  });
}

function trovaSuggerimenti(testo) {
  const cercato = normalizza(testo);
  if (!cercato) return luoghiRecenti.map((nome) => ({ nome }));
  // Prima i luoghi che hai già usato, poi le stazioni della mappa (senza doppioni)
  // Una stazione che hai già scritto (anche abbreviata) non la ripropongo: resta il tuo nome
  const tutti = [
    ...luoghiPerSuggerimenti.map((nome) => ({ nome, stazione: false })),
    ...STAZIONI.filter((st) => !luoghiPerSuggerimenti.some((u) => stessoLuogo(u, st)))
      .map((nome) => ({ nome, stazione: true })),
  ];
  const trovati = tutti.filter(({ nome }) => {
    const n = normalizza(nome);
    return n.includes(cercato) && n !== cercato;
  });
  // A parità di gruppo, prima quelli che INIZIANO con il testo (l'ordinamento tiene l'ordine dei gruppi)
  trovati.sort((a, b) => Number(a.stazione) - Number(b.stazione)
    || Number(!normalizza(a.nome).startsWith(cercato)) - Number(!normalizza(b.nome).startsWith(cercato)));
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
  // Stessa icona per tutti: prima i luoghi già usati, poi le stazioni della mappa
  box.innerHTML = trovati.map(({ nome }) => `
    <button type="button" class="suggerimento" data-valore="${protezioneHtml(nome)}">🚉 ${protezioneHtml(nome)}</button>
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
  if (i.disponibilita) tag.push('<span class="tag tag-disp">📲 Disponibilità</span>');
  const spese = (Number(i.spesaVitto) || 0) + (Number(i.spesaAlloggio) || 0) + (Number(i.spesaAltro) || 0);
  if (spese || Number(i.km)) {
    tag.push(`<span class="tag tag-spese">💶 ${[spese ? `${spese.toLocaleString('it-IT')} €` : '', Number(i.km) ? `${i.km} km` : ''].filter(Boolean).join(' · ')}</span>`);
  }
  if (i.mansioniSuperiori) tag.push('<span class="tag tag-mans">⭐ Mansioni sup.</span>');
  if (i.straordinario && i.minutiStraordinario) {
    tag.push(`<span class="tag tag-stra">⏱️ Straord. ${formatoOre(i.minutiStraordinario)}</span>`);
  }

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

  // Trasferte con la funzione 4me attiva: sotto la card compare
  // lo stato verso 4me (da inserire / inserita) con il pulsante per cambiarlo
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
  // Pulsante dello stato 4me (solo trasferte, solo per chi ha la funzione)
  contenitore.querySelectorAll('[data-stato4me]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => cambiaStato4me(pulsante.dataset.stato4me));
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
               placeholder="Es. Milano Centrale" aria-label="Luogo" autocomplete="off">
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

/**
 * Minuti tra due orari "HH:MM".
 * Se la fine è prima dell'inizio, lo straordinario è finito dopo mezzanotte.
 * Restituisce null se manca uno dei due orari.
 */
export function minutiTra(inizio, fine) {
  if (!inizio || !fine) return null;
  const [hi, mi] = inizio.split(':').map(Number);
  const [hf, mf] = fine.split(':').map(Number);
  let minuti = (hf * 60 + mf) - (hi * 60 + mi);
  if (minuti < 0) minuti += 24 * 60;
  return minuti;
}

/** 150 → "2 h 30 min" */
export function formatoOre(minuti) {
  const ore = Math.floor(minuti / 60);
  const resto = minuti % 60;
  if (ore && resto) return `${ore} h ${resto} min`;
  if (ore) return `${ore} h`;
  return `${resto} min`;
}

/** Mostra/nasconde gli orari dello straordinario e scrive le ore fatte */
function aggiornaStraordinario(foglio) {
  const attivo = foglio.querySelector('[name="straordinario"]').checked;
  foglio.querySelector('#blocco-straordinario').hidden = !attivo;
  const box = foglio.querySelector('#totale-straordinario');
  const minuti = minutiTra(
    foglio.querySelector('[name="straordinarioInizio"]').value,
    foglio.querySelector('[name="straordinarioFine"]').value,
  );
  if (minuti === null) {
    box.textContent = 'Inserisci inizio e fine per calcolare le ore.';
    return;
  }
  const dopoMezzanotte = foglio.querySelector('[name="straordinarioFine"]').value
    < foglio.querySelector('[name="straordinarioInizio"]').value ? ' (finito dopo mezzanotte)' : '';
  box.innerHTML = `Ore di straordinario: <b>${formatoOre(minuti)}</b>${dopoMezzanotte}`;
}

/** L'intervento ha almeno una spesa segnata? */
function haSpese(i) {
  return Boolean(Number(i.spesaVitto) || Number(i.spesaAlloggio) || Number(i.km) || Number(i.spesaAltro));
}

/** Scrive sotto la data che turno fai quel giorno e se sei reperibile */
function aggiornaInfoGiorno(foglio) {
  const data = foglio.querySelector('[name="data"]').value;
  const box = foglio.querySelector('#info-giorno-modulo');
  const imp = leggiImpostazioni();
  if (!data || !imp.squadra) { box.textContent = ''; return; }

  const giornate = leggiGiornate();
  const info = infoGiorno(data, imp, giornate);
  box.innerHTML = `Turno: <b>${info.sigla}</b> · ${info.nome}` +
    (info.reperibile ? ' · <span class="testo-giallo">sei reperibile</span>' : '');
  // RGLS lavorato: le 7 h 36 sono già straordinario, non vanno risegnate
  if (giornate[data]?.tipo === 'cambio' && info.previsto === 'RGLS' && ['M', 'N', 'P', 'G'].includes(info.codice)) {
    box.innerHTML += '<br><span class="testo-giallo">⏱️ Questo RGLS lavorato vale già 7 h 36 di straordinario: con la spunta Straordinario segna solo le ore oltre il turno.</span>';
  }
}

/**
 * Apre il modulo.
 * - apriModulo()                       → nuovo intervento di oggi
 * - apriModulo({ data: '2026-12-05' }) → nuovo intervento in quel giorno
 * - apriModulo({ intervento })         → modifica di un intervento esistente
 */
export function apriModulo({ intervento = null, data = null } = {}) {
  interventoInModifica = intervento;
  dataRichiesta = data;
  luoghiPerSuggerimenti = luoghiUsati();
  luoghiRecenti = ultimiLuoghi();
  const partenza = intervento || {
    data: data || oggiISO(), oraInizio: '', oraFine: '', tipo: '',
    motivazione: '', luoghi: [''], mansioniSuperiori: false, reperibilita: false,
  };
  datiPartenza = partenza;
  // Avevi iniziato a scrivere e il modulo si è chiuso? Riparto da lì
  const bozza = leggiBozze()[chiaveBozza()];
  // Bozza nuova di un altro giorno: lo faccio notare, per non segnare il lavoro nel giorno sbagliato
  const altroGiorno = bozza && !intervento && bozza.data !== (data || oggiISO());
  const d = bozza ? { ...partenza, ...bozza, luoghi: bozza.luoghi.length ? bozza.luoghi : [''] } : partenza;

  if (!moduloAperto) chiamante = document.activeElement;
  const foglio = document.getElementById('foglio-intervento');
  foglio.innerHTML = `
    <div class="foglio-sfondo" data-chiudi></div>
    <div class="foglio" role="dialog" aria-modal="true" aria-label="${intervento ? 'Modifica intervento' : 'Nuovo intervento'}">
      <div class="foglio-testa">
        <button type="button" class="foglio-chiudi" data-chiudi aria-label="Chiudi">✕</button>
        <h2>${intervento ? 'Modifica intervento' : 'Nuovo intervento'}</h2>
        <span></span>
      </div>

      <form id="modulo-intervento" class="modulo" novalidate>
        ${bozza ? `
          <div class="striscia ${altroGiorno ? 'striscia-gialla' : 'striscia-blu'} avviso-bozza">
            <span>${intervento ? 'Modifiche non ancora salvate' : 'Non ancora salvato'}${altroGiorno && bozza.data
              ? `: attento, è di <b>${formatoLungo(bozza.data)}</b>` : ''}</span>
            <button type="button" class="pulsante-secondario piccolo" id="scarta-bozza">${intervento ? 'Annulla modifiche' : 'Ricomincia'}</button>
          </div>` : ''}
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
            <label class="scelta-tipo">
              <input type="radio" name="tipo" value="formazione" ${d.tipo === 'formazione' ? 'checked' : ''}>
              <span>🎓 Corso</span>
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

        <p class="etichetta spazio-sopra">Cosa è successo</p>
        <div class="gruppo-interruttori">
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
        <label class="interruttore">
          <span>📲 Chiamata in disponibilità</span>
          <input type="checkbox" name="disponibilita" ${d.disponibilita ? 'checked' : ''}>
          <i class="levetta"></i>
        </label>
        <label class="interruttore">
          <span>⏱️ Straordinario</span>
          <input type="checkbox" name="straordinario" ${d.straordinario ? 'checked' : ''}>
          <i class="levetta"></i>
        </label>
        </div>
        <div id="blocco-straordinario" class="blocco-straordinario" ${d.straordinario ? '' : 'hidden'}>
          <div class="riga-due">
            <label class="campo">
              <span>Inizio straordinario</span>
              <input type="time" name="straordinarioInizio" value="${d.straordinarioInizio || ''}">
            </label>
            <label class="campo">
              <span>Fine straordinario</span>
              <input type="time" name="straordinarioFine" value="${d.straordinarioFine || ''}">
            </label>
          </div>
          <p class="totale-straordinario" id="totale-straordinario"></p>
          <p class="testo-aiuto piccolo">Le ore vanno nel monte ore: le usi con "Recupero ore" nel calendario, altrimenti dopo 2 mesi vengono pagate.</p>
        </div>

        <details class="spiegazione blocco-spese" ${haSpese(d) ? 'open' : ''}>
          <summary>💶 Spese e rimborsi (facoltativo)</summary>
          <div class="riga-due">
            <label class="campo">
              <span>Vitto (€)</span>
              <input type="number" inputmode="decimal" step="0.01" min="0" name="spesaVitto" value="${d.spesaVitto || ''}" placeholder="0">
            </label>
            <label class="campo">
              <span>Pernottamento (€)</span>
              <input type="number" inputmode="decimal" step="0.01" min="0" name="spesaAlloggio" value="${d.spesaAlloggio || ''}" placeholder="0">
            </label>
          </div>
          <div class="riga-due">
            <label class="campo">
              <span>Km con auto tua</span>
              <input type="number" inputmode="numeric" step="1" min="0" name="km" value="${d.km || ''}" placeholder="0">
            </label>
            <label class="campo">
              <span>Altre spese (€)</span>
              <input type="number" inputmode="decimal" step="0.01" min="0" name="spesaAltro" value="${d.spesaAltro || ''}" placeholder="0">
            </label>
          </div>
          <p class="testo-aiuto piccolo">CCNL: vitto rimborsato fino a 15 € per un pasto, 40 € per due pasti.</p>
        </details>

        <p class="errore" id="errore-modulo" role="alert"></p>

        <button type="submit" class="pulsante-grande">Salva</button>
        ${intervento ? '<button type="button" class="pulsante-pericolo" id="elimina-intervento">Elimina intervento</button>' : ''}
      </form>
    </div>
  `;

  foglio.classList.add('aperto');
  document.body.classList.add('foglio-aperto');
  bloccaSfondo(true);
  aggiornaNumeriTappe(foglio);
  aggiornaInfoGiorno(foglio);
  aggiornaStraordinario(foglio);

  // Aggiungo un passo nella "cronologia": così il tasto Indietro
  // del telefono chiude il modulo invece di uscire dall'app
  if (!moduloAperto) {
    history.pushState({ foglio: true }, '');
  }
  moduloAperto = true;

  attivaModulo(foglio);
}

/** Con il modulo aperto, tastiera e lettore dello schermo non arrivano alla pagina sotto */
function bloccaSfondo(blocca) {
  document.querySelectorAll('.intestazione, .contenuto, .barra-navigazione').forEach((el) => { el.inert = blocca; });
}

// Ogni modulo ha la sua bozza: iniziarne uno non cancella l'altro
const chiaveBozza = () => interventoInModifica?.id || (dataRichiesta ? `nuovo-${dataRichiesta}` : 'nuovo');

/** Il modulo è uguale a quando l'hai aperto? (campi vuoti, mancanti e spenti sono la stessa cosa) */
function nienteDiNuovo(dati) {
  return Object.keys(dati).every((k) => {
    if (k === 'luoghi') return dati.luoghi.join('\n') === datiPartenza.luoghi.filter(Boolean).join('\n');
    // Spunta spenta prima e dopo: gli orari dello straordinario non contano
    if (['straordinarioInizio', 'straordinarioFine', 'minutiStraordinario'].includes(k) && !dati.straordinario && !datiPartenza.straordinario) return true;
    return (dati[k] || '') === (datiPartenza[k] || '');
  });
}

/** Le bozze da finire, per il promemoria in Oggi: dalla più recente */
export function bozzeDaFinire() {
  const interventi = leggiInterventi();
  return Object.entries(leggiBozze()).map(([chiave, dati]) => {
    const intervento = interventi.find((i) => i.id === chiave) || null;
    const nuovo = chiave.startsWith('nuovo');
    return { dati, valida: nuovo || intervento, opzioni: intervento ? { intervento } : { data: chiave.slice(6) || null } };
  }).filter((b) => b.valida).sort((a, b) => (b.dati.data || '').localeCompare(a.dati.data || ''));
}

/** Tra mezzo secondo salvo la bozza: se il modulo si chiude per sbaglio non perdi niente */
function preparaBozza(foglio) {
  if (!moduloAperto || staChiudendo) return;   // appena salvato o chiuso: non ricreo la bozza
  clearTimeout(salvaBozzaOra?.timer);
  const chiave = chiaveBozza();
  const salva = () => {
    clearTimeout(salva.timer);
    salvaBozzaOra = null;
    const dati = leggiModulo(foglio);
    return salvaBozza(chiave, nienteDiNuovo(dati) ? null : dati);
  };
  salva.timer = setTimeout(salva, 500);
  salvaBozzaOra = salva;
}

/** Salvato, eliminato o scartato: la bozza non serve più */
function buttaBozza() {
  clearTimeout(salvaBozzaOra?.timer);
  salvaBozzaOra = null;
  if (leggiBozze()[chiaveBozza()]) salvaBozza(chiaveBozza(), null);
}

// Esci dall'app a metà: il telefono potrebbe chiuderla, quindi salvo subito la bozza
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') salvaBozzaOra?.();
});

/** Chiude il modulo (passando dalla cronologia, vedi sopra) */
function chiudiModulo() {
  if (!moduloAperto || staChiudendo) return;
  staChiudendo = true;
  history.back();   // fa scattare "popstate" qui sotto
}

/** Nasconde davvero il foglio */
function nascondiFoglio() {
  const riuscita = salvaBozzaOra ? salvaBozzaOra() : true;
  if (!riuscita) messaggioVeloce('Memoria piena: bozza non salvata');
  else if (leggiBozze()[chiaveBozza()]) messaggioVeloce('Non ancora salvato: lo ritrovi in Oggi');
  moduloAperto = false;
  staChiudendo = false;
  bloccaSfondo(false);
  interventoInModifica = null;
  const foglio = document.getElementById('foglio-intervento');
  foglio.classList.remove('aperto');
  document.body.classList.remove('foglio-aperto');
  foglio.innerHTML = '';
  avvisaCambiamento();   // Oggi mostra (o toglie) il promemoria della bozza
  if (chiamante?.isConnected) chiamante.focus({ preventScroll: true });
}

// Tasto Esc (sul computer) → chiudo il foglio
document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape' && moduloAperto) chiudiModulo();
});

// Tasto Indietro (o history.back()) → chiudo il foglio
window.addEventListener('popstate', () => {
  if (!moduloAperto) return;
  // C'è una domanda aperta sopra il modulo ("Eliminare?"): Indietro chiude solo quella
  if (chiudiDialogo()) {
    history.pushState({ foglio: true }, '');
    return;
  }
  nascondiFoglio();
});

/** Collega tutti i pulsanti e i campi del modulo */
function attivaModulo(foglio) {
  // Chiudi (✕ o tocco sullo sfondo scuro)
  foglio.querySelectorAll('[data-chiudi]').forEach((el) => el.addEventListener('click', chiudiModulo));

  // Cambio data → aggiorno l'info sul turno
  foglio.querySelector('[name="data"]').addEventListener('change', () => aggiornaInfoGiorno(foglio));

  // Ogni modifica aggiorna la bozza e toglie il segno rosso dal campo
  foglio.querySelector('#modulo-intervento').addEventListener('input', () => preparaBozza(foglio));
  foglio.querySelector('#modulo-intervento').addEventListener('change', (evento) => {
    evento.target.closest('.mancante')?.classList.remove('mancante');
    preparaBozza(foglio);
  });
  foglio.querySelector('#scarta-bozza')?.addEventListener('click', async () => {
    if (!await chiediConferma('Buttare quello che hai scritto?', 'Non si potrà recuperare.', 'Butta')) return;
    buttaBozza();
    apriModulo(interventoInModifica ? { intervento: interventoInModifica } : { data: dataRichiesta });
  });

  // Straordinario: spunta e orari → ricalcolo le ore
  ['straordinario', 'straordinarioInizio', 'straordinarioFine'].forEach((nome) => {
    const el = foglio.querySelector(`[name="${nome}"]`);
    el.addEventListener('input', () => aggiornaStraordinario(foglio));
    el.addEventListener('change', () => aggiornaStraordinario(foglio));
  });

  // Reperibilità o disponibilità: mai tutte e due. Accendi una, l'altra si spegne
  const rep = foglio.querySelector('[name="reperibilita"]');
  const disp = foglio.querySelector('[name="disponibilita"]');
  rep.addEventListener('change', () => { if (rep.checked) disp.checked = false; });
  disp.addEventListener('change', () => { if (disp.checked) rep.checked = false; });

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
      preparaBozza(foglio);
      return;
    }
    // Tocco su un suggerimento = lo scrivo nel campo
    const suggerimento = evento.target.closest('.suggerimento');
    if (suggerimento) {
      const input = suggerimento.closest('.campo-luogo').querySelector('input');
      input.value = suggerimento.dataset.valore;
      chiudiSuggerimenti(foglio);
      input.dispatchEvent(new Event('change', { bubbles: true }));   // aggiorna la bozza
    }
  });

  // Mentre scrivi in un luogo → mostro i suggerimenti
  elencoRighe.addEventListener('input', (evento) => {
    if (evento.target.name === 'luogo') mostraSuggerimenti(evento.target);
  });
  // Campo appena toccato: chiudo gli altri elenchi e, se è vuoto, propongo gli ultimi luoghi
  elencoRighe.addEventListener('focusin', (evento) => {
    if (evento.target.name !== 'luogo') return;
    chiudiSuggerimenti(foglio);
    if (!evento.target.value) mostraSuggerimenti(evento.target);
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
        buttaBozza();
        eliminaIntervento(interventoInModifica.id);
        chiudiModulo();
        messaggioVeloce('Intervento eliminato');
      }
    });
  }
}

/** Quello che c'è scritto nei campi del modulo, anche se incompleto */
function leggiModulo(foglio) {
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
    disponibilita: campo('disponibilita').checked,
    straordinario: campo('straordinario').checked,
    straordinarioInizio: '',
    straordinarioFine: '',
    minutiStraordinario: 0,
    // Spese (0 se vuote)
    spesaVitto: Number(campo('spesaVitto').value) || 0,
    spesaAlloggio: Number(campo('spesaAlloggio').value) || 0,
    km: Number(campo('km').value) || 0,
    spesaAltro: Number(campo('spesaAltro').value) || 0,
  };
  if (dati.straordinario) {
    dati.straordinarioInizio = campo('straordinarioInizio').value;
    dati.straordinarioFine = campo('straordinarioFine').value;
    dati.minutiStraordinario = minutiTra(dati.straordinarioInizio, dati.straordinarioFine) || 0;
  }
  return dati;
}

/** Controlla che i campi siano completi e salva */
function salvaDalModulo(foglio) {
  if (staChiudendo) return;   // doppio tocco su Salva: è già salvato
  const dati = leggiModulo(foglio);

  // ---- Controlli: [manca?, come si chiama, campo da segnare in rosso] ----
  const errori = [
    [!dati.data, 'la data', 'data'],
    [!dati.oraInizio, "l'ora di inizio", 'oraInizio'],
    [!dati.oraFine, "l'ora di fine", 'oraFine'],
    [!dati.tipo, 'il tipo (Trasferta, Indennità o Corso)', 'tipo'],
    [dati.luoghi.length === 0, 'almeno un luogo', 'luogo'],
    [dati.straordinario && !dati.straordinarioInizio, "l'ora di inizio dello straordinario", 'straordinarioInizio'],
    [dati.straordinario && !dati.straordinarioFine, "l'ora di fine dello straordinario", 'straordinarioFine'],
  ].filter(([manca]) => manca);

  const boxErrore = foglio.querySelector('#errore-modulo');
  foglio.querySelectorAll('.mancante').forEach((el) => el.classList.remove('mancante'));
  if (errori.length) {
    boxErrore.textContent = `Manca ${errori.map(([, nome]) => nome).join(', ')}.`;
    // Segno in rosso i campi che mancano e ti porto al primo
    const campi = errori.map(([, , nome]) => foglio.querySelector(`[name="${nome}"]`).closest('.campo'));
    campi.forEach((c) => c.classList.add('mancante'));
    campi[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  boxErrore.textContent = '';
  // Inizio e fine uguali: lo straordinario durerebbe 0 minuti
  if (dati.straordinario && !dati.minutiStraordinario) {
    boxErrore.textContent = 'Lo straordinario dura 0 minuti: controlla l\'ora di inizio e di fine.';
    boxErrore.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  // ---- Salvataggio ----
  const adesso = new Date().toISOString();
  const salvato = salvaIntervento({
    // In modifica tengo i dati extra già salvati (es. "inserita su 4me")
    ...(interventoInModifica || {}),
    id: interventoInModifica ? interventoInModifica.id : nuovoId(),
    ...dati,
    creato: interventoInModifica ? interventoInModifica.creato : adesso,
    modificato: adesso,
  });
  if (!salvato) return;   // memoria piena: il modulo resta aperto, non perdi niente
  messaggioVeloce(interventoInModifica ? 'Modifiche salvate' : 'Intervento salvato');
  buttaBozza();
  chiudiModulo();
}
