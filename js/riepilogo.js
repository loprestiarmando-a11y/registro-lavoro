/* =========================================================
   RIEPILOGO.JS – conteggi del mese
   Regola concordata: si contano i GIORNI, non i singoli interventi.
   - 3 trasferte lo stesso giorno      = 1 giorno di trasferta
   - trasferta + indennità stesso giorno = conta solo la trasferta
   - mansioni superiori                = 1 giorno se almeno un intervento ce l'ha
   - chiamate in reperibilità          = ogni intervento conta come 1 chiamata
   ========================================================= */

import { leggiImpostazioni, leggiGiornate, leggiInterventi } from './storage.js';
import { infoGiorno, giornoLavorativo } from './turni.js';
import { aISO, NOMI_MESI, maiuscola } from './date.js';
import { recuperiUsatiNelMese } from './recuperi.js';
import { formatoOre } from './interventi.js';
import { straordinariDaCambi } from './cambiriposo.js';

// ---- Mese mostrato (parte dal mese corrente) ----
const adesso = new Date();
let anno = adesso.getFullYear();
let mese = adesso.getMonth();   // 0 = gennaio

/** Sposta il mese avanti (+1) o indietro (-1) */
function cambiaMese(direzione) {
  mese += direzione;
  if (mese > 11) { mese = 0; anno++; }
  if (mese < 0)  { mese = 11; anno--; }
  disegnaRiepilogo();
}

/** Numero del giorno da una data "AAAA-MM-GG" → 5 */
const numeroGiorno = (iso) => Number(iso.slice(8, 10));

/** Da un elenco di date tolgo i doppioni e le metto in ordine */
const giorniUnici = (date) => [...new Set(date)].sort().map(numeroGiorno);

/**
 * Calcola tutti i conteggi del mese.
 * Ogni voce è un elenco di NUMERI DI GIORNO (es. [1, 5, 12]),
 * così posso mostrare sia il totale sia quali giorni.
 */
export function calcolaRiepilogo(annoScelto, meseScelto) {
  const prefisso = `${annoScelto}-${String(meseScelto + 1).padStart(2, '0')}`;
  const interventi = leggiInterventi().filter((i) => i.data.startsWith(prefisso));
  const giornate = leggiGiornate();
  const imp = leggiImpostazioni();

  const dateTrasferta = interventi.filter((i) => i.tipo === 'trasferta').map((i) => i.data);
  const dateIndennita = interventi.filter((i) => i.tipo === 'indennita').map((i) => i.data);
  const dateFormazione = interventi.filter((i) => i.tipo === 'formazione').map((i) => i.data);
  const chiamate = interventi.filter((i) => i.reperibilita);
  const chiamateDisp = interventi.filter((i) => i.disponibilita);
  // Straordinari degli interventi + giornate intere da cambio turno su RGLS
  const daCambi = straordinariDaCambi()
    .map((s) => ({ ...s, data: s.giorno }))
    .filter((s) => s.data.startsWith(prefisso));
  const conStraordinario = [...interventi, ...daCambi].filter((i) => i.straordinario && i.minutiStraordinario);

  // Giorni di reperibilità, ferie e malattia: guardo ogni giorno del mese
  const reperibile = [];
  const ferie = [];
  const malattia = [];
  const soppresse = [];
  const riposi7811 = [];
  const recuperoOre = [];
  const donazioni = [];
  const studio = [];
  let minutiRecuperati = 0;
  let minutiSoppresse = 0;   // festività soppressa presa a ore
  const giorniNelMese = new Date(annoScelto, meseScelto + 1, 0).getDate();
  for (let g = 1; g <= giorniNelMese; g++) {
    const iso = aISO(new Date(annoScelto, meseScelto, g));
    const tipo = giornate[iso]?.tipo;
    // Le ferie contano solo nei giorni in cui avresti lavorato (non riposi e festivi)
    if (tipo === 'ferie' && (!imp.squadra || giornoLavorativo(iso, imp, {}))) ferie.push(g);
    if (tipo === 'festSoppressa') { soppresse.push(g); minutiSoppresse += giornate[iso].minuti || 0; }
    if (tipo === 'riposo7811') riposi7811.push(g);
    if (tipo === 'donazione') donazioni.push(g);
    if (tipo === 'studio') studio.push(g);
    if (tipo === 'recuperoOre') { recuperoOre.push(g); minutiRecuperati += giornate[iso].minuti ?? 456; }
    if (giornate[iso]?.tipo === 'malattia') malattia.push(g);
    if (imp.squadra && infoGiorno(iso, imp, giornate).reperibile) reperibile.push(g);
  }

  const trasferte = giorniUnici(dateTrasferta);
  // Se nello stesso giorno ci sono trasferta E indennità, VINCE LA TRASFERTA:
  // quel giorno non viene contato tra le indennità.
  const tuttiGiorniIndennita = giorniUnici(dateIndennita);
  const indennita = tuttiGiorniIndennita.filter((g) => !trasferte.includes(g));

  return {
    trasferte,
    indennita,
    formazione: giorniUnici(dateFormazione),   // giorni di corso (contati a parte)
    mansioni: giorniUnici(interventi.filter((i) => i.mansioniSuperiori).map((i) => i.data)),
    reperibile,
    chiamate: chiamate.length,
    giorniChiamate: giorniUnici(chiamate.map((i) => i.data)),
    chiamateDisp: chiamateDisp.length,
    giorniChiamateDisp: giorniUnici(chiamateDisp.map((i) => i.data)),
    // Straordinario: somma dei minuti di tutti gli interventi del mese
    minutiStraordinario: conStraordinario.reduce((tot, i) => tot + i.minutiStraordinario, 0),
    giorniStraordinario: giorniUnici(conStraordinario.map((i) => i.data)),
    ferie,
    malattia,
    soppresse,
    minutiSoppresse,
    riposi7811,
    donazioni,
    studio,
    recuperoOre,
    minutiRecuperati,
    totaleInterventi: interventi.length,
    // Giorni con sia trasferta sia indennità (contati solo come trasferta)
    doppi: trasferte.filter((g) => tuttiGiorniIndennita.includes(g)),
    squadraScelta: Boolean(imp.squadra),
  };
}

