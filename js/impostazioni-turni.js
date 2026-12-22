/* =========================================================
   IMPOSTAZIONI-TURNI.JS – impostazioni avanzate dei turni
   1. Salto di riga: "dal giorno X la mia squadra usa la riga Y"
   2. Nuova tabella dei turni, valida dal giorno X
   REGOLA: ogni cambiamento vale SOLO da oggi in avanti.
   I giorni passati restano sempre come erano, così sai
   sempre che turno facevi prima del cambio.
   ========================================================= */

import { leggiImpostazioni, salvaImpostazioni } from './storage.js';
import { SQUADRE, TIPI_TURNO, TURNI_SCEGLIBILI, rigaUsata, tabellaInVigore } from './turni.js';
import { oggiISO, lunediDi, aggiungiGiorni, formatoLungo, NOMI_GIORNI } from './date.js';
import { chiediConferma, avviso } from './dialogo.js';

// ---- Stato dei moduli in questa sezione ----
let dataVariazione = oggiISO();   // data scelta per il nuovo salto di riga
let rigaVariazione = null;        // riga scelta (A, B, C, D)
let bozza = null;                 // nuova tabella in preparazione: { dal, riga, schema }
let cellaInModifica = null;       // { riga: 'B', giorno: 3 } nella bozza

/** "2026-12-07" → "lunedì 7 dicembre 2026" */
function dataBreve(iso) {
  return `${formatoLungo(iso)} ${iso.slice(0, 4)}`;
}

/** Una modifica è già iniziata (quindi bloccata) se la sua data è passata */
const giaIniziata = (dal) => dal <= oggiISO();

/** Pulsante ✕ per le modifiche future, lucchetto per quelle già in vigore */
function htmlEliminaOBlocco(dal, attributo) {
  return giaIniziata(dal)
    ? '<span class="lucchetto" title="Già in vigore: non modificabile">🔒</span>'
    : `<button type="button" class="rimuovi-luogo" ${attributo}="${dal}" aria-label="Elimina">✕</button>`;
}

// =========================================================
// 1. SALTO DI RIGA
// =========================================================

function htmlVariazioni(imp) {
  const elenco = [...(imp.variazioni || [])].sort((a, b) => a.dal.localeCompare(b.dal));

  const righeElenco = elenco.length
    ? elenco.map((v) => `
        <div class="riga-variazione">
          <span>Dal <b>${dataBreve(v.dal)}</b> → riga <b>${v.riga}</b></span>
          ${htmlEliminaOBlocco(v.dal, 'data-elimina-variazione')}
        </div>`).join('')
    : '<p class="testo-aiuto piccolo">Nessun salto di riga impostato.</p>';

  const pulsantiRiga = SQUADRE.map((s) => `
    <button type="button" class="pulsante-squadra piccolo ${s === rigaVariazione ? 'selezionata' : ''}"
            data-riga-variazione="${s}">${s}</button>`).join('');

  return `
    <div class="card" id="sezione-salto-riga">
      <p class="etichetta">↕️ Salto di riga</p>
      <p class="testo-aiuto">
        Quando la rotazione salta una riga (es. una volta l'anno), indica da che giorno
        e quale riga usi. Vale da quel giorno in poi: i giorni passati non cambiano.
      </p>

      ${righeElenco}

      <div class="nuova-variazione">
        <label class="campo">
          <span>Dal giorno</span>
          <input type="date" id="data-variazione" value="${dataVariazione}" min="${oggiISO()}">
        </label>
        <p class="info-giorno">
          Quella settimana, con le impostazioni attuali, useresti la riga
          <b>${rigaUsata(dataVariazione, imp)}</b>
        </p>
        <span class="campo"><span>Riga da usare</span></span>
        <div class="griglia-squadre">${pulsantiRiga}</div>
        <button type="button" class="pulsante-primario largo" id="aggiungi-variazione">Salva salto di riga</button>
      </div>
    </div>
  `;
}

function attivaVariazioni(contenitore) {
  contenitore.querySelector('#data-variazione').addEventListener('change', (e) => {
    if (e.target.value) dataVariazione = e.target.value;
    disegnaImpostazioniTurni();
  });

  contenitore.querySelectorAll('[data-riga-variazione]').forEach((p) => {
    p.addEventListener('click', () => {
      rigaVariazione = p.dataset.rigaVariazione;
      disegnaImpostazioniTurni();
    });
  });

  contenitore.querySelector('#aggiungi-variazione').addEventListener('click', () => {
    if (!rigaVariazione) {
      avviso('Scegli la riga', 'Tocca la riga (A, B, C o D) che userai da quel giorno.');
      return;
    }
    if (dataVariazione < oggiISO()) {
      avviso('Data nel passato', 'Il salto di riga può partire solo da oggi in avanti.');
      return;
    }
    const imp = leggiImpostazioni();
    // Una sola variazione per giorno: se c'era già la sostituisco
    imp.variazioni = (imp.variazioni || []).filter((v) => v.dal !== dataVariazione);
    imp.variazioni.push({ dal: dataVariazione, riga: rigaVariazione });
    rigaVariazione = null;
    salvaImpostazioni(imp);
  });

  contenitore.querySelectorAll('[data-elimina-variazione]').forEach((p) => {
    p.addEventListener('click', async () => {
      const dal = p.dataset.eliminaVariazione;
      if (!await chiediConferma('Eliminare questo salto di riga?', `Dal ${dataBreve(dal)}`, 'Elimina')) return;
      const imp = leggiImpostazioni();
      imp.variazioni = imp.variazioni.filter((v) => v.dal !== dal);
      salvaImpostazioni(imp);
    });
  });
}

