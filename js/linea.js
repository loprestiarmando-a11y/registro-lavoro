/* =========================================================
   LINEA.JS – riquadro "Linea" in Oggi (in prova: solo amministratore)
   Scrivi una stazione o un chilometro e l'app dice dove sei:
   linea, km, stazioni vicine e gallerie. È solo un promemoria:
   per la sicurezza vale il documento ufficiale RFI.
   ========================================================= */

import { LINEE } from './linee-dati.js';
import { sonoAdmin } from './gestione.js';
import { normalizza } from './utili.js';

const LINK_RFI = 'https://normativaesercizio.rfi.it/NormativaEsercizio/detail.xhtml?doctype=FCL&compartimento=MI';
const MAX_RISULTATI = 20;

const testoKm = (km, cifre = 2) => (km === null ? '–' : km.toFixed(cifre).replace('.', ','));
const parole = (t) => normalizza(t).split(/[^a-z0-9]+/).filter(Boolean);

/** "24", "24,3", "24.371" o "24+371" → 24.371; altrimenti null */
function leggiKm(testo) {
  const t = testo.trim().replace(/^km\s*/i, '');
  return /^\d{1,3}([.,+]\d{1,3})?$/.test(t) ? Number(t.replace(/[,+]/, '.')) : null;
}

const traKm = (km, a, b) => km >= Math.min(a, b) && km <= Math.max(a, b);

/**
 * Tutti i posti che corrispondono alla ricerca.
 * Lo stesso km o la stessa stazione può stare in più tratte: le do tutte.
 * qui = righe da evidenziare nell'elenco della tratta
 */
export function cercaPosto(testo, numeroLinea = null) {
  const km = leggiKm(testo);
  const cercate = parole(testo);
  const trovati = [];
  for (const linea of LINEE) {
    if (numeroLinea && linea.numero !== numeroLinea) continue;
    for (const tratta of linea.tratte) {
      const p = tratta.punti;
      if (km !== null) {
        const n = p.findIndex(([, k], i) => i < p.length - 1 && traKm(km, k ?? 0, p[i + 1][1] ?? 0));
        if (n < 0) continue;
        const galleria = (tratta.gallerie || []).find(([, da, a]) => traKm(km, da, a));
        trovati.push({ linea, tratta, qui: [n, n + 1],
          titolo: `Tra ${p[n][0]} e ${p[n + 1][0]}`,
          sotto: galleria ? `in galleria ${galleria[0]}` : '' });
      } else if (cercate.length) {
        p.forEach(([nome, k], n) => {
          const sue = parole(nome);
          if (!cercate.every((c) => sue.some((s) => s.startsWith(c)))) return;
          const vicini = [p[n - 1], p[n + 1]].filter(Boolean).map((v) => v[0]);
          trovati.push({ linea, tratta, qui: [n],
            titolo: k === null ? nome : `${nome} · km ${testoKm(k)}`,
            sotto: `${vicini.length > 1 ? 'tra' : 'vicino a'} ${vicini.join(' e ')}` });
        });
      }
    }
  }
  return trovati;
}

/** Elenco di stazioni e gallerie di una tratta */
function htmlTratta(tratta, qui = []) {
  return `
    <ol class="linea-punti">
      ${tratta.punti.map(([nome, km], n) => `<li class="${qui.includes(n) ? 'qui' : ''}"><span>${testoKm(km)}</span>${nome}</li>`).join('')}
    </ol>
    ${(tratta.gallerie || []).map(([nome, da, a]) => `<p class="testo-aiuto">Galleria ${nome}: km ${testoKm(da, 3)} – ${testoKm(a, 3)}</p>`).join('')}`;
}

const htmlFonte = (l) => `
  <p class="testo-aiuto">Fascicolo ${l.numero}, circolare ${l.circolare}, in vigore dal ${l.dal}.${l.prossima ? ` Stessi dati nella ${l.prossima}.` : ''}</p>
  ${l.superata ? '<p class="testo-aiuto linea-superata">C\'è un\'edizione più nuova, controlla su RFI.</p>' : ''}`;

function htmlRisultati(testo, numeroLinea) {
  if (!testo.trim()) {
    const linea = LINEE.find((l) => l.numero === numeroLinea);
    if (!linea) return '';
    return htmlFonte(linea) + linea.tratte.map((t) => `
      <details class="linea-voce"><summary>${t.nome}</summary>${htmlTratta(t)}</details>`).join('');
  }
  const trovati = cercaPosto(testo, numeroLinea);
  if (!trovati.length) return '<p class="testo-aiuto">Nessun posto trovato nelle linee salvate.</p>';
  return `
    ${trovati.length > 1 ? `<p class="testo-aiuto">${trovati.length} posti possibili: scegli il tuo.</p>` : ''}
    ${trovati.slice(0, MAX_RISULTATI).map((r) => `
      <details class="linea-voce" ${trovati.length === 1 ? 'open' : ''}>
        <summary><span><b>${r.titolo}</b><small>${r.linea.numero} · ${r.tratta.nome}${r.sotto ? `<br>${r.sotto}` : ''}</small></span></summary>
        ${htmlTratta(r.tratta, r.qui)}
        ${htmlFonte(r.linea)}
      </details>`).join('')}
    ${trovati.length > MAX_RISULTATI ? '<p class="testo-aiuto">Ce ne sono altri: scrivi di più o scegli la linea.</p>' : ''}`;
}

/** Disegna il riquadro una volta sola, così la ricerca resta com'era */
export function disegnaLinea() {
  const contenitore = document.getElementById('linea-oggi');
  if (!sonoAdmin()) { contenitore.innerHTML = ''; return; }
  if (contenitore.innerHTML.trim()) return;
  contenitore.innerHTML = `
    <details class="card linea-riquadro">
      <summary class="etichetta">🛤️ Linea</summary>
      <p class="testo-aiuto">Solo promemoria. Per protezione cantiere, circolazione e sicurezza vale il <a href="${LINK_RFI}" target="_blank" rel="noopener">documento ufficiale RFI</a>.</p>
      <label class="campo">Stazione o chilometro
        <input type="search" id="linea-cerca" placeholder="Es. Gaggiano oppure 24,3" autocomplete="off">
      </label>
      <label class="campo">Linea
        <select id="linea-numero" class="selettore">
          <option value="">Tutte</option>
          ${LINEE.map((l) => `<option value="${l.numero}">${l.numero} · ${l.nome}</option>`).join('')}
        </select>
      </label>
      <div id="linea-risultati"></div>
    </details>`;
  const cerca = contenitore.querySelector('#linea-cerca');
  const numero = contenitore.querySelector('#linea-numero');
  const aggiorna = () => {
    contenitore.querySelector('#linea-risultati').innerHTML = htmlRisultati(cerca.value, Number(numero.value) || null);
  };
  cerca.addEventListener('input', aggiorna);
  numero.addEventListener('change', aggiorna);
}
