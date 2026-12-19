/* =========================================================
   CALENDARIO.JS – calendario mensile dei turni
   - frecce per cambiare mese e pulsante "Vai a oggi"
   - ogni giorno mostra il turno con il suo colore
   - toccando un giorno vedi i dettagli sotto il calendario
     e puoi segnare ferie, malattia, cambio turno, recupero 7814
     e i cambi di reperibilità con un collega
   ========================================================= */

import {
  leggiImpostazioni, leggiGiornate, salvaGiornate, leggiInterventi, salvaCambioReperibilita,
} from './storage.js';
import { recuperoDisponibile } from './recuperi.js';
import { calcolaSaldoOre, testoOre, MINUTI_GIORNO_RECUPERO } from './saldoore.js';
import { calcolaSoppresse } from './ferie.js';
import { TURNI_LAVORATIVI, calcolaRiposiNonGoduti } from './cambiriposo.js';

// Durata dei turni (per proporre le ore di un giorno di recupero)
const MINUTI_TURNO_PREVISTO = { M: 456, P: 456, N: 456, G: 516 };
import { protezioneHtml } from './utili.js';
import { apriModulo, interventiDelGiorno, htmlCardIntervento, attivaCardInterventi } from './interventi.js';
import { avviso, chiediConferma } from './dialogo.js';
import { infoGiorno, testoOrario, TIPI_TURNO, TURNI_SCEGLIBILI } from './turni.js';
import {
  oggiISO, aISO, giornoSettimana, formatoLungo, maiuscola,
  aggiungiGiorni, giorniTra, NOMI_MESI,
} from './date.js';

// ---- Stato del calendario (parte da oggi) ----
const adesso = new Date();
let annoVisibile = adesso.getFullYear();
let meseVisibile = adesso.getMonth();      // 0 = gennaio … 11 = dicembre
let giornoSelezionato = oggiISO();
// Cosa stai modificando nel giorno selezionato:
// null (niente), 'ferie', 'malattia', 'cambio' oppure 'rep' (cambio reperibilità)
let modalita = null;

// Massimo di giorni di ferie/malattia inseribili in una volta (per sicurezza)
const MAX_GIORNI_PERIODO = 60;

/** Sposta il calendario avanti (+1) o indietro (-1) di un mese */
function cambiaMese(direzione) {
  meseVisibile += direzione;
  if (meseVisibile > 11) { meseVisibile = 0; annoVisibile++; }
  if (meseVisibile < 0)  { meseVisibile = 11; annoVisibile--; }
  disegnaCalendario();
}

/** Torna al mese corrente e seleziona oggi */
function tornaAOggi() {
  const ora = new Date();
  annoVisibile = ora.getFullYear();
  meseVisibile = ora.getMonth();
  giornoSelezionato = oggiISO();
  modalita = null;
  disegnaCalendario();
}

/** Crea l'HTML delle caselle dei giorni del mese */
function htmlGriglia(imp, giornate) {
  const oggi = oggiISO();
  const primoDelMese = aISO(new Date(annoVisibile, meseVisibile, 1));
  const giorniNelMese = new Date(annoVisibile, meseVisibile + 1, 0).getDate();

  // Giorni che hanno almeno un intervento (per il pallino)
  const giorniConInterventi = new Set(leggiInterventi().map((i) => i.data));

  // Caselle vuote prima del giorno 1 (se il mese non inizia di lunedì)
  let html = '<div class="cal-vuoto"></div>'.repeat(giornoSettimana(primoDelMese));

  for (let g = 1; g <= giorniNelMese; g++) {
    const iso = aISO(new Date(annoVisibile, meseVisibile, g));
    const info = infoGiorno(iso, imp, giornate);

    // Classi CSS della casella: oggi, selezionato, reperibile, modificato
    const classi = ['cal-giorno'];
    if (iso === oggi) classi.push('oggi');
    if (iso === giornoSelezionato) classi.push('selezionato');
    if (info.reperibile && info.codice !== 'P') classi.push('reperibile');
    if (info.modifica || info.cambioRep) classi.push('modificato');
    if (info.festa) classi.push('festivo');
    if (info.codice === 'P' && !info.reperibile) classi.push('rep-ceduta');

    html += `
      <button type="button" class="${classi.join(' ')}" data-data="${iso}">
        <span class="cal-numero">${g}</span>
        <span class="chip-turno chip-piccolo ${info.classe}">${info.sigla}</span>
        ${giorniConInterventi.has(iso) ? '<span class="cal-pallino"></span>' : ''}
      </button>
    `;
  }
  return html;
}