// =========================================================
// 2. TABELLA DEI TURNI
// =========================================================

/** Disegna una tabella 4×7; se modificabile, le caselle si possono toccare */
function htmlGrigliaTabella(schema, modificabile) {
  const intestazione = NOMI_GIORNI.map((g) => `<span>${g.slice(0, 3)}</span>`).join('');
  const righe = SQUADRE.map((riga) => {
    const celle = schema[riga].map((codice, giorno) => {
      const tipo = TIPI_TURNO[codice];
      const scelta = modificabile && cellaInModifica
        && cellaInModifica.riga === riga && cellaInModifica.giorno === giorno;
      return modificabile
        ? `<button type="button" class="chip-turno cella-schema ${tipo.classe} ${scelta ? 'scelta' : ''}"
                   data-riga="${riga}" data-giorno="${giorno}">${tipo.sigla}</button>`
        : `<span class="chip-turno cella-schema ${tipo.classe}">${tipo.sigla}</span>`;
    }).join('');
    return `<span class="nome-riga">${riga}</span>${celle}`;
  }).join('');
  return `<div class="tabella-schema"><span></span>${intestazione}${righe}</div>`;
}

/** Vista normale: tabella in vigore oggi + elenco delle tabelle nuove */
function htmlTabellaNormale(imp) {
  const oggi = oggiISO();
  const tabelle = [...(imp.tabelle || [])].sort((a, b) => a.dal.localeCompare(b.dal));
  const inVigore = [...tabelle].reverse().find((t) => t.dal <= oggi);
  const origine = inVigore ? `in vigore dal ${dataBreve(inVigore.dal)}` : 'tabella di partenza';

  const elenco = tabelle.length
    ? tabelle.map((t) => `
        <div class="riga-variazione">
          <span>Nuova tabella dal <b>${dataBreve(t.dal)}</b></span>
          ${htmlEliminaOBlocco(t.dal, 'data-elimina-tabella')}
        </div>`).join('')
    : '';

  return `
    <div class="card" id="sezione-tabella">
      <p class="etichetta">📋 Tabella dei turni</p>
      <p class="testo-aiuto piccolo">Tabella di oggi · ${origine}</p>
      ${htmlGrigliaTabella(tabellaInVigore(oggi, imp), false)}
      ${elenco ? `<div class="elenco-tabelle">${elenco}</div>` : ''}
      <p class="avviso-piccolo">
        Se l'azienda cambia la disposizione, prepara una nuova tabella con la data
        da cui vale. Prima di quella data il calendario resta con la tabella vecchia.
      </p>
      <button type="button" class="pulsante-secondario largo" id="nuova-tabella">✏️ Prepara una nuova tabella</button>
    </div>
  `;
}

/** Vista "bozza": stai preparando una tabella nuova */
function htmlTabellaBozza(imp) {
  const rigaNormale = rigaUsata(bozza.dal, imp);
  const pulsantiRiga = SQUADRE.map((s) => `
    <button type="button" class="pulsante-squadra piccolo ${s === bozza.riga ? 'selezionata' : ''}"
            data-riga-bozza="${s}">${s}</button>`).join('');

  let scelta = '<p class="testo-aiuto piccolo">Tocca una casella per cambiarne il turno.</p>';
  if (cellaInModifica) {
    const chip = TURNI_SCEGLIBILI.map((c) => `
      <button type="button" class="chip-turno scelta-turno ${TIPI_TURNO[c].classe}" data-nuovo-turno="${c}">
        ${TIPI_TURNO[c].sigla}
      </button>`).join('');
    scelta = `
      <p class="info-giorno">Riga <b>${cellaInModifica.riga}</b> · ${NOMI_GIORNI[cellaInModifica.giorno]}:</p>
      <div class="griglia-scelta-turno">${chip}</div>
    `;
  }

  return `
    <div class="card card-bozza" id="sezione-tabella">
      <p class="etichetta">📋 Nuova tabella dei turni</p>

      <label class="campo">
        <span>Valida dal giorno</span>
        <input type="date" id="data-bozza" value="${bozza.dal}" min="${oggiISO()}">
      </label>
      <p class="info-giorno">Prima di questo giorno resta la tabella attuale.</p>

      ${htmlGrigliaTabella(bozza.schema, true)}
      <div class="scelta-cella">${scelta}</div>

      <span class="campo"><span>Quella settimana la mia squadra usa la riga</span></span>
      <div class="griglia-squadre">${pulsantiRiga}</div>
      <p class="info-giorno spazio-sotto">
        Con la rotazione attuale sarebbe la riga <b>${rigaNormale}</b>.
      </p>

      <div class="riga-pulsanti">
        <button type="button" class="pulsante-secondario" id="annulla-bozza">Annulla</button>
        <button type="button" class="pulsante-primario" id="salva-bozza">Salva tabella</button>
      </div>
    </div>
  `;
}

