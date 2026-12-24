import { utenteCorrente } from './accesso.js';

/* =========================================================
   NOVITA.JS – riquadro "Novità" dopo un aggiornamento
   Si apre UNA sola volta, alla prima apertura dopo che l'app
   si è aggiornata a una versione con novità.

   ➕ Per una nuova versione con modifiche all'app aggiungi
      un blocco IN CIMA all'elenco (il primo è il più recente).
      Se aggiorni solo i codici di accesso NON aggiungere niente:
      così il riquadro non compare.
   ========================================================= */

export const NOVITA = [
  {
    versione: '2.19',
    elenco: [
      '📝 Non perdi più quello che scrivi: se chiudi un intervento a metà, o il telefono chiude l’app, riaprendolo lo ritrovi com’era.',
      '🚉 Luogo: tocca il campo vuoto e trovi gli ultimi luoghi usati; scrivi le prime lettere e trovi le stazioni del compartimento.',
      '🌙 Se lasci l’app aperta, dopo mezzanotte passa da sola al turno del giorno nuovo.',
      '👉 Calendario: scorri il dito sulla griglia per cambiare mese. Il tasto Indietro del telefono torna a Oggi.',
      '🔍 Storico: la ricerca trova anche le parole scritte nel motivo.',
      '☀️ Tema chiaro più leggibile, e app più veloce quando salvi.',
      '💶 Busta: a luglio e dicembre il sindacato si conta doppio, come nella busta vera. In Impostazioni controlla che ci sia la quota di un mese normale.',
    ],
  },
  {
    versione: '2.18',
    elenco: [
      '🏠 Oggi più ordinata: il turno di domani è dentro il riquadro di oggi, e ore a recupero, recuperi 7814, festività soppresse, ferie e riposi 7811 sono in un solo riquadro "I tuoi saldi". Per sapere come si usano tocca la (i).',
      '☀️ Tema chiaro, più leggibile sotto il sole: segue da solo il telefono. Per sceglierlo a mano: rotellina in alto a destra → App → Tema.',
      '📝 Nuovo intervento: le spunte sono in un solo riquadro "Cosa è successo". Reperibilità e disponibilità non si possono più accendere insieme.',
      '📅 Legenda del calendario divisa per gruppi, e testi un po\u2019 più grandi in tutta l\u2019app.',
    ],
  },
  {
    versione: '2.17',
    elenco: [
      '📄 Busta dal PDF: nella scheda Busta → "Controllo con la busta vera" tocca "Leggi la busta dal PDF" e scegli il PDF (anche più buste insieme). L’app legge netto e quantità, tu controlli e confermi. Il PDF viene letto solo sul telefono e poi buttato via.',
      '🎯 Previsione che migliora: dalla seconda busta letta l’app corregge da sola la previsione, voce per voce, con la media delle ultime 3 buste. Si spegne o si azzera in Impostazioni → Busta paga.',
    ],
  },
  {
    versione: '2.16',
    elenco: [
      '🎗️ Festività soppresse a ore: una delle 4 la puoi dividere in ore (7 h 36 in tutto) per entrare dopo o uscire prima. Calendario → tocca il giorno → "Fest. soppressa" → scegli "Giorno intero" oppure scrivi le ore e "Salva a ore". Le ore che restano le vedi in Oggi.',
    ],
  },
  {
    versione: '2.15',
    elenco: [
      '🩸 Donazione sangue: Calendario → tocca il giorno → "Donazione sangue". Tra una donazione e l’altra devono passare almeno 2 mesi.',
      '📚 Permesso studio (università): Calendario → tocca il giorno → "Studio", scrivi l’esame e scegli "Giorno della prova" o "Preparazione" (per la preparazione scrivi anche la data della prova). Per ogni esame hai 1 giorno per ogni prova e, una sola volta, i 2 giorni subito prima della prova per la preparazione (esame il 21 → 19 e 20). Nei giorni di riposo non si segna niente.',
      '📊 Nel Riepilogo, in fondo alle Assenze, trovi i giorni di donazione sangue e di permesso studio del mese.',
    ],
  },
  {
    versione: '2.13',
    elenco: [
      '🛌 Riposi non goduti (7811): in Impostazioni → Ferie, festività soppresse e riposi scrivi quanti ne hai già, così il conteggio in Oggi parte dal numero giusto.',
    ],
  },
  {
    versione: '2.12',
    elenco: [
      '⏱️ Straordinario più semplice: non scegli più tra pagato e a recupero. Ogni ora va nel monte ore (lo vedi in Oggi): se esci prima segna "Recupero ore" nel calendario e le ore si scalano; quelle non usate entro 2 mesi vengono pagate in busta da sole.',
    ],
  },
  {
    versione: '2.11',
    elenco: [
      '⏱️ Cambio turno su un RGLS: se lo trasformi in M, N, P o G, le 7 h 36 della giornata vanno da sole nel monte ore dello straordinario.',
      '🛌 Cambio turno su un RISE: se lo trasformi in M, N, P o G maturi un riposo non goduto (7811), che non scade mai. Li vedi in Oggi; per usarne uno: Calendario → tocca il giorno → "Riposo 7811".',
    ],
  },
  {
    versione: '2.08',
    elenco: [
      '⏱️ Straordinario: in fondo al modulo "Nuovo intervento" c’è la spunta Straordinario. Attivala, scrivi ora di inizio e fine e l’app calcola da sola le ore fatte (anche se finisci dopo mezzanotte).',
      '📊 Nel Riepilogo del mese trovi il totale delle ore di straordinario.',
      '📲 Nuova spunta "Chiamata in disponibilità": nel Riepilogo vedi quante chiamate in disponibilità hai fatto nel mese.',
      '📄 L’esportazione Excel (CSV) ora contiene anche disponibilità e ore di straordinario.',
      '💶 Previsione busta paga: in Impostazioni → Busta paga inserisci livello, APA e trattenute; nella nuova scheda Busta (in basso, tra Riepilogo e Impostazioni) vedi il netto stimato di ogni mese (voci variabili dal 16 al 15).',
      '🔄 Per ogni straordinario scegli se è pagato o a recupero.',
      '⏱️ Ore a recupero: nella schermata Oggi vedi quante ne hai. Per usarle: Calendario → tocca il giorno → "Recupero ore". Quelle non recuperate entro 2 mesi finiscono pagate in busta.',
      '🌴 Ferie residue: in Impostazioni → Ferie scrivi il saldo della busta; l’app toglie i giorni di ferie che segni e te le mostra in Oggi.',
      '🎗️ Festività soppresse: 4 all’anno (puoi cambiarle in Impostazioni), scadono il 31 dicembre. Per usarne una: Calendario → tocca il giorno → "Fest. soppressa". Quante te ne restano lo vedi in Oggi.',
      '🏠 Schermata Oggi riordinata: turno di oggi e domani, Nuovo intervento, poi ore a recupero, recuperi festività, ferie e festività soppresse.',
      '💶 Spese e rimborsi (vitto, pernottamento, km) in fondo al modulo intervento: finiscono nella previsione della busta e nel CSV.',
      '🔍 Nella scheda Busta puoi scrivere il netto della busta vera e vedere la differenza con la previsione, più il riepilogo di tutto l’anno.',
    ],
  },
  // Versione 2.06: lo stato 4me arriva a tutti (Armando lo aveva già, non vede niente)
  {
    versione: '2.06',
    tranne: ['Armando'],
    elenco: [
      '✅ Promemoria 4me: sotto ogni trasferta trovi "Da inserire su 4me". Quando l’hai inserita sul sito aziendale tocca "Inserita": così vedi sempre quali mancano.',
      '🔎 Nello Storico c’è il filtro "Da inserire su 4me" con il numero delle trasferte ancora da caricare.',
      '↺ Se ti sbagli, tocca "Annulla" e la trasferta torna da inserire.',
    ],
  },
  // Versione 2.05: Armando vede la sua voce, gli altri quella generale
  {
    versione: '2.05',
    soloPer: ['Armando'],
    elenco: [
      '🎓 Nuovo tipo di intervento: "Corso". Lo scegli nel modulo accanto a Trasferta e Indennità di linea. Il Riepilogo conta i giorni di corso a parte.',
      '🔎 Nello Storico c’è il nuovo filtro "Corso".',
      '✅ 4me più semplice: sotto ogni trasferta resta solo "Da inserire su 4me" o "Inserita su 4me", con un pulsante per cambiarlo. La scheda con i campi da copiare è stata tolta.',
    ],
  },
  {
    versione: '2.05',
    elenco: [
      '🎓 Nuovo tipo di intervento: "Corso". Lo scegli nel modulo accanto a Trasferta e Indennità di linea. Il Riepilogo conta i giorni di corso a parte.',
      '🔎 Nello Storico c’è il nuovo filtro "Corso".',
    ],
  },
  {
    versione: '2.04',
    soloPer: ['Armando'],   // la vede solo chi ha la funzione (in prova)
    elenco: [
      '📋 Copia per 4me: sotto ogni trasferta trovi "Copia per 4me". Si apre una scheda con i dati nell’ordine del modulo "Nuova Trasferta", ognuno con il suo pulsante Copia.',
      '✅ Dopo averla inserita su 4me tocca "Segna come inserita": così vedi sempre quali trasferte mancano.',
      '🔎 Nello Storico c’è il filtro "Da inserire su 4me" con il numero delle trasferte ancora da caricare.',
    ],
  },
  {
    versione: '2.02',
    elenco: [
      '📟 Cambi di reperibilità: nel Calendario tocca un giorno e scegli "Prendi" o "Cedi" la reperibilità. Il tuo turno resta uguale e puoi annotare il nome del collega.',
      '♻️ Recuperi festività (7814): quando una festività cade su un RISE nasce un recupero da usare entro 90 giorni. Li trovi nella schermata Oggi con la scadenza.',
      '♻️ Per usare un recupero: Calendario → tocca il giorno → "Recupero 7814". Il giorno diventa REC e il Riepilogo li conta.',
      '🆕 Questo riquadro: dopo ogni aggiornamento ti mostra cosa è cambiato.',
    ],
  },
];

