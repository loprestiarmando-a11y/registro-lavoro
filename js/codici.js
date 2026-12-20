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

   ⚠️ Dopo ogni modifica: in sw.js aumenta REVISIONE di 1
      (NON VERSIONE: così ai colleghi non compare il riquadro
      "Novità") e carica su GitHub sia questo file sia sw.js.

   Nota: questo file è pubblico su GitHub. Usa nomi o
   soprannomi che non ti crea problemi far vedere.
   ========================================================= */

export const CODICI = [
  { nome: 'Gianmarco', hash: '404af75d69e96446999bae771b9afddf9ee4259d21256f32fc2ff8599ed7fdd5' },
  { nome: 'Lorenzo', hash: 'bcd36cb5e76d87c788d1750dad5c3b210842c7787b482f09b46067cd63714a68' },
  { nome: 'Armando', hash: '88342ca19bff6458b110fc6da6ad335471d918c9753602986dd2d90aee0b949f' },
  { nome: 'Mauro Pezzillo', hash: 'e661b4309b9fc86e996dc4250aba29e776d44c156c9a02417e5c43853c83cd9e' },
  { nome: 'Davide Vergnaghi', hash: '357dace92b29bc55b81fe972635a843b249ed31a17b044501a7c7bcee7cc8d28' },
  { nome: 'Enrico Cattaneo', hash: 'b348c71333c18544a78bfacc94e6a8d914544c0be9e32e52051aacc4330160a6' },
  { nome: 'Lupo Calogelo', hash: '4daea3c85c73f45ef5ad5fda87a85f2a16912a26fde77b9feb8ce85f4d1b3f70' },
  { nome: 'Petrika Dragoti', hash: '999dbd3b9defa8823e1c73d5c5a26943b36afd0946652b21114246cf3589b50b' },
];
