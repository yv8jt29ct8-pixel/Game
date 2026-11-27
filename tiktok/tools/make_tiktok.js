const fs = require('fs');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, HeadingLevel, LevelFormat, BorderStyle, PageBreak, Footer, PageNumber, TableLayoutType
} = require('docx');

const FONT = 'Arial';
const NAVY = '1F2A44', CORAL = 'E8436A', SOFT = 'FDECEF', GREY = '5B6275', LINE = 'D9DCE3', MINT = 'E7F6F2';
const CONTENT = 9638; // A4 width 11906 minus 2 x 1134 margins

const t = (text, o = {}) => new TextRun({ text, font: FONT, ...o });
const p = (children, o = {}) => new Paragraph({ children: Array.isArray(children) ? children : [t(children)], spacing: { after: 120, line: 300 }, ...o });
const h1 = text => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [t(text)] });
const h2 = text => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [t(text)] });
const h3 = text => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [t(text)] });
const bullet = (children) => new Paragraph({ numbering: { reference: 'bullets', level: 0 }, children: Array.isArray(children) ? children : [t(children)], spacing: { after: 80, line: 290 } });
const check = (children) => new Paragraph({ numbering: { reference: 'checks', level: 0 }, children: Array.isArray(children) ? children : [t(children)], spacing: { after: 80, line: 290 } });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });

const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };
const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };

function cell(children, width, o = {}) {
  const kids = (Array.isArray(children) ? children : [children]).map(c => typeof c === 'string' ? p([t(c, { size: 20 })], { spacing: { after: 60, line: 276 } }) : c);
  return new TableCell({
    width: { size: width, type: WidthType.DXA }, borders: o.borders || borders,
    shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    margins: { top: 100, bottom: 100, left: 140, right: 140 }, children: kids
  });
}
function table(widths, rows, headerRow) {
  const trs = [];
  if (headerRow) trs.push(new TableRow({ tableHeader: true, children: headerRow.map((h, i) => cell([p([t(h, { bold: true, color: 'FFFFFF', size: 19 })], { spacing: { after: 0 } })], widths[i], { fill: NAVY })) }));
  rows.forEach((r, ri) => trs.push(new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, widths[i], { fill: ri % 2 ? 'F7F8FA' : undefined })) })));
  return new Table({ width: { size: CONTENT, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, rows: trs });
}
function box(title, lines, fill = SOFT, accent = CORAL) {
  const kids = [p([t(title, { bold: true, color: accent, size: 20 })], { spacing: { after: 80 } })];
  lines.forEach(l => kids.push(p(typeof l === 'string' ? [t(l, { size: 20 })] : l, { spacing: { after: 60, line: 280 } })));
  return new Table({
    width: { size: CONTENT, type: WidthType.DXA }, columnWidths: [CONTENT], layout: TableLayoutType.FIXED,
    rows: [new TableRow({ children: [new TableCell({
      width: { size: CONTENT, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, color: 'auto', fill },
      borders: { ...noBorders, left: { style: BorderStyle.SINGLE, size: 24, color: accent } },
      margins: { top: 140, bottom: 140, left: 220, right: 200 }, children: kids
    })] })]
  });
}
const gap = (after = 120) => new Paragraph({ children: [], spacing: { after } });
const label = text => p([t(text.toUpperCase(), { bold: true, color: CORAL, size: 17, characterSpacing: 30 })], { spacing: { before: 200, after: 60 }, keepNext: true });

