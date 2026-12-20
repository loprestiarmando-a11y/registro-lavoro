# Regole per questo progetto

Rispondi sempre in italiano. Spiega in modo semplice: l'utente non è un programmatore.

## Inizio sessione
- Se esiste `.claude/napkin.md`, leggilo prima di iniziare e non ripetere gli errori segnati lì.
- Se esiste `graphify-out/GRAPH_REPORT.md`, leggilo per capire com'è fatto il progetto prima di cercare nei file.
- Non lanciare `/graphify` da solo: lo lancia l'utente quando serve.

## Durante il lavoro
- Scrivi codice in stile Ponytail lite: minimo e semplice, niente funzioni o librerie non richieste.
- Prima di togliere una funzione esistente, chiedi conferma.
- Non salvare mai password, token o dati personali nei file del progetto.

## Fine sessione
- Se durante la sessione c'è stato un errore o una correzione dell'utente, aggiungi una riga breve in `.claude/napkin.md`: cosa è successo e come evitarlo.
- Quando capisci che servirebbe una skill (handoff, /graphify, napkin, grill-me o altre), dillo all'utente con il comando esatto da scrivere e lascia che sia lui a lanciarla. Esempi: chat lunga o lavoro a metà, proponi `handoff`; molti file cambiati o progetto cresciuto, proponi `/graphify .`; idea nuova da valutare, proponi `grill-me`.

## Git
- `.claude/napkin.md` e `graphify-out/` non vanno su GitHub: devono restare nel `.gitignore`.
