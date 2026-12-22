/* =========================================================
   _MIDDLEWARE.JS – il "portinaio" del sito nuovo (Cloudflare Pages)
   Sta davanti a tutti i file dell'app: chi non è entrato vede
   SOLO la schermata del codice, i file dell'app non li riceve.
   - codice personale → il servizio lo lega al telefono
   - codice di trasferimento → arrivano i dati dall'app vecchia
   Dopo l'accesso il telefono riceve un "biglietto" (cookie firmato)
   valido 30 giorni; a ogni apertura dell'app ricontrollo che il
   telefono sia ancora autorizzato (sblocchi, codici tolti…).

   Impostazioni del sito su Cloudflare Pages:
   - URL_SERVIZIO   indirizzo del servizio (registro-lavoro-accesso)
   - PORTA_SEGRETO  segreto: firma i biglietti ed è la parola
                    d'ordine con cui il servizio legge codici.js
   Su GitHub Pages questo file non fa niente (è solo un file).
   ========================================================= */

const BIGLIETTO = 'rl_porta';
const DURATA_GIORNI = 30;

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);

  // Il servizio legge l'elenco dei codici presentandosi con la parola d'ordine
  if (url.pathname === '/js/codici.js' && env.PORTA_SEGRETO
      && request.headers.get('X-Servizio') === env.PORTA_SEGRETO) return next();

  // Quello che serve alla schermata d'accesso e per installare l'app
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.json') return next();

  if (url.pathname === '/_porta/entra' && request.method === 'POST') return entra(request, env, url);
  if (url.pathname === '/_porta/esci') return esci();

  const biglietto = await leggiBiglietto(request, env);
  if (!biglietto) return paginaAccesso(env, url);

  // Pagine (non ogni file): ricontrollo il telefono con il servizio
  const pagina = request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html');
  if (pagina) {
    const esito = await controllaTelefono(env, url, biglietto);
    if (esito === 'no') return paginaAccesso(env, url, 'Il tuo accesso non è più valido: scrivi di nuovo il codice.', true);
  }
  return next();
}

// ---------------------------------------------------------
// BIGLIETTO (cookie firmato con PORTA_SEGRETO)
// ---------------------------------------------------------