function attivaTabellaNormale(contenitore) {
  contenitore.querySelector('#nuova-tabella').addEventListener('click', () => {
    const imp = leggiImpostazioni();
    // Proposta: dal prossimo lunedì, partendo dalla tabella più recente
    const dal = aggiungiGiorni(lunediDi(oggiISO()), 7);
    const ultima = [...(imp.tabelle || [])].sort((a, b) => a.dal.localeCompare(b.dal)).pop();
    bozza = {
      dal,
      riga: rigaUsata(dal, imp),
      schema: structuredClone(ultima ? ultima.schema : imp.schema),
    };
    cellaInModifica = null;
    disegnaImpostazioniTurni();
  });

  contenitore.querySelectorAll('[data-elimina-tabella]').forEach((p) => {
    p.addEventListener('click', async () => {
      const dal = p.dataset.eliminaTabella;
      if (!await chiediConferma('Eliminare questa tabella?', `Tabella valida dal ${dataBreve(dal)}`, 'Elimina')) return;
      const imp = leggiImpostazioni();
      imp.tabelle = imp.tabelle.filter((t) => t.dal !== dal);
      salvaImpostazioni(imp);
    });
  });
}

function attivaTabellaBozza(contenitore) {
  contenitore.querySelector('#data-bozza').addEventListener('change', (e) => {
    if (!e.target.value) return;
    bozza.dal = e.target.value;
    bozza.riga = rigaUsata(bozza.dal, leggiImpostazioni());
    disegnaImpostazioniTurni();
  });

  // Tocco su una casella → la seleziono (o la deseleziono)
  contenitore.querySelectorAll('button.cella-schema').forEach((cella) => {
    cella.addEventListener('click', () => {
      const riga = cella.dataset.riga;
      const giorno = Number(cella.dataset.giorno);
      const giaScelta = cellaInModifica && cellaInModifica.riga === riga && cellaInModifica.giorno === giorno;
      cellaInModifica = giaScelta ? null : { riga, giorno };
      disegnaImpostazioniTurni();
    });
  });

  // Nuovo turno per la casella scelta (solo nella bozza, non ancora salvato)
  contenitore.querySelectorAll('[data-nuovo-turno]').forEach((p) => {
    p.addEventListener('click', () => {
      bozza.schema[cellaInModifica.riga][cellaInModifica.giorno] = p.dataset.nuovoTurno;
      cellaInModifica = null;
      disegnaImpostazioniTurni();
    });
  });

  contenitore.querySelectorAll('[data-riga-bozza]').forEach((p) => {
    p.addEventListener('click', () => {
      bozza.riga = p.dataset.rigaBozza;
      disegnaImpostazioniTurni();
    });
  });

  contenitore.querySelector('#annulla-bozza').addEventListener('click', () => {
    bozza = null;
    cellaInModifica = null;
    disegnaImpostazioniTurni();
  });

  contenitore.querySelector('#salva-bozza').addEventListener('click', async () => {
    if (bozza.dal < oggiISO()) {
      avviso('Data nel passato', 'La nuova tabella può valere solo da oggi in avanti.');
      return;
    }
    const ok = await chiediConferma(
      'Salvare la nuova tabella?',
      `Varrà dal ${dataBreve(bozza.dal)}. I giorni prima restano invariati.`,
      'Salva',
      false,
    );
    if (!ok) return;

    const imp = leggiImpostazioni();
    imp.tabelle = (imp.tabelle || []).filter((t) => t.dal !== bozza.dal);
    imp.tabelle.push({ dal: bozza.dal, schema: bozza.schema });
    // Se quella settimana usi una riga diversa da quella prevista,
    // salvo anche un salto di riga dallo stesso giorno
    if (bozza.riga !== rigaUsata(bozza.dal, imp)) {
      imp.variazioni = (imp.variazioni || []).filter((v) => v.dal !== bozza.dal);
      imp.variazioni.push({ dal: bozza.dal, riga: bozza.riga });
    }
    bozza = null;
    cellaInModifica = null;
    salvaImpostazioni(imp);
  });
}

// =========================================================
// DISEGNO
// =========================================================

/** Disegna le due sezioni nel loro contenitore */
export function disegnaImpostazioniTurni() {
  const contenitore = document.getElementById('impostazioni-turni');
  if (!contenitore) return;
  const imp = leggiImpostazioni();

  if (!imp.squadra) {
    contenitore.innerHTML = '';
    return;
  }

  contenitore.innerHTML = htmlVariazioni(imp) + (bozza ? htmlTabellaBozza(imp) : htmlTabellaNormale(imp));
  attivaVariazioni(contenitore);
  if (bozza) attivaTabellaBozza(contenitore);
  else attivaTabellaNormale(contenitore);
}