/** Il pannello per modificare la giornata (sotto i dettagli) */
function htmlModifica(info) {
  // --- Ferie o malattia: chiedo fino a quando ---
  if (modalita === 'ferie' || modalita === 'malattia') {
    const nome = modalita === 'ferie' ? 'Ferie' : 'Malattia';
    return `
      <div class="pannello-modifica">
        <p class="etichetta">${nome}</p>
        <label class="campo">
          <span>Dal ${formatoLungo(info.data)} fino al</span>
          <input type="date" id="campo-fine" value="${info.data}" min="${info.data}">
        </label>
        <div class="riga-pulsanti">
          <button type="button" class="pulsante-secondario" data-azione="annulla">Annulla</button>
          <button type="button" class="pulsante-primario" data-azione="salva-periodo">Salva</button>
        </div>
      </div>
    `;
  }

  // --- Recupero ore di straordinario: quante ore usi ---
  if (modalita === 'recuperoOre') {
    const minuti = MINUTI_TURNO_PREVISTO[info.previsto] || MINUTI_GIORNO_RECUPERO;
    const predefinito = `${String(Math.floor(minuti / 60)).padStart(2, '0')}:${String(minuti % 60).padStart(2, '0')}`;
    return `
      <div class="pannello-modifica">
        <p class="etichetta">⏱️ Recupero ore di straordinario</p>
        <p class="testo-aiuto">Hai ${testoOre(calcolaSaldoOre().saldoMinuti)} a recupero.</p>
        <label class="campo">
          <span>Ore che recuperi</span>
          <input type="time" id="campo-ore-recupero" value="${predefinito}">
        </label>
        <div class="riga-pulsanti">
          <button type="button" class="pulsante-secondario" data-azione="annulla">Annulla</button>
          <button type="button" class="pulsante-primario" data-azione="salva-recupero-ore">Salva</button>
        </div>
      </div>
    `;
  }

  // --- Cambio turno: scelgo il nuovo turno ---
  if (modalita === 'cambio') {
    const scelte = TURNI_SCEGLIBILI.map((codice) => `
      <button type="button" class="chip-turno scelta-turno ${TIPI_TURNO[codice].classe}
              ${codice === info.codice ? 'attuale' : ''}" data-turno="${codice}">
        ${TIPI_TURNO[codice].sigla}
      </button>
    `).join('');
    // Lavoro in un giorno di riposo: spiego cosa succede
    let notaRiposo = '';
    if (info.previsto === 'RGLS') {
      const recupero = Boolean(leggiGiornate()[giornoSelezionato]?.straordinarioRecupero);
      notaRiposo = `
        <p class="testo-aiuto">Da tabella è RGLS: se lavori (M, N, P o G) tutta la giornata, 7 h 36, conta come straordinario.</p>
        <div class="scelta-tipo-griglia scelta-recupero">
          <label class="scelta-tipo"><input type="radio" name="recuperoCambio" value="no" ${recupero ? '' : 'checked'}><span>💶 Pagato</span></label>
          <label class="scelta-tipo"><input type="radio" name="recuperoCambio" value="si" ${recupero ? 'checked' : ''}><span>🔄 A recupero</span></label>
        </div>`;
    } else if (info.previsto === 'RISE') {
      notaRiposo = '<p class="testo-aiuto">Da tabella è RISE: se lavori (M, N, P o G) maturi un riposo non goduto (7811), che non scade mai.</p>';
    }
    return `
      <div class="pannello-modifica">
        <p class="etichetta">Che turno fai?</p>
        ${notaRiposo}
        <div class="griglia-scelta-turno">${scelte}</div>
        <button type="button" class="pulsante-secondario largo" data-azione="annulla">Annulla</button>
      </div>
    `;
  }

  // --- Nessuna modifica in corso: mostro i pulsanti ---
  return `
    <div class="pannello-modifica">
      <p class="etichetta">Modifica giornata</p>
      <div class="griglia-azioni">
        <button type="button" class="azione" data-azione="ferie">🌴<span>Ferie</span></button>
        <button type="button" class="azione" data-azione="festSoppressa">🎗️<span>Fest. soppressa</span></button>
        <button type="button" class="azione" data-azione="recuperoOre">⏱️<span>Recupero ore</span></button>
        <button type="button" class="azione" data-azione="cambio">🔄<span>Cambio turno</span></button>
        <button type="button" class="azione" data-azione="recupero">♻️<span>Recupero 7814</span></button>
        <button type="button" class="azione" data-azione="riposo7811">🛌<span>Riposo 7811</span></button>
        <button type="button" class="azione" data-azione="malattia">🤒<span>Malattia</span></button>
      </div>
      ${info.modifica ? `
        <button type="button" class="pulsante-secondario largo" data-azione="ripristina">
          ↺ Torna al turno della tabella (${info.festa ? 'FEST' : TIPI_TURNO[info.previsto].sigla})
        </button>` : ''}
    </div>
  `;
}

