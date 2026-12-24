/* =========================================================
   STORICO.JS – elenco di tutti gli interventi
   - dal più recente al più vecchio, raggruppati per mese
   - ricerca per luogo (anche nelle tappe intermedie) o motivo
   - filtri per mese e per tipo
   ========================================================= */

import { leggiInterventi } from './storage.js';
import { htmlCardIntervento, attivaCardInterventi } from './interventi.js';
import { NOMI_MESI, maiuscola } from './date.js';
import { normalizza } from './utili.js';
import { funzione4meAttiva, daInserire4me } from './quattrome.js';

// ---- Stato dei filtri ----
let testoCercato = '';
let meseScelto = 'tutti';     // "tutti" oppure "AAAA-MM"
let quantiMostrati = 50;       // ne mostro un po' alla volta: con centinaia di interventi resta veloce
let tipoScelto = 'tutti';     // tutti / trasferta / indennita / formazione / reperibilita / da4me

/** "2026-12" → "Dicembre 2026" */
function nomeMese(annoMese) {
  const [anno, mese] = annoMese.split('-').map(Number);
  return `${maiuscola(NOMI_MESI[mese - 1])} ${anno}`;
}

/** Riempie il menu dei mesi con i soli mesi che hanno interventi */
function aggiornaMenuMesi(interventi) {
  const menu = document.getElementById('filtro-mese');
  const mesi = [...new Set(interventi.map((i) => i.data.slice(0, 7)))].sort().reverse();

  // Se il mese scelto non esiste più (es. hai eliminato tutto), torno a "tutti"
  if (meseScelto !== 'tutti' && !mesi.includes(meseScelto)) meseScelto = 'tutti';

  menu.innerHTML = `<option value="tutti">📅 Tutti i mesi</option>` +
    mesi.map((m) => `<option value="${m}">${nomeMese(m)}</option>`).join('');
  menu.value = meseScelto;
}

/** Controlla se un intervento passa tutti i filtri */
function passaFiltri(i, cercato) {
  if (meseScelto !== 'tutti' && !i.data.startsWith(meseScelto)) return false;
  if (tipoScelto === 'reperibilita' && !i.reperibilita) return false;
  if (tipoScelto === 'da4me' && !daInserire4me(i)) return false;
  if (['trasferta', 'indennita', 'formazione'].includes(tipoScelto) && i.tipo !== tipoScelto) return false;
  // Ricerca: basta che una delle tappe, o la motivazione, contenga il testo
  if (cercato && ![...i.luoghi, i.motivazione].some((t) => normalizza(t).includes(cercato))) return false;
  return true;
}

/** Disegna solo i risultati (la barra di ricerca resta com'è) */
function disegnaRisultati() {
  const contenitore = document.getElementById('risultati-storico');
  const tutti = leggiInterventi();
  const cercato = normalizza(testoCercato);

  // Ordino dal più recente: prima per data, poi per ora di inizio
  const trovati = tutti
    .filter((i) => passaFiltri(i, cercato))
    .sort((a, b) => (b.data + b.oraInizio).localeCompare(a.data + a.oraInizio));

  if (tutti.length === 0) {
    contenitore.innerHTML = `
      <div class="card stato-vuoto">
        <p class="stato-vuoto-icona">📋</p>
        <p>Non hai ancora registrato interventi.</p>
        <p class="testo-aiuto">Usa il pulsante "+ Nuovo intervento" nella scheda Oggi.</p>
      </div>`;
    return;
  }

  if (trovati.length === 0) {
    contenitore.innerHTML = `
      <div class="card stato-vuoto">
        <p class="stato-vuoto-icona">🔍</p>
        <p>Nessun intervento trovato.</p>
        <p class="testo-aiuto">Prova a cambiare la ricerca o i filtri.</p>
      </div>`;
    return;
  }

  // Raggruppo per mese con un titolo per ogni gruppo
  let html = `<p class="conteggio-risultati">${trovati.length} ${trovati.length === 1 ? 'intervento' : 'interventi'}</p>`;
  let meseCorrente = '';
  for (const i of trovati.slice(0, quantiMostrati)) {
    const mese = i.data.slice(0, 7);
    if (mese !== meseCorrente) {
      meseCorrente = mese;
      const quanti = trovati.filter((x) => x.data.startsWith(mese)).length;
      html += `<p class="etichetta titolo-mese">${nomeMese(mese)} · ${quanti}</p>`;
    }
    html += htmlCardIntervento(i, true, cercato);
  }

  const altri = trovati.length - quantiMostrati;
  if (altri > 0) html += `<button type="button" class="pulsante-secondario largo" id="mostra-altri">Mostra altri (${altri})</button>`;

  contenitore.innerHTML = html;
  attivaCardInterventi(contenitore);
  contenitore.querySelector('#mostra-altri')?.addEventListener('click', () => {
    quantiMostrati += 50;
    disegnaRisultati();
  });
}

/** Ricerca o filtro cambiato: riparto dai primi risultati */
function nuovaRicerca() {
  quantiMostrati = 50;
  disegnaRisultati();
}

/** Ridisegna lo Storico (chiamata da app.js quando i dati cambiano) */
export function disegnaStorico() {
  aggiornaMenuMesi(leggiInterventi());
  aggiornaFiltro4me();
  disegnaRisultati();
}

/** Mostra il filtro "Da inserire su 4me" (con il numero) solo a chi ha la funzione */
function aggiornaFiltro4me() {
  const chip = document.getElementById('filtro-4me');
  const attiva = funzione4meAttiva();
  chip.hidden = !attiva;
  if (!attiva) {
    if (tipoScelto === 'da4me') {
      tipoScelto = 'tutti';
      document.querySelectorAll('#filtro-tipo .chip-filtro').forEach((c) => {
        c.classList.toggle('attivo', c.dataset.tipo === 'tutti');
      });
    }
    return;
  }
  const quante = leggiInterventi().filter(daInserire4me).length;
  chip.textContent = `Da inserire su 4me · ${quante}`;
}

// ---- Collego la ricerca e i filtri (una volta sola, all'avvio) ----

document.getElementById('ricerca-luogo').addEventListener('input', (evento) => {
  testoCercato = evento.target.value;
  nuovaRicerca();
});

document.getElementById('filtro-mese').addEventListener('change', (evento) => {
  meseScelto = evento.target.value;
  nuovaRicerca();
});

document.getElementById('filtro-tipo').addEventListener('click', (evento) => {
  const chip = evento.target.closest('.chip-filtro');
  if (!chip) return;
  tipoScelto = chip.dataset.tipo;
  document.querySelectorAll('#filtro-tipo .chip-filtro').forEach((c) => {
    c.classList.toggle('attivo', c === chip);
  });
  nuovaRicerca();
});
