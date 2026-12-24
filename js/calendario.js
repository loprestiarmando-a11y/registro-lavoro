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
import { calcolaSaldoOre, testoOre, MINUTI_GIORNO_RECUPERO, minutiMancantiPerRecupero } from './saldoore.js';
import { calcolaSoppresse, controllaFerie, MINUTI_FS_ORE } from './ferie.js';
import { TURNI_LAVORATIVI, calcolaRiposiNonGoduti } from './cambiriposo.js';
import { problemaDonazione, problemaStudio, esamiSegnati } from './permessi.js';

// Durata dei turni (per proporre le ore di un giorno di recupero)
const MINUTI_TURNO_PREVISTO = { M: 456, P: 456, N: 456, G: 456 };   // G: 8 h 36 con 1 h di pausa
import { protezioneHtml } from './utili.js';
import { apriModulo, interventiDelGiorno, htmlCardIntervento, attivaCardInterventi } from './interventi.js';
import { avviso } from './dialogo.js';
import { infoGiorno, testoOrario, TIPI_TURNO, TURNI_SCEGLIBILI, giornoLavorativo } from './turni.js';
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

/** È passata la mezzanotte con l'app aperta: se guardavi "oggi", ti porto al nuovo oggi */
export function cambiaGiorno(vecchioOggi) {
  if (giornoSelezionato !== vecchioOggi || modalita) return;
  const ora = new Date();
  annoVisibile = ora.getFullYear();
  meseVisibile = ora.getMonth();
  giornoSelezionato = oggiISO();
}