/** Il riquadro con i dettagli del giorno selezionato */
function htmlDettaglio(imp, giornate) {
  const info = infoGiorno(giornoSelezionato, imp, giornate);

  let note = '';
  if (info.festa) note += `<p class="nota nota-festa">🎉 Festività: ${info.festa}</p>`;
  if (info.modifica) {
    note += `<p class="nota nota-modifica">Modificato · da tabella era ${TIPI_TURNO[info.previsto].sigla}</p>`;
  }
  if (info.modifica === 'cambio' && TURNI_LAVORATIVI.includes(info.codice)) {
    if (info.previsto === 'RGLS') {
      const recupero = giornate[info.data]?.straordinarioRecupero;
      note += `<p class="nota nota-modifica">⏱️ Lavori su un RGLS: 7 h 36 di straordinario ${recupero ? 'a recupero' : 'pagato'}</p>`;
    } else if (info.previsto === 'RISE') {
      note += '<p class="nota nota-modifica">🛌 Lavori su un RISE: maturi un riposo non goduto (7811)</p>';
    }
  }
  if (info.uscitaAnticipata) note += '<p class="nota">Uscita anticipata: il giorno dopo c\'è la N</p>';
  if (info.iniziaGiornoPrima) note += '<p class="nota">Inizia alle 22:00 del giorno prima</p>';

  return `
    <div class="card dettaglio-giorno">
      <div class="dettaglio-testa">
        <div class="chip-turno ${info.classe}">${info.sigla}</div>
        <div>
          <p class="etichetta">${maiuscola(formatoLungo(info.data))}</p>
          <p class="dettaglio-titolo">${info.nome} · ${testoOrario(info)}</p>
        </div>
      </div>
      ${note}
      ${info.reperibile ? '<span class="badge-reperibile">● Reperibile</span>' : ''}
      ${htmlReperibilita(info)}
      ${htmlInterventiGiorno()}
      ${htmlModifica(info)}
    </div>
  `;
}

/**
 * Sezione "Reperibilità" del giorno: prendere quella di un collega
 * o cedere la propria, senza cambiare il turno.
 */
