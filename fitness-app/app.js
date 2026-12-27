'use strict';

/* ---------- Daten ----------
   Alles liegt in einem Objekt und wird nur auf diesem Gerät gespeichert.
   Jede Übung gibt es einmal; Trainingstage merken sich nur ihre ID. */

const SPEICHER = 'fitness-daten-v1';

// Spalten für die Körperwerte. Die festen gibt es immer, eigene kommen dazu.
const FESTE_SPALTEN = [
  { id: 'gewicht', name: 'Gewicht', einheit: 'kg', an: true },
  { id: 'schlaf', name: 'Schlaf', einheit: 'Std.', an: true },
  { id: 'kalorien', name: 'Kalorien', einheit: 'kcal', an: true },
  { id: 'wasser', name: 'Wasser', einheit: 'Liter', an: false },
];

const leer = () => ({
  version: 1,
  categories: [],
  exercises: [],
  splits: [],
  workouts: [],
  draft: null,          // laufendes Training
  restSeconds: 90,
  modus: 'aufbau',    // allgemeiner Trainingsmodus
  splitId: '',        // aktueller Split, leer = alle
  spalten: FESTE_SPALTEN.map((s) => ({ ...s })),
  koerper: [],          // { datum: 'JJJJ-MM-TT', werte: { spaltenId: Zahl } }
  ungesichert: 0,
});

const SCHRITTE = [0.5, 1, 1.25, 2, 2.5, 5, 10];
const MODI = {
  kraft: { name: 'Kraft', von: 4, bis: 6 },
  aufbau: { name: 'Muskelaufbau', von: 8, bis: 12 },
  ausdauer: { name: 'Kraftausdauer', von: 15, bis: 20 },
};
const modusText = (k) => `${MODI[k].name} (${MODI[k].von}–${MODI[k].bis} Wdh.)`;
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Ein Ziel je Übung, z. B. { w: 80, r: 6, bis: '2027-06-30', notiz: '' }.
function pruefeZiel(z) {
  if (!z || typeof z !== 'object') return null;
  const zahl = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
  const ziel = {
    w: zahl(z.w), r: Math.round(zahl(z.r)),
    bis: /^\d{4}-\d{2}-\d{2}$/.test(z.bis) ? z.bis : '',
    notiz: String(z.notiz ?? '').slice(0, 200),
  };
  return ziel.w || ziel.r || ziel.notiz ? ziel : null;
}

// Prüft geladene oder importierte Daten und übernimmt nur, was passt.
function pruefe(roh) {
  if (!roh || roh.version !== 1 || !Array.isArray(roh.exercises) ||
      !Array.isArray(roh.splits) || !Array.isArray(roh.workouts) || !Array.isArray(roh.categories)) {
    throw new Error('Das ist keine Sicherung dieser App.');
  }
  const text = (v) => String(v ?? '').slice(0, 100);
  const id = (v) => String(v ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
  const zahl = (v) => (Number.isFinite(+v) && +v >= 0 ? +v : 0);
  const liste = (v) => (Array.isArray(v) ? v : []);
  const eingabe = (v) => String(v ?? '').replace(/[^0-9.,]/g, '').slice(0, 7);

  const d = leer();
  d.categories = roh.categories.map((c) => ({ id: id(c.id), name: text(c.name) }));
  d.exercises = roh.exercises.map((e) => ({
    id: id(e.id), name: text(e.name), categoryId: id(e.categoryId), note: String(e.note ?? '').slice(0, 300), step: SCHRITTE.includes(+e.step) ? +e.step : 2.5, bw: !!e.bw, modus: MODI[e.modus] ? e.modus : '',
    aus: !!e.aus, ziel: pruefeZiel(e.ziel),
    defaultSets: Math.min(20, Math.max(1, Math.round(zahl(e.defaultSets)) || 3)),
  }));
  d.splits = roh.splits.map((s) => ({
    id: id(s.id), name: text(s.name),
    days: liste(s.days).map((t) => ({ id: id(t.id), name: text(t.name), exerciseIds: liste(t.exerciseIds).map(id) })),
  }));
  d.workouts = roh.workouts.map((w) => ({
    id: id(w.id), date: text(w.date), dayId: id(w.dayId), dayName: text(w.dayName),
    entries: liste(w.entries).map((en) => ({
      exerciseId: id(en.exerciseId),
      plan: Math.min(50, Math.round(zahl(en.plan))),
      modus: MODI[en.modus] ? en.modus : '',
      sets: liste(en.sets).map((s) => ({ w: zahl(s.w), r: zahl(s.r) })),
    })),
  }));
  if (roh.draft) {
    d.draft = {
      dayId: id(roh.draft.dayId), dayName: text(roh.draft.dayName), date: text(roh.draft.date), zuletzt: text(roh.draft.zuletzt),
      items: liste(roh.draft.items).map((it) => ({
        exerciseId: id(it.exerciseId),
        skip: !!it.skip, modus: MODI[it.modus] ? it.modus : '',
        sets: liste(it.sets).map((s) => ({ w: eingabe(s.w), r: eingabe(s.r), done: !!s.done })),
      })),
    };
  }
  d.restSeconds = Math.min(600, Math.max(15, zahl(roh.restSeconds) || 90));
  d.ungesichert = Math.round(zahl(roh.ungesichert));
  d.modus = MODI[roh.modus] ? roh.modus : 'aufbau';
  d.splitId = id(roh.splitId);
  const gelesen = liste(roh.spalten).map((s) => ({ id: id(s.id), name: text(s.name).slice(0, 30), einheit: text(s.einheit).slice(0, 10), an: !!s.an }));
  d.spalten = [
    ...d.spalten.map((fest) => ({ ...fest, an: gelesen.find((s) => s.id === fest.id)?.an ?? fest.an })),
    ...gelesen.filter((s) => s.id && s.name && !FESTE_SPALTEN.some((f) => f.id === s.id)),
  ];
  d.koerper = liste(roh.koerper)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k?.datum))
    .map((k) => ({
      datum: k.datum,
      werte: Object.fromEntries(d.spalten.filter((s) => Number.isFinite(k.werte?.[s.id]) && k.werte[s.id] >= 0).map((s) => [s.id, k.werte[s.id]])),
    }));
  return d;
}

function lade() {
  const text = localStorage.getItem(SPEICHER);
  if (!text) return leer();
  try {
    return pruefe(JSON.parse(text));
  } catch (fehler) {
    // Nichts überschreiben, ohne eine Kopie zu behalten.
    localStorage.setItem(`${SPEICHER}-defekt-${Date.now()}`, text);
    return leer();
  }
}

let daten = lade();

function speichere() {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(daten));
  } catch (fehler) {
    melde('Speichern fehlgeschlagen', 'Der Speicher ist voll oder gesperrt. Bitte exportiere deine Daten.');
  }
}

/* ---------- Hilfen ---------- */