/** Testo "giorni: 1, 5, 12" sotto un riquadro */
function testoGiorni(giorni) {
  if (giorni.length === 0) return '';
  return `<p class="tile-giorni">gg ${giorni.join(', ')}</p>`;
}

/** Una voce a zero nel mese: va nella riga in fondo, non ha un riquadro suo */
const aZero = (v) => v.valore === 0 || v.valore === '0';

/** Una riga: emoji piccola e nome a sinistra (sotto i giorni), numero a destra */
function htmlVoce({ icona, titolo, valore, unita, giorni = [], extra = '' }) {
  return `
    <div class="riepilogo-voce">
      <div class="rv-testo">
        <p class="rv-nome"><span class="rv-icona">${icona}</span>${titolo}</p>
        ${testoGiorni(giorni)}
        ${extra}
      </div>
      <p class="rv-valore">${valore}<span class="tile-unita">${unita}</span></p>
    </div>
  `;
}

/** Un gruppo (Lavoro, Reperibilità, Assenze): solo le voci con un valore */
function htmlGruppo(titolo, voci) {
  const piene = voci.filter((v) => !aZero(v));
  if (!piene.length) return '';
  return `
    <div class="card riepilogo-gruppo">
      <p class="etichetta">${titolo}</p>
      ${piene.map(htmlVoce).join('')}
    </div>
  `;
}

const giorniParola = (n) => (n === 1 ? 'giorno' : 'giorni');