function htmlReperibilita(info) {
  // Modulo aperto: nome del collega (facoltativo)
  if (modalita === 'rep') {
    const prendo = !info.reperibileDaRegola;
    return `
      <div class="pannello-modifica">
        <p class="etichetta">${prendo ? 'Prendi la reperibilità di un collega' : 'Cedi la reperibilità a un collega'}</p>
        <label class="campo">
          <span>Collega (facoltativo)</span>
          <input type="text" id="campo-collega" placeholder="Es. Mario" autocomplete="off">
        </label>
        <div class="riga-pulsanti">
          <button type="button" class="pulsante-secondario" data-azione-rep="annulla">Annulla</button>
          <button type="button" class="pulsante-primario" data-azione-rep="salva">Salva</button>
        </div>
      </div>
    `;
  }

  // Cambio già segnato: lo descrivo e permetto di annullarlo
  if (info.cambioRep) {
    const collega = info.cambioRep.collega ? ` · ${protezioneHtml(info.cambioRep.collega)}` : '';
    const testo = info.cambioRep.stato === 'presa'
      ? `📟 Reperibilità presa da un collega${collega}`
      : `📟 Reperibilità ceduta a un collega${collega}`;
    return `
      <div class="pannello-modifica">
        <p class="etichetta">Reperibilità</p>
        <p class="nota nota-rep">${testo}</p>
        <button type="button" class="pulsante-secondario largo" data-azione-rep="togli">↺ Annulla il cambio di reperibilità</button>
      </div>
    `;
  }

  // Nessun cambio: pulsante per prenderla o cederla
  return `
    <div class="pannello-modifica">
      <p class="etichetta">Reperibilità</p>
      <button type="button" class="pulsante-secondario largo" data-azione-rep="apri">
        ${info.reperibileDaRegola ? '📟 Cedi la reperibilità a un collega' : '📟 Prendi la reperibilità di un collega'}
      </button>
    </div>
  `;
}

/** Collega i pulsanti della sezione Reperibilità */
function attivaReperibilita(contenitore, info) {
  contenitore.querySelectorAll('[data-azione-rep]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      const azione = pulsante.dataset.azioneRep;
      if (azione === 'apri') {
        modalita = 'rep';
        disegnaCalendario();
      } else if (azione === 'annulla') {
        modalita = null;
        disegnaCalendario();
      } else if (azione === 'salva') {
        const collega = contenitore.querySelector('#campo-collega').value.trim();
        modalita = null;
        salvaCambioReperibilita(giornoSelezionato, {
          stato: info.reperibileDaRegola ? 'ceduta' : 'presa',
          collega,
        });
      } else if (azione === 'togli') {
        salvaCambioReperibilita(giornoSelezionato, null);
      }
    });
  });
}

/** Segna il giorno come recupero 7814 (avvisa se non c'è un recupero disponibile) */
async function segnaRecupero() {
  if (!recuperoDisponibile(giornoSelezionato)) {
    const ok = await chiediConferma(
      'Nessun recupero disponibile',
      'Per questo giorno non risulta un recupero 7814 maturato e non scaduto. Segnarlo lo stesso?',
      'Segna',
      false,
    );
    if (!ok) return;
  }
  modalita = null;
  salvaGiornate([giornoSelezionato], { tipo: 'recupero' });
}

/** Segna il giorno come festività soppressa (avvisa se quell'anno sono finite) */
async function segnaFestSoppressa() {
  const s = calcolaSoppresse(Number(giornoSelezionato.slice(0, 4)));
  if (!s || s.residue <= 0) {
    const ok = await chiediConferma(
      'Festività soppresse finite',
      `Per il ${giornoSelezionato.slice(0, 4)} non risultano festività soppresse da usare. Segnarla lo stesso?`,
      'Segna',
      false,
    );
    if (!ok) return;
  }
  modalita = null;
  salvaGiornate([giornoSelezionato], { tipo: 'festSoppressa' });
}