async function firma(testo, env) {
  const chiave = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.PORTA_SEGRETO),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const f = await crypto.subtle.sign('HMAC', chiave, new TextEncoder().encode(testo));
  return [...new Uint8Array(f)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function creaBiglietto(dati, env) {
  const testo = btoa(JSON.stringify({ ...dati, scade: Date.now() + DURATA_GIORNI * 86400000 }));
  return `${testo}.${await firma(testo, env)}`;
}

async function leggiBiglietto(request, env) {
  if (!env.PORTA_SEGRETO) return null;
  const cookie = request.headers.get('Cookie') || '';
  const valore = cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${BIGLIETTO}=`))?.slice(BIGLIETTO.length + 1);
  if (!valore) return null;
  const [testo, f] = valore.split('.');
  if (!testo || !f || f !== await firma(testo, env)) return null;
  try {
    const dati = JSON.parse(atob(testo));
    return dati.scade > Date.now() ? dati : null;
  } catch {
    return null;
  }
}

function intestazioneBiglietto(valore, giorni) {
  return `${BIGLIETTO}=${valore}; Path=/; Max-Age=${giorni * 86400}; HttpOnly; Secure; SameSite=Lax`;
}

/** Chiede al servizio se il telefono è ancora autorizzato: 'si', 'no' o 'forse' (servizio irraggiungibile) */
async function controllaTelefono(env, url, { hash, chiave }) {
  try {
    // Collegamento diretto con il servizio (SERVIZIO): due Worker dello stesso
    // account non possono chiamarsi via internet
    const chiama = env.SERVIZIO ? (u, o) => env.SERVIZIO.fetch(u, o) : fetch;
    const r = await chiama(`${env.URL_SERVIZIO}/controlla`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: url.origin },
      body: JSON.stringify({ hash, chiave }),
    });
    if (r.ok) return 'si';
    return r.status === 401 || r.status === 403 ? 'no' : 'forse';
  } catch {
    return 'forse';   // servizio irraggiungibile: non chiudo fuori nessuno
  }
}

/** Dopo il codice: { hash, chiave } già dati dal servizio → controllo e consegno il biglietto */
async function entra(request, env, url) {
  const { hash, chiave } = await request.json().catch(() => ({}));
  if (!hash || !chiave || await controllaTelefono(env, url, { hash, chiave }) !== 'si') {
    return Response.json({ errore: 'Accesso non valido.' }, { status: 403 });
  }
  return Response.json({ esito: 'ok' }, {
    headers: { 'Set-Cookie': intestazioneBiglietto(await creaBiglietto({ hash, chiave }, env), DURATA_GIORNI) },
  });
}

function esci() {
  return new Response(null, { status: 302, headers: { Location: '/', 'Set-Cookie': intestazioneBiglietto('', 0) } });
}

// ---------------------------------------------------------
// LA SCHERMATA D'ACCESSO
// ---------------------------------------------------------

function paginaAccesso(env, url, messaggio = '', cancella = false) {
  const intestazioni = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };
  if (cancella) intestazioni['Set-Cookie'] = intestazioneBiglietto('', 0);
  // I file (non le pagine) senza biglietto: niente
  const pagina = url.pathname === '/' || url.pathname.endsWith('.html');
  if (!pagina) return new Response('Accesso richiesto', { status: 401, headers: intestazioni });
  return new Response(PAGINA.replace('__SERVIZIO__', env.URL_SERVIZIO || '').replace('__MESSAGGIO__', messaggio),
    { status: 200, headers: intestazioni });
}

const PAGINA = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0d1117">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Registro">
<link rel="manifest" href="/manifest.json">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<title>Registro Lavoro</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: system-ui, sans-serif; background: #0d1117; color: #e6edf3; }
  main { max-width: 420px; margin: 0 auto; padding: 40px 20px; text-align: center; }
  img { width: 72px; height: 72px; border-radius: 18px; }
  h1 { font-size: 1.4rem; margin: 16px 0 6px; }
  p { color: #8b949e; font-size: 0.95rem; }
  .scelte { display: flex; gap: 8px; margin: 20px 0 12px; }
  .scelte button { flex: 1; background: #161b22; color: #e6edf3; border: 1px solid #2a313c; }
  .scelte button.attiva { background: #1f6feb; border-color: #1f6feb; }
  input { width: 100%; box-sizing: border-box; font: inherit; font-size: 1.2rem; text-align: center; letter-spacing: 2px;
          padding: 14px; border-radius: 12px; border: 1px solid #2a313c; background: #1f2630; color: inherit; margin: 8px 0; }
  button { font: inherit; padding: 12px 14px; border-radius: 12px; border: 0; cursor: pointer; background: #3b82f6; color: white; font-weight: 600; }
  .entra { width: 100%; font-size: 1.05rem; padding: 14px; }
  .errore { color: #f87171; min-height: 1.2em; }
  .nota { font-size: 0.82rem; }
</style>
</head>
<body>
<main>
  <img src="/icons/icon-192.png" alt="">
  <h1>Registro Lavoro</h1>
  <p id="spiega">Avevi già l'app? Usa il <b>codice di trasferimento</b> che ti dà l'app vecchia: arrivano anche tutti i tuoi dati.</p>
  <div class="scelte">
    <button type="button" id="scelta-trasf" class="attiva">Codice di trasferimento</button>
    <button type="button" id="scelta-pers">Codice personale</button>
  </div>
  <input id="codice" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH">
  <p class="errore" id="errore">__MESSAGGIO__</p>
  <button type="button" class="entra" id="entra">Entra</button>
  <p class="nota">Su iPhone: prima tocca Condividi → <b>Aggiungi alla schermata Home</b>, apri l'app dall'icona e scrivi il codice lì.</p>
</main>
<script>
  const SERVIZIO = '__SERVIZIO__';
  let modo = 'trasf';
  const $ = (id) => document.getElementById(id);
  const pulito = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const esa = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const daBase64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

  function scegli(m) {
    modo = m;
    $('scelta-trasf').classList.toggle('attiva', m === 'trasf');
    $('scelta-pers').classList.toggle('attiva', m === 'pers');
    $('codice').placeholder = m === 'trasf' ? 'ABCD-EFGH' : 'XXXX-XXXX-XXXX';
    $('spiega').innerHTML = m === 'trasf'
      ? 'Avevi già l\\'app? Usa il <b>codice di trasferimento</b> che ti dà l\\'app vecchia: arrivano anche tutti i tuoi dati.'
      : 'Prima volta con l\\'app? Scrivi il tuo <b>codice personale</b>.';
  }
  $('scelta-trasf').onclick = () => scegli('trasf');
  $('scelta-pers').onclick = () => scegli('pers');

  async function chiama(indirizzo, corpo) {
    const r = await fetch(indirizzo, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.errore || 'Non riesco a collegarmi: serve internet.');
    return j;
  }

  /** Decifra il pacchetto dell'app vecchia con il codice di trasferimento */
  async function decifra(codice, p) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(codice), 'PBKDF2', false, ['deriveKey']);
    const chiave = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: daBase64(p.sale), iterations: 200000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const chiaro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: daBase64(p.iv) }, chiave, daBase64(p.dati));
    return JSON.parse(new TextDecoder().decode(chiaro));
  }

  async function entra() {
    const codice = pulito($('codice').value);
    $('errore').textContent = '';
    if (!codice) { $('errore').textContent = 'Scrivi il codice.'; return; }
    $('entra').disabled = true;
    try {
      let hash, chiave;
      if (modo === 'trasf') {
        const id = esa(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codice)));
        const { pacchetto } = await chiama(SERVIZIO + '/trasferimento/prendi', { id });
        const dati = await decifra(codice, pacchetto);
        // Tutti i dati dell'app vecchia, compresi accesso e chiave del telefono
        for (const [k, v] of Object.entries(dati)) if (k.startsWith('registroLavoro.')) localStorage.setItem(k, v);
        hash = JSON.parse(dati['registroLavoro.accesso'] || '{}').hash;
        chiave = dati['registroLavoro.chiaveTelefono'];
      } else {
        const j = await chiama(SERVIZIO + '/attiva', { codice, chiave: localStorage.getItem('registroLavoro.chiaveTelefono') || '', dispositivo: telefono() });
        localStorage.setItem('registroLavoro.accesso', JSON.stringify({ hash: j.hash, nome: j.nome, quando: new Date().toISOString() }));
        localStorage.setItem('registroLavoro.chiaveTelefono', j.chiave);
        hash = j.hash; chiave = j.chiave;
      }
      await chiama('/_porta/entra', { hash, chiave });
      location.replace('/');
    } catch (e) {
      $('errore').textContent = e.message;
      $('entra').disabled = false;
    }
  }

  function telefono() {
    const ua = navigator.userAgent;
    const s = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'PC Windows' : /Mac/.test(ua) ? 'Mac' : 'Dispositivo';
    const b = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\\//.test(ua) ? 'Edge' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'browser';
    const inst = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    return s + ' · ' + b + (inst ? ' · app installata' : '');
  }

  $('entra').onclick = entra;
  $('codice').addEventListener('keydown', (e) => { if (e.key === 'Enter') entra(); });
</script>
</body>
</html>`;
