/* =========================================================
   PORTINAIO.JS – avvio del sito nuovo su Cloudflare Workers
   Il portinaio vero è in functions/_middleware.js: qui gli passo
   le richieste e, se lascia passare, consegno il file dell'app.
   La configurazione è in wrangler.jsonc.
   ========================================================= */

import { onRequest } from '../functions/_middleware.js';

export default {
  fetch(request, env) {
    return onRequest({ request, env, next: () => env.ASSETS.fetch(request) });
  },
};