/** Segna il giorno come riposo non goduto 7811 (avvisa se non ne hai) */
async function segnaRiposo7811() {
  if (calcolaRiposiNonGoduti().residui <= 0) {
    const ok = await chiediConferma(
      'Nessun riposo 7811 da usare',
      'Non risultano riposi non goduti: nascono quando un RISE diventa M, N, P o G con un cambio turno. Segnarlo lo stesso?',
      'Segna',
      false,
    );
    if (!ok) return;
  }
  modalita = null;
  salvaGiornate([giornoSelezionato], { tipo: 'riposo7811' });
}

/** Gli interventi del giorno selezionato + pulsante per aggiungerne uno */
function htmlInterventiGiorno() {
  const lista = interventiDelGiorno(giornoSelezionato);
  return `
    <div class="sezione-interventi-giorno">
      <p class="etichetta">Interventi · ${lista.length}</p>
      ${lista.map((i) => htmlCardIntervento(i)).join('')}
      <button type="button" class="pulsante-secondario largo" id="aggiungi-intervento-giorno">
        ＋ Aggiungi intervento in questo giorno
      </button>
    </div>
  `;
}

/** Salva ferie o malattia dal giorno selezionato fino alla data scelta */
function salvaPeriodo() {
  const fine = document.getElementById('campo-fine').value;
  const giorni = giorniTra(giornoSelezionato, fine);

  if (!fine || giorni < 0) {
    avviso('Data non valida', 'La data di fine deve essere uguale o successiva al giorno scelto.');
    return;
  }
  if (giorni >= MAX_GIORNI_PERIODO) {
    avviso('Periodo troppo lungo', `Puoi inserire al massimo ${MAX_GIORNI_PERIODO} giorni alla volta.`);
    return;
  }

  // Elenco di tutte le date del periodo
  const date = [];
  for (let i = 0; i <= giorni; i++) date.push(aggiungiGiorni(giornoSelezionato, i));

  const tipo = modalita;   // 'ferie' oppure 'malattia'
  modalita = null;
  salvaGiornate(date, { tipo });
}

/** Collega tutti i pulsanti del pannello di modifica */
function attivaPannelloModifica(contenitore) {
  const info = infoGiorno(giornoSelezionato, leggiImpostazioni(), leggiGiornate());

  contenitore.querySelectorAll('.pannello-modifica [data-azione]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      const azione = pulsante.dataset.azione;

      if (azione === 'recupero') {
        segnaRecupero();
      } else if (azione === 'riposo7811') {
        segnaRiposo7811();
      } else if (azione === 'festSoppressa') {
        segnaFestSoppressa();
      } else if (azione === 'salva-recupero-ore') {
        const [h, m] = (contenitore.querySelector('#campo-ore-recupero').value || '0:0').split(':').map(Number);
        const minuti = h * 60 + m;
        if (!minuti) { avviso('Ore mancanti', 'Scrivi quante ore recuperi.'); return; }
        modalita = null;
        salvaGiornate([giornoSelezionato], { tipo: 'recuperoOre', minuti });
      } else if (azione === 'ferie' || azione === 'malattia' || azione === 'cambio' || azione === 'recuperoOre') {
        modalita = azione;          // apro il pannello giusto
        disegnaCalendario();
      } else if (azione === 'annulla') {
        modalita = null;
        disegnaCalendario();
      } else if (azione === 'salva-periodo') {
        salvaPeriodo();
      } else if (azione === 'ripristina') {
        modalita = null;
        salvaGiornate([giornoSelezionato], null);
      }
    });
  });

  // Scelta del nuovo turno (cambio turno)
  contenitore.querySelectorAll('.scelta-turno').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      const turno = pulsante.dataset.turno;
      modalita = null;
      // Se scegli proprio il turno della tabella non serve salvare un cambio
      // (ma nei festivi sì: altrimenti tornerebbe FEST)
      if (turno === info.previsto && !info.festa) salvaGiornate([giornoSelezionato], null);
      else {
        const dati = { tipo: 'cambio', turno };
        const scelta = contenitore.querySelector('input[name="recuperoCambio"]:checked');
        if (scelta && TURNI_LAVORATIVI.includes(turno)) dati.straordinarioRecupero = scelta.value === 'si';
        salvaGiornate([giornoSelezionato], dati);
      }
    });
  });
}