/* ------------------------------ Inhalt ------------------------------ */
const videos = [
  {
    nr: 1, topic: 'Zinseszins', title: '50 € ab 18 schlagen 100 € ab 30',
    info: [['Ziel', 'Zeigen, dass früh anfangen wichtiger ist als viel Geld. Starker Einstieg in die Serie.'],
      ['Format', 'Talking Head mit großen Zahlen als Text-Overlay, Split-Screen „Person A / Person B“'],
      ['Länge', 'ca. 45 Sekunden'],
      ['Requisiten', 'Nichts nötig. Optional: Taschenrechner oder Notizblock in der Hand']],
    hook: 'Wer mit 18 jeden Monat 50 € anlegt, hat am Ende mehr als jemand, der mit 30 das Doppelte spart.',
    altHooks: ['Warten kostet dich in diesem Beispiel 15.000 €.', 'Die beste Zeit zum Anfangen war gestern. Die zweitbeste ist heute. Ich zeig dir, warum.'],
    scenes: [
      ['0–3 s', 'Nahaufnahme, direkter Blick in die Kamera. Overlay: „50 € ab 18 vs. 100 € ab 30“', 'Wer mit 18 jeden Monat 50 € anlegt, hat am Ende mehr als jemand, der mit 30 das Doppelte spart.'],
      ['3–10 s', 'Split-Screen. Links „Person A: 50 €/Monat ab 18“, rechts „Person B: 100 €/Monat ab 30“. Beide bis 67.', 'Person A fängt mit 18 an und legt jeden Monat 50 € an. Person B wartet bis 30 und legt dafür 100 € an. Beide bis zur Rente mit 67.'],
      ['10–18 s', 'Overlay „Eingezahlt“: A 29.400 €, B 44.400 €', 'Eingezahlt hat Person A nur 29.400 €. Person B zahlt 44.400 € ein, also 15.000 € mehr.'],
      ['18–30 s', 'Große Zahlen poppen auf: A ≈ 178.000 €, B ≈ 163.000 €. Kleiner Hinweis unten: „Annahme: 6 % pro Jahr“', 'Bei angenommenen 6 % Rendite pro Jahr hat Person A am Ende rund 178.000 €. Person B nur rund 163.000 €. Obwohl sie mehr eingezahlt hat.'],
      ['30–38 s', 'Kurzer Schnitt, Overlay: „Zinseszins = Zinsen auf Zinsen“', 'Das ist der Zinseszins. Deine Erträge bringen selbst wieder Erträge. Und dafür ist Zeit wichtiger als die Höhe des Betrags.'],
      ['38–45 s', 'Overlay: „Rechenbeispiel, keine Garantie“ + „Teil 1/5“', 'Wichtig: Das ist ein Rechenbeispiel, keine Garantie. Schreib in die Kommentare, mit wie viel Euro im Monat du anfangen würdest.']],
    cover: 'Warten kostet dich 15.000 € · Teil 1/5',
    caption: 'Früh anfangen schlägt viel Geld 💸 Rechenbeispiel mit 6 % pro Jahr, keine Garantie und keine Anlageberatung. #finanzen #geld #zinseszins #sparen #finanztipps #lernenmittiktok',
    pinned: 'Rechnung: monatliche Einzahlung, 6 % pro Jahr angenommen (0,5 % pro Monat), ohne Kosten, Steuern und Inflation. Echte Renditen schwanken stark, auch Verluste sind möglich.',
    facts: ['Ergebnisse: Person A 177.778 €, Person B 163.131 € (monatliche Verzinsung, 49 bzw. 37 Jahre).',
      '6 % pro Jahr ist eine Annahme. Sag im Video klar, dass es ein Beispiel ist.',
      'Kosten, Steuern und Inflation sind nicht eingerechnet. Real ist das Geld später weniger wert.']
  },
  {
    nr: 2, topic: 'Gehaltsabrechnung', title: 'Wo sind meine 730 €?',
    info: [['Ziel', 'Brutto und Netto verständlich machen. Sehr hohes Speicher- und Teilpotenzial.'],
      ['Format', 'Green Screen mit einer selbst gebauten Beispiel-Abrechnung, du zeigst auf die Zeilen'],
      ['Länge', 'ca. 55 Sekunden'],
      ['Requisiten', 'Beispiel-Abrechnung als Bild (keine echte mit deinen Daten!)']],
    hook: 'Du verdienst 2.500 € brutto, aber auf dem Konto landen nur rund 1.770 €? Ich zeig dir, wo der Rest hingeht.',
    altHooks: ['730 € weg, jeden Monat. Und das meiste davon kriegst du später wieder.', 'Niemand erklärt dir deine erste Gehaltsabrechnung. Also mach ich das jetzt.'],
    scenes: [
      ['0–4 s', 'Overlay groß: „2.500 € → 1.770 €?“, du schaust verwirrt auf das Handy', 'Du verdienst 2.500 € brutto, aber auf dem Konto landen nur rund 1.770 €? Ich zeig dir, wo der Rest hingeht.'],
      ['4–14 s', 'Green Screen: Beispiel-Abrechnung. Zeile „Rentenversicherung 232 €“ markieren', 'Der größte Posten ist die Rentenversicherung: rund 232 €. Daraus wird später deine gesetzliche Rente.'],
      ['14–24 s', 'Markieren: „Krankenversicherung ca. 219 €“ und „Pflegeversicherung 60 €“', 'Dann Krankenversicherung, etwa 219 €. Damit sind Arzt und Krankenhaus bezahlt. Pflegeversicherung 60 €. Wer über 23 ist und keine Kinder hat, zahlt da einen kleinen Zuschlag.'],
      ['24–30 s', 'Markieren: „Arbeitslosenversicherung 32 €“', 'Arbeitslosenversicherung: 32 €. Die zahlt, wenn du deinen Job verlierst.'],
      ['30–38 s', 'Markieren: „Lohnsteuer ca. 185 €“. Overlay: „Steuerklasse 1, keine Kinder, ohne Kirchensteuer“', 'Und rund 185 € Lohnsteuer. Damit finanziert der Staat Schulen, Straßen und so weiter.'],
      ['38–46 s', 'Overlay: „Dein Arbeitgeber zahlt noch mal fast genauso viel“', 'Was viele nicht wissen: Dein Arbeitgeber zahlt die Sozialabgaben noch mal fast genauso hoch obendrauf. Du kostest ihn also mehr als 2.500 €.'],
      ['46–55 s', 'Overlay: „Tipp: Steuererklärung!“ + „Teil 2/5“', 'Tipp: Wenn du nicht das ganze Jahr gearbeitet hast, mach eine Steuererklärung. Dann kriegst du oft Lohnsteuer zurück. Welcher Abzug hat dich am meisten überrascht?']],
    cover: 'Wo sind meine 730 €? · Teil 2/5',
    caption: 'Deine erste Gehaltsabrechnung erklärt 🧾 Beispielwerte 2026, Steuerklasse 1, keine Kinder, ohne Kirchensteuer. #gehalt #bruttonetto #finanzen #ausbildung #ersterjob #lernenmittiktok',
    pinned: 'Beispielwerte für 2026: Steuerklasse 1, kinderlos, über 23, ohne Kirchensteuer, durchschnittlicher Zusatzbeitrag der Krankenkasse. Deine eigenen Werte kannst du mit dem Lohnsteuerrechner des Bundesfinanzministeriums prüfen.',
    facts: ['Vor dem Dreh unbedingt mit einem aktuellen Brutto-Netto-Rechner gegenprüfen (z. B. bmf-steuerrechner.de). Die Lohnsteuer habe ich nur geschätzt.',
      'Sozialabgaben Arbeitnehmer 2026: Rente 9,3 %, Kranken 7,3 % + halber Zusatzbeitrag (Ø 2,9 %), Pflege 1,8 % + 0,6 % Kinderlosenzuschlag, Arbeitslosen 1,3 %.',
      'Der Zusatzbeitrag ist je Krankenkasse unterschiedlich. Darum im Video „ca.“ sagen.']
  },
  {
    nr: 3, topic: 'Scam-Warnung', title: '3 Sätze, bei denen du sofort wegklickst',
    info: [['Ziel', 'Vor Betrug schützen und Vertrauen aufbauen. Wird oft geteilt.'],
      ['Format', 'POV-Rollenspiel: Du spielst den „Finanz-Guru“ in den DMs (Sonnenbrille, übertrieben) und dich selbst'],
      ['Länge', 'ca. 50 Sekunden'],
      ['Requisiten', 'Sonnenbrille oder Cap für die Guru-Rolle, Handy']],
    hook: 'Wenn dir jemand einen dieser 3 Sätze schreibt, ist es fast sicher Betrug.',
    altHooks: ['So verlieren junge Leute auf TikTok und Instagram ihr Erspartes.', 'Ich hab mir angeschaut, wie Finanz-Scammer schreiben. Achte auf diese 3 Sätze.'],
    scenes: [
      ['0–3 s', 'Du direkt in die Kamera, ernst. Overlay: „3 Sätze = Betrug“', 'Wenn dir jemand einen dieser 3 Sätze schreibt, ist es fast sicher Betrug.'],
      ['3–13 s', 'Guru-Rolle mit Sonnenbrille: „Garantiert 10 % im Monat, Bro!“ Overlay: „Warnsignal 1“', 'Nummer 1: garantierte hohe Renditen. Seriöse Geldanlagen garantieren dir keine 10 % im Monat. Wer das verspricht, lügt.'],
      ['13–24 s', 'Guru: „Schreib mir auf WhatsApp, das Angebot gilt nur heute!“ Overlay: „Warnsignal 2“', 'Nummer 2: Zeitdruck und der Wechsel in private Chats wie WhatsApp oder Telegram. Du sollst nicht nachdenken und nicht nachfragen können.'],
      ['24–34 s', 'Guru: „Zahl einfach in Krypto oder mit Gutscheinkarten ein.“ Overlay: „Warnsignal 3“', 'Nummer 3: ungewöhnliche Zahlungswege wie Krypto oder Gutscheinkarten. Dieses Geld bekommst du fast nie zurück.'],
      ['34–43 s', 'Overlay: „Bonus: Vorsicht vor ‚Geld-zurück‘-Angeboten“', 'Und wenn du schon reingefallen bist: Vorsicht vor Leuten, die anbieten, dein Geld gegen Gebühr zurückzuholen. Das ist oft die zweite Masche.'],
      ['43–50 s', 'Overlay: „BaFin-Datenbank checken · Anzeige bei der Polizei“ + „Teil 3/5“', 'Prüf Anbieter in der Unternehmensdatenbank der BaFin und erstatte Anzeige, wenn es passiert ist. Schick das jemandem, der das wissen sollte.']],
    cover: 'Diese 3 Sätze = Betrug · Teil 3/5',
    caption: 'Finanz-Scams erkennen, bevor es zu spät ist 🚩 Schick das deinen Freunden. #scam #betrug #finanzen #krypto #geld #lernenmittiktok',
    pinned: 'Anbieter prüfen: Unternehmensdatenbank und Verbraucherwarnungen der BaFin (bafin.de). Hilfe und Beratung: Verbraucherzentrale (verbraucherzentrale.de). Im Ernstfall Anzeige bei der Polizei.',
    facts: ['Keine echten Firmen, Personen oder Accounts nennen oder zeigen. Bleib bei allgemeinen Beispielen.',
      'Formulier vorsichtig: „fast sicher Betrug“ oder „typisches Warnsignal“, nicht „ist immer Betrug“.']
  },
  {
    nr: 4, topic: 'Freistellungsauftrag', title: '1.000 € steuerfrei, und viele nutzen es nicht',
    info: [['Ziel', 'Konkreten Tipp geben, den man sofort umsetzen kann. Sehr gut zum Speichern.'],
      ['Format', 'Talking Head + Bildschirmaufnahme vom Menü in einer Banking-App (Marke unkenntlich machen)'],
      ['Länge', 'ca. 40 Sekunden'],
      ['Requisiten', 'Handy mit Banking- oder Broker-App, persönliche Daten verdecken']],
    hook: 'Bis zu 1.000 € Kapitalerträge im Jahr sind steuerfrei. Trotzdem zieht die Bank vielen erst mal Steuern ab.',
    altHooks: ['Dieser 2-Minuten-Klick spart dir bis zu 264 € Steuern im Jahr.', 'Hast du das schon in deiner Banking-App eingestellt?'],
    scenes: [
      ['0–4 s', 'Overlay: „1.000 € steuerfrei?“', 'Bis zu 1.000 € Kapitalerträge im Jahr sind steuerfrei. Trotzdem zieht die Bank vielen erst mal Steuern ab.'],
      ['4–13 s', 'Overlay: „Sparerpauschbetrag: 1.000 € pro Person“', 'Das nennt sich Sparerpauschbetrag. Zinsen, Dividenden und Kursgewinne sind bis 1.000 € pro Jahr und Person steuerfrei.'],
      ['13–22 s', 'Overlay: „Ohne Freistellungsauftrag: rund 264 € weg“', 'Aber nur, wenn du deiner Bank einen Freistellungsauftrag gibst. Sonst zieht sie direkt rund 26 % ab. Bei 1.000 € Zinsen sind das etwa 264 €.'],
      ['22–32 s', 'Bildschirmaufnahme: Menü „Steuern“ → „Freistellungsauftrag“ (Marke unkenntlich)', 'So geht’s: In der App unter Steuern den Freistellungsauftrag einrichten. Hast du mehrere Banken, teilst du die 1.000 € auf, insgesamt nicht mehr.'],
      ['32–40 s', 'Overlay: „Schon zu viel gezahlt? → Steuererklärung“ + „Teil 4/5“', 'Und wenn schon zu viel abgezogen wurde, holst du es dir über die Steuererklärung zurück. Hast du schon einen gestellt? Ja oder Nein in die Kommentare.']],
    cover: '1.000 € steuerfrei · Teil 4/5',
    caption: 'Freistellungsauftrag in 2 Minuten erklärt 🏦 Keine Steuerberatung, nur Grundlagen. #steuern #freistellungsauftrag #finanzen #sparen #geld #lernenmittiktok',
    pinned: 'Sparerpauschbetrag: 1.000 € pro Person und Jahr (2.000 € bei zusammen veranlagten Ehepaaren). Ohne Freistellungsauftrag: 25 % Abgeltungsteuer plus 5,5 % Soli darauf, ggf. Kirchensteuer.',
    facts: ['Rechnung: 1.000 € × 25 % × 1,055 = 263,75 € (ohne Kirchensteuer).',
      'Beispiel bewusst mit Zinsen, weil bei Aktien-ETFs zusätzlich eine Teilfreistellung von 30 % gilt. Das würde das Video zu kompliziert machen.',
      'Keine echte Bank-App mit Logo zeigen, sonst wirkt es wie Werbung.']
  },
  {
    nr: 5, topic: 'Notgroschen', title: 'Bevor du einen Euro investierst',
    info: [['Ziel', 'Grundlage für alles Weitere. Starker Abschluss der Staffel mit Frage an die Community.'],
      ['Format', 'Listen-Video mit 3 Fragen (Wie viel? Wo? Wie aufbauen?), schnelle Schnitte'],
      ['Länge', 'ca. 50 Sekunden'],
      ['Requisiten', 'Optional: Sparschwein oder Briefumschlag als visueller Gag am Anfang']],
    hook: 'Bevor du einen einzigen Euro investierst, brauchst du das hier.',
    altHooks: ['Handy kaputt, Auto kaputt, Kaution fällig. Hast du dafür Geld?', 'Der langweiligste Finanztipp ist der wichtigste.'],
    scenes: [
      ['0–3 s', 'Du hältst ein Sparschwein hoch. Overlay: „Erst das, dann investieren“', 'Bevor du einen einzigen Euro investierst, brauchst du das hier.'],
      ['3–10 s', 'Overlay: „Notgroschen“. Schnelle Einblendungen: kaputtes Handy, Autowerkstatt, Kaution', 'Einen Notgroschen. Geld für alles, was plötzlich kommt: Handy kaputt, Autoreparatur, Kaution für die neue Wohnung.'],
      ['10–22 s', 'Overlay: „Wie viel? 3–6 Monatsausgaben“ + Beispiel „1.200 € Ausgaben → 3.600–7.200 €“', 'Wie viel? Drei bis sechs Monatsausgaben, nicht Monatsgehälter. Gibst du 1.200 € im Monat aus, sind das 3.600 bis 7.200 €.'],
      ['22–34 s', 'Overlay: „Wo? Tagesgeld, getrennt vom Girokonto“ + „Einlagensicherung bis 100.000 €“', 'Wo? Auf einem Tagesgeldkonto, getrennt vom Girokonto, damit du es nicht aus Versehen ausgibst. Bis 100.000 € pro Person und Bank ist es in der EU gesetzlich abgesichert.'],
      ['34–42 s', 'Overlay: „Nicht in Aktien oder Krypto!“', 'Nicht in Aktien oder Krypto. Die können genau dann im Minus sein, wenn du das Geld brauchst.'],
      ['42–50 s', 'Overlay: „Dauerauftrag direkt nach Gehaltseingang“ + „Teil 5/5“', 'Aufbauen: Dauerauftrag direkt nach dem Gehaltseingang, auch wenn es nur 50 € sind. Das war Teil 5. Welches Thema soll in die nächste Staffel?']],
    cover: 'Erst das, dann investieren · Teil 5/5',
    caption: 'Der langweiligste und wichtigste Finanztipp 🐷 Notgroschen erklärt. #notgroschen #sparen #finanzen #tagesgeld #geld #lernenmittiktok',
    pinned: 'Faustregel: 3–6 Monatsausgaben als Notgroschen. Gesetzliche Einlagensicherung in der EU: bis 100.000 € pro Person und Bank.',
    facts: ['3–6 Monatsausgaben ist eine verbreitete Faustregel, keine feste Vorschrift. So formulieren.',
      'Einlagensicherung 100.000 € gilt pro Person und pro Bank, für Banken mit Sitz in der EU.']
  }
];

