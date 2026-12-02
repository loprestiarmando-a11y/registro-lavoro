/* =========================================================
   CALENDARIO.JS – calendario mensile dei turni
   - frecce per cambiare mese e pulsante "Vai a oggi"
   - ogni giorno mostra il turno con il suo colore
   - toccando un giorno vedi i dettagli sotto il calendario
     e puoi segnare ferie, malattia o un cambio turno
   ========================================================= */

import { leggiImpostazioni, leggiGiornate, salvaGiornate, leggiInterventi } from './storage.js';
import { apriModulo, interventiDelGiorno, htmlCardIntervento, attivaCardInterventi } from './interventi.js';
import { avviso } from './dialogo.js';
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
// null (niente), 'ferie', 'malattia' oppure 'cambio'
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
    if (info.modifica) classi.push('modificato');
    if (info.festa) classi.push('festivo');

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

  // --- Cambio turno: scelgo il nuovo turno ---
  if (modalita === 'cambio') {
    const scelte = TURNI_SCEGLIBILI.map((codice) => `
      <button type="button" class="chip-turno scelta-turno ${TIPI_TURNO[codice].classe}
              ${codice === info.codice ? 'attuale' : ''}" data-turno="${codice}">
        ${TIPI_TURNO[codice].sigla}
      </button>
    `).join('');
    return `
      <div class="pannello-modifica">
        <p class="etichetta">Che turno fai?</p>
        <div class="griglia-scelta-turno">${scelte}</div>
        <button type="button" class="pulsante-secondario largo" data-azione="annulla">Annulla</button>
      </div>
    `;
  }

  // --- Nessuna modifica in corso: mostro i 3 pulsanti ---
  return `
    <div class="pannello-modifica">
      <p class="etichetta">Modifica giornata</p>
      <div class="griglia-azioni">
        <button type="button" class="azione" data-azione="ferie">🌴<span>Ferie</span></button>
        <button type="button" class="azione" data-azione="malattia">🤒<span>Malattia</span></button>
        <button type="button" class="azione" data-azione="cambio">🔄<span>Cambio turno</span></button>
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
      ${htmlInterventiGiorno()}
      ${htmlModifica(info)}
    </div>
  `;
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

      if (azione === 'ferie' || azione === 'malattia' || azione === 'cambio') {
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
      else salvaGiornate([giornoSelezionato], { tipo: 'cambio', turno });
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
      <span><i class="chip-mini segno-reperibile"></i>Riposo reperibile</span>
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

  // Interventi del giorno: tocco su una card = modifica; pulsante = nuovo
  attivaCardInterventi(contenitore);
  contenitore.querySelector('#aggiungi-intervento-giorno')
    .addEventListener('click', () => apriModulo({ data: giornoSelezionato }));
}