/** Disegna tutta la schermata Calendario */
export function disegnaCalendario() {
  const contenitore = document.getElementById('contenuto-calendario');
  const imp = leggiImpostazioni();
  const giornate = leggiGiornate();

  if (!imp.squadra) {
    contenitore.innerHTML = `
      <div class="card"><p class="testo-aiuto">Scegli prima la tua squadra nella scheda Oggi o Impostazioni.</p></div>
    `;
    return;
  }

  contenitore.innerHTML = `
    <div class="card cal-card">
      <div class="cal-testata">
        <button type="button" class="cal-freccia" data-azione-cal="indietro" aria-label="Mese precedente">‹</button>
        <p class="cal-mese">${maiuscola(NOMI_MESI[meseVisibile])} ${annoVisibile}</p>
        <button type="button" class="cal-freccia" data-azione-cal="avanti" aria-label="Mese successivo">›</button>
      </div>
      <div class="cal-settimana">
        <span>L</span><span>M</span><span>M</span><span>G</span><span>V</span><span>S</span><span>D</span>
      </div>
      <div class="cal-griglia">${htmlGriglia(imp, giornate)}</div>
      <button type="button" class="cal-oggi" data-azione-cal="oggi">Vai a oggi</button>
    </div>

    ${htmlDettaglio(imp, giornate)}

    <div class="legenda">
      <span><i class="chip-turno chip-mini turno-m"></i>M / N</span>
      <span><i class="chip-turno chip-mini turno-p"></i>P (reperibile)</span>
      <span><i class="chip-turno chip-mini turno-g"></i>G</span>
      <span><i class="chip-turno chip-mini turno-fest"></i>FEST</span>
      <span><b class="segno-festivo">25</b>Giorno festivo</span>
      <span><i class="chip-turno chip-mini turno-riposo"></i>Riposo</span>
      <span><i class="chip-turno chip-mini turno-ferie"></i>Ferie</span>
      <span><i class="chip-turno chip-mini turno-malattia"></i>Malattia</span>
      <span><i class="chip-turno chip-mini turno-rec"></i>Recupero 7814</span>
      <span><i class="chip-turno chip-mini turno-ro"></i>Recupero ore</span>
      <span><i class="chip-turno chip-mini turno-fs"></i>Festività soppressa</span>
      <span><i class="chip-turno chip-mini turno-rng"></i>Riposo 7811</span>
      <span><i class="chip-mini segno-reperibile"></i>Reperibile (non P)</span>
      <span><i class="chip-mini segno-modificato"></i>Modificato</span>
    </div>
  `;

  // ---- Pulsanti del calendario ----
  contenitore.querySelector('[data-azione-cal="indietro"]').addEventListener('click', () => cambiaMese(-1));
  contenitore.querySelector('[data-azione-cal="avanti"]').addEventListener('click', () => cambiaMese(1));
  contenitore.querySelector('[data-azione-cal="oggi"]').addEventListener('click', tornaAOggi);

  // Tocco su un giorno → lo seleziono e chiudo eventuali modifiche aperte
  contenitore.querySelectorAll('.cal-giorno').forEach((casella) => {
    casella.addEventListener('click', () => {
      giornoSelezionato = casella.dataset.data;
      modalita = null;
      disegnaCalendario();
    });
  });

  attivaPannelloModifica(contenitore);
  attivaReperibilita(contenitore, infoGiorno(giornoSelezionato, imp, giornate));

  // Interventi del giorno: tocco su una card = modifica; pulsante = nuovo
  attivaCardInterventi(contenitore);
  contenitore.querySelector('#aggiungi-intervento-giorno')
    .addEventListener('click', () => apriModulo({ data: giornoSelezionato }));
}
