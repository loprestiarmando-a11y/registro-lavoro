/* =========================================================
   CODICI.JS – elenco dei colleghi che possono entrare
   Qui c'è SOLO l'impronta SHA-256 di ogni codice, mai il codice.

   ➕ AGGIUNGERE UN COLLEGA
      1. Sul PC, in PowerShell nella cartella "app Lavoro":
             python strumenti\nuovo_codice.py NomeCollega
      2. Copia la riga { nome: ..., hash: ... }, che compare,
         e incollala qui sotto dentro le parentesi quadre.
      3. Dai il codice al collega (a voce o in privato).

   ➖ TOGLIERE UN COLLEGA
      Cancella la sua riga. Al prossimo aggiornamento dell'app
      il suo telefono gli chiederà di nuovo il codice, che non
      funzionerà più.

   ⚠️ Dopo ogni modifica: aumenta VERSIONE in sw.js e
      carica su GitHub sia questo file sia sw.js.

   Nota: questo file è pubblico su GitHub. Usa nomi o
   soprannomi che non ti crea problemi far vedere.
   ========================================================= */

export const CODICI = [
  { nome: 'Gianmarco', hash: '404af75d69e96446999bae771b9afddf9ee4259d21256f32fc2ff8599ed7fdd5' },
  { nome: 'Lorenzo', hash: 'bcd36cb5e76d87c788d1750dad5c3b210842c7787b482f09b46067cd63714a68' },
  { nome: 'Armando', hash: '88342ca19bff6458b110fc6da6ad335471d918c9753602986dd2d90aee0b949f' },
];
