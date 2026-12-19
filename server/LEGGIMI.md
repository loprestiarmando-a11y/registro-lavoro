# Servizio "codice legato al telefono"

`worker.js` è un piccolo servizio gratuito su Cloudflare Workers.
Fa in modo che ogni codice personale funzioni su **un solo telefono**.

- Al primo accesso il codice si lega al telefono che lo usa.
- Se lo stesso codice viene usato su un altro telefono, viene rifiutato.
- Nella pagina riservata (`/admin`, con password) vedi i colleghi e puoi **sbloccare** un telefono
  (es. quando un collega cambia telefono).
- Il servizio salva solo quale telefono usa ogni codice: **non vede i dati dell'app**
  (interventi, ferie, busta…), che restano sui telefoni.

L'elenco dei colleghi lo legge da `js/codici.js`: aggiungi e togli i colleghi lì, come sempre.

## Impostazioni del Worker su Cloudflare

| Tipo | Nome | Valore |
|---|---|---|
| KV namespace | `LEGAMI` | il KV creato per il servizio |
| Variabile (testo) | `URL_CODICI` | `https://loprestiarmando-a11y.github.io/registro-lavoro/js/codici.js` |
| Variabile (testo) | `ORIGINE_APP` | `https://loprestiarmando-a11y.github.io` |
| Segreto | `ADMIN_PASSWORD` | la password della pagina riservata (solo tua) |

Poi in `js/accesso.js` si scrive l'indirizzo del Worker in `URL_CONTROLLO`.
Se `URL_CONTROLLO` è vuoto, il controllo è spento e l'app funziona come prima.

## Se un collega cambia telefono

1. Sul telefono vecchio fa un backup (Impostazioni → Backup).
2. Tu apri la pagina riservata e premi **Sblocca** sul suo nome.
3. Sul telefono nuovo entra con il suo codice e fa "Ripristina da un backup".
