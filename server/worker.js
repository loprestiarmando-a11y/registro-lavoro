/* =========================================================
   WORKER.JS – servizio Cloudflare che lega ogni codice a UN telefono
   (va incollato in un Worker di Cloudflare, vedi server/LEGGIMI.md)

   Cosa fa:
   - /attiva     primo accesso: riceve il codice, controlla che sia
                 nell'elenco (js/codici.js dell'app) e lo lega al
                 telefono. Al telefono dà una "chiave" segreta.
   - /controlla  a ogni apertura l'app manda impronta + chiave:
                 se il codice è legato a un altro telefono, o è stato
                 sbloccato da Armando, l'app richiede il codice.
   - /admin      pagina riservata di Armando (con password):
                 elenco dei colleghi e pulsante "Sblocca".
   - /trasferimento/crea e /prendi  passaggio dei dati dall'app vecchia
                 alla nuova, cifrati sul telefono (valgono 1 ora, una volta)

   Impostazioni del Worker (in Cloudflare):
   - KV collegato con il nome LEGAMI
   - segreto ADMIN_PASSWORD (la password della pagina riservata)
   - variabile URL_CODICI (indirizzo di js/codici.js dell'app)
   - variabile ORIGINE_APP (es. https://loprestiarmando-a11y.github.io)
   - variabile ADMIN_NOME (chi gestisce i telefoni dall'app, es. Armando)
   - variabile ORIGINE_VECCHIA (indirizzo dell'app su GitHub, per il contatore del passaggio)
   - segreto PORTA_SEGRETO (parola d'ordine condivisa con il portinaio del sito nuovo)

   Il servizio NON vede né salva i dati dell'app (interventi, ferie…):
   salva solo, per ogni codice, quale telefono lo usa.
   ========================================================= */

const MAX_TENTATIVI_ORA = 10;   // tentativi sbagliati per indirizzo, ogni ora
const MAX_DISPOSITIVI_ADMIN = 5;    // dispositivi su cui l'amministratore può usare il suo codice

