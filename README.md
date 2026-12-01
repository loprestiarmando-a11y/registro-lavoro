# Registro Lavoro

App personale per il telefono: turni della squadra, interventi su guasti,
trasferte, indennità di linea, reperibilità e riepilogo mensile.

- Funziona **anche senza campo**: dopo la prima apertura non serve internet.
- I dati restano **solo sul telefono** (nessun account, nessun server).
- Si installa sulla schermata Home come una normale app.

## File

| Cartella / file | Contenuto |
|---|---|
| `index.html` | La pagina dell'app |
| `css/style.css` | Grafica (tema scuro) |
| `js/` | Il codice, diviso per funzione (turni, interventi, storico, riepilogo, backup…) |
| `sw.js` | Service worker: funzionamento offline |
| `manifest.json`, `icons/` | Nome e icona per l'installazione |

## Aggiornare l'app

1. Modifica i file.
2. In `sw.js` aumenta `VERSIONE` (es. `'v2'` → `'v3'`).
3. Carica i file modificati su GitHub: il telefono si aggiorna da solo alla prossima apertura con il campo.
