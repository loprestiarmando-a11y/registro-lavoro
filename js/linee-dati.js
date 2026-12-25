/* =========================================================
   LINEE-DATI.JS – stazioni, chilometri e gallerie delle linee
   Copiati dai Fascicoli Linea pubblici di RFI (Milano) e
   ricontrollati a mano sui PDF. Niente numeri di telefono:
   il progetto su GitHub è pubblico.

   Ogni linea è divisa in "tratte": dentro una tratta i chilometri
   vanno sempre nello stesso verso. Dove la numerazione cambia
   (es. Vigevano 36,89 / 12,69) comincia un'altra tratta.

   punti:    [nome, km]   (null = km non scritto nel fascicolo)
   gallerie: [nome, dal km, al km]   (solo quelle elencate da RFI)
   prossima: edizione già uscita e ricontrollata, con gli stessi dati
   superata: true = su RFI c'è un'edizione più nuova, non ancora
             ricontrollata: l'app mostra l'avviso
   ========================================================= */

export const LINEE = [
  {
    numero: 22, nome: 'Rho – Magenta', circolare: '16/2026', dal: '20/07/2026',
    tratte: [
      { nome: 'Rho – Magenta', punti: [['Rho', 134.57], ['Pregnana Milanese', 131.03], ['Vittuone-Arluno', 126.20],
        ['Corbetta-Santo Stefano', 123.68], ['Magenta', 120.42]] },
    ],
  },
  {
    numero: 23, nome: 'Domodossola – Rho', circolare: '21/2026', dal: '10/09/2026', prossima: '28/2026, in vigore dal 04/01/2027',
    tratte: [
      { nome: 'Domodossola – Arona', punti: [['Domodossola', 55.54], ['Bivio Toce', 52.42], ['Bivio Valle', 47.67],
        ['Vogogna', 42.61], ['Premosello', 40.01], ['Cuzzago', 36.32], ['Mergozzo', 29.29], ['Verbania', 26.07],
        ['Baveno', 21.14], ['Stresa', 17.33], ['Belgirate', 11.16], ['Lesa', 8.92], ['Meina', 4.85], ['Arona', 0]],
        gallerie: [['Stresa', 16.587, 15.515], ['Faraggiana', 3.999, 2.816]] },
      { nome: 'Bivio Toce – Domo II', punti: [['Bivio Toce', 1.91], ['Domo II', 0]] },
      { nome: 'Domo II – Bivio Valle', punti: [['Domo II', 2.99], ['Bivio Valle', 0.14]] },
      { nome: 'Arona – Rho', punti: [['Arona', 50.55], ['Dormelletto', 46.51], ['Sesto Calende', 41.91], ['Vergiate', 36.33],
        ['Somma Lombardo', 32.41], ['Casorate Sempione', 29.67], ['Gallarate', 24.92], ['Busto Arsizio', 17.82],
        ['Legnano', 13.25], ['Canegrate', 10.25], ['Parabiago', 7.82], ['Vanzago', 2.93], ['Rho', null]] },
    ],
  },
  {
    numero: 25, nome: 'Milano – Chiasso', circolare: '29/2025', dal: '05/01/2026', prossima: '28/2026, in vigore dal 04/01/2027',
    tratte: [
      { nome: 'Milano Centrale – Chiasso (via Como)', punti: [['Milano Centrale', 0], ['Milano Greco Pirelli', 3.35],
        ['Sesto San Giovanni', 7.06], ['Monza', 11.93], ['Lissone', 16.34], ['Desio', 18.43], ['Seregno', 21.59],
        ['Camnago Lentate', 27.90], ['Carimate', 31.76], ['Cantù Cermenate', 34.17], ['Cucciago', 37.33],
        ['Bivio Rosales', 40.34], ['P.M. Albate', 41.67], ['Como Camerlata', 42.57], ['Como San Giovanni', 46.61],
        ['Chiasso', 50.76], ['Chiasso Smistamento', 53.70]],
        gallerie: [['Monte Olimpino 1', 47.963, 49.888]] },
      { nome: 'Bivio Rosales – Chiasso (Monte Olimpino 2)', punti: [['Bivio Rosales', 0.79], ['Chiasso', 9.50]],
        gallerie: [['Monte Olimpino 2', 1.568, 8.777]] },
      { nome: 'Milano Porta Garibaldi – Monza (linea Lecco)', punti: [['Milano Porta Garibaldi', 0], ['Bivio Mirabello', 2.08],
        ['Milano Greco Pirelli', 3.98], ['Sesto San Giovanni', 7.69], ['Monza', 12.57]],
        gallerie: [['Garibaldi – Mirabello', 0.110, 1.744]] },
    ],
  },
  {
    numero: 31, nome: 'Milano – Mortara', circolare: '35/2025', dal: '24/12/2025',
    tratte: [
      { nome: 'Milano Porta Genova – Vigevano', punti: [['Milano Porta Genova', 5.20], ['Milano San Cristoforo', 8.58],
        ['Corsico', 10.39], ['Cesano Boscone', 11.90], ['Trezzano sul Naviglio', 14.11], ['P.C. Gaggiano', 16.15],
        ['Gaggiano', 17.22], ['Albairate-Vermezzo', 23.04], ['Abbiategrasso', 26.30], ['Vigevano', 36.89]] },
      { nome: 'Vigevano – Mortara', punti: [['Vigevano', 12.69], ['Parona', 5.27], ['Mortara', 0]] },
    ],
  },
  {
    numero: 36, nome: 'Nodo di Milano', circolare: '16/2026', dal: '20/07/2026',
    tratte: [
      { nome: 'Certosa – Lambrate – Smistamento (Cintura/Merci)', punti: [['Milano Certosa', 12.74], ['Bivio Musocco', 11.61],
        ['Triplo Bivio Seveso', 7.91], ['P.M. Turro', 5.82], ['Milano Lambrate', 3.77], ['Milano Smistamento', 0]] },
      { nome: 'Triplo Bivio Seveso – Greco', punti: [['Triplo Bivio Seveso', 2.17], ['Milano Greco Pirelli', 0]] },
      { nome: 'Greco – Lambrate', punti: [['Milano Greco Pirelli', 7.65], ['P.M. Turro', 5.82], ['Milano Lambrate', 3.77]] },
      { nome: 'Smistamento – Pioltello (Merci)', punti: [['Milano Smistamento', 0], ['Pioltello Limito', 4.72]] },
      { nome: 'Garibaldi – Villapizzone (Cintura)', punti: [['Milano Porta Garibaldi', 4.28], ['P.M. Ghisolfa', 1.35],
        ['Milano Villapizzone', 0.83]] },
      { nome: 'Garibaldi – Certosa (linea Novara)', punti: [['Milano Porta Garibaldi', 0], ['P.M. Ghisolfa', 2.97],
        ['Milano Villapizzone', 3.48], ['Milano Certosa', 4.76]] },
      { nome: 'Lambrate – Rogoredo (Cintura)', punti: [['Milano Lambrate', 0], ['Milano Forlanini', 2.40], ['P.M. Trecca', 3.06],
        ['Rogoredo deviatoio ingresso', 4.02], ['Milano Rogoredo', 5.85]] },
      { nome: 'Rogoredo, binari esterni', punti: [['Rogoredo deviatoio ingresso', 4.02], ['Rogoredo binari esterni', 4.59],
        ['Rogoredo deviatoio uscita', 4.91]] },
      { nome: 'Rogoredo – San Cristoforo', punti: [['Milano Rogoredo', 0], ['Rogoredo deviatoio uscita', 1.93],
        ['Milano Scalo Romana (Porta Romana)', 2.87], ['Milano Tibaldi', 5.20], ['Milano Romolo', 6.63],
        ['Milano San Cristoforo', 9.84]] },
      { nome: 'Smistamento – Rogoredo (Merci)', punti: [['Milano Smistamento', 0], ['P.M. Trecca', 3.74], ['Milano Rogoredo', 6.51]] },
      { nome: 'Bovisa – Ghisolfa', punti: [['Milano Bovisa', 0], ['P.M. Ghisolfa', 0.97]] },
      { nome: 'Garibaldi – Turro (via Mirabello)', punti: [['Milano Porta Garibaldi', 0], ['Bivio Mirabello', 2.08], ['P.M. Turro', 2.93]],
        gallerie: [['Garibaldi – Mirabello', 0.110, 1.744]] },
      { nome: 'Certosa – Centrale (Viaggiatori)', punti: [['Milano Certosa', 8.52], ['Triplo Bivio Seveso', 3.69], ['Milano Centrale', 0]] },
      { nome: 'Centrale – Turro', punti: [['Milano Centrale', 0], ['P.M. Turro', 2.02]] },
      { nome: 'Lambrate – Pioltello (linea Venezia)', punti: [['Milano Lambrate', 3.79], ['Bivio Lambro', 6.24], ['Segrate', 9.90],
        ['Pioltello Limito', 12.31]] },
      { nome: 'Centrale – Rogoredo (linee Genova e Bologna)', punti: [['Milano Centrale', 0], ['Milano Lambrate', 3.79],
        ['Milano Rogoredo', 9.58]] },
    ],
  },
  {
    numero: 37, nome: 'Passante di Milano', circolare: '16/2026', dal: '20/07/2026',
    tratte: [
      { nome: 'Certosa – Rogoredo', punti: [['Milano Certosa', 13.31], ['Milano Villapizzone', 12.03], ['Milano Lancetti', 9.73],
        ['Milano Porta Garibaldi Passante', 8.41], ['Milano Repubblica', 7.32], ['Milano Porta Venezia', 6.37],
        ['Milano Dateo', 5.06], ['Milano Porta Vittoria', 3.90], ['Milano Rogoredo', 0.07]],
        gallerie: [['Passante', 11.391, 3.497]] },
      { nome: 'Bovisa – Lancetti', punti: [['Milano Bovisa', 1.91], ['Milano Lancetti', 0]],
        gallerie: [['Passante, ramo Bovisa', 1.195, 0]] },
      { nome: 'Porta Vittoria – Bivio Lambro', punti: [['Milano Porta Vittoria', 3.20], ['Milano Forlanini', 1.78], ['Bivio Lambro', 0]],
        gallerie: [['Passante, ramo Bivio Lambro', 3.20, 2.793]] },
      { nome: 'Bivio Lambro – Pioltello', punti: [['Bivio Lambro', 6.24], ['Segrate', 9.90], ['Pioltello Limito', 12.31]] },
    ],
  },
];