/* ------------------------------ Aufbau ------------------------------ */
const body = [];

// Titelseite
body.push(new Paragraph({ children: [t('TIKTOK-SERIE · 5 DREHFERTIGE SKRIPTE', { bold: true, color: CORAL, size: 20, characterSpacing: 40 })], spacing: { before: 1800, after: 200 }, keepNext: true }));
body.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [t('Was dir in der Schule keiner über Geld erklärt hat')] }));
body.push(p([t('Hook, Szenenplan, Sprechtext, Caption und Faktencheck für jedes Video. Zum direkten Drehen.', { size: 26, color: GREY })], { spacing: { after: 480, line: 340 } }));
body.push(table([2600, 7038], [
  ['Zielgruppe', '16 bis 25 Jahre: Schüler, Azubis, Studis und Leute im ersten Job (Annahme, bitte anpassen)'],
  ['Videolänge', '40 bis 55 Sekunden, Hochformat 9:16'],
  ['Serie', '5 Teile, jeweils mit „Teil X/5“ im Cover und in einer TikTok-Playlist gesammelt'],
  ['Ton', 'Locker, ehrlich, ohne Hype. Du erklärst, du empfiehlst keine konkreten Produkte.']
]));
body.push(gap(360));
body.push(box('Wichtig vor dem Dreh', [
  'Jedes Skript hat einen Faktencheck. Prüf die Zahlen kurz, bevor du drehst, besonders bei Teil 2 (Gehalt), weil sich Beiträge und Steuern jedes Jahr ändern.',
  'Alle Inhalte sind Bildung, keine Anlage- oder Steuerberatung. Blende das in jedem Video kurz ein.'
]));
body.push(pageBreak());