const CHIAVE_NOVITA_VISTE = 'registroLavoro.novitaViste';

/** Le novità che questo utente deve vedere (alcune sono solo per certi colleghi) */
function novitaPerUtente() {
  const utente = utenteCorrente();
  const nome = utente ? utente.nome : '';
  return NOVITA.filter((n) => (!n.soloPer || n.soloPer.includes(nome))
    && (!n.tranne || !n.tranne.includes(nome)));
}

/**
 * Mostra le novità se non sono ancora state viste su questo telefono.
 * Chi installa l'app per la prima volta non le vede (per lui è tutto nuovo).
 */
export function mostraNovitaSeServe() {
  const ultima = novitaPerUtente()[0];
  if (!ultima) return;
  const viste = localStorage.getItem(CHIAVE_NOVITA_VISTE);
  if (viste === ultima.versione) return;

  // Prima installazione: niente riquadro, segno solo come già viste
  const usavaGiaLApp = localStorage.getItem('registroLavoro.impostazioni') !== null;
  if (viste === null && !usavaGiaLApp) {
    localStorage.setItem(CHIAVE_NOVITA_VISTE, ultima.versione);
    return;
  }

  const contenitore = document.getElementById('dialogo');
  contenitore.innerHTML = `
    <div class="dialogo-sfondo"></div>
    <div class="dialogo dialogo-novita" role="dialog" aria-modal="true">
      <p class="novita-etichetta">Aggiornamento · versione ${ultima.versione}</p>
      <p class="dialogo-titolo">Novità nell'app 🎉</p>
      <ul class="elenco-novita">
        ${ultima.elenco.map((voce) => `<li>${voce}</li>`).join('')}
      </ul>
      <button type="button" class="pulsante-primario largo" id="chiudi-novita">Ho capito</button>
    </div>
  `;
  contenitore.classList.add('aperto');

  const chiudi = () => {
    localStorage.setItem(CHIAVE_NOVITA_VISTE, ultima.versione);
    contenitore.classList.remove('aperto');
    contenitore.innerHTML = '';
    window.dispatchEvent(new Event('novita-chiuse'));   // es. ora può comparire il promemoria del trasferimento
  };
  contenitore.querySelector('#chiudi-novita').addEventListener('click', chiudi);
  contenitore.querySelector('.dialogo-sfondo').addEventListener('click', chiudi);
}