/** Scorri il dito sulla griglia: a sinistra = mese dopo, a destra = mese prima */
function attivaScorrimento(griglia) {
  let inizio = null;
  griglia.addEventListener('touchstart', (e) => {
    inizio = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  griglia.addEventListener('touchend', (e) => {
    if (!inizio) return;
    const dx = e.changedTouches[0].clientX - inizio.x;
    const dy = e.changedTouches[0].clientY - inizio.y;
    inizio = null;
    // Deve essere un gesto deciso e orizzontale, non lo scorrimento della pagina
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) cambiaMese(dx < 0 ? 1 : -1);
  });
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
      <button type="button" class="${classi.join(' ')}" data-data="${iso}"
              aria-label="${etichettaGiorno(info, giorniConInterventi.has(iso))}"${iso === giornoSelezionato ? ' aria-pressed="true"' : ''}>
        <span class="cal-numero">${g}</span>
        <span class="chip-turno chip-piccolo ${info.classe}">${info.sigla}</span>
        ${giorniConInterventi.has(iso) ? '<span class="cal-pallino"></span>' : ''}
      </button>
    `;
  }
  return html;
}

/** Il giorno a parole, per chi usa la lettura dello schermo: "mercoledì 23 dicembre, Notte, reperibile" */
function etichettaGiorno(info, conInterventi) {
  return [formatoLungo(info.data), info.festa || info.nome, info.reperibile && 'reperibile', conInterventi && 'con interventi']
    .filter(Boolean).join(', ');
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

  // --- Festività soppressa: giorno intero oppure a ore ---
  if (modalita === 'festSoppressa') {
    const s = calcolaSoppresse(Number(info.data.slice(0, 4)), info.data);
    const giaAOre = leggiGiornate()[info.data]?.minuti;
    const oreDisponibili = s?.minutiOre ? s.minutiOreResidui : MINUTI_FS_ORE;
    const predefinito = giaAOre || Math.min(60, oreDisponibili);
    const orario = `${String(Math.floor(predefinito / 60)).padStart(2, '0')}:${String(predefinito % 60).padStart(2, '0')}`;
    return `
      <div class="pannello-modifica">
        <p class="etichetta">🎗️ Festività soppressa</p>
        <button type="button" class="pulsante-primario largo" data-azione="salva-fs-intera">Giorno intero (stai a casa)</button>
        <p class="testo-aiuto spazio-sopra">Oppure a ore, per entrare dopo o uscire prima. Solo una delle festività soppresse
          si può dividere a ore: ${testoOre(MINUTI_FS_ORE)} in tutto${s?.minutiOre ? `, te ne restano ${testoOre(Math.max(0, s.minutiOreResidui))}` : ''}.</p>
        <label class="campo">
          <span>Ore che usi</span>
          <input type="time" id="campo-ore-fs" value="${orario}">
        </label>
        <div class="riga-pulsanti">
          <button type="button" class="pulsante-secondario" data-azione="annulla">Annulla</button>
          <button type="button" class="pulsante-primario" data-azione="salva-fs-ore">Salva a ore</button>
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
        <p class="testo-aiuto">Nel monte ore hai ${testoOre(calcolaSaldoOre().saldoMinuti)}.</p>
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

  // --- Permesso studio: quale esame e che giorno è ---
  if (modalita === 'studio') {
    const suggerimenti = esamiSegnati().map((nome) => `<option value="${protezioneHtml(nome)}">`).join('');
    return `
      <div class="pannello-modifica">
        <p class="etichetta">📚 Permesso studio</p>
        <p class="testo-aiuto">Per ogni esame: 1 giorno per ogni prova (scritto, orale, o se lo rifai) e i 2 giorni subito prima di una prova per la preparazione (esame il 21 → 19 e 20), una sola volta. Se rifai l'esame la preparazione non torna. Nei giorni di riposo non serve segnare niente.</p>
        <label class="campo">
          <span>Esame</span>
          <input type="text" id="campo-esame" list="lista-esami" placeholder="Es. Analisi 1" autocomplete="off">
          <datalist id="lista-esami">${suggerimenti}</datalist>
        </label>
        <label class="campo">
          <span>Data della prova (solo per la preparazione)</span>
          <input type="date" id="campo-data-prova" min="${aggiungiGiorni(info.data, 1)}" max="${aggiungiGiorni(info.data, 2)}">
        </label>
        <div class="riga-pulsanti">
          <button type="button" class="pulsante-primario" data-azione="salva-studio" data-ruolo="esame">Giorno della prova</button>
          <button type="button" class="pulsante-primario" data-azione="salva-studio" data-ruolo="preparazione">Preparazione</button>
        </div>
        <button type="button" class="pulsante-secondario largo" data-azione="annulla">Annulla</button>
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
      notaRiposo = '<p class="testo-aiuto">Da tabella è RGLS: se lavori (M, N, P o G) tutta la giornata, 7 h 36, va nel monte ore dello straordinario.</p>';
    } else if (info.previsto === 'RISE') {
      notaRiposo = '<p class="testo-aiuto">Da tabella è RISE: se lavori (M, N, P o G) maturi un riposo non goduto, che non scade mai.</p>';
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
        <button type="button" class="azione" data-azione="recupero">♻️<span>Recupero festività</span></button>
        <button type="button" class="azione" data-azione="riposo7811">🛌<span>Riposo non goduto</span></button>
        <button type="button" class="azione" data-azione="malattia">🤒<span>Malattia</span></button>
        <button type="button" class="azione" data-azione="donazione">🩸<span>Donazione sangue</span></button>
        <button type="button" class="azione" data-azione="studio">📚<span>Studio</span></button>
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
  if (info.festa && info.codice !== 'FEST') note += `<p class="nota nota-festa">🎉 Festività: ${info.festa}</p>`;
  if (info.modifica) {
    note += `<p class="nota nota-modifica">Modificato · da tabella era ${TIPI_TURNO[info.previsto].sigla}</p>`;
  }
  if (info.modifica === 'cambio' && TURNI_LAVORATIVI.includes(info.codice)) {
    if (info.previsto === 'RGLS') {
      note += '<p class="nota nota-modifica">⏱️ Lavori su un RGLS: 7 h 36 di straordinario nel monte ore</p>';
    } else if (info.previsto === 'RISE') {
      note += '<p class="nota nota-modifica">🛌 Lavori su un RISE: maturi un riposo non goduto</p>';
    }
  }
  const g = giornate[giornoSelezionato];
  if (g?.tipo === 'studio') {
    const cosa = g.ruolo === 'esame' ? 'giorno della prova'
      : `preparazione${g.dataProva ? ` per la prova del ${formatoLungo(g.dataProva)}` : ''}`;
    note += `<p class="nota nota-modifica">📚 ${protezioneHtml(g.esame)} · ${cosa}</p>`;
  }
  if (g?.tipo === 'festSoppressa' && g.minuti) {
    note += `<p class="nota nota-modifica">🎗️ Festività soppressa a ore: ${testoOre(g.minuti)} (entri dopo o esci prima)</p>`;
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

/** Il giorno è già segnato con questo tipo? (allora lo sto solo risalvando) */
const giaSegnato = (tipo) => leggiGiornate()[giornoSelezionato]?.tipo === tipo;

/** Segna il giorno come recupero 7814 (solo se ce n'è uno maturato e non scaduto) */
function segnaRecupero() {
  if (!giaSegnato('recupero') && !recuperoDisponibile(giornoSelezionato)) {
    avviso('Nessun recupero festività disponibile',
      'Per questo giorno non c\'è un recupero festività maturato e non scaduto: non puoi segnarlo.');
    return;
  }
  modalita = null;
  salvaGiornate([giornoSelezionato], { tipo: 'recupero' });
}

/**
 * Segna il giorno come festività soppressa (solo se quell'anno ne restano).
 * minuti: vuoto = giorno intero; altrimenti ore della festività presa a ore.
 */
function segnaFestSoppressa(minuti = 0) {
  const anno = Number(giornoSelezionato.slice(0, 4));
  const s = calcolaSoppresse(anno, giornoSelezionato);
  if (minuti && s?.minutiOre) {
    // La festività a ore è già iniziata: uso le ore che restano
    if (minuti > s.minutiOreResidui) {
      avviso('Ore insufficienti',
        `Della festività soppressa a ore ti restano ${testoOre(Math.max(0, s.minutiOreResidui))}: non puoi usarne ${testoOre(minuti)}.`);
      return;
    }
  } else {
    if (!s || s.residue <= 0) {
      avviso('Festività soppresse finite',
        `Per il ${anno} non hai più festività soppresse da usare${s ? ` (${s.totali} all'anno, già usate o segnate tutte)` : ''}.`);
      return;
    }
    if (minuti > MINUTI_FS_ORE) {
      avviso('Troppe ore', `A ore puoi usare al massimo ${testoOre(MINUTI_FS_ORE)}.`);
      return;
    }
  }
  modalita = null;
  salvaGiornate([giornoSelezionato], minuti ? { tipo: 'festSoppressa', minuti } : { tipo: 'festSoppressa' });
}

/** Segna il giorno come riposo non goduto 7811 (solo se ne hai) */
function segnaRiposo7811() {
  if (!giaSegnato('riposo7811') && calcolaRiposiNonGoduti(giornoSelezionato).residui <= 0) {
    avviso('Nessun riposo non goduto da usare',
      'Non hai riposi non goduti da usare. Nascono quando un RISE diventa M, N, P o G con un cambio turno; quelli che avevi già li scrivi in Impostazioni.');
    return;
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
  let date = [];
  for (let i = 0; i <= giorni; i++) date.push(aggiungiGiorni(giornoSelezionato, i));

  const tipo = modalita;   // 'ferie' oppure 'malattia'
  let avvisoDopo = null;
  if (tipo === 'ferie') {
    // Le ferie si segnano solo nei giorni in cui avresti lavorato
    const imp = leggiImpostazioni();
    const giornate = leggiGiornate();
    date = date.filter((iso) => giornoLavorativo(iso, imp, giornate));
    if (!date.length) {
      avviso('Nessun giorno lavorativo', 'In questo periodo hai solo riposi o festivi: non serve segnare ferie.');
      return;
    }
    const problema = controllaFerie(date);
    if (problema?.senzaSaldo) {
      avvisoDopo = ['Saldo ferie mancante',
        'Ferie segnate. Per vedere quante te ne restano (e non superarle) inserisci il saldo in Impostazioni → Monte ore, ferie, festività soppresse e riposi.'];
    } else if (problema?.dataFutura) {
      avvisoDopo = ['Data del saldo nel futuro',
        'Ferie segnate, ma non posso controllarle: in Impostazioni metti la data dell\'ultima busta paga.'];
    } else if (problema) {
      avviso('Ferie insufficienti',
        `Con questo periodo superi le ferie che hai: nel ${problema.anno} ne avrai ${problema.disponibili.toLocaleString('it-IT')}, ne mancano ${problema.mancano.toLocaleString('it-IT')}. Riposi e festivi non contano.`);
      return;
    }
  }
  modalita = null;
  salvaGiornate(date, { tipo });
  if (avvisoDopo) avviso(...avvisoDopo);
}

/** Collega tutti i pulsanti del pannello di modifica */
function attivaPannelloModifica(contenitore) {
  const info = infoGiorno(giornoSelezionato, leggiImpostazioni(), leggiGiornate());

  contenitore.querySelectorAll('.pannello-modifica [data-azione]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      const azione = pulsante.dataset.azione;

      // Permessi e recuperi servono solo nei giorni in cui avresti lavorato
      const NOMI_LIBERI = {
        recupero: 'un recupero festività', riposo7811: 'un riposo non goduto',
        festSoppressa: 'una festività soppressa', recuperoOre: 'il monte ore',
        donazione: 'il permesso per donazione', studio: 'il permesso studio',
      };
      if (NOMI_LIBERI[azione] && !giornoLavorativo(giornoSelezionato, leggiImpostazioni(), leggiGiornate())) {
        avviso('Giorno già libero',
          `Questo giorno è già di riposo o festivo: non serve usare ${NOMI_LIBERI[azione]}.`);
        return;
      }

      if (azione === 'recupero') {
        segnaRecupero();
      } else if (azione === 'riposo7811') {
        segnaRiposo7811();
      } else if (azione === 'salva-fs-intera') {
        segnaFestSoppressa();
      } else if (azione === 'salva-fs-ore') {
        const [h, m] = (contenitore.querySelector('#campo-ore-fs').value || '0:0').split(':').map(Number);
        if (!(h * 60 + m)) { avviso('Ore mancanti', 'Scrivi quante ore usi.'); return; }
        segnaFestSoppressa(h * 60 + m);
      } else if (azione === 'donazione') {
        const problema = problemaDonazione(giornoSelezionato);
        if (problema) { avviso('Donazione troppo vicina', problema); return; }
        modalita = null;
        salvaGiornate([giornoSelezionato], { tipo: 'donazione' });
      } else if (azione === 'salva-studio') {
        const esame = contenitore.querySelector('#campo-esame').value.trim();
        const ruolo = pulsante.dataset.ruolo;
        const dataProva = ruolo === 'esame' ? giornoSelezionato : contenitore.querySelector('#campo-data-prova').value;
        const problema = problemaStudio(giornoSelezionato, esame, ruolo, dataProva);
        if (problema) { avviso('Permesso studio non possibile', problema); return; }
        modalita = null;
        salvaGiornate([giornoSelezionato], { tipo: 'studio', esame, ruolo, dataProva });
      } else if (azione === 'salva-recupero-ore') {
        const [h, m] = (contenitore.querySelector('#campo-ore-recupero').value || '0:0').split(':').map(Number);
        const minuti = h * 60 + m;
        if (!minuti) { avviso('Ore mancanti', 'Scrivi quante ore recuperi.'); return; }
        const mancano = minutiMancantiPerRecupero(giornoSelezionato, minuti);
        if (mancano > 0) {
          avviso('Monte ore insufficiente',
            `Per recuperare ${testoOre(minuti)} quel giorno mancano ${testoOre(mancano)} nel monte ore (contano solo le ore fatte prima e non ancora scadute).`);
          return;
        }
        modalita = null;
        salvaGiornate([giornoSelezionato], { tipo: 'recuperoOre', minuti });
      } else if (azione === 'ferie' || azione === 'malattia' || azione === 'cambio' || azione === 'recuperoOre' || azione === 'studio' || azione === 'festSoppressa') {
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
      <button type="button" class="cal-oggi pulsante-secondario largo" data-azione-cal="oggi">Vai a oggi</button>
    </div>

    ${htmlDettaglio(imp, giornate)}

    <div class="card legenda">
      <p class="legenda-gruppo"><b>Turni</b>
        <span><i class="chip-turno chip-mini turno-m"></i>M · N</span>
        <span><i class="chip-turno chip-mini turno-p"></i>P (reperibile)</span>
        <span><i class="chip-turno chip-mini turno-g"></i>G</span></p>
      <p class="legenda-gruppo"><b>Liberi</b>
        <span><i class="chip-turno chip-mini turno-riposo"></i>RISE · RGLS</span>
        <span><i class="chip-turno chip-mini turno-fest"></i>FEST</span>
        <span><b class="segno-festivo">25</b>giorno festivo</span></p>
      <p class="legenda-gruppo"><b>Assenze</b>
        <span><i class="chip-turno chip-mini turno-ferie"></i>Ferie</span>
        <span><i class="chip-turno chip-mini turno-malattia"></i>Malattia</span>
        <span><i class="chip-turno chip-mini turno-fs"></i>Fest. soppressa</span>
        <span><i class="chip-turno chip-mini turno-don"></i>Donazione</span>
        <span><i class="chip-turno chip-mini turno-stu"></i>Studio</span></p>
      <p class="legenda-gruppo"><b>Recuperi</b>
        <span><i class="chip-turno chip-mini turno-rec"></i>Festività</span>
        <span><i class="chip-turno chip-mini turno-rng"></i>Riposi non goduti</span>
        <span><i class="chip-turno chip-mini turno-ro"></i>Ore</span></p>
      <p class="legenda-gruppo"><b>Segni</b>
        <span><i class="chip-mini segno-reperibile"></i>Reperibile (non P)</span>
        <span><i class="chip-mini segno-modificato"></i>Modificato</span></p>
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

  attivaScorrimento(contenitore.querySelector('.cal-griglia'));
  attivaPannelloModifica(contenitore);
  attivaReperibilita(contenitore, infoGiorno(giornoSelezionato, imp, giornate));

  // Interventi del giorno: tocco su una card = modifica; pulsante = nuovo
  attivaCardInterventi(contenitore);
  contenitore.querySelector('#aggiungi-intervento-giorno')
    .addEventListener('click', () => apriModulo({ data: giornoSelezionato }));
}