// Plan + Produktionstipps
body.push(h1('Posting-Plan'));
body.push(p('Ein Rhythmus von drei Videos pro Woche hält die Serie im Gespräch, ohne dass du dich verbrennst. Die Reihenfolge baut aufeinander auf: Erst Motivation, dann Alltag, dann Schutz, dann konkrete Tipps.'));
body.push(table([900, 2700, 3638, 2400], videos.map(v => [String(v.nr), v.topic, v.title, ['Mo', 'Mi', 'Fr', 'Mo', 'Mi'][v.nr - 1] + ', Woche ' + (v.nr <= 3 ? 1 : 2)]), ['Teil', 'Thema', 'Titel', 'Posten']));
body.push(gap(200));
body.push(h1('So holst du das Maximum raus'));
[
  [t('Hook in 1 bis 2 Sekunden: ', { bold: true }), t('Der erste Satz entscheidet. Sprich ihn sofort, ohne „Hey Leute“.')],
  [t('Text-Overlays und Untertitel: ', { bold: true }), t('Viele schauen ohne Ton. Die wichtigste Zahl gehört groß ins Bild.')],
  [t('Schnelle Schnitte: ', { bold: true }), t('Alle 2 bis 4 Sekunden ein neuer Bildausschnitt oder ein neues Overlay hält die Wiedergabedauer hoch.')],
  [t('Eine Frage am Ende: ', { bold: true }), t('Jedes Skript endet mit einer Frage an die Zuschauer. Kommentare pushen die Reichweite.')],
  [t('Kommentare beantworten: ', { bold: true }), t('Gute Fragen mit „Mit Video antworten“ beantworten. Das sind deine nächsten Videoideen.')],
  [t('Angepinnter Kommentar: ', { bold: true }), t('Pinne die Quellen aus dem Skript an. Das schafft Vertrauen.')],
  [t('Mehrfach nutzen: ', { bold: true }), t('Die gleichen Videos auch als Instagram Reels und YouTube Shorts posten.')]
].forEach(b => body.push(bullet(b)));

