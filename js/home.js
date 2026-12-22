/* =========================================================
   HOME.JS – schermata "Oggi"
   Mostra il turno di oggi in grande e quello di domani.
   Tiene conto di ferie, malattia e cambi turno.
   ========================================================= */

import { leggiImpostazioni, leggiGiornate } from './storage.js';
import { infoGiorno, testoOrario, TIPI_TURNO } from './turni.js';
import { oggiISO, aggiungiGiorni, formatoLungo, maiuscola } from './date.js';
import { htmlSceltaSquadra, attivaSceltaSquadra } from './impostazioni.js';
import { apriModulo, interventiDelGiorno, htmlCardIntervento, attivaCardInterventi } from './interventi.js';
import { serveBackup, giorniDallUltimoBackup } from './backup.js';
import { protezioneHtml } from './utili.js';
import { htmlRiquadroRecuperi } from './recuperi.js';
import { htmlRiquadroSaldoOre } from './saldoore.js';
import { htmlRiquadroFerie, htmlRiquadroSoppresse } from './ferie.js';
import { htmlRiquadroRiposiNonGoduti } from './cambiriposo.js';
import { mostraAvvisoAnomalie } from './gestione.js';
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

  contenitore.innerHTML = `
    <div class="card promemoria">
      <p class="promemoria-titolo">💾 È ora di fare un backup</p>
      <p class="testo-aiuto">${testo}</p>
      <button type="button" class="pulsante-secondario largo" id="vai-al-backup">Vai al backup</button>
    </div>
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

  if (lista.length === 0) {
    contenitore.innerHTML = '<p class="testo-vuoto">Nessun intervento registrato oggi.</p>';
    return;
  }
  contenitore.innerHTML = `
    <p class="etichetta titolo-sezione">Interventi di oggi · ${lista.length}</p>
    ${lista.map((i) => htmlCardIntervento(i)).join('')}
  `;
  attivaCardInterventi(contenitore);
}

/** Disegna la schermata Oggi */
export function disegnaHome() {
  const contenitore = document.getElementById('contenuto-oggi');
  const imp = leggiImpostazioni();
  const giornate = leggiGiornate();

  disegnaInterventiOggi();
  disegnaPromemoriaBackup();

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
  if (oggi.festa) note += `<p class="nota nota-festa">🎉 Oggi è festa: ${oggi.festa}</p>`;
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
    </div>

    <div class="card riga-domani">
      <div class="chip-turno ${domani.classe}">${domani.sigla}</div>
      <div class="riga-domani-testo">
        <p class="etichetta">Domani · ${formatoLungo(domani.data)}</p>
        <p>${domani.nome} · ${dettaglioDomani}</p>
      </div>
      ${domani.reperibile ? '<span class="badge-reperibile piccolo">Rep.</span>' : ''}
    </div>

  `;

  // Sotto il pulsante "Nuovo intervento": monte ore, recuperi festività,
  // festività soppresse, ferie e riposi non goduti
  document.getElementById('saldi-oggi').innerHTML = `
    ${htmlRiquadroSaldoOre()}
    ${htmlRiquadroRecuperi()}
    ${htmlRiquadroSoppresse()}
    ${htmlRiquadroFerie()}
    ${htmlRiquadroRiposiNonGoduti()}
  `;

  // Solo per l'amministratore: avviso in cima se ci sono anomalie nuove con i codici
  mostraAvvisoAnomalie(contenitore);
  attivaRiquadroTrasferimento(contenitore);
}