export default {
  async fetch(richiesta, env) {
    const url = new URL(richiesta.url);
    const origine = richiesta.headers.get('Origin') || '';
    const cors = intestazioniCors(origine, env);

    if (richiesta.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/admin' && richiesta.method === 'GET') {
        return new Response(PAGINA_ADMIN, {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Frame-Options': 'DENY',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }
      if (richiesta.method !== 'POST') return json({ errore: 'Pagina non trovata' }, 404, cors);

      const corpo = await richiesta.json().catch(() => ({}));
      const ip = richiesta.headers.get('CF-Connecting-IP') || 'sconosciuto';

      if (url.pathname === '/attiva') return json(await attiva(corpo, env, ip), 200, cors);
      if (url.pathname === '/controlla') return json(await controlla(corpo, env, origine), 200, cors);
      if (url.pathname === '/trasferimento/crea') return json(await creaTrasferimento(corpo, env), 200, cors);
      if (url.pathname === '/trasferimento/prendi') return json(await prendiTrasferimento(corpo, env, ip), 200, cors);
      if (url.pathname === '/admin/elenco') return json(await elenco(corpo, env, ip), 200, cors);
      if (url.pathname === '/admin/sblocca') return json(await sbloccaCodice(corpo, env, ip), 200, cors);
      if (url.pathname === '/admin/anomalie') return json(await elencoAnomalie(corpo, env, ip), 200, cors);
      if (url.pathname === '/admin/anomalie-viste') return json(await segnaAnomalieViste(corpo, env, ip), 200, cors);
      if (url.pathname === '/admin/togli-dispositivo') return json(await togliDispositivo(corpo, env, ip), 200, cors);
      return json({ errore: 'Pagina non trovata' }, 404, cors);
    } catch (e) {
      if (e instanceof ErroreRisposta) return json({ esito: e.esito, errore: e.message }, e.stato, cors);
      return json({ errore: 'Errore del servizio' }, 500, cors);
    }
  },
};

// ---------------------------------------------------------
// APP
// ---------------------------------------------------------

/** Primo accesso su un telefono: { codice, chiave?, dispositivo } */
async function attiva({ codice, chiave, dispositivo }, env, ip) {
  await controllaTentativi(env, ip);
  const pulito = String(codice || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const hash = await sha256(pulito);
  const collega = (await leggiCodici(env)).find((c) => c.hash === hash);
  if (!pulito || !collega) {
    await segnaTentativo(env, ip);
    throw new ErroreRisposta(403, 'codice', 'Codice non valido.');
  }

  const legame = await leggiLegame(env, hash);
  const adesso = new Date().toISOString();
  const descrizione = String(dispositivo || 'Telefono').slice(0, 80);

  // Stesso telefono (ha la sua chiave): rientra
  if (legame && chiave && await chiaveValida(legame, chiave)) {
    return { esito: 'ok', nome: collega.nome, hash, chiave };
  }

  // L'amministratore può usare il suo codice su più dispositivi (fino a MAX_DISPOSITIVI_ADMIN)
  if (legame && collega.nome === env.ADMIN_NOME) {
    // Già al massimo: rifiuto (si libera un posto da Gestione telefoni → Togli)
    if (1 + (legame.altri || []).length >= MAX_DISPOSITIVI_ADMIN) {
      await registraAnomalia(env, hash, 'troppiDispositivi', { nome: collega.nome, nuovo: descrizione });
      throw new ErroreRisposta(409, 'troppiDispositivi',
        `Il tuo codice è già attivo su ${MAX_DISPOSITIVI_ADMIN} dispositivi: togline uno da Impostazioni → Gestione telefoni.`);
    }
    const nuovaChiave = casuale();
    legame.altri = [...(legame.altri || []), { chiaveHash: await sha256(nuovaChiave), dispositivo: descrizione, attivato: adesso }];
    await env.LEGAMI.put(`legame:${hash}`, JSON.stringify(legame));
    return { esito: 'ok', nome: collega.nome, hash, chiave: nuovaChiave };
  }

  // Già legato a un altro telefono: rifiuto e lo annoto
  if (legame) {
    await registraAnomalia(env, hash, 'altroTelefono', {
      nome: collega.nome, nuovo: descrizione, legatoA: legame.dispositivo,
    });
    throw new ErroreRisposta(409, 'altroTelefono',
      'Questo codice è già usato su un altro telefono. Chiedi ad Armando di sbloccarlo.');
  }

  // Primo telefono: lo lego
  const nuovaChiave = casuale();
  await env.LEGAMI.put(`legame:${hash}`, JSON.stringify({
    nome: collega.nome,
    chiaveHash: await sha256(nuovaChiave),
    dispositivo: descrizione,
    attivato: adesso,
    ultimoControllo: adesso,
  }));
  return { esito: 'ok', nome: collega.nome, hash, chiave: nuovaChiave };
}

/** La chiave è quella del telefono legato (o di uno dei dispositivi in più dell'amministratore)? */
async function chiaveValida(legame, chiave) {
  if (!chiave) return false;
  const h = await sha256(chiave);
  return legame.chiaveHash === h || (legame.altri || []).some((a) => a.chiaveHash === h);
}

/** Controllo a ogni apertura: { hash, chiave } */
async function controlla({ hash, chiave }, env, origine = '') {
  const collega = (await leggiCodici(env)).find((c) => c.hash === hash);
  if (!collega) throw new ErroreRisposta(403, 'tolto', 'Il tuo codice non è più attivo.');
  const legame = await leggiLegame(env, hash);
  if (!legame) throw new ErroreRisposta(401, 'sbloccato', 'Inserisci di nuovo il tuo codice personale.');
  if (!(await chiaveValida(legame, chiave))) {
    // Per l'amministratore no: succede quando toglie lui un suo dispositivo
    if (collega.nome !== env.ADMIN_NOME) {
      await registraAnomalia(env, hash, 'chiaveDiversa', { nome: collega.nome, legatoA: legame.dispositivo });
    }
    throw new ErroreRisposta(403, 'altroTelefono',
      'Questo codice è usato su un altro telefono. Chiedi ad Armando di sbloccarlo.');
  }
  // Da quale app arriva il controllo: vecchia (GitHub) o nuova (portinaio)?
  // Serve al contatore del passaggio. La prima volta sulla nuova lo segno subito.
  const dove = !origine ? '' : origine === env.ORIGINE_VECCHIA ? 'vistoVecchia' : 'vistoNuova';
  const primaVolta = dove && !legame[dove];   // prima volta su questa app: lo segno subito
  // Aggiorno "ultimo controllo" al massimo una volta l'ora (risparmio scritture)
  if (primaVolta || Date.now() - Date.parse(legame.ultimoControllo || 0) > 3600 * 1000) {
    legame.ultimoControllo = new Date().toISOString();
    if (dove) legame[dove] = legame.ultimoControllo;
    await env.LEGAMI.put(`legame:${hash}`, JSON.stringify(legame));
  }
  return { esito: 'ok', nome: collega.nome };
}

// ---------------------------------------------------------
// TRASFERIMENTO DATI dall'app vecchia a quella nuova
// Il telefono cifra i dati con il codice di trasferimento prima di inviarli:
// qui arriva solo il pacchetto cifrato e l'impronta del codice (mai il codice).
// Vale 1 ora e una volta sola.
// ---------------------------------------------------------

const MAX_PACCHETTO = 2 * 1024 * 1024;   // 2 MB bastano per anni di interventi

/** L'app vecchia deposita i dati cifrati: { hash, chiave, id, pacchetto } */
async function creaTrasferimento({ hash, chiave, id, pacchetto }, env) {
  const legame = await leggiLegame(env, hash);
  if (!legame || !(await chiaveValida(legame, chiave))) {
    throw new ErroreRisposta(403, 'altroTelefono', 'Solo il telefono legato al tuo codice può trasferire i dati.');
  }
  if (!/^[0-9a-f]{64}$/.test(String(id || ''))) throw new ErroreRisposta(400, 'id', 'Codice di trasferimento non valido.');
  const testo = JSON.stringify(pacchetto || {});
  if (testo.length > MAX_PACCHETTO) throw new ErroreRisposta(413, 'grande', 'Troppi dati da trasferire: usa il backup.');
  await env.LEGAMI.put(`trasferimento:${id}`, JSON.stringify({ hash, pacchetto }), { expirationTtl: 3600 });
  return { esito: 'ok' };
}

/** L'app nuova prende i dati con l'impronta del codice: { id } */
async function prendiTrasferimento({ id }, env, ip) {
  await controllaTentativi(env, ip);
  const testo = /^[0-9a-f]{64}$/.test(String(id || '')) ? await env.LEGAMI.get(`trasferimento:${id}`) : null;
  if (!testo) {
    await segnaTentativo(env, ip);
    throw new ErroreRisposta(404, 'trasferimento', 'Codice di trasferimento sbagliato o scaduto (vale 1 ora).');
  }
  await env.LEGAMI.delete(`trasferimento:${id}`);   // una volta sola
  const { hash, pacchetto } = JSON.parse(testo);
  // Lo segno per il contatore del passaggio
  const legame = await leggiLegame(env, hash);
  if (legame) {
    legame.trasferito = new Date().toISOString();
    await env.LEGAMI.put(`legame:${hash}`, JSON.stringify(legame));
  }
  return { esito: 'ok', pacchetto };
}

// ---------------------------------------------------------
// PAGINA RISERVATA
// ---------------------------------------------------------

/**
 * Chi può usare la gestione: con la password (pagina esterna) oppure
 * dall'app, con il telefono legato al codice dell'amministratore (ADMIN_NOME).
 */
async function controllaAdmin({ password, hash, chiave }, env, ip) {
  if (hash && chiave && env.ADMIN_NOME) {
    const legame = await leggiLegame(env, hash);
    if (legame && legame.nome === env.ADMIN_NOME && await chiaveValida(legame, chiave)) return;
    throw new ErroreRisposta(403, 'nonAdmin', 'Solo l\'amministratore può gestire i telefoni.');
  }
  await controllaPassword(password, env, ip);
}

async function controllaPassword(password, env, ip) {
  await controllaTentativi(env, ip);
  if (!env.ADMIN_PASSWORD || !(await ugualiSicuri(String(password || ''), env.ADMIN_PASSWORD))) {
    await segnaTentativo(env, ip);
    throw new ErroreRisposta(401, 'password', 'Password sbagliata.');
  }
}

/** Elenco di tutti i colleghi di codici.js con il loro telefono */
async function elenco(corpo, env, ip) {
  await controllaAdmin(corpo, env, ip);
  const codici = await leggiCodici(env, true);
  const righe = [];
  for (const c of codici) {
    const l = await leggiLegame(env, c.hash);
    righe.push({
      nome: c.nome,
      hash: c.hash,
      legato: Boolean(l),
      // Per l'amministratore: i suoi dispositivi uno per uno (per poterne togliere uno)
      dispositivi: l && c.nome === env.ADMIN_NOME ? await elencoDispositivi(l, corpo.chiave) : undefined,
      dispositivo: l ? [l.dispositivo, ...(l.altri || []).map((a) => a.dispositivo)].join(' + ') : '',
      attivato: l?.attivato || '',
      ultimoControllo: l?.ultimoControllo || '',
      // Per il contatore del passaggio alla nuova app
      vistoVecchia: l?.vistoVecchia || '',
      vistoNuova: l?.vistoNuova || '',
      trasferito: l?.trasferito || '',
    });
  }
  return { esito: 'ok', colleghi: righe };
}

/**
 * I dispositivi dell'amministratore uno per uno. "id" è un pezzo dell'impronta
 * della chiave (non la chiave): serve solo per dire quale togliere.
 * "questo" = il dispositivo da cui stai guardando.
 */
async function elencoDispositivi(legame, chiave) {
  const mia = chiave ? await sha256(chiave) : '';
  return [{ ...legame, principale: true }, ...(legame.altri || [])].map((d) => ({
    id: d.chiaveHash.slice(0, 16),
    dispositivo: d.dispositivo,
    attivato: d.attivato,
    questo: d.chiaveHash === mia,
  }));
}

/** Toglie uno dei dispositivi dell'amministratore: { id } (non quello da cui stai chiedendo) */
async function togliDispositivo(corpo, env, ip) {
  await controllaAdmin(corpo, env, ip);
  if (!/^[0-9a-f]{16}$/.test(String(corpo.id || ''))) throw new ErroreRisposta(400, 'id', 'Dispositivo non valido.');
  const legame = await leggiLegame(env, corpo.hash);
  if (!legame) throw new ErroreRisposta(404, 'nessuno', 'Nessun dispositivo da togliere.');
  if (corpo.chiave && (await sha256(corpo.chiave)).startsWith(corpo.id)) {
    throw new ErroreRisposta(400, 'questo', 'Non puoi togliere il dispositivo che stai usando.');
  }
  if (legame.chiaveHash.startsWith(corpo.id)) {
    // Tolgo il principale: il primo degli altri diventa principale
    const [nuovo, ...resto] = legame.altri || [];
    if (!nuovo) {
      await env.LEGAMI.delete(`legame:${corpo.hash}`);
      return { esito: 'ok' };
    }
    Object.assign(legame, { chiaveHash: nuovo.chiaveHash, dispositivo: nuovo.dispositivo, attivato: nuovo.attivato });
    legame.altri = resto;
  } else {
    legame.altri = (legame.altri || []).filter((a) => !a.chiaveHash.startsWith(corpo.id));
  }
  await env.LEGAMI.put(`legame:${corpo.hash}`, JSON.stringify(legame));
  return { esito: 'ok' };
}

/** Sblocca un codice: il collega potrà entrare da un altro telefono */
async function sbloccaCodice(corpo, env, ip) {
  await controllaAdmin(corpo, env, ip);
  await env.LEGAMI.delete(`legame:${corpo.daSbloccare || corpo.hash}`);
  return { esito: 'ok' };
}

// ---------------------------------------------------------
// ANOMALIE (codice usato su un altro telefono, troppi tentativi…)
// ---------------------------------------------------------

/** Annota un'anomalia (al massimo una ogni ora per lo stesso codice e tipo) */
async function registraAnomalia(env, chi, tipo, dati) {
  const recente = `anomaliaRecente:${chi}:${tipo}`;
  if (await env.LEGAMI.get(recente)) return;
  await env.LEGAMI.put(recente, '1', { expirationTtl: 3600 });
  const quando = new Date().toISOString();
  await env.LEGAMI.put(`anomalia:${quando}:${casuale().slice(0, 6)}`,
    JSON.stringify({ tipo, quando, ...dati }), { expirationTtl: 90 * 24 * 3600 });
}

/** Le anomalie degli ultimi 90 giorni, la più recente per prima, con quelle non ancora viste */
async function elencoAnomalie(corpo, env, ip) {
  await controllaAdmin(corpo, env, ip);
  const chiavi = [];
  let cursore;
  do {
    const pagina = await env.LEGAMI.list({ prefix: 'anomalia:', cursor: cursore });
    chiavi.push(...pagina.keys.map((k) => k.name));
    cursore = pagina.list_complete ? null : pagina.cursor;
  } while (cursore);
  const ultime = chiavi.sort().reverse().slice(0, 50);
  const anomalie = [];
  for (const k of ultime) {
    const testo = await env.LEGAMI.get(k);
    if (testo) anomalie.push(JSON.parse(testo));
  }
  const visteFino = (await env.LEGAMI.get('anomalieVisteFino')) || '';
  return { esito: 'ok', anomalie, nonViste: anomalie.filter((a) => a.quando > visteFino).length, visteFino };
}

/** Segna come viste tutte le anomalie fino ad ora */
async function segnaAnomalieViste(corpo, env, ip) {
  await controllaAdmin(corpo, env, ip);
  await env.LEGAMI.put('anomalieVisteFino', new Date().toISOString());
  return { esito: 'ok' };
}

// ---------------------------------------------------------
// UTILITÀ
// ---------------------------------------------------------

class ErroreRisposta extends Error {
  constructor(stato, esito, messaggio) {
    super(messaggio);
    this.stato = stato;
    this.esito = esito;
  }
}

function intestazioniCors(origine, env) {
  const permesse = String(env.ORIGINE_APP || '').split(',').map((s) => s.trim()).filter(Boolean);
  const h = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (permesse.includes(origine)) h['Access-Control-Allow-Origin'] = origine;
  return h;
}

function json(dati, stato, cors) {
  return new Response(JSON.stringify(dati), {
    status: stato,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function sha256(testo) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(testo));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Confronto che non fa capire "quanto" è sbagliata la password */
async function ugualiSicuri(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}

function casuale() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function leggiLegame(env, hash) {
  const testo = await env.LEGAMI.get(`legame:${hash}`);
  return testo ? JSON.parse(testo) : null;
}

// L'elenco dei codici lo prendo da js/codici.js dell'app (tenuto in memoria 5 minuti)
let codiciInMemoria = null;
let codiciLettiAlle = 0;
async function leggiCodici(env, fresco = false) {
  if (!fresco && codiciInMemoria && Date.now() - codiciLettiAlle < 5 * 60 * 1000) return codiciInMemoria;
  // Sul sito nuovo codici.js è dietro il portinaio: mi presento con la parola d'ordine
  const intestazioni = env.PORTA_SEGRETO ? { 'X-Servizio': env.PORTA_SEGRETO } : {};
  // Se c'è il collegamento diretto con il sito nuovo (SITO) uso quello:
  // due Worker dello stesso account non possono chiamarsi via internet
  const scarica = env.SITO ? (u, o) => env.SITO.fetch(u, o) : fetch;
  const risposta = await scarica(`${env.URL_CODICI}?t=${Date.now()}`, { headers: intestazioni, cf: { cacheTtl: 0 } });
  if (!risposta.ok) throw new ErroreRisposta(503, 'servizio', 'Elenco dei codici non raggiungibile, riprova più tardi.');
  const testo = await risposta.text();
  const trovati = [...testo.matchAll(/nome:\s*'([^']*)'\s*,\s*hash:\s*'([0-9a-f]{64})'/g)]
    .map((m) => ({ nome: m[1], hash: m[2] }));
  codiciInMemoria = trovati;
  codiciLettiAlle = Date.now();
  return trovati;
}

// Troppi tentativi sbagliati dallo stesso indirizzo → stop per un'ora
async function controllaTentativi(env, ip) {
  const n = Number(await env.LEGAMI.get(`tentativi:${ip}`)) || 0;
  if (n >= MAX_TENTATIVI_ORA) throw new ErroreRisposta(429, 'tentativi', 'Troppi tentativi sbagliati: riprova tra un\'ora.');
}
async function segnaTentativo(env, ip) {
  const n = Number(await env.LEGAMI.get(`tentativi:${ip}`)) || 0;
  await env.LEGAMI.put(`tentativi:${ip}`, String(n + 1), { expirationTtl: 3600 });
  // Al decimo tentativo sbagliato l'indirizzo viene fermato: lo annoto
  if (n + 1 === MAX_TENTATIVI_ORA) await registraAnomalia(env, ip, 'troppiTentativi', {});
}

// ---------------------------------------------------------
// LA PAGINA RISERVATA (HTML)
// ---------------------------------------------------------

const PAGINA_ADMIN = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Registro Lavoro · Gestione telefoni</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: system-ui, sans-serif; background: #0d1117; color: #e6edf3; }
  main { max-width: 640px; margin: 0 auto; padding: 20px 16px 40px; }
  h1 { font-size: 1.3rem; }
  .card { background: #161b22; border: 1px solid #2a313c; border-radius: 14px; padding: 16px; margin-bottom: 12px; }
  input { width: 100%; box-sizing: border-box; font: inherit; padding: 12px; border-radius: 10px;
          border: 1px solid #2a313c; background: #1f2630; color: inherit; margin: 8px 0; }
  button { font: inherit; padding: 10px 14px; border-radius: 10px; border: 0; cursor: pointer;
           background: #3b82f6; color: white; font-weight: 600; }
  button.secondario { background: #1f2630; color: #e6edf3; border: 1px solid #2a313c; }
  .riga { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .nome { font-weight: 700; }
  .piccolo { font-size: 0.85rem; color: #8b949e; }
  .libero { color: #8b949e; }
  .legato { color: #34d399; }
  .errore { color: #f87171; }
  .filtro { margin-bottom: 12px; }
</style>
</head>
<body>
<main>
  <h1>📱 Gestione telefoni</h1>
  <div class="card" id="accesso">
    <p>Scrivi la password della pagina riservata.</p>
    <input type="password" id="password" autocomplete="current-password">
    <button id="entra">Entra</button>
    <p class="errore" id="errore"></p>
  </div>
  <div id="contenuto" hidden>
    <p class="piccolo">Ogni codice funziona su un solo telefono. "Sblocca" toglie il legame:
      il collega potrà entrare con il suo codice da un altro telefono. I dati sul telefono non vengono toccati.</p>
    <input class="filtro" id="filtro" placeholder="Cerca un collega…">
    <div id="elenco"></div>
    <button class="secondario" id="esci">Esci</button>
  </div>
</main>
<script>
  const $ = (id) => document.getElementById(id);
  let password = sessionStorage.getItem('pw') || '';
  let colleghi = [];
  const data = (iso) => iso ? new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  const sicuro = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  async function chiama(percorso, dati) {
    const r = await fetch(percorso, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, ...dati }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.errore || 'Errore');
    return j;
  }

  function disegna() {
    const f = $('filtro').value.trim().toLowerCase();
    $('elenco').innerHTML = colleghi.filter((c) => c.nome.toLowerCase().includes(f)).map((c) => \`
      <div class="card riga">
        <div>
          <p class="nome">\${sicuro(c.nome)}</p>
          \${c.legato
            ? \`<p class="piccolo legato">● Legato a: \${sicuro(c.dispositivo)}</p>
               <p class="piccolo">Primo accesso \${data(c.attivato)} · ultimo controllo \${data(c.ultimoControllo)}</p>\`
            : '<p class="piccolo libero">○ Libero: il prossimo telefono che usa il codice lo prende</p>'}
        </div>
        \${c.legato ? \`<button class="secondario" data-hash="\${c.hash}" data-nome="\${sicuro(c.nome)}">Sblocca</button>\` : ''}
      </div>\`).join('') || '<p class="piccolo">Nessun collega trovato.</p>';
    document.querySelectorAll('[data-hash]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Sbloccare il telefono di ' + b.dataset.nome + '? Dovrà reinserire il codice.')) return;
      try { await chiama('/admin/sblocca', { hash: b.dataset.hash }); await carica(); }
      catch (e) { alert(e.message); }
    }));
  }

  async function carica() {
    const j = await chiama('/admin/elenco', {});
    colleghi = j.colleghi;
    $('accesso').hidden = true;
    $('contenuto').hidden = false;
    disegna();
  }

  async function entra() {
    password = $('password').value || password;
    $('errore').textContent = '';
    try { await carica(); sessionStorage.setItem('pw', password); }
    catch (e) { $('errore').textContent = e.message; sessionStorage.removeItem('pw'); password = ''; }
  }

  $('entra').addEventListener('click', entra);
  $('password').addEventListener('keydown', (e) => { if (e.key === 'Enter') entra(); });
  $('filtro').addEventListener('input', disegna);
  $('esci').addEventListener('click', () => { sessionStorage.removeItem('pw'); location.reload(); });
  if (password) entra();
</script>
</body>
</html>`;