// Videos
videos.forEach(v => {
  body.push(pageBreak());
  body.push(p([t(`TEIL ${v.nr}/5 · ${v.topic.toUpperCase()}`, { bold: true, color: CORAL, size: 18, characterSpacing: 30 })], { spacing: { after: 60 } }));
  body.push(h1(v.title));
  body.push(table([2200, 7438], v.info));
  body.push(label('Hook (die ersten 2 Sekunden)'));
  body.push(box('Haupt-Hook', [[t('„' + v.hook + '“', { size: 24, bold: true, color: NAVY })]], SOFT, CORAL));
  body.push(gap(80));
  body.push(p([t('Alternativen zum Testen:', { bold: true, size: 20 })], { spacing: { after: 60 } }));
  v.altHooks.forEach(a => body.push(bullet([t('„' + a + '“', { size: 20 })])));
  body.push(label('Szenenplan'));
  body.push(table([1000, 3500, 5138], v.scenes.map(s => [
    [p([t(s[0], { bold: true, size: 19, color: CORAL })], { spacing: { after: 0 } })], s[1], s[2]
  ]), ['Zeit', 'Bild & Text-Overlay', 'Sprechtext']));
  body.push(label('Zum Posten'));
  body.push(table([2600, 7038], [
    ['Cover-Text', v.cover],
    ['Caption', v.caption],
    ['Angepinnter Kommentar', v.pinned],
    ['Einblendung', '„Keine Anlageberatung. Nur Bildung.“ (klein, 2 bis 3 Sekunden)']
  ]));
  body.push(gap(160));
  body.push(box('Faktencheck vor dem Dreh', v.facts.map(f => [t('✓  ', { bold: true, color: '1E8A6E', size: 20 }), t(f, { size: 20 })]), MINT, '1E8A6E'));
});