const $ = (auswahl) => document.querySelector(auswahl);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const alsZahl = (s) => {
  const n = parseFloat(String(s).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const zeige = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const datum = (iso) => new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
const nachName = (a, b) => a.name.localeCompare(b.name, 'de');

const uebung = (id) => daten.exercises.find((e) => e.id === id);
const kategorie = (id) => daten.categories.find((c) => c.id === id);
const alleTage = () => daten.splits.flatMap((s) => s.days.map((t) => ({ ...t, split: s })));
const findeTag = (id) => daten.splits.flatMap((s) => s.days).find((t) => t.id === id);
const tageMit = (uebungId) => alleTage().filter((t) => t.exerciseIds.includes(uebungId));
const sichtbare = () => daten.exercises.filter((e) => !e.aus);

// Alle Trainings, in denen diese Übung vorkam, ältestes zuerst.
function verlauf(uebungId) {
  return daten.workouts
    .flatMap((w) => w.entries.filter((e) => e.exerciseId === uebungId).map((e) => ({ workout: w, sets: e.sets, plan: e.plan, modus: e.modus })))
    .sort((a, b) => a.workout.date.localeCompare(b.workout.date));
}

const HANTEL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/></svg>';
// Bei Körpergewichtsübungen zählt das Gewicht nur als Zusatz.
const einSatz = (s, bw) => (bw ? `${s.w ? `+${zeige(s.w)} kg × ` : ''}${s.r}${s.w ? '' : ' Wdh.'}` : `${zeige(s.w)} kg × ${s.r}`);
const satzText = (sets, bw) => sets.map((s) => einSatz(s, bw)).join(' · ');
const modusVon = (e) => e.modus || daten.modus;
const letztesMal = (id) => verlauf(id).at(-1);
// Passen die Wiederholungen vom letzten Mal nicht zum Modus, schlägt die App ein anderes Gewicht vor.
function vorschlag(e, it) {
  const bereich = MODI[it.modus || modusVon(e)];
  const letzte = letztesMal(e.id);
  if (e.bw || !letzte) return null;
  const gewicht = Math.max(...letzte.sets.map((s) => s.w));
  const wdh = Math.max(...letzte.sets.filter((s) => s.w === gewicht).map((s) => s.r));
  const senken = wdh < bereich.von;
  if (!gewicht || (!senken && wdh <= bereich.bis)) return null;
  const neu = Math.round((gewicht + (senken ? -1 : 1) * (e.step || 2.5)) * 100) / 100;
  if (neu <= 0 || !it.sets.some((s) => !s.done && alsZahl(s.w) === gewicht)) return null;
  return { alt: gewicht, neu, wdh, senken };
}
function zielText(e) {
  const z = e.ziel;
  if (!z) return '';
  const werte = z.w && z.r ? `${zeige(z.w)} kg × ${z.r}` : z.w ? `${zeige(z.w)} kg` : z.r ? `${z.r} Wdh.` : '';
  return [werte, z.bis ? `bis ${datum(z.bis)}` : '', z.notiz].filter(Boolean).join(' · ');
}
const zielZeile = (e) => (e.ziel ? `<p class="ziel">🎯 Ziel: ${esc(zielText(e))}</p>` : '');
const neuerPosten = (id) => {
  const letzte = letztesMal(id);
  return {
    exerciseId: id,
    modus: modusVon(uebung(id)),
    sets: letzte
      // Offen gebliebene Sätze zählen mit und bekommen die letzten Werte.
      ? Array.from({ length: Math.max(letzte.plan || 0, letzte.sets.length) }, (_, j) => {
        const s = letzte.sets[j] || letzte.sets.at(-1);
        return { w: zeige(s.w), r: String(s.r), done: false };
      })
      : Array.from({ length: uebung(id).defaultSets }, () => ({ w: '', r: '', done: false })),
  };
};
const VERGESSEN = 4 * 60 * 60 * 1000; // so lange ohne Eingabe gilt ein Training als vergessen
const vergessen = () => !!daten.draft && Date.now() - Date.parse(daten.draft.zuletzt || daten.draft.date) > VERGESSEN;
const unrealistisch = (s) => alsZahl(s.w) > 500 || alsZahl(s.r) > 100;
// Ein geändertes Gewicht gilt auch für die folgenden offenen Sätze, die leer waren oder gleich.
// Wiederholungen nur beim allerersten Mal, weil sie sich sonst je Satz unterscheiden.
function setzeWert(it, j, feld, wert) {
  const alt = it.sets[j][feld];
  it.sets[j][feld] = wert;
  // Wer einen schon abgehakten Satz korrigiert, ändert nur diesen.
  if (it.sets[j].done) return;
  if (feld === 'r' && verlauf(it.exerciseId).length) return;
  it.sets.slice(j + 1).forEach((s) => { if (!s.done && (s[feld] === '' || s[feld] === alt)) s[feld] = wert; });
}
const defekteKopien = () => Object.keys(localStorage).filter((k) => k.startsWith(`${SPEICHER}-defekt`)).sort();

/* ---------- Dialoge (eigene, mit großen Knöpfen) ---------- */

function dialog({ titel, inhalt = '', ok = 'OK', abbrechen = 'Abbrechen', gefahr = false, pruefen = null }) {
  const d = $('#dialog');
  d.innerHTML = `<form method="dialog">
      <h2>${esc(titel)}</h2>${inhalt}
      <div class="knoepfe">
        ${abbrechen ? `<button type="button" data-zu>${esc(abbrechen)}</button>` : ''}
        <button value="ok" class="${gefahr ? 'gefahr' : 'haupt'}">${esc(ok)}</button>
      </div>
    </form>`;
  d.returnValue = '';
  d.querySelector('[data-zu]')?.addEventListener('click', () => d.close(''));
  d.querySelector('form').addEventListener('submit', (ereignis) => {
    const fehler = pruefen?.();
    if (!fehler) return;
    ereignis.preventDefault();
    d.querySelector('.fehler').textContent = fehler;
  });
  d.showModal();
  return new Promise((fertig) => d.addEventListener('close', () => fertig(d.returnValue === 'ok'), { once: true }));
}

const melde = (titel, text) => dialog({ titel, inhalt: `<p>${esc(text)}</p>`, abbrechen: '' });
const frage = (titel, text, ok, gefahr = false) => dialog({ titel, inhalt: `<p>${esc(text)}</p>`, ok, gefahr });

// Meldung oben, die von selbst verschwindet.
function kurzMelden(html) {
  const b = $('#banner');
  b.innerHTML = html;
  b.hidden = false;
  clearTimeout(bannerTakt);
  bannerTakt = setTimeout(bannerZu, 3000);
}

async function legeUebungAn(categoryId = '') {
  const name = await frageName('Neue Übung', '', doppelt(null));
  if (!name) return null;
  const e = { id: neueId(), name, categoryId, defaultSets: 3, note: '', step: 2.5, bw: false, modus: '', aus: false, ziel: null };
  daten.exercises.push(e);
  speichere();
  return e;
}

// Übungen ankreuzen, neue direkt im selben Fenster anlegen.
async function waehleUebungen(titel, vergeben) {
  const gewaehlt = new Set();
  for (;;) {
    const frei = sichtbare().filter((e) => !vergeben.includes(e.id)).sort(nachName);
    let neu = false;
    const antwort = dialog({
      titel,
      inhalt: `<button type="button" class="breit" data-neu>+ Neue Übung</button>` + frei.map((e) => `<label class="wahl">
        <input type="checkbox" value="${e.id}" ${gewaehlt.has(e.id) ? 'checked' : ''}> <b>${esc(e.name)}</b>
        <span class="leise">${esc(kategorie(e.categoryId)?.name || '')}</span></label>`).join(''),
      ok: 'Hinzufügen',
    });
    const angekreuzt = () => [...$('#dialog').querySelectorAll('input:checked')].map((i) => i.value);
    $('#dialog [data-neu]').onclick = () => {
      neu = true;
      angekreuzt().forEach((id) => gewaehlt.add(id));
      $('#dialog').close('');
    };
    const ja = await antwort;
    if (!neu) return ja ? angekreuzt() : [];
    const e = await legeUebungAn();
    if (e) gewaehlt.add(e.id);
  }
}

async function frageName(titel, wert = '', pruefen = null) {
  const ja = await dialog({
    titel,
    inhalt: `<input id="d-name" maxlength="100" autocomplete="off" value="${esc(wert)}" aria-label="Name">
      <p class="fehler" role="alert"></p>`,
    ok: 'Speichern',
    pruefen: pruefen && (() => pruefen($('#d-name').value.trim())),
  });
  const name = $('#d-name').value.trim();
  return ja && name ? name : null;
}

// „Bank-Drücken“, „bankdrücken “ und „Bankdrücken“ gelten als dieselbe Übung.
const vergleichsName = (name) => name.normalize('NFC').toLocaleLowerCase('de').replace(/[\s\-_.]+/g, '');

const doppelt = (eigeneId) => (name) => {
  const andere = daten.exercises.find((e) => e.id !== eigeneId && vergleichsName(e.name) === vergleichsName(name));
  return andere ? `„${andere.name}“ gibt es schon${andere.aus ? ' (ausgeblendet)' : ''}.` : '';
};

/* ---------- Ansichten ---------- */

const ort = { tab: 'start', uebungId: null, tagId: null, filter: '', anzahl: 10, kDatum: '', kEingabe: {}, kSpalten: false, offen: '', satz: null, mehr: false, einstellung: false, kopie: null, teil: 'uebungen', auswahl: '' };

function zeichne() {
  const ansichten = { start: ansichtStart, training: ansichtTraining, uebungen: ansichtUebungen, splits: ansichtSplits, koerper: ansichtKoerper, auswertung: ansichtAuswertung, einstellungen: ansichtEinstellungen };
  $('#ansicht').innerHTML = ansichten[ort.tab]();
  document.body.classList.toggle('im-training', (ort.tab === 'training' && !!daten.draft) || !!ort.kopie);
  document.querySelectorAll('#leiste button').forEach((b) => b.classList.toggle('aktiv', b.dataset.id === (ort.tab === 'training' ? 'start' : ort.tab)));
  merkeZurueck();
}

/* Android hat eine eigene Zurück-Taste. Ohne Eintrag im Verlauf würde sie die App schließen. */
const ANDROID = /Android/.test(navigator.userAgent);
const unterseite = () => !!(ort.kopie || ort.uebungId || ort.tagId || ort.tab !== 'start');
function merkeZurueck() {
  if (ANDROID && unterseite() && !history.state?.unten) history.pushState({ unten: true }, '');
}
window.addEventListener('popstate', () => {
  if (!ANDROID) return;
  if (ort.kopie) ort.kopie = null;
  else if (ort.uebungId || ort.tagId) { ort.uebungId = null; ort.tagId = null; }
  else ort.tab = 'start';
  window.scrollTo(0, 0);
  zeichne();
});

// Der Tag nach dem zuletzt trainierten, im aktuellen Split (sonst in dem vom letzten Mal).
function naechsterTag() {
  const zuletzt = [...daten.workouts].sort((a, b) => b.date.localeCompare(a.date));
  const hat = (s, id) => s.days.some((t) => t.id === id);
  const mitUebungen = daten.splits.filter((s) => s.days.some((t) => t.exerciseIds.length));
  const split = mitUebungen.find((s) => s.id === daten.splitId)
    || mitUebungen.find((s) => hat(s, zuletzt[0]?.dayId))
    || mitUebungen[0];
  if (!split) return null;
  const vorher = zuletzt.find((w) => hat(split, w.dayId));
  const ab = split.days.findIndex((t) => t.id === vorher?.dayId) + 1;
  const tag = [...split.days.slice(ab), ...split.days.slice(0, ab)].find((t) => t.exerciseIds.length);
  return { tag, vorher };
}

function ansichtStart() {
  const vorschlagTag = naechsterTag();
  const neu = !daten.exercises.length && !daten.splits.length;
  const [aktion, titel, unten] = daten.draft ? ['los', 'Training fortsetzen', `${esc(daten.draft.dayName)} läuft gerade`]
    : vorschlagTag ? ['start', `${esc(vorschlagTag.tag.name)} starten`, vorschlagTag.vorher ? `Zuletzt: ${esc(vorschlagTag.vorher.dayName)} am ${datum(vorschlagTag.vorher.date)}` : 'Dein erster Tag']
      : ['einrichten', 'Ersten Trainingstag anlegen', 'In zwei Schritten: Name, dann Übungen'];
  return `<div class="start-seite"><blockquote class="zitat" lang="en">“I hated every minute of training, but I said: Don’t quit. Suffer now and live the rest of your life as a champion.”<cite>Muhammad Ali</cite></blockquote>
    ${defekteKopien().length ? `<div class="karte warnung"><b>Deine gespeicherten Daten konnten nicht gelesen werden.</b>
      <p>Eine Kopie ist aufbewahrt. Speichere sie als Datei, bevor du weitermachst.</p>
      <button class="breit haupt" data-act="defekt-speichern">Kopie speichern</button>
      <button class="breit" data-act="defekt-weg">Kopie löschen</button></div>` : ''}
    ${vergessen() ? `<div class="karte warnung"><b>Training vom ${datum(daten.draft.date)} ist noch offen</b>
      <p class="leise">${esc(daten.draft.dayName)} wurde nicht beendet.</p>
      <button class="breit" data-act="beenden">Speichern</button>
      <button class="breit leiser" data-act="verwerfen">Verwerfen</button></div>` : ''}
    <button class="start-knopf" data-act="${aktion}" ${aktion === 'start' ? `data-id="${vorschlagTag.tag.id}"` : ''}>
      ${HANTEL}
      <span>${titel}</span>
      <small>${unten}</small>
    </button>
    ${aktion === 'start' ? '<button class="breit" data-act="los">Anderen Tag wählen</button>' : ''}
    ${daten.ungesichert >= 5 ? `<div class="karte warnung"><b>Sichere deine Daten</b>
      <p class="leise">Neue Einträge sind noch nicht gesichert. Sie liegen nur auf diesem Gerät.</p>
      <button class="breit" data-act="export">Jetzt exportieren</button></div>` : ''}
    ${neu ? '<button class="breit leiser" data-act="beispiel">Beispiel zum Ausprobieren laden</button>' : ''}</div>`;
}

function ansichtTraining() {
  return daten.draft ? ansichtLaufend() : ansichtTagWahl();
}

function ansichtTagWahl() {
  const zurueck = '<button class="zurueck" data-act="tab" data-id="start">‹ Start</button>';
  if (!alleTage().length) {
    return `${zurueck}<h1>Training</h1>
      <button class="breit haupt" data-act="einrichten">Ersten Trainingstag anlegen</button>`;
  }
  let splits = daten.splits.filter((s) => s.days.length);
  const aktuell = splits.find((s) => s.id === daten.splitId);
  if (aktuell) splits = [aktuell];
  return `${zurueck}<h1>Was trainierst du?</h1>` + splits.map((s) => `
    <h2>${esc(s.name)}</h2>
    ${s.days.map((t) => `<button class="eintrag pfeil" data-act="start" data-id="${t.id}">${esc(t.name)}
      <small>${t.exerciseIds.length} ${t.exerciseIds.length === 1 ? 'Übung' : 'Übungen'}</small></button>`).join('')}
  `).join('');
}

// Griff zum Verschieben: festhalten und ziehen.
const griff = (name) => `<button class="griff" data-griff aria-label="${esc(name)} verschieben: halten und ziehen">⠿</button>`;

const istFertig = (it) => it.sets.every((s) => s.done);
const naechsteOffene = (ab = 0) => {
  const items = daten.draft.items;
  const reihe = [...items.slice(ab), ...items.slice(0, ab)];
  return reihe.find((it) => !it.skip && !istFertig(it))?.exerciseId;
};

function ansichtLaufend() {
  const training = daten.draft;
  const n = training.items.length;
  // Immer nur eine Übung ist aufgeklappt. 'zu' heißt: absichtlich keine.
  if (ort.offen !== 'zu' && !training.items.some((it) => it.exerciseId === ort.offen)) {
    ort.offen = naechsteOffene() || 'zu';
  }
  const karten = training.items.map((it, i) => {
    const e = uebung(it.exerciseId);
    const offen = it.exerciseId === ort.offen;
    const geschafft = it.sets.filter((s) => s.done).length;
    const modus = it.modus || modusVon(e);
    const stand = it.skip ? 'Heute ausgelassen' : `${geschafft} von ${it.sets.length} Sätzen${offen ? ` · ${MODI[modus].von}–${MODI[modus].bis} Wdh.` : ''}`;
    const kopf = `<div class="kopfreihe"><button class="uebung-kopf" data-act="aufklappen" data-id="${e.id}" aria-expanded="${offen}">
        <span class="marke ${!it.skip && istFertig(it) ? 'voll' : ''}">${!it.skip && istFertig(it) ? '✓' : i + 1}</span>
        <span class="name"><b>${esc(e.name)}</b><small>${stand}</small></span>
        <span class="winkel">${offen ? '▴' : '▾'}</span>
      </button>${n > 1 ? griff(e.name) : ''}</div>`;
    const klasse = `karte uebung ${it.skip ? 'ausgelassen' : ''}`;
    if (!offen) return `<div class="${klasse}" id="uebung-${i}" data-zieh="${e.id}">${kopf}</div>`;

    if (it.skip) {
      return `<div class="${klasse}" id="uebung-${i}" data-zieh="${e.id}">${kopf}
        <button class="breit" data-act="auslassen" data-i="${i}">Wieder aufnehmen</button></div>`;
    }
    const letzte = letztesMal(e.id);
    const mehrGewicht = vorschlag(e, it);
    // Nur ein Satz ist groß: der angetippte, sonst der erste offene.
    const gross = it.sets[ort.satz] ? ort.satz : it.sets.findIndex((s) => !s.done);
    const stepper = (s, j, feld, einheit) => `
      <button data-act="schritt" data-i="${i}" data-j="${j}" data-f="${feld}" data-r="-1" aria-label="${einheit} weniger">−</button>
      <label class="wert"><input inputmode="${feld === 'w' ? 'decimal' : 'numeric'}" data-feld="${feld}" data-i="${i}" data-j="${j}" value="${esc(s[feld])}" aria-label="${einheit} Satz ${j + 1}" placeholder="0"><i>${einheit}</i></label>
      <button data-act="schritt" data-i="${i}" data-j="${j}" data-f="${feld}" data-r="1" aria-label="${einheit} mehr">+</button>`;
    const haken = (s, j) => `<button class="haken" data-act="haken" data-i="${i}" data-j="${j}" aria-label="Satz ${j + 1} fertig" aria-pressed="${s.done}"><span>${s.done ? '✓' : ''}</span></button>`;
    const kurz = (s) => {
      const wdh = s.r || '–';
      if (e.bw) return alsZahl(s.w) ? `+${esc(s.w)} kg × ${esc(wdh)}` : `${esc(wdh)} Wdh.`;
      return `${esc(s.w || '–')} kg × ${esc(wdh)}`;
    };
    return `<div class="${klasse} offen" id="uebung-${i}" data-zieh="${e.id}">${kopf}
      ${e.note?.trim() ? `<p class="notiz">${esc(e.note.trim())}</p>` : ''}
      ${zielZeile(e)}
      ${daten.workouts.length ? '' : '<p class="leise erklaerung">Kreis antippen, wenn der Satz geschafft ist.</p>'}
      ${mehrGewicht ? `<button class="breit tipp" data-act="erhoehen" data-i="${i}">Letztes Mal ${mehrGewicht.wdh} Wdh.<br><b>Gewicht ${mehrGewicht.senken ? 'senken' : 'erhöhen'}: ${zeige(mehrGewicht.neu)} kg</b></button>` : ''}
      ${it.sets.map((s, j) => {
        const alt = letzte?.sets[j];
        const klassen = `satz ${s.done ? 'erledigt' : ''}`;
        if (j !== gross) {
          return `<div class="${klassen} kompakt" id="satz-${i}-${j}">
            <button class="kurz" data-act="satz-waehlen" data-j="${j}" aria-label="Satz ${j + 1} ändern"><small>Satz ${j + 1}</small><b>${kurz(s)}</b></button>
            ${haken(s, j)}
          </div>`;
        }
        return `<div class="${klassen}" id="satz-${i}-${j}">
          <div class="satz-titel"><b>Satz ${j + 1}</b><span>${alt ? `zuletzt ${einSatz(alt, e.bw)}` : ''}</span></div>
          <div class="regler">${stepper(s, j, 'w', e.bw ? 'Zusatz kg' : 'kg')}${stepper(s, j, 'r', 'Wdh.')}${haken(s, j)}</div>
        </div>`;
      }).join('')}
      <div class="zeile">
        <button class="voll" data-act="satz-plus" data-i="${i}">+ Satz</button>
        <button class="voll" data-act="mehr" aria-expanded="${ort.mehr}">⋯ Mehr</button>
      </div>
      ${ort.mehr ? `<button class="breit" data-act="satz-minus" data-i="${i}" ${it.sets.length > 1 ? '' : 'disabled'}>Letzten Satz entfernen</button>
      <button class="breit" data-act="auslassen" data-i="${i}">Heute auslassen</button>` : ''}
    </div>`;
  }).join('');
  const aktiv = training.items.filter((it) => !it.skip).flatMap((it) => it.sets);
  const fertig = aktiv.filter((s) => s.done).length;
  return `<button class="zurueck" data-act="tab" data-id="start">‹ Start</button>
    <h1>${esc(training.dayName)}</h1>
    <p class="leise">${fertig} von ${aktiv.length} Sätzen geschafft</p>
    <div class="balken"><div style="width:${aktiv.length ? (100 * fertig) / aktiv.length : 0}%"></div></div>
    ${karten || '<p>Dieser Tag hat keine Übungen mehr.</p>'}
    <button class="breit" data-act="training-uebung">+ Übung (nur heute)</button>
    <button class="breit fertig" data-act="beenden">Training beenden und speichern</button>
    <button class="breit leiser" data-act="verwerfen">Training verwerfen</button>`;
}

function ansichtUebungen() {
  if (ort.uebungId && uebung(ort.uebungId)) return ansichtEineUebung(uebung(ort.uebungId));
  const versteckt = daten.exercises.some((e) => e.aus);
  if (ort.filter === 'aus' ? !versteckt : ort.filter && ort.filter !== 'ohne' && !kategorie(ort.filter)) ort.filter = '';

  const passt = (e) => (ort.filter === 'aus' ? e.aus
    : !e.aus && (!ort.filter || (ort.filter === 'ohne' ? !tageMit(e.id).length : e.categoryId === ort.filter)));
  const chip = (id, name) => `<button class="${ort.filter === id ? 'aktiv' : ''}" data-act="filter" data-id="${id}">${esc(name)}</button>`;
  const liste = daten.exercises.filter(passt).sort(nachName).map((e) => {
    const tage = tageMit(e.id).map((t) => t.name);
    return `<button class="eintrag" data-act="uebung" data-id="${e.id}">${esc(e.name)}
      <small>${esc(kategorie(e.categoryId)?.name || 'Ohne Kategorie')} · ${e.aus ? 'ausgeblendet' : tage.length ? 'in ' + esc(tage.join(', ')) : 'in keinem Split'}</small></button>`;
  }).join('');

  return `<h1>Übungen</h1>
    <button class="breit haupt" data-act="uebung-neu">+ Neue Übung</button>
    <div class="chips">${chip('', 'Alle')}${daten.categories.map((c) => chip(c.id, c.name)).join('')}${chip('ohne', 'In keinem Split')}${versteckt ? chip('aus', 'Ausgeblendet') : ''}</div>
    ${liste || '<p class="hinweis">Hier ist noch keine Übung.</p>'}
    <button class="breit leiser" data-act="kategorien">Kategorien bearbeiten</button>`;
}

function ansichtEineUebung(e) {
  const tage = alleTage();
  return `<button class="zurueck" data-act="zurueck">‹ Zurück</button>
    <h1>${esc(e.name)}</h1>
    <div class="karte">
      <label><span>Darauf achte ich (wird im Training angezeigt)</span>
        <textarea data-notiz="${e.id}" maxlength="300" placeholder="z. B. Schulterblätter zusammen">${esc(e.note || '')}</textarea></label>
    </div>
    ${e.ziel ? `<div class="karte">${zielZeile(e)}<button class="breit leiser" data-act="ziel-weg" data-id="${e.id}">Ziel entfernen</button></div>` : ''}
    <button class="breit" data-act="einstellung" aria-expanded="${ort.einstellung}">Einstellungen zur Übung ${ort.einstellung ? '▴' : '▾'}</button>
    ${ort.einstellung ? `<div class="karte">
      <button class="breit" data-act="uebung-name" data-id="${e.id}">Umbenennen</button>
      <label><span>Kategorie</span><select data-wahl="kategorie" data-id="${e.id}">
        <option value="">Ohne Kategorie</option>
        ${daten.categories.map((c) => `<option value="${c.id}" ${c.id === e.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select></label>
      <label class="wahl"><input type="checkbox" data-wahl="bw" data-id="${e.id}" ${e.bw ? 'checked' : ''}> Körpergewichtsübung</label>
      <p class="hinweis">Dann zählen die Wiederholungen, Gewicht ist nur Zusatz.</p>
      <label><span>Modus für diese Übung (z. B. für Bauch)</span><select data-wahl="uebungsmodus" data-id="${e.id}">
        <option value="">Wie allgemein eingestellt</option>
        ${Object.keys(MODI).map((k) => `<option value="${k}" ${k === e.modus ? 'selected' : ''}>${modusText(k)}</option>`).join('')}
      </select></label>
      <label><span>Gewicht: Schritt bei − und +</span><select data-wahl="schritt" data-id="${e.id}">
        ${SCHRITTE.map((s) => `<option value="${s}" ${s === (e.step || 2.5) ? 'selected' : ''}>${zeige(s)} kg</option>`).join('')}
      </select></label>
    </div>` : ''}

    ${e.aus ? '' : `<h2>In diesen Trainingstagen</h2>
    <div class="karte">${tage.length ? daten.splits.filter((s) => s.days.length).map((s) => `
        <h3>${esc(s.name)}</h3>
        <div class="chips">${s.days.map((t) => {
          const drin = t.exerciseIds.includes(e.id);
          return `<button class="${drin ? 'aktiv' : ''}" data-act="tag-wahl" data-id="${e.id}" data-tag="${t.id}" aria-pressed="${drin}">${drin ? '✓ ' : ''}${esc(t.name)}</button>`;
        }).join('')}</div>`).join('')
      : '<p class="hinweis">Noch keine Trainingstage angelegt.</p>'}</div>`}

    <button class="breit" data-act="zur-auswertung" data-id="${e.id}">Auswertung ansehen</button>
    ${e.aus
      ? `<button class="breit haupt" data-act="uebung-ein" data-id="${e.id}">Wieder einblenden</button>
         <button class="breit gefahr" data-act="uebung-weg" data-id="${e.id}">Endgültig löschen</button>`
      : `${verlauf(e.id).length ? `<button class="breit" data-act="uebung-aus" data-id="${e.id}">Ausblenden (Verlauf bleibt)</button>` : ''}
         <button class="breit gefahr" data-act="uebung-weg" data-id="${e.id}">Übung löschen</button>`}`;
}

// zeit: Abstände nach Datum, damit Lücken sichtbar bleiben.
function grafik(eintraege, bw, zeit = false) {
  const werte = eintraege.map((v) => Math.max(...v.sets.map((s) => (bw ? s.r : s.w))));
  const B = 340, H = 200, links = 52, rechts = 12, oben = 12, unten = 28;
  let min = Math.min(...werte), max = Math.max(...werte);
  const rand = (max - min) * 0.15 || Math.max(1, max * 0.1);
  min = Math.max(0, min - rand);
  max += rand;
  const stelle = (i) => (zeit ? Date.parse(eintraege[i].workout.date) : i);
  const x = (i) => werte.length === 1 ? (links + B - rechts) / 2 : links + ((stelle(i) - stelle(0)) * (B - links - rechts)) / (stelle(werte.length - 1) - stelle(0) || 1);
  const y = (v) => oben + (1 - (v - min) / (max - min)) * (H - oben - unten);
  const linien = [max, (max + min) / 2, min].map((v) => `
    <line x1="${links}" x2="${B - rechts}" y1="${y(v)}" y2="${y(v)}" stroke="#dddad5"/>
    <text x="${links - 8}" y="${y(v) + 4}" text-anchor="end">${zeige(Math.round(v * 10) / 10)}</text>`).join('');
  const punkte = werte.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const erstes = datum(eintraege[0].workout.date), letztes = datum(eintraege.at(-1).workout.date);
  const farbe = '#111111';
  return `<svg class="grafik" viewBox="0 0 ${B} ${H}" role="img" aria-label="Verlauf, zuletzt ${zeige(werte.at(-1))} ${bw ? 'Wiederholungen' : 'kg'}">
    ${linien}
    <polyline points="${punkte}" fill="none" stroke="${farbe}" stroke-width="3" stroke-linejoin="round"/>
    ${werte.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${farbe}"/>`).join('')}
    ${werte.length === 1 ? `<text x="${x(0)}" y="${H - 6}" text-anchor="middle">${erstes}</text>`
      : `<text x="${links}" y="${H - 6}">${erstes}</text><text x="${B - rechts}" y="${H - 6}" text-anchor="end">${letztes}</text>`}
  </svg>`;
}

function ansichtSplits() {
  const tag = ort.tagId && findeTag(ort.tagId);
  if (tag) return ansichtTag(tag);
  return `<h1>Splits</h1>
    <button class="breit haupt" data-act="split-neu">+ Neuer Split</button>
    ${daten.splits.map((s) => `<div class="karte">
      <div class="zeile"><h2 class="voll">${esc(s.name)}</h2>
        <button class="klein" data-act="split-name" data-id="${s.id}" aria-label="Split umbenennen">✎</button>
        <button class="klein" data-act="split-weg" data-id="${s.id}" aria-label="Split löschen">✕</button></div>
      ${s.days.map((t) => `<button class="eintrag" data-act="tag" data-id="${t.id}">${esc(t.name)} ›
        <small>${esc(t.exerciseIds.map((id) => uebung(id)?.name).join(', ') || 'noch leer')}</small></button>`).join('')}
      <button class="breit" data-act="tag-neu" data-id="${s.id}">+ Trainingstag</button>
    </div>`).join('') || '<p class="hinweis">Ein Split enthält deine Trainingstage, z. B. „PPL“ mit Push, Pull und Leg.</p>'}`;
}

function ansichtTag(tag) {
  const n = tag.exerciseIds.length;
  return `<button class="zurueck" data-act="zurueck">‹ Zurück</button>
    <h1>${esc(tag.name)}</h1>
    ${tag.exerciseIds.map((id, i) => `<div class="karte tag-uebung zeile" data-zieh="${id}">
      <b class="voll">${i + 1}. ${esc(uebung(id).name)}</b>
      <button class="klein" data-act="raus" data-i="${i}" aria-label="aus dem Tag nehmen">✕</button>
      ${n > 1 ? griff(uebung(id).name) : ''}
    </div>`).join('') || '<p class="hinweis">Noch keine Übungen in diesem Tag.</p>'}
    <button class="breit haupt" data-act="auswaehlen">+ Übungen hinzufügen</button>
    <p class="hinweis">✕ nimmt die Übung nur aus diesem Tag. Die Übung und ihr Verlauf bleiben erhalten.</p>
    <button class="breit" data-act="tag-name">Tag umbenennen</button>
    <button class="breit gefahr" data-act="tag-weg">Trainingstag löschen</button>`;
}

function ansichtBearbeiten() {
  const k = ort.kopie;
  return `<button class="zurueck" data-act="k-abbrechen">‹ Zurück</button>
    <h1>${esc(k.dayName)}</h1>
    <p class="leise">Training vom ${datum(k.date)} bearbeiten</p>
    ${k.entries.map((en, i) => `<div class="karte"><h2>${esc(uebung(en.exerciseId).name)}</h2>
      <div class="korrektur kopfzeile"><span>Satz</span><span>kg</span><span>Wdh.</span><span></span></div>
      ${en.sets.map((s, j) => `<div class="korrektur">
        <b>${j + 1}</b>
        <input inputmode="decimal" data-kfeld="w" data-i="${i}" data-j="${j}" value="${esc(s.w)}" aria-label="Gewicht Satz ${j + 1}">
        <input inputmode="numeric" data-kfeld="r" data-i="${i}" data-j="${j}" value="${esc(s.r)}" aria-label="Wiederholungen Satz ${j + 1}">
        <button data-act="k-satz-weg" data-i="${i}" data-j="${j}" aria-label="Satz ${j + 1} entfernen">✕</button>
      </div>`).join('')}
      <button class="breit" data-act="k-satz-plus" data-i="${i}">+ Satz</button>
    </div>`).join('')}
    <button class="breit haupt" data-act="k-speichern">Änderungen speichern</button>
    <button class="breit" data-act="k-abbrechen">Abbrechen</button>`;
}

function ansichtAuswertung() {
  if (ort.kopie) return ansichtBearbeiten();
  const teil = (id, name) => `<button class="${ort.teil === id ? 'aktiv' : ''}" data-act="teil" data-id="${id}">${name}</button>`;
  return `<h1>Auswertung</h1>
    <div class="umschalter">${teil('uebungen', 'Übungen')}${teil('historie', 'Historie')}</div>
    ${ort.teil === 'historie' ? ansichtHistorie() : auswertungUebung()}`;
}

function auswertungUebung() {
  if (!daten.exercises.length) return '<p class="hinweis">Lege zuerst eine Übung an.</p>';
  const liste = daten.exercises.filter((x) => !x.aus || x.id === ort.auswahl).sort(nachName);
  if (!liste.length) return '<p class="hinweis">Alle Übungen sind ausgeblendet.</p>';
  // Ohne Auswahl: die zuletzt trainierte Übung zeigen.
  const zuletzt = [...daten.workouts].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.entries[0]?.exerciseId;
  const e = liste.find((x) => x.id === ort.auswahl) || liste.find((x) => x.id === zuletzt) || liste[0];
  const eintraege = verlauf(e.id);
  const wahl = `<label><span>Übung</span><select data-wahl="auswertung">
    ${liste.map((x) => `<option value="${x.id}" ${x.id === e.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
  </select></label>`;
  if (!eintraege.length) return `${wahl}${zielZeile(e)}<p class="hinweis">Sobald du diese Übung trainiert hast, erscheint hier die Grafik.</p>`;

  const hoechstes = eintraege.map((v) => Math.max(...v.sets.map((s) => (e.bw ? s.r : s.w))));
  const unterschied = Math.round((hoechstes.at(-1) - hoechstes[0]) * 100) / 100;
  const einheit = e.bw ? 'Wdh.' : 'kg';
  const kachel = (wert, text) => `<div class="karte"><strong>${wert}</strong><span class="leise">${text}</span></div>`;
  return `${wahl}${zielZeile(e)}
    <div class="kacheln drei">
      ${kachel(zeige(Math.max(...hoechstes)), `Bestwert ${einheit}`)}
      ${kachel(zeige(hoechstes.at(-1)), `zuletzt ${einheit}`)}
      ${kachel((unterschied > 0 ? '+' : unterschied < 0 ? '−' : '±') + zeige(Math.abs(unterschied)), 'seit Beginn')}
    </div>
    <div class="karte">
      ${grafik(eintraege, e.bw)}
      <p class="hinweis">${e.bw ? 'Meiste Wiederholungen in einem Satz' : 'Schwerster Satz je Training in kg'}</p>
    </div>
    <h2>Deine Sätze</h2>
    ${[...eintraege].reverse().slice(0, ort.anzahl).map((v) => `<div class="karte zeile">
      <div class="voll"><b>${datum(v.workout.date)}</b> <span class="leise">${esc(v.workout.dayName)}${v.modus ? ' · ' + MODI[v.modus].name : ''}</span><br>${satzText(v.sets, e.bw)}</div>
      <button class="klein" data-act="bearbeiten" data-id="${v.workout.id}" aria-label="Training bearbeiten">✎</button>
      <button class="klein" data-act="eintrag-weg" data-id="${v.workout.id}" data-uebung="${e.id}" aria-label="Eintrag löschen">✕</button>
    </div>`).join('')}${mehrKnopf(eintraege.length)}`;
}

const mehrKnopf = (gesamt) => (gesamt > ort.anzahl ? `<button class="breit" data-act="mehr-anzeigen">Mehr anzeigen (${gesamt - ort.anzahl} ältere)</button>` : '');

function ansichtHistorie() {
  const trainings = [...daten.workouts].sort((a, b) => b.date.localeCompare(a.date));
  return (trainings.slice(0, ort.anzahl).map((w) => `<details class="karte">
      <summary><b>${esc(w.dayName)}</b><small>${new Date(w.date).toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
        · ${w.entries.length} ${w.entries.length === 1 ? 'Übung' : 'Übungen'} ▾</small></summary>
      ${w.entries.map((en) => `<p><b>${esc(uebung(en.exerciseId).name)}</b><br>${satzText(en.sets, uebung(en.exerciseId).bw)}</p>`).join('')}
      <button class="breit" data-act="bearbeiten" data-id="${w.id}">Bearbeiten</button>
      <button class="breit gefahr" data-act="training-weg" data-id="${w.id}">Training löschen</button>
    </details>`).join('') || '<p class="hinweis">Sobald du ein Training beendet hast, erscheint es hier mit Datum.</p>') + mehrKnopf(trainings.length);
}

function ansichtEinstellungen() {
  return `<h1>Einstellungen</h1>
    <div class="karte">
      <label><span>Aktueller Split (nur seine Tage werden angeboten)</span><select data-wahl="split">
        <option value="">Alle anzeigen</option>
        ${daten.splits.map((s) => `<option value="${s.id}" ${s.id === daten.splitId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
      </select></label>
      <label><span>Trainingsmodus (für alle Übungen ohne eigenen)</span><select data-wahl="modus">
        ${Object.keys(MODI).map((k) => `<option value="${k}" ${k === daten.modus ? 'selected' : ''}>${modusText(k)}</option>`).join('')}
      </select></label>
      <label><span>Pause zwischen den Sätzen</span><select data-wahl="pause">
        ${[...new Set([30, 45, 60, 75, 90, 120, 150, 180, 240, 300, daten.restSeconds])].sort((a, b) => a - b)
          .map((s) => `<option value="${s}" ${s === daten.restSeconds ? 'selected' : ''}>${uhr(s)} Minuten</option>`).join('')}
      </select></label>
    </div>
    <div class="karte">
      <p>Deine Daten liegen nur auf diesem Gerät. Sichere sie ab und zu als Datei.</p>
      <p class="leise">${sichtbare().length} Übungen · ${daten.workouts.length} Trainings · ${daten.koerper.length} Tage mit Körperwerten</p>
      <button class="breit haupt" data-act="export">Exportieren (Sicherung speichern)</button>
      <button class="breit" data-act="import">Importieren (Sicherung laden)</button>
      <input type="file" id="datei" accept=".json,application/json" hidden>
    </div>
    <div class="karte">
      <p class="leise">Ziele mit Claude: exportieren, Claude die Datei geben und um eine Zieldatei bitten, diese hier laden.</p>
      <button class="breit" data-act="import">Ziele laden</button>
    </div>
    <button class="breit gefahr" data-act="alles-weg">Alle Daten löschen</button>`;
}

/* ---------- Körperwerte ---------- */

const heuteTag = () => new Date().toLocaleDateString('sv-SE');
// „2.500“ ist zweitausendfünfhundert, „80,5“ und „80.5“ sind achtzig Komma fünf.
const messwert = (s) => alsZahl(/^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s);

function ansichtKoerper() {
  const tag = ort.kDatum || heuteTag();
  const eintrag = daten.koerper.find((k) => k.datum === tag);
  const aktiv = daten.spalten.filter((s) => s.an);
  const sortiert = [...daten.koerper].sort((a, b) => b.datum.localeCompare(a.datum));
  const feld = (s) => {
    const zuletzt = sortiert.find((k) => k.datum !== tag && k.werte[s.id] != null);
    const wert = ort.kEingabe[s.id] ?? (eintrag?.werte[s.id] != null ? zeige(eintrag.werte[s.id]) : '');
    return `<label><span>${esc(s.name)}${s.einheit ? ` (${esc(s.einheit)})` : ''}</span>
      <input inputmode="decimal" data-koerper="${s.id}" value="${esc(wert)}" placeholder="${zuletzt ? `zuletzt ${zeige(zuletzt.werte[s.id])}` : ''}"></label>`;
  };
  // Gewichtskurve aus den letzten 60 Einträgen, ältester links.
  const kurve = aktiv.some((s) => s.id === 'gewicht')
    ? sortiert.filter((k) => k.werte.gewicht != null).slice(0, 60).reverse()
      .map((k) => ({ workout: { date: k.datum }, sets: [{ w: k.werte.gewicht }] }))
    : [];
  // Jeder Tag seit dem ersten Eintrag bekommt eine Zeile, auch vergessene Tage.
  const nachDatum = new Map(daten.koerper.map((k) => [k.datum, k]));
  const zeilen = [];
  if (sortiert.length && aktiv.length) {
    const erster = sortiert.at(-1).datum;
    const letzter = sortiert[0].datum > heuteTag() ? sortiert[0].datum : heuteTag();
    for (const d = new Date(`${letzter}T00:00:00Z`); zeilen.length < 4000; d.setUTCDate(d.getUTCDate() - 1)) {
      const tagText = d.toISOString().slice(0, 10);
      if (tagText < erster) break;
      zeilen.push(nachDatum.get(tagText) || { datum: tagText, werte: {} });
    }
  }
  return `<h1>Körper</h1>
    <div class="karte">
      <label><span>Datum</span><input type="date" data-wahl="kdatum" value="${tag}" min="2020-01-01" max="${heuteTag()}"></label>
      ${aktiv.length ? `<div class="kfelder">${aktiv.map(feld).join('')}</div>
      <button class="breit haupt" data-act="koerper-speichern">Speichern</button>` : '<p class="hinweis">Alle Spalten sind ausgeblendet.</p>'}
      ${eintrag ? '<button class="breit leiser" data-act="koerper-weg">Eintrag dieses Tages löschen</button>' : ''}
    </div>
    ${kurve.length > 1 ? `<div class="karte"><h3>Gewichtsverlauf in kg</h3>${grafik(kurve, false, true)}</div>` : ''}
    ${zeilen.length ? `<div class="karte tabelle"><table>
      <thead><tr><th>Datum</th>${aktiv.map((s) => `<th>${esc(s.name)}<small>${esc(s.einheit)}</small></th>`).join('')}</tr></thead>
      <tbody>${zeilen.slice(0, ort.anzahl).map((k) => `<tr data-act="koerper-tag" data-datum="${k.datum}">
        <td>${datum(k.datum)}</td>${aktiv.map((s) => `<td>${k.werte[s.id] != null ? zeige(k.werte[s.id]) : '–'}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="hinweis">Zeile antippen, um den Tag zu ändern oder nachzutragen.</p>${mehrKnopf(zeilen.length)}` : ''}
    <button class="breit" data-act="spalten" aria-expanded="${ort.kSpalten}">Spalten ein- und ausblenden ${ort.kSpalten ? '▴' : '▾'}</button>
    ${ort.kSpalten ? `<div class="karte">
      ${daten.spalten.map((s) => `<div class="zeile"><label class="wahl voll"><input type="checkbox" data-wahl="spalte" data-id="${s.id}" ${s.an ? 'checked' : ''}> <b>${esc(s.name)}</b> <span class="leise">${esc(s.einheit)}</span></label>
        ${FESTE_SPALTEN.some((f) => f.id === s.id) ? '' : `<button class="klein" data-act="spalte-weg" data-id="${s.id}" aria-label="${esc(s.name)} löschen">✕</button>`}</div>`).join('')}
      <button class="breit" data-act="spalte-neu">+ Eigene Spalte</button>
    </div>` : ''}`;
}

/* ---------- Pausentimer ---------- */

const TIMER = 'fitness-timer';
// Läuft: { ende }. Angehalten: { rest } in Millisekunden. Sonst: null.
let timer = null, timerTakt = null, bannerTakt = null;
const uhr = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const restZeit = () => (timer ? timer.rest ?? timer.ende - Date.now() : 0);

function timerSetze(neu) {
  timer = neu;
  if (neu) localStorage.setItem(TIMER, JSON.stringify(neu));
  else localStorage.removeItem(TIMER);
  clearInterval(timerTakt);
  if (neu?.ende) timerTakt = setInterval(timerZeigen, 250);
  timerZeigen();
}

function timerStart(sekunden) {
  bannerZu();
  timerSetze({ ende: Date.now() + sekunden * 1000 });
}

function timerAendern(sekunden) {
  if (!timer) return;
  const rest = restZeit() + sekunden * 1000;
  if (rest <= 0) return pauseVorbei();
  timerSetze(timer.rest != null ? { rest } : { ende: Date.now() + rest });
}

function timerPause() {
  if (!timer) return;
  timerSetze(timer.rest != null ? { ende: Date.now() + timer.rest } : { rest: restZeit() });
}

function timerZeigen() {
  if (timer?.ende && restZeit() <= 0) return pauseVorbei();
  $('#timer').hidden = !timer;
  document.body.classList.toggle('timer-an', !!timer);
  if (!timer) return;
  const angehalten = timer.rest != null;
  $('#timer').classList.toggle('pausiert', angehalten);
  $('#timer-pause').textContent = angehalten ? 'Weiter' : 'Pause';
  $('#timer-zeit').textContent = uhr(Math.ceil(restZeit() / 1000));
}

function pauseVorbei() {
  timerSetze(null);
  const b = $('#banner');
  b.innerHTML = '<b>Satzpause vorbei</b><br>Weiter geht’s mit dem nächsten Satz.';
  b.hidden = false;
  clearTimeout(bannerTakt);
  bannerTakt = setTimeout(bannerZu, 10000);
}

function bannerZu() {
  clearTimeout(bannerTakt);
  $('#banner').hidden = true;
}

function timerStop() {
  bannerZu();
  timerSetze(null);
}

/* ---------- Export / Import ---------- */

// Gibt true zurück, wenn die Datei gespeichert bzw. geteilt wurde.
async function gibDatei(name, inhalt) {
  const datei = new File([inhalt], name, { type: 'application/json' });
  // Am iPhone: Teilen-Menü („In Dateien sichern“). Sonst: normaler Download.
  if (/iP(hone|ad|od)/.test(navigator.userAgent) && navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return true; }
    catch (fehler) { if (fehler.name === 'AbortError') return false; }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(datei);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return true;
}

// Steht in jeder Sicherung, damit Claude weiß, wie eine Zieldatei aussieht.
const ZIELFORMAT = 'Zieldatei für diese App (JSON): {"art":"trainingsziele","ziele":[{"uebung":"Name exakt wie in exercises","gewicht":80,"wiederholungen":6,"bis":"2027-06-30","notiz":"optional"}]}';

async function ladeZiele(roh) {
  const treffer = [], fehlt = [];
  (Array.isArray(roh.ziele) ? roh.ziele : []).forEach((z) => {
    const name = String(z?.uebung ?? '').slice(0, 100);
    const e = daten.exercises.find((x) => vergleichsName(x.name) === vergleichsName(name));
    const ziel = pruefeZiel({ w: z?.gewicht, r: z?.wiederholungen, bis: z?.bis, notiz: z?.notiz });
    if (e && ziel) treffer.push([e, ziel]);
    else fehlt.push(name || 'ohne Namen');
  });
  const nichts = fehlt.length ? ` Nicht übernommen: ${fehlt.join(', ')}.` : '';
  if (!treffer.length) return melde('Keine Ziele übernommen', `Keine passende Übung gefunden.${nichts}`);
  const ja = await frage('Ziele laden?', `Ziele für: ${treffer.map(([e]) => e.name).join(', ')}.${nichts} Deine Trainingsdaten bleiben unverändert.`, 'Laden');
  if (!ja) return;
  treffer.forEach(([e, ziel]) => { e.ziel = ziel; });
  speichere();
  zeichne();
  kurzMelden('<b>Ziele geladen 🎯</b>');
}

async function exportiere() {
  const heute = new Date().toLocaleDateString('sv-SE');
  if (!(await gibDatei(`training-sicherung-${heute}.json`, JSON.stringify({ zielformat: ZIELFORMAT, ...daten, ungesichert: 0 }, null, 2)))) return;
  daten.ungesichert = 0;
  speichere();
  zeichne();
}

async function importiere(datei) {
  let neu;
  try {
    const roh = JSON.parse(await datei.text());
    $('#datei') && ($('#datei').value = '');
    if (roh?.art === 'trainingsziele') return ladeZiele(roh);
    neu = bereinige(pruefe(roh));
  } catch (fehler) {
    return melde('Import nicht möglich', 'Diese Datei ist weder eine Sicherung noch eine Zieldatei. Deine Daten wurden nicht verändert.');
  }
  const ja = await frage('Sicherung laden?',
    `Die Sicherung enthält ${neu.exercises.length} Übungen, ${neu.workouts.length} Trainings und ${neu.koerper.length} Tage mit Körperwerten. Sie ERSETZT alle jetzigen Daten.`,
    'Ersetzen', true);
  if (!ja) return;
  daten = neu;
  timerStop();
  speichere();
  zeichne();
}

// Entfernt Verweise auf Übungen, die es nicht (mehr) gibt.
function bereinige(d) {
  const da = new Set(d.exercises.map((e) => e.id));
  d.splits.forEach((s) => s.days.forEach((t) => { t.exerciseIds = t.exerciseIds.filter((id) => da.has(id)); }));
  d.workouts.forEach((w) => { w.entries = w.entries.filter((e) => da.has(e.exerciseId) && e.sets.length); });
  d.workouts = d.workouts.filter((w) => w.entries.length);
  if (d.draft) d.draft.items = d.draft.items.filter((it) => da.has(it.exerciseId));
  return d;
}

/* ---------- Beispiel ---------- */

function ladeBeispiel() {
  const kat = (name) => { const c = { id: neueId(), name }; daten.categories.push(c); return c.id; };
  const ueb = (name, categoryId) => { const e = { id: neueId(), name, categoryId, defaultSets: 3 }; daten.exercises.push(e); return e.id; };
  const brust = kat('Brust'), ruecken = kat('Rücken'), schultern = kat('Schultern'), arme = kat('Arme'), beine = kat('Beine');
  const bank = ueb('Bankdrücken', brust), schulter = ueb('Schulterdrücken', schultern), trizeps = ueb('Trizepsdrücken', arme);
  const rudern = ueb('Rudern', ruecken), latzug = ueb('Latzug', ruecken), curls = ueb('Bizeps-Curls', arme);
  const beuge = ueb('Kniebeugen', beine), presse = ueb('Beinpresse', beine);
  const tag = (name, exerciseIds) => ({ id: neueId(), name, exerciseIds });
  daten.splits.push(
    { id: neueId(), name: 'Push Pull Leg', days: [tag('Push', [bank, schulter, trizeps]), tag('Pull', [latzug, rudern, curls]), tag('Leg', [beuge, presse])] },
    { id: neueId(), name: 'Torso Limbs', days: [tag('Torso', [bank, rudern, schulter, latzug]), tag('Limbs', [beuge, curls, trizeps])] },
  );
}

/* ---------- Bedienung ---------- */

let letzterHaken = 0, letzterStart = 0;

const aktionen = {
  tab(el) {
    ort.tab = el.dataset.id;
    ort.uebungId = null;
    ort.tagId = null;
    ort.kopie = null;
    ort.anzahl = 10;
    ort.kDatum = '';
    ort.kEingabe = {};
    window.scrollTo(0, 0);
  },
  zurueck() { ort.uebungId = null; ort.tagId = null; },
  beispiel: ladeBeispiel,
  los() { ort.tab = 'training'; window.scrollTo(0, 0); },
  teil(el) { ort.teil = el.dataset.id; ort.anzahl = 10; },
  'mehr-anzeigen'() { ort.anzahl += 20; },
  async einrichten() {
    let tag = alleTage()[0] && findeTag(alleTage()[0].id);
    if (!tag) {
      const name = await frageName('Schritt 1 von 2: Name des Trainingstags (z. B. Push)');
      if (!name) return;
      if (!daten.splits.length) daten.splits.push({ id: neueId(), name: 'Mein Split', days: [] });
      tag = { id: neueId(), name, exerciseIds: [] };
      daten.splits[0].days.push(tag);
    }
    Object.assign(ort, { tab: 'splits', tagId: tag.id });
    speichere();
    zeichne();
    tag.exerciseIds.push(...await waehleUebungen('Schritt 2 von 2: Übungen wählen', tag.exerciseIds));
  },
  async 'training-uebung'() {
    const ids = await waehleUebungen('Übung hinzufügen (nur heute)', daten.draft.items.map((it) => it.exerciseId));
    if (!ids.length) return;
    daten.draft.items.push(...ids.map(neuerPosten));
    Object.assign(ort, { offen: ids[0], satz: null, mehr: false });
    zeigeNachZeichnen(() => document.querySelector('.uebung.offen'), 'start');
  },
  'zur-auswertung'(el) {
    Object.assign(ort, { tab: 'auswertung', teil: 'uebungen', auswahl: el.dataset.id, uebungId: null });
    window.scrollTo(0, 0);
  },
  auslassen(el) {
    const it = daten.draft.items[el.dataset.i];
    it.skip = !it.skip;
    if (it.skip) ort.offen = naechsteOffene(+el.dataset.i + 1) || 'zu';
  },

  // Training
  start(el) {
    const tag = findeTag(el.dataset.id);
    if (!tag.exerciseIds.length) return melde('Noch leer', 'Lege unter „Splits“ zuerst Übungen in diesen Tag.');
    daten.draft = {
      dayId: tag.id, dayName: tag.name, date: new Date().toISOString(),
      items: tag.exerciseIds.map(neuerPosten),
    };
    // Ein Doppeltipp auf den Startknopf soll weder etwas zuklappen noch abhaken.
    letzterStart = letzterHaken = Date.now();
    Object.assign(ort, { tab: 'training', offen: '', satz: null, mehr: false });
    window.scrollTo(0, 0);
  },
  'satz-waehlen'(el) { ort.satz = +el.dataset.j; },
  mehr() { ort.mehr = !ort.mehr; },
  aufklappen(el) {
    // Ein Doppeltipp auf den Trainingstag soll nicht gleich etwas zuklappen.
    if (Date.now() - letzterStart < 600) return;
    ort.satz = null;
    ort.mehr = false;
    ort.offen = ort.offen === el.dataset.id ? 'zu' : el.dataset.id;
    zeigeNachZeichnen(() => el.dataset.id && document.querySelector(`[data-act=aufklappen][data-id="${el.dataset.id}"]`), 'start');
  },
  schritt(el) {
    const { i, j, f, r } = el.dataset;
    const it = daten.draft.items[i];
    const weite = f === 'w' ? uebung(it.exerciseId).step || 2.5 : 1;
    const neu = Math.max(0, Math.round((alsZahl(it.sets[j][f]) + weite * r) * 100) / 100);
    setzeWert(it, +j, f, zeige(neu));
  },
  erhoehen(el) {
    const it = daten.draft.items[el.dataset.i];
    const e = uebung(it.exerciseId);
    const v = vorschlag(e, it);
    if (!v) return;
    it.sets.forEach((s) => {
      if (s.done || alsZahl(s.w) !== v.alt) return;
      s.w = zeige(v.neu);
      s.r = String(MODI[it.modus || modusVon(e)].von);
    });
  },
  async haken(el) {
    // Ein zweiter Tipp direkt danach zählt nicht (auch nicht für den nächsten Satz).
    if (Date.now() - letzterHaken < 800) return;
    const { i, j } = el.dataset;
    const it = daten.draft.items[i];
    const satz = it.sets[j];
    if (!satz.done) {
      if (!(alsZahl(satz.r) >= 1)) { ort.satz = +j; return melde('Wiederholungen fehlen', 'Trag zuerst die Wiederholungen ein.'); }
      const e = uebung(it.exerciseId);
      if (!e.bw && !alsZahl(satz.w)) {
        const koerper = await dialog({ titel: 'Kein Gewicht eingetragen', inhalt: `<p>Trainierst du „${esc(e.name)}“ mit dem eigenen Körpergewicht?</p>`, ok: 'Ja, Körpergewicht', abbrechen: 'Gewicht eintragen' });
        if (!koerper) { ort.satz = +j; return; }
        e.bw = true;
      }
      if (unrealistisch(satz) && !(await frage('Stimmt das?', `${satz.w || 0} kg × ${satz.r} Wdh. ist sehr viel.`, 'Ja, stimmt'))) { ort.satz = +j; return; }
    }
    satz.done = !satz.done;
    letzterHaken = Date.now();
    ort.satz = null;
    if (!satz.done) return;
    // Nach dem letzten Satz des Trainings keine Pause mehr, sondern zum Beenden.
    if (daten.draft.items.every((x) => x.skip || istFertig(x))) {
      timerStop();
      ort.offen = 'zu';
      return zeigeNachZeichnen(() => document.querySelector('.fertig'), 'center');
    }
    timerStart(daten.restSeconds);
    // Den nächsten offenen Satz sichtbar halten, über dem Timer.
    const naechster = it.sets.findIndex((s) => !s.done);
    if (naechster >= 0) return zeigeNachZeichnen(() => document.querySelector(`#satz-${i}-${naechster}`), 'nearest');
    // Übung geschafft: weiter zur nächsten offenen.
    const weiter = naechsteOffene(+i + 1);
    if (!weiter) return;
    Object.assign(ort, { offen: weiter, mehr: false });
    zeigeNachZeichnen(() => document.querySelector('.uebung.offen'), 'start');
  },
  'satz-plus'(el) {
    const sets = daten.draft.items[el.dataset.i].sets;
    sets.push({ ...sets.at(-1), done: false });
  },
  async 'satz-minus'(el) {
    const sets = daten.draft.items[el.dataset.i].sets;
    if (sets.length < 2) return;
    if (sets.at(-1).done && !(await frage('Abgehakten Satz löschen?', `Satz ${sets.length} hast du schon geschafft.`, 'Löschen', true))) return;
    sets.pop();
  },
  async beenden() {
    const entries = daten.draft.items
      .map((it) => ({
        exerciseId: it.exerciseId,
        plan: it.sets.length,
        modus: it.modus,
        sets: it.sets.filter((s) => s.done && alsZahl(s.r) >= 1).map((s) => ({ w: alsZahl(s.w), r: Math.round(alsZahl(s.r)) })),
      }))
      .filter((e) => e.sets.length);
    if (!entries.length) return melde('Nichts abgehakt', 'Hake mindestens einen Satz mit ✓ ab oder verwirf das Training.');
    const offen = daten.draft.items.filter((it) => !it.skip).flatMap((it) => it.sets).filter((s) => !s.done).length;
    if (offen && !(await frage('Training beenden?', `Nicht abgehakte Sätze (${offen}) kommen nicht in den Verlauf.`, 'Speichern'))) return;
    const { dayId, dayName, date } = daten.draft;
    daten.workouts.push({ id: neueId(), dayId, dayName, date, entries });
    daten.draft = null;
    daten.ungesichert += 1;
    ort.tab = 'start';
    timerStop();
    window.scrollTo(0, 0);
    kurzMelden('<b>Gespeichert 💪</b><br>Starkes Training!');
  },
  async verwerfen() {
    if (!(await frage('Training verwerfen?', 'Die Eingaben von heute gehen verloren.', 'Verwerfen', true))) return;
    daten.draft = null;
    ort.tab = 'start';
    timerStop();
  },

  // Übungen
  filter(el) { ort.filter = el.dataset.id; },
  uebung(el) { ort.uebungId = el.dataset.id; ort.einstellung = false; window.scrollTo(0, 0); },
  einstellung() { ort.einstellung = !ort.einstellung; },
  async 'uebung-neu'() {
    const e = await legeUebungAn(kategorie(ort.filter) ? ort.filter : '');
    if (!e) return;
    ort.uebungId = e.id;
    window.scrollTo(0, 0);
  },
  async 'uebung-name'(el) {
    const e = uebung(el.dataset.id);
    const name = await frageName('Übung umbenennen', e.name, doppelt(e.id));
    if (name) e.name = name;
  },
  async 'uebung-aus'(el) {
    const e = uebung(el.dataset.id);
    if (!(await frage(`„${e.name}“ ausblenden?`, 'Sie verschwindet aus den Listen und Trainingstagen. Der Verlauf bleibt und du kannst sie jederzeit zurückholen.', 'Ausblenden'))) return;
    e.aus = true;
    daten.splits.forEach((s) => s.days.forEach((t) => { t.exerciseIds = t.exerciseIds.filter((id) => id !== e.id); }));
    ort.uebungId = null;
  },
  'uebung-ein'(el) { uebung(el.dataset.id).aus = false; ort.filter = ''; },
  'ziel-weg'(el) { uebung(el.dataset.id).ziel = null; },
  async 'uebung-weg'(el) {
    const e = uebung(el.dataset.id);
    const anzahl = verlauf(e.id).length;
    const ja = await frage(`„${e.name}“ löschen?`,
      anzahl ? `Die Übung und ihr Verlauf (${anzahl} Trainings) werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.` : 'Du hast sie noch nie trainiert, es geht also kein Verlauf verloren.',
      'Löschen', true);
    if (!ja) return;
    daten.exercises = daten.exercises.filter((x) => x.id !== e.id);
    bereinige(daten);
    ort.uebungId = null;
  },
  async 'eintrag-weg'(el) {
    if (!(await frage('Eintrag löschen?', 'Dieses Training wird aus dem Verlauf der Übung entfernt.', 'Löschen', true))) return;
    const w = daten.workouts.find((x) => x.id === el.dataset.id);
    w.entries = w.entries.filter((x) => x.exerciseId !== el.dataset.uebung);
    bereinige(daten);
  },
  bearbeiten(el) {
    const w = daten.workouts.find((x) => x.id === el.dataset.id);
    ort.kopie = {
      id: w.id, dayName: w.dayName, date: w.date,
      entries: w.entries.map((en) => ({
        exerciseId: en.exerciseId, modus: en.modus, plan: en.plan || en.sets.length,
        sets: en.sets.map((s) => ({ w: zeige(s.w), r: String(s.r) })),
      })),
    };
    window.scrollTo(0, 0);
  },
  'k-satz-weg'(el) {
    const en = ort.kopie.entries[el.dataset.i];
    en.sets.splice(+el.dataset.j, 1);
    en.plan = Math.max(0, en.plan - 1);
  },
  'k-satz-plus'(el) {
    const en = ort.kopie.entries[el.dataset.i];
    en.sets.push({ ...(en.sets.at(-1) || { w: '', r: '' }) });
    en.plan += 1;
  },
  'k-abbrechen'() { ort.kopie = null; window.scrollTo(0, 0); },
  async 'k-speichern'() {
    const k = ort.kopie;
    if (k.entries.some((en) => en.sets.some((s) => !(alsZahl(s.r) >= 1)))) {
      return melde('Wiederholungen fehlen', 'Trag bei jedem Satz Wiederholungen ein oder entferne ihn mit ✕.');
    }
    const entries = k.entries.filter((en) => en.sets.length)
      .map((en) => ({ ...en, sets: en.sets.map((s) => ({ w: alsZahl(s.w), r: Math.round(alsZahl(s.r)) })) }));
    if (entries.some((en) => en.sets.some(unrealistisch)) && !(await frage('Stimmt das?', 'Ein Satz hat über 500 kg oder über 100 Wiederholungen.', 'Ja, stimmt'))) return;
    if (!entries.length && !(await frage('Training löschen?', 'Du hast alle Sätze entfernt.', 'Löschen', true))) return;
    daten.workouts.find((x) => x.id === k.id).entries = entries;
    daten.workouts = daten.workouts.filter((x) => x.entries.length);
    daten.ungesichert += 1;
    ort.kopie = null;
    window.scrollTo(0, 0);
  },
  async 'training-weg'(el) {
    if (!(await frage('Training löschen?', 'Die Werte dieses Trainings verschwinden auch aus dem Verlauf der Übungen.', 'Löschen', true))) return;
    daten.workouts = daten.workouts.filter((w) => w.id !== el.dataset.id);
  },
  'tag-wahl'(el) {
    const ids = findeTag(el.dataset.tag).exerciseIds;
    const i = ids.indexOf(el.dataset.id);
    if (i < 0) ids.push(el.dataset.id);
    else ids.splice(i, 1);
  },

  // Kategorien
  async kategorien() { kategorienDialog(); },

  // Splits und Tage
  async 'split-neu'() {
    const name = await frageName('Neuer Split');
    if (name) daten.splits.push({ id: neueId(), name, days: [] });
  },
  async 'split-name'(el) {
    const s = daten.splits.find((x) => x.id === el.dataset.id);
    const name = await frageName('Split umbenennen', s.name);
    if (name) s.name = name;
  },
  async 'split-weg'(el) {
    const s = daten.splits.find((x) => x.id === el.dataset.id);
    if (!(await frage(`„${s.name}“ löschen?`, 'Der Split und seine Trainingstage werden gelöscht. Übungen und Verlauf bleiben.', 'Löschen', true))) return;
    daten.splits = daten.splits.filter((x) => x !== s);
  },
  async 'tag-neu'(el) {
    const s = daten.splits.find((x) => x.id === el.dataset.id);
    const name = await frageName('Neuer Trainingstag');
    if (name) s.days.push({ id: neueId(), name, exerciseIds: [] });
  },
  tag(el) { ort.tagId = el.dataset.id; window.scrollTo(0, 0); },
  async 'tag-name'() {
    const t = findeTag(ort.tagId);
    const name = await frageName('Tag umbenennen', t.name);
    if (name) t.name = name;
  },
  async 'tag-weg'() {
    const t = findeTag(ort.tagId);
    if (!(await frage(`„${t.name}“ löschen?`, 'Übungen und Verlauf bleiben erhalten.', 'Löschen', true))) return;
    daten.splits.forEach((s) => { s.days = s.days.filter((x) => x.id !== t.id); });
    ort.tagId = null;
  },
  raus(el) { findeTag(ort.tagId).exerciseIds.splice(+el.dataset.i, 1); },
  async auswaehlen() {
    const t = findeTag(ort.tagId);
    t.exerciseIds.push(...await waehleUebungen('Übungen hinzufügen', t.exerciseIds));
  },

  // Körperwerte
  spalten() { ort.kSpalten = !ort.kSpalten; },
  'koerper-speichern'() {
    const tag = ort.kDatum || heuteTag();
    let eintrag = daten.koerper.find((k) => k.datum === tag);
    const werte = { ...eintrag?.werte };
    daten.spalten.filter((s) => s.an).forEach((s) => {
      const roh = ort.kEingabe[s.id];
      if (roh === undefined) return;
      if (roh.trim()) werte[s.id] = messwert(roh.trim());
      else delete werte[s.id];
    });
    if (!Object.keys(werte).length && !eintrag) return kurzMelden('<b>Noch nichts eingetragen</b>');
    daten.koerper = daten.koerper.filter((k) => k.datum !== tag);
    if (Object.keys(werte).length) daten.koerper.push({ datum: tag, werte });
    daten.ungesichert += 1;
    ort.kEingabe = {};
    kurzMelden('<b>Gespeichert</b>');
  },
  'koerper-tag'(el) {
    ort.kDatum = el.dataset.datum;
    ort.kEingabe = {};
    window.scrollTo(0, 0);
  },
  async 'koerper-weg'() {
    const tag = ort.kDatum || heuteTag();
    if (!(await frage('Eintrag löschen?', `Alle Werte vom ${datum(tag)} werden gelöscht.`, 'Löschen', true))) return;
    daten.koerper = daten.koerper.filter((k) => k.datum !== tag);
    ort.kEingabe = {};
  },
  async 'spalte-neu'() {
    const ja = await dialog({
      titel: 'Eigene Spalte',
      inhalt: `<label><span>Name (z. B. Schritte)</span><input id="d-name" maxlength="30" autocomplete="off"></label>
        <label><span>Einheit (kann leer bleiben)</span><input id="d-einheit" maxlength="10" autocomplete="off"></label><p class="fehler" role="alert"></p>`,
      ok: 'Hinzufügen',
      pruefen: () => {
        const n = vergleichsName($('#d-name').value);
        if (!n) return 'Bitte gib einen Namen ein.';
        return daten.spalten.some((s) => vergleichsName(s.name) === n) ? 'Diese Spalte gibt es schon.' : '';
      },
    });
    if (ja) daten.spalten.push({ id: neueId(), name: $('#d-name').value.trim(), einheit: $('#d-einheit').value.trim(), an: true });
  },
  async 'spalte-weg'(el) {
    const s = daten.spalten.find((x) => x.id === el.dataset.id);
    if (!(await frage(`„${s.name}“ löschen?`, 'Die Spalte und alle ihre Werte werden gelöscht. Willst du sie nur nicht sehen, entferne stattdessen den Haken.', 'Löschen', true))) return;
    daten.spalten = daten.spalten.filter((x) => x !== s);
    daten.koerper.forEach((k) => delete k.werte[s.id]);
    daten.koerper = daten.koerper.filter((k) => Object.keys(k.werte).length);
  },

  // Daten
  export: exportiere,
  async 'defekt-speichern'() {
    const k = defekteKopien().at(-1);
    await gibDatei('training-rettung.json', localStorage.getItem(k));
  },
  async 'defekt-weg'() {
    if (!(await frage('Kopie löschen?', 'Die alten Daten lassen sich danach nicht mehr retten.', 'Löschen', true))) return;
    defekteKopien().forEach((k) => localStorage.removeItem(k));
  },
  import() { $('#datei').click(); },
  async 'alles-weg'() {
    if (!(await frage('Wirklich alles löschen?', 'Alle Übungen, Splits, Verläufe und Körperwerte werden endgültig gelöscht. Exportiere vorher, wenn du sie behalten willst.', 'Alles löschen', true))) return;
    daten = leer();
    timerStop();
  },

  // Timer
  'timer-minus'() { timerAendern(-15); },
  'timer-plus'() { timerAendern(15); },
  'timer-pause': timerPause,
  'timer-stop': timerStop,
  'banner-zu': bannerZu,
};

// Die Ansicht wird nach jeder Aktion neu gezeichnet, deshalb erst danach scrollen.
function zeigeNachZeichnen(suche, block) {
  setTimeout(() => suche()?.scrollIntoView({ block }), 0);
}

function kategorienDialog() {
  const d = $('#dialog');
  const male = () => {
    d.innerHTML = `<h2>Kategorien</h2>
      ${daten.categories.map((c) => `<div class="zeile"><div class="voll"><b>${esc(c.name)}</b></div>
        <button class="klein" data-k="name" data-id="${c.id}" aria-label="umbenennen">✎</button>
        <button class="klein" data-k="weg" data-id="${c.id}" aria-label="löschen">✕</button></div>`).join('')}
      <form class="zeile"><input class="voll" maxlength="100" placeholder="Neue Kategorie" aria-label="Neue Kategorie"><button class="haupt">+</button></form>
      <p class="hinweis">Beim Löschen bleiben die Übungen erhalten („Ohne Kategorie“).</p>
      <button class="breit" data-k="zu">Fertig</button>`;
  };
  // Eigene Ereignisse, weil dieser Dialog offen bleibt.
  d.onclick = (ereignis) => {
    const b = ereignis.target.closest('[data-k]');
    if (!b) return;
    const c = kategorie(b.dataset.id);
    if (b.dataset.k === 'zu') return d.close();
    if (b.dataset.k === 'weg') {
      // Zweimal tippen, damit nichts aus Versehen verschwindet.
      if (!b.dataset.sicher) { b.dataset.sicher = '1'; b.textContent = 'Löschen?'; return; }
      daten.categories = daten.categories.filter((x) => x !== c);
      daten.exercises.forEach((e) => { if (e.categoryId === c.id) e.categoryId = ''; });
    }
    if (b.dataset.k === 'name') {
      const zeile = b.parentElement;
      zeile.outerHTML = `<form class="zeile" data-id="${c.id}"><input class="voll" maxlength="100" value="${esc(c.name)}" aria-label="Name"><button class="haupt">OK</button></form>`;
      return;
    }
    speichere();
    male();
  };
  d.onsubmit = (ereignis) => {
    ereignis.preventDefault();
    const name = ereignis.target.querySelector('input').value.trim();
    if (!name) return;
    const c = kategorie(ereignis.target.dataset.id);
    if (c) c.name = name;
    else daten.categories.push({ id: neueId(), name });
    speichere();
    male();
  };
  d.addEventListener('close', () => { d.onclick = d.onsubmit = null; zeichne(); }, { once: true });
  male();
  d.showModal();
}

/* ---------- Ziehen zum Verschieben ---------- */

let zug = null;

// Die gezogene Karte bleibt im Dokument stehen, die anderen rücken um sie herum.
// So reißt die Berührung beim Ziehen nicht ab.
function zugSortieren() {
  const { karte, y } = zug;
  for (;;) {
    const davor = karte.previousElementSibling, danach = karte.nextElementSibling;
    const mitte = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    if (davor?.dataset.zieh && y < mitte(davor)) karte.after(davor);
    else if (danach?.dataset.zieh && y > mitte(danach)) karte.before(danach);
    else return;
  }
}

// Am oberen oder unteren Rand scrollt die Seite mit.
function zugScrollen() {
  const weite = zug.y < 90 ? -12 : zug.y > innerHeight - 130 ? 12 : 0;
  if (!weite || !zug.bewegt) return;
  window.scrollBy(0, weite);
  zugSortieren();
}

function zugEnde() {
  if (!zug) return;
  clearInterval(zug.takt);
  const reihe = [...document.querySelectorAll('[data-zieh]')].map((el) => el.dataset.zieh);
  zug = null;
  document.body.classList.remove('sortiert');
  const platz = (id) => reihe.indexOf(id);
  if (ort.tab === 'training' && daten.draft) {
    daten.draft.items.sort((a, b) => platz(a.exerciseId) - platz(b.exerciseId));
    // Aufgeklappt wird, was jetzt als Nächstes dran ist – außer man steckt mitten in einer Übung.
    const offen = daten.draft.items.find((it) => it.exerciseId === ort.offen);
    if (!offen?.sets.some((s) => s.done) || istFertig(offen)) Object.assign(ort, { offen: '', satz: null, mehr: false });
    daten.draft.zuletzt = new Date().toISOString();
  } else if (ort.tab === 'splits' && findeTag(ort.tagId)) {
    findeTag(ort.tagId).exerciseIds.sort((a, b) => platz(a) - platz(b));
  }
  speichere();
  zeichne();
}

document.addEventListener('pointerdown', (ereignis) => {
  const anfasser = ereignis.target.closest('[data-griff]');
  if (!anfasser || zug || ereignis.button) return;
  ereignis.preventDefault();
  const karte = anfasser.closest('[data-zieh]');
  // Während des Ziehens sind alle Übungen zugeklappt; die angefasste bleibt unter dem Finger.
  const vorher = anfasser.getBoundingClientRect().top;
  document.body.classList.add('sortiert');
  karte.classList.add('gezogen');
  window.scrollBy(0, anfasser.getBoundingClientRect().top - vorher);
  zug = { karte, id: ereignis.pointerId, y: ereignis.clientY, start: ereignis.clientY, bewegt: false };
  zug.takt = setInterval(zugScrollen, 30);
});
document.addEventListener('pointermove', (ereignis) => {
  if (ereignis.pointerId !== zug?.id) return;
  zug.y = ereignis.clientY;
  zug.bewegt ||= Math.abs(zug.y - zug.start) > 6;
  if (zug.bewegt) zugSortieren();
});
['pointerup', 'pointercancel'].forEach((art) => document.addEventListener(art, (ereignis) => {
  if (ereignis.pointerId === zug?.id) zugEnde();
}));

document.addEventListener('click', async (ereignis) => {
  const el = ereignis.target.closest('[data-act]');
  if (!el) return;
  const aktion = aktionen[el.dataset.act];
  if (!aktion) return;
  const ergebnis = aktion(el);
  // Timer und Export ändern die Ansicht nicht.
  if (/^(timer|banner)/.test(el.dataset.act) || ['export', 'import'].includes(el.dataset.act)) return;
  // Sofort speichern und zeichnen; nach Rückfragen noch einmal.
  const fertig = () => {
    if (daten.draft && ort.tab === 'training') daten.draft.zuletzt = new Date().toISOString();
    speichere();
    zeichne();
  };
  if (ergebnis instanceof Promise) { await ergebnis; fertig(); }
  else fertig();
});

document.addEventListener('input', (ereignis) => {
  const el = ereignis.target;
  if (el.dataset.kfeld && ort.kopie) {
    ort.kopie.entries[el.dataset.i].sets[el.dataset.j][el.dataset.kfeld] = el.value.replace(/[^0-9.,]/g, '').slice(0, 7);
    return;
  }
  if (el.dataset.koerper) {
    ort.kEingabe[el.dataset.koerper] = el.value.replace(/[^0-9.,]/g, '').slice(0, 7);
    return;
  }
  if (el.dataset.notiz) {
    uebung(el.dataset.notiz).note = el.value.slice(0, 300);
    return speichere();
  }
  if (!el.dataset.feld || !daten.draft) return;
  daten.draft.zuletzt = new Date().toISOString();
  const it = daten.draft.items[el.dataset.i];
  setzeWert(it, +el.dataset.j, el.dataset.feld, el.value.replace(/[^0-9.,]/g, '').slice(0, 7));
  speichere();
});

// Beim Antippen eines Feldes alles markieren, damit man direkt überschreiben kann.
document.addEventListener('focusin', (ereignis) => {
  if (ereignis.target.dataset.feld || ereignis.target.dataset.kfeld) setTimeout(() => ereignis.target.select(), 0);
});

document.addEventListener('change', (ereignis) => {
  const el = ereignis.target;
  if (el.id === 'datei' && el.files[0]) return importiere(el.files[0]);
  const art = el.dataset.wahl;
  if (!art) return;
  if (art === 'kategorie') uebung(el.dataset.id).categoryId = el.value;
  if (art === 'bw') uebung(el.dataset.id).bw = el.checked;
  if (art === 'modus') daten.modus = el.value;
  if (art === 'split') daten.splitId = el.value;
  if (art === 'kdatum') { ort.kDatum = el.value > heuteTag() ? '' : el.value; ort.kEingabe = {}; zeichne(); }
  if (art === 'spalte') { daten.spalten.find((s) => s.id === el.dataset.id).an = el.checked; zeichne(); }
  if (art === 'uebungsmodus') uebung(el.dataset.id).modus = el.value;
  if (art === 'schritt') uebung(el.dataset.id).step = +el.value;
  if (art === 'pause') daten.restSeconds = +el.value;
  if (art === 'auswertung') { ort.auswahl = el.value; ort.anzahl = 10; zeichne(); }
  speichere();
});

document.addEventListener('visibilitychange', () => {
  // Zurück in der App: Startseite neu zeichnen, falls ein Training vergessen wurde.
  if (!document.hidden && ort.tab === 'start' && !$('#dialog').open) zeichne();
  if (document.hidden || !timer) return;
  timerZeigen();
});

bereinige(daten);
zeichne();
try {
  const gemerkt = JSON.parse(localStorage.getItem(TIMER));
  if (gemerkt && (Number.isFinite(gemerkt.ende) || Number.isFinite(gemerkt.rest))) timerSetze(gemerkt);
} catch (fehler) { localStorage.removeItem(TIMER); }
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
