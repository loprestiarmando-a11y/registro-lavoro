/* =========================================================
   LETTOREBUSTA.JS – legge il PDF della busta paga
   Il PDF viene letto SOLO sul telefono (con pdf.js, nella
   cartella js/lib) e poi buttato via: restano solo i numeri.

   Nel PDF ogni voce è una riga: codice (es. 0919), descrizione,
   poi i numeri nelle colonne Parametro, Aliquota, Trattenute,
   Competenze. Riconosco la colonna dalla posizione del numero.
   ========================================================= */

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** "1.976,62" → 1976.62 ; "396,00-" → -396 ; altrimenti null */
function numero(testo) {
  const t = testo.trim();
  if (!/^(\d{1,3}(\.\d{3})*|\d+),\d+-?$/.test(t)) return null;   // anche senza il punto: 1976,62
  const n = Number(t.replace(/-$/, '').replace(/\./g, '').replace(',', '.'));
  return t.endsWith('-') ? -n : n;
}

/** Le scritte di una pagina raggruppate in righe (stessa altezza, ±2), da sinistra a destra */
function righe(scritte) {
  const lista = [];
  for (const s of [...scritte].sort((a, b) => b.y - a.y)) {
    const ultima = lista[lista.length - 1];
    if (ultima && ultima.y - s.y <= 2.5) ultima.scritte.push(s);
    else lista.push({ y: s.y, scritte: [s] });
  }
  for (const r of lista) r.scritte.sort((a, b) => a.x - b.x);
  return lista;
}

/** Il numero sotto un'etichetta, allineato a destra sotto di lei (riga 0 = la prima sotto) */
function valoreSotto(righePagina, etichetta, riga = 0) {
  for (let i = 0; i < righePagina.length; i++) {
    const e = righePagina[i].scritte.find((s) => s.testo.trim() === etichetta);
    if (!e) continue;
    const sotto = righePagina.slice(i + 1).filter((r) => r.y < righePagina[i].y - 3)[riga];
    if (!sotto) return null;
    const v = sotto.scritte.find((s) => numero(s.testo) !== null
      && s.x + s.w >= e.x && s.x + s.w <= e.x + e.w + 25);
    return v ? numero(v.testo) : null;
  }
  return null;
}

/**
 * Dalle scritte delle pagine ai dati della busta.
 * @param {Array<Array<{testo, x, y, w}>>} pagine
 * @returns null se non è una busta riconosciuta
 */
export function analizzaBusta(pagine) {
  const voci = [];
  let mese = null;
  let netto = null;
  const testa = {};

  for (const scritte of pagine) {
    const rp = righe(scritte);
    // Colonne delle voci: uso il bordo destro delle intestazioni
    const colonne = {};
    for (const nome of ['Parametro', 'Aliquota', 'Trattenute', 'Competenze']) {
      const s = scritte.find((x) => x.testo.trim() === nome);
      if (s) colonne[nome.toLowerCase()] = s.x + s.w;
    }
    if (Object.keys(colonne).length < 4) continue;

    for (const r of rp) {
      const [primo, secondo, ...resto] = r.scritte;
      // Riga di una voce: codice di 4 caratteri con almeno una cifra, poi la descrizione
      if (!primo || !secondo || !/^(?=.*\d)[0-9A-Z/]{4}$/.test(primo.testo.trim())) continue;
      if (numero(secondo.testo) !== null) continue;
      const voce = { codice: primo.testo.trim(), descrizione: secondo.testo.trim() };
      for (const s of resto) {
        const n = numero(s.testo);
        if (n === null) continue;
        // La colonna con il bordo destro più vicino
        const destra = s.x + s.w;
        const col = Object.entries(colonne).sort((a, b) => Math.abs(a[1] - destra) - Math.abs(b[1] - destra))[0][0];
        voce[col] = n;
      }
      voci.push(voce);
    }

    // Mese: "Stipendio di" → "Dicembre 2026"
    for (const r of rp) {
      const i = r.scritte.findIndex((s) => s.testo.trim() === 'Stipendio di');
      const dopo = i >= 0 && r.scritte[i + 1]?.testo.trim().toLowerCase().match(/^([a-z]+) (\d{4})$/);
      if (dopo && MESI.includes(dopo[1])) mese = { anno: Number(dopo[2]), mese: MESI.indexOf(dopo[1]) };
    }

    // Netto: il numero più a destra nella riga sotto "NETTO A PAGARE"
    const iNetto = rp.findIndex((r) => r.scritte.some((s) => s.testo.trim() === 'NETTO A PAGARE'));
    if (iNetto >= 0) {
      const sotto = rp.slice(iNetto + 1).find((r) => r.y < rp[iNetto].y - 3);
      const numeri = sotto ? sotto.scritte.filter((s) => numero(s.testo) !== null) : [];
      if (numeri.length) netto = numero(numeri[numeri.length - 1].testo);
    }

    // Dati in testa (uguali su ogni pagina)
    for (const [chiave, etichetta, riga] of [['minimo', 'Minimo Contrattuale'], ['apa', 'A.P.A.'],
      ['salarioProfessionale', 'Salario Professionale'], ['presenze', 'Presenze'],
      ['ferieAnnoPrec', 'Ferie anno prec.'], ['ferieAnnoCorrente', 'Ferie anno corrente'],
      // Totali in fondo: contributi del mese e IRPEF dall'inizio dell'anno
      ['imponibileInps', 'INPS'], ['inpsAgg', 'Contr. Agg. INPS', 1],
      ['imponibileEurofer', 'EUROFER'], ['eurofer', 'EUROFER', 1], ['euroferAgg', 'EUROFER Contr. Agg.', 1],
      ['imponibileAnnuo', 'ANNUALE'], ['lordaAnnua', 'ANNUALE', 1]]) {
      if (testa[chiave] === undefined) {
        const v = valoreSotto(rp, etichetta, riga);
        if (v !== null) testa[chiave] = v;
      }
    }
    // Numeri a destra della loro etichetta, sulla stessa riga
    for (const [chiave, etichetta] of [['detrazioniAnnue', 'Tot.Detr.'], ['imponibileAnnoPrima', 'Imponibile 1']]) {
      for (const r of rp) {
        const i = r.scritte.findIndex((s) => s.testo.trim().startsWith(etichetta));
        const v = i >= 0 && r.scritte.slice(i + 1).find((s) => numero(s.testo) !== null);
        if (v) testa[chiave] = numero(v.testo);
      }
    }
    for (const r of rp) {
      const i = r.scritte.findIndex((s) => s.testo.trim() === 'Liv. Prof./Pos retr.');
      const liv = i >= 0 && r.scritte[i + 1]?.testo.trim().match(/^([A-Z]\d?)\s/);
      if (liv) testa.livello = liv[1];
    }
  }

  if (!mese || netto === null || !voci.length) return null;
  return { ...mese, netto, voci, testa };
}

/** Legge un file PDF (dal selettore file) e lo analizza */
export async function leggiPdfBusta(file) {
  const pdfjs = await import('./lib/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pagine = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const contenuto = await (await doc.getPage(p)).getTextContent();
    pagine.push(contenuto.items.filter((it) => it.str.trim())
      .map((it) => ({ testo: it.str, x: it.transform[4], y: it.transform[5], w: it.width })));
  }
  await doc.destroy();
  return analizzaBusta(pagine);
}
