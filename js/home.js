/* =========================================================
   HOME.JS – schermata "Oggi"
   Mostra il turno di oggi in grande e quello di domani.
   Tiene conto di ferie, malattia e cambi turno.
   ========================================================= */

import { leggiImpostazioni, leggiGiornate } from './storage.js';
import { infoGiorno, testoOrario, TIPI_TURNO } from './turni.js';
import { oggiISO, aggiungiGiorni, formatoLungo, maiuscola } from './date.js';
import { htmlSceltaSquadra, attivaSceltaSquadra } from './impostazioni.js';
import { apriModulo, bozzeDaFinire, interventiDelGiorno, htmlCardIntervento, attivaCardInterventi } from './interventi.js';
import { serveBackup, giorniDallUltimoBackup } from './backup.js';
import { protezioneHtml } from './utili.js';
import { htmlRiquadroRecuperi } from './recuperi.js';
import { htmlRiquadroSaldoOre } from './saldoore.js';
import { htmlRiquadroFerie, htmlRiquadroSoppresse } from './ferie.js';
import { htmlRiquadroRiposiNonGoduti } from './cambiriposo.js';
import { mostraAvvisoAnomalie } from './gestione.js';
import { disegnaLinea } from './linea.js';
import { htmlRiquadroTrasferimento, attivaRiquadroTrasferimento } from './trasferimento.js';

// Anomalie segnate come viste: tolgo l'avviso da Oggi
window.addEventListener('anomalie-viste', () => disegnaHome());

// Saldo ferie cambiato nelle Impostazioni → aggiorno la schermata Oggi
window.addEventListener('ferie-aggiornate', () => disegnaHome());

// Il pulsante "+ Nuovo intervento" apre il modulo con la data di oggi
document.getElementById('pulsante-nuovo-intervento')
  .addEventListener('click', () => apriModulo());

/** Riquadro "Fai un backup" quando non lo fai da più di 30 giorni */
function disegnaPromemoriaBackup() {
  const contenitore = document.getElementById('promemoria-backup');
  if (!serveBackup()) {
    contenitore.innerHTML = '';
    return;
  }
  const giorni = giorniDallUltimoBackup();
  const testo = giorni === null
    ? 'Non hai ancora salvato una copia dei tuoi dati.'
    : `Il tuo ultimo backup è di ${giorni} giorni fa.`;

  // Striscia sottile: la tocchi e vai al backup
  contenitore.innerHTML = `
    <button type="button" class="striscia striscia-gialla" id="vai-al-backup">
      <span>💾 ${testo} Fai un backup</span><span aria-hidden="true">›</span>
    </button>
  `;
  // Chiedo ad app.js di aprire la scheda Impostazioni
  contenitore.querySelector('#vai-al-backup').addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('vai-a-schermata', { detail: 'schermata-impostazioni' }));
  });
}

/** Elenco degli interventi di oggi sotto il pulsante */
function disegnaInterventiOggi() {
  const contenitore = document.getElementById('interventi-oggi');
  const lista = interventiDelGiorno(oggiISO());

  // Moduli chiusi senza salvare: li tocchi e riprendi da dove eri
  const bozze = bozzeDaFinire();
  const htmlBozze = bozze.map(({ dati, opzioni }, n) => `
    <button type="button" class="striscia striscia-gialla striscia-bozza" data-bozza="${n}">
      <span>📝 ${opzioni.intervento ? 'Modifiche' : 'Intervento'} da finire${dati.data ? ` · ${formatoLungo(dati.data)}` : ''}</span>
      <span aria-hidden="true">›</span>
    </button>`).join('');

  if (lista.length === 0) {
    contenitore.innerHTML = `${htmlBozze}<p class="testo-vuoto">Nessun intervento registrato oggi.</p>`;
  } else contenitore.innerHTML = `
    ${htmlBozze}
    <p class="etichetta titolo-sezione">Interventi di oggi · ${lista.length}</p>
    ${lista.map((i) => htmlCardIntervento(i)).join('')}
  `;
  attivaCardInterventi(contenitore);
  contenitore.querySelectorAll('[data-bozza]').forEach((striscia) => {
    striscia.addEventListener('click', () => apriModulo(bozze[striscia.dataset.bozza].opzioni));
  });
}