// Checkliste
body.push(pageBreak());
body.push(h1('Checkliste vor jedem Post'));
body.push(p('Finanz-Content steht in Deutschland unter besonderer Beobachtung. Mit diesen Punkten bist du auf der sicheren Seite (kein Ersatz für Rechtsberatung).'));
[
  'Ich erkläre, wie etwas funktioniert, und sage nicht „kauft Aktie X“ oder „investiert in Coin Y“.',
  'Ich verspreche keine Renditen und sage bei Beispielen dazu, dass es keine Garantie ist.',
  'Die Einblendung „Keine Anlageberatung“ ist drin.',
  'Wenn ich einen Affiliate-Link, Code oder eine Kooperation habe: als „Werbung“ markiert und den Schalter für Branded Content bei TikTok aktiviert.',
  'Keine echte Gehaltsabrechnung, kein Kontostand und keine persönlichen Daten sichtbar.',
  'Keine echten Firmen, Apps oder Personen als Betrüger dargestellt.',
  'Zahlen geprüft und Quellen im angepinnten Kommentar.'
].forEach(c => body.push(check(c)));
body.push(gap(200));
body.push(h1('Woran du Erfolg misst'));
body.push(table([3000, 6638], [
  ['Wiedergabedauer', 'Wie viel vom Video im Schnitt gesehen wird. Fällt sie früh ab, ist der Hook zu schwach.'],
  ['Speicherungen', 'Das stärkste Signal bei Erklär-Videos. Ziel: Leute sollen das Video „für später“ speichern.'],
  ['Geteilt', 'Besonders bei Teil 3 (Scams) wichtig. Darum die Aufforderung „Schick das jemandem“.'],
  ['Kommentare', 'Zeigen, welche Themen deine Zuschauer wirklich interessieren. Daraus wird Staffel 2.']
], ['Kennzahl', 'Was sie dir sagt']));

/* ------------------------------ Dokument ------------------------------ */
const doc = new Document({
  creator: 'TikTok-Serie', title: 'Was dir in der Schule keiner über Geld erklärt hat',
  styles: {
    default: { document: { run: { font: FONT, size: 22, color: '23283A' } } },
    paragraphStyles: [
      { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: FONT, size: 56, bold: true, color: NAVY }, paragraph: { spacing: { before: 120, after: 280 }, keepNext: true } },
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 40, bold: true, color: NAVY }, paragraph: { spacing: { before: 120, after: 200 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 28, bold: true, color: NAVY }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 24, bold: true, color: NAVY }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 2 } }
    ]
  },
  numbering: { config: [
    { reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } }, run: { color: CORAL } } }] },
    { reference: 'checks', levels: [{ level: 0, format: LevelFormat.BULLET, text: '☐', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 440, hanging: 340 } }, run: { color: NAVY } } }] }
  ] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [
      t('Was dir in der Schule keiner über Geld erklärt hat  ·  Seite ', { size: 16, color: GREY }),
      new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: GREY })
    ] })] }) },
    children: body
  }]
});

const out = process.argv[2];
Packer.toBuffer(doc).then(buf => { fs.writeFileSync(out, buf); console.log('written', out, buf.length); });