/** Disegna la schermata Riepilogo */
export function disegnaRiepilogo() {
  const contenitore = document.getElementById('contenuto-riepilogo');
  const r = calcolaRiepilogo(anno, mese);
  const recuperiMese = recuperiUsatiNelMese(`${anno}-${String(mese + 1).padStart(2, '0')}`);

  // Nota sotto le indennità: giorni con entrambe, contati come trasferta
  const notaDoppi = r.doppi.length
    ? `<p class="nota-doppi">gg ${r.doppi.join(', ')}: anche trasferta → contati come trasferta</p>`
    : '';

  const lavoro = [
    { icona: '🚆', titolo: 'Trasferte', valore: r.trasferte.length, unita: giorniParola(r.trasferte.length), giorni: r.trasferte },
    { icona: '🛤️', titolo: 'Indennità di linea', valore: r.indennita.length, unita: giorniParola(r.indennita.length), giorni: r.indennita, extra: notaDoppi },
    { icona: '🎓', titolo: 'Corsi', valore: r.formazione.length, unita: giorniParola(r.formazione.length), giorni: r.formazione },
    { icona: '⭐', titolo: 'Mansioni superiori', valore: r.mansioni.length, unita: giorniParola(r.mansioni.length), giorni: r.mansioni },
    { icona: '⏱️', titolo: 'Straordinario', valore: (r.minutiStraordinario / 60).toLocaleString('it-IT', { maximumFractionDigits: 2 }), unita: 'ore', giorni: r.giorniStraordinario, extra: r.minutiStraordinario ? `<p class="tile-giorni">${formatoOre(r.minutiStraordinario)}</p>` : '' },
    { icona: '🔧', titolo: 'Interventi totali', valore: r.totaleInterventi, unita: r.totaleInterventi === 1 ? 'uscita' : 'uscite' },
  ];
  const reperibilita = [
    { icona: '📟', titolo: 'Giorni reperibile', valore: r.squadraScelta ? r.reperibile.length : '–', unita: r.squadraScelta ? giorniParola(r.reperibile.length) : '', giorni: r.reperibile, extra: r.squadraScelta ? '' : '<p class="tile-giorni">Scegli la squadra in Impostazioni</p>' },
    { icona: '📞', titolo: 'Chiamate', valore: r.chiamate, unita: r.chiamate === 1 ? 'chiamata' : 'chiamate', giorni: r.giorniChiamate },
    { icona: '📲', titolo: 'Chiamate in disponibilità', valore: r.chiamateDisp, unita: r.chiamateDisp === 1 ? 'chiamata' : 'chiamate', giorni: r.giorniChiamateDisp },
  ];
  const assenze = [
    { icona: '🌴', titolo: 'Ferie', valore: r.ferie.length, unita: giorniParola(r.ferie.length), giorni: r.ferie },
    { icona: '🤒', titolo: 'Malattia', valore: r.malattia.length, unita: giorniParola(r.malattia.length), giorni: r.malattia },
    { icona: '♻️', titolo: 'Recuperi festività usati', valore: recuperiMese.length, unita: giorniParola(recuperiMese.length), giorni: recuperiMese },
    { icona: '🎗️', titolo: 'Festività soppresse', valore: r.soppresse.length, unita: giorniParola(r.soppresse.length), giorni: r.soppresse, extra: r.minutiSoppresse ? `<p class="tile-giorni">di cui a ore: ${formatoOre(r.minutiSoppresse)}</p>` : '' },
    { icona: '⏱️', titolo: 'Recupero ore', valore: (r.minutiRecuperati / 60).toLocaleString('it-IT', { maximumFractionDigits: 2 }), unita: 'ore', giorni: r.recuperoOre, extra: r.minutiRecuperati ? `<p class="tile-giorni">${formatoOre(r.minutiRecuperati)}</p>` : '' },
    { icona: '🛌', titolo: 'Riposi non goduti usati', valore: r.riposi7811.length, unita: giorniParola(r.riposi7811.length), giorni: r.riposi7811 },
    { icona: '🩸', titolo: 'Donazione sangue', valore: r.donazioni.length, unita: giorniParola(r.donazioni.length), giorni: r.donazioni },
    { icona: '📚', titolo: 'Permesso studio', valore: r.studio.length, unita: giorniParola(r.studio.length), giorni: r.studio },
  ];
  const nomiAZero = [...lavoro, ...reperibilita, ...assenze].filter(aZero).map((v) => v.titolo.toLowerCase());

  contenitore.innerHTML = `
    <div class="card mese-selettore">
      <button type="button" class="cal-freccia" data-direzione="-1" aria-label="Mese precedente">‹</button>
      <p class="cal-mese">${maiuscola(NOMI_MESI[mese])} ${anno}</p>
      <button type="button" class="cal-freccia" data-direzione="1" aria-label="Mese successivo">›</button>
    </div>

    ${htmlGruppo('Lavoro', lavoro)}
    ${htmlGruppo('Reperibilità', reperibilita)}
    ${htmlGruppo('Assenze', assenze)}
    ${nomiAZero.length ? `<p class="riepilogo-zero"><b>A zero questo mese:</b> ${nomiAZero.join(', ')}.</p>` : ''}

    <details class="spiegazione">
      <summary>Come si contano</summary>
      <p class="testo-aiuto">
      Trasferte, indennità e mansioni superiori si contano a <b>giorni</b>:
      più interventi nello stesso giorno valgono 1. Se in un giorno ci sono sia
      trasferta sia indennità, conta come <b>trasferta</b>. Le chiamate in reperibilità
      e in disponibilità si contano una per intervento. Lo straordinario è la
      <b>somma delle ore</b> di tutti gli interventi del mese.
      </p>
    </details>
  `;

  contenitore.querySelectorAll('[data-direzione]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => cambiaMese(Number(pulsante.dataset.direzione)));
  });
}
