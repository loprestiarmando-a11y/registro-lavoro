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
  { nome: 'Mario', hash: '0af6c9e935c7a5c603ce9a325ff16aa5c2692ffef751656b2528369eaba0586a' },
  { nome: 'Luca', hash: 'b7ff703c7d8bdfb61a4f9077d1b59c0b82600f90cf83e5c6d4aa34be47438ebe' },
  { nome: 'Giulia', hash: '05cea7b25975c13721ea5192e9a9f880508235c4c9043e73e46b4a0c3b66fb8a' },
];