/** Disegna la schermata Oggi */
export function disegnaHome() {
  const contenitore = document.getElementById('contenuto-oggi');
  const imp = leggiImpostazioni();
  const giornate = leggiGiornate();

  disegnaInterventiOggi();
  disegnaPromemoriaBackup();
  disegnaLinea();

  // Prima apertura: nessuna squadra scelta → chiedo di sceglierla
  if (!imp.squadra) {
    document.getElementById('saldi-oggi').innerHTML = '';
    contenitore.innerHTML = `
      <div class="card card-evidenza benvenuto">
        <p class="benvenuto-titolo">Benvenuto 👋</p>
        <p class="testo-aiuto">Per iniziare scegli la tua squadra.</p>
        ${htmlSceltaSquadra(null)}
      </div>
    `;
    attivaSceltaSquadra(contenitore);
    return;
  }

  const oggi = infoGiorno(oggiISO(), imp, giornate);
  const domani = infoGiorno(aggiungiGiorni(oggiISO(), 1), imp, giornate);

  // ---- Note sotto l'orario di oggi ----
  let note = '';
  if (oggi.festa && oggi.codice !== 'FEST') note += `<p class="nota nota-festa">🎉 Oggi è festa: ${oggi.festa}</p>`;
  if (oggi.cambioRep) {
    const collega = oggi.cambioRep.collega ? ` (${protezioneHtml(oggi.cambioRep.collega)})` : '';
    note += oggi.cambioRep.stato === 'presa'
      ? `<p class="nota nota-rep">📟 Oggi fai la reperibilità di un collega${collega}</p>`
      : `<p class="nota nota-rep">📟 Oggi la reperibilità la fa un collega${collega}</p>`;
  }
  if (oggi.modifica === 'cambio') {
    note += `<p class="nota nota-modifica">Cambio turno · da tabella era ${TIPI_TURNO[oggi.previsto].sigla}</p>`;
  }
  if (oggi.uscitaAnticipata) {
    note += `<p class="nota">Uscita alle 13:00: stanotte alle 22:00 inizi il turno N</p>`;
  }
  if (oggi.iniziaGiornoPrima) {
    note += `<p class="nota">Turno iniziato ieri sera alle 22:00</p>`;
  }

  // ---- Riga "domani" ----
  let dettaglioDomani = testoOrario(domani);
  if (domani.iniziaGiornoPrima) dettaglioDomani = 'Inizia stasera alle 22:00 → 05:36';

  contenitore.innerHTML = `
    ${htmlRiquadroTrasferimento()}
    <div class="card turno-hero ${oggi.classe}">
      <p class="etichetta">Oggi · ${maiuscola(formatoLungo(oggi.data))}</p>
      <div class="hero-corpo">
        <div class="chip-turno chip-grande ${oggi.classe}">${oggi.sigla}</div>
        <div>
          <p class="hero-nome">${oggi.nome}</p>
          <p class="hero-orario">${testoOrario(oggi)}</p>
        </div>
      </div>
      ${note}
      ${oggi.reperibile ? '<span class="badge-reperibile">● Reperibile</span>' : ''}
      <div class="riga-domani">
        <div class="chip-turno ${domani.classe}">${domani.sigla}</div>
        <div class="riga-domani-testo">
          <p class="riga-domani-quando">Domani · ${formatoLungo(domani.data)}</p>
          <p>${domani.nome} · ${dettaglioDomani}</p>
        </div>
        ${domani.reperibile ? '<span class="badge-reperibile piccolo">Rep.</span>' : ''}
      </div>
    </div>

  `;

  // Sotto il pulsante "Nuovo intervento": monte ore, recuperi festività,
  // festività soppresse, ferie e riposi non goduti
  // Tutti in un riquadro, una riga ciascuno; come si usano lo spiega la (i)
  const righeSaldi = [htmlRiquadroSaldoOre(), htmlRiquadroRecuperi(), htmlRiquadroSoppresse(),
    htmlRiquadroFerie(), htmlRiquadroRiposiNonGoduti()].join('');
  document.getElementById('saldi-oggi').innerHTML = righeSaldi.trim() ? `
    <div class="card riepilogo-gruppo">
      <details class="aiuto-saldi">
        <summary><span class="etichetta">I tuoi saldi</span><span class="icona-info" aria-label="Come si usano">i</span></summary>
        <ul class="testo-aiuto">
          <li>⏱️ <b>Ore a recupero</b>: Calendario → tocca il giorno → Recupero ore. Quelle non usate entro 2 mesi vengono pagate.</li>
          <li>♻️ <b>Recuperi festività</b>: Calendario → tocca il giorno → Recupero festività.</li>
          <li>🎗️ <b>Festività soppresse</b>: Calendario → tocca il giorno → Fest. soppressa (giorno intero o a ore). Scadono il 31 dicembre.</li>
          <li>🌴 <b>Ferie</b>: segnale nel calendario, l'app le toglie da sola. Il saldo di partenza è in Impostazioni.</li>
          <li>🛌 <b>Riposi non goduti</b>: nascono quando un RISE diventa M, N, P o G. Calendario → tocca il giorno → Riposo non goduto.</li>
        </ul>
      </details>
      ${righeSaldi}
    </div>` : '';

  // Solo per l'amministratore: avviso in cima se ci sono anomalie nuove con i codici
  mostraAvvisoAnomalie(contenitore);
  attivaRiquadroTrasferimento(contenitore);
}
