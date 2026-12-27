// Obliczenia i format pliku. Bez dostępu do ekranu, żeby dało się je testować osobno.

// MARK: Region

export const region = { tag: "en-GB", decimal: ".", firstDay: 1 };

/** Teksty są po angielsku, a zapis dat i liczb zależy od regionu telefonu. */
export function setRegion(language) {
  let code = "GB";
  try { code = new Intl.Locale(language).maximize().region || code; } catch { /* zostaje domyślny */ }
  region.tag = `en-${code}-u-nu-latn-ca-gregory`;
  region.decimal = new Intl.NumberFormat(`${language}-u-nu-latn`).format(1.5).includes(",") ? "," : ".";
  const sundayFirst = "US CA MX BR JP KR TW HK IL IN PH ZA CO PE VE AR".split(" ");
  let info;
  try {
    const locale = new Intl.Locale(`en-${code}`);
    info = locale.getWeekInfo ? locale.getWeekInfo() : locale.weekInfo;
  } catch { /* lista poniżej */ }
  region.firstDay = info ? info.firstDay % 7 : (sundayFirst.includes(code) ? 0 : 1);
}

export const formatDate = (date, options) => new Intl.DateTimeFormat(region.tag, options).format(date);
export const formatNumber = (value, digits = 1) => value.toFixed(digits).replace(".", region.decimal);
export const kg = value => `${formatNumber(value)} kg`;
export const signedKg = value => {
  const rounded = Math.round(value * 10) / 10;
  return rounded > 0 ? `+${kg(rounded)}` : rounded === 0 ? kg(0) : `−${kg(-rounded)}`;
};
export const daysText = count => count === 1 ? "1 day" : `${count} days`;

// MARK: Dni

const pad = (number, width = 2) => String(number).padStart(width, "0");
export const keyOf = date => `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function dateOf(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(+match[1], match[2] - 1, +match[3]);
  return keyOf(date) === key ? date : null; // odrzuca np. 31 lutego
}

export const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export const addDays = (date, count) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
export const monthStart = (date, offset = 0) => new Date(date.getFullYear(), date.getMonth() + offset, 1);

export function addMonths(date, count) {
  const first = monthStart(date, count);
  const length = addDays(monthStart(first, 1), -1).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), length));
}

const dayNumber = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
/** Liczba dni kalendarzowych, niezależna od zmiany czasu. */
export const dayDiff = (from, to) => dayNumber(to) - dayNumber(from);

/** Pełne dni od `first` do `last` włącznie; koniec zakresu już do niego nie należy. */
export function daysThrough(first, last) {
  const [from, to] = first <= last ? [first, last] : [last, first];
  return { start: startOfDay(from), end: addDays(to, 1) };
}

export const lastDays = (count, today, skipping = 0) =>
  daysThrough(addDays(today, 1 - count - skipping), addDays(today, -skipping));

export function monthGrid(month) {
  const first = monthStart(month);
  const leading = (first.getDay() - region.firstDay + 7) % 7;
  const count = dayDiff(first, monthStart(month, 1));
  return [...Array(leading).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
}

export const weekdayNames = () => Array.from({ length: 7 }, (_, i) =>
  formatDate(new Date(2026, 1, 1 + (region.firstDay + i) % 7), { weekday: "short" })); // 1 lutego 2026 to niedziela

// MARK: Waga

/** Przyjmuje zarówno „72,5”, jak i „72.5”. */
export function parseWeight(text) {
  const clean = text.trim().replace(",", ".");
  if (!/^\d+(\.\d*)?$/.test(clean)) return null;
  const value = Number(clean);
  return value >= 20 && value <= 400 ? value : null;
}

export function weightText(value) {
  const text = String(Math.round(value * 100) / 100);
  return (text.includes(".") ? text : `${text}.0`).replace(".", region.decimal);
}

export function adjustWeight(text, step) {
  const value = parseWeight(text);
  if (value === null) return null;
  const result = Math.round((value + step) * 10) / 10;
  return result >= 20 && result <= 400 ? weightText(result) : null;
}

export const within = (weights, { start, end }) =>
  weights.filter(entry => entry.date >= start.getTime() && entry.date < end.getTime());

export function weightStats(entries) {
  if (!entries.length) return null;
  const sorted = [...entries].sort((a, b) => a.date - b.date);
  const pick = better => sorted.reduce((best, entry) => better(entry.kg, best.kg) ? entry : best);
  return {
    first: sorted[0],
    last: sorted.at(-1),
    lowest: pick((a, b) => a < b),
    highest: pick((a, b) => a > b),
    average: sorted.reduce((sum, entry) => sum + entry.kg, 0) / sorted.length,
    change: sorted.length > 1 ? sorted.at(-1).kg - sorted[0].kg : null
  };
}

export function weightDates(range, weights, today, from, to) {
  switch (range) {
    case "month": return lastDays(30, today);
    case "quarter": return daysThrough(addMonths(today, -3), today);
    case "year": return daysThrough(addMonths(today, -12), today);
    case "all": {
      const dates = weights.map(entry => entry.date);
      if (!dates.length) return daysThrough(today, today);
      return daysThrough(new Date(dates.reduce((a, b) => Math.min(a, b))), new Date(dates.reduce((a, b) => Math.max(a, b))));
    }
    default: return daysThrough(from, to);
  }
}

// MARK: Podsumowania

export const emptyLog = () => ({ gym: false, supplements: false, other: false, text: "" });
export const isEmptyLog = log => !log.gym && !log.supplements && !log.other;

const countLogs = logs => ({
  gym: logs.filter(log => log.gym).length,
  supplements: logs.filter(log => log.supplements).length,
  other: logs.filter(log => log.other).length
});

/** Liczy nazwy bez względu na wielkość liter; „basen, rower” to dwie aktywności. */
function countNames(logs) {
  const counts = new Map();
  for (const log of logs) {
    if (!log.other) continue;
    const names = new Set(log.text.split(",").map(name => name.trim().toLowerCase()).filter(Boolean));
    for (const name of names.size ? names : ["unnamed"]) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts]
    .map(([name, count]) => ({ name: name[0].toUpperCase() + name.slice(1), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const logsBetween = (days, { start, end }) => {
  const from = keyOf(start), to = keyOf(end);
  return Object.keys(days).filter(key => key >= from && key < to).sort().map(key => ({ key, ...days[key] }));
};

export function monthSummary(data, month, today) {
  const start = monthStart(month), next = monthStart(month, 1), previous = monthStart(month, -1);
  const end = new Date(Math.max(start, Math.min(next, addDays(today, 1))));
  const elapsed = dayDiff(start, end);
  // Zakończony miesiąc porównujemy z całym poprzednim, trwający z tą samą liczbą dni.
  const previousEnd = end >= next ? start : new Date(Math.min(start, addDays(previous, elapsed)));
  const logs = logsBetween(data.days, { start, end });
  const hasPrevious = logsBetween(data.days, { start: previous, end: start }).length > 0;
  return {
    elapsed,
    counts: countLogs(logs),
    previousCounts: hasPrevious ? countLogs(logsBetween(data.days, { start: previous, end: previousEnd })) : null,
    previousPeriod: { start: previous, end: previousEnd },
    names: countNames(logs),
    weight: weightStats(within(data.weights, { start, end: next }))
  };
}

export function rangeSummary(data, range) {
  const logs = logsBetween(data.days, range);
  const allKeys = Object.keys(data.days).sort();

  const total = flag => {
    const first = allKeys.find(key => data.days[key][flag]);
    const start = first ? new Date(Math.min(range.end, Math.max(range.start, dateOf(first)))) : range.start;
    const days = dayDiff(start, range.end);
    const count = logs.filter(log => log[flag]).length;
    // Przy okresie krótszym niż tydzień średnia tygodniowa nie ma sensu.
    return { count, days, perWeek: days < 7 ? null : count / days * 7 };
  };

  const months = [];
  for (let month = monthStart(range.start); month < range.end; month = monthStart(month, 1)) {
    const prefix = keyOf(month).slice(0, 7);
    months.push({ start: month, counts: countLogs(logs.filter(log => log.key.startsWith(prefix))) });
  }
  const best = months.reduce((top, month) => month.counts.gym > (top ? top.counts.gym : 0) ? month : top, null);

  let streak = null, current = null;
  for (const log of logs) {
    if (!log.supplements) continue;
    const date = dateOf(log.key);
    current = current && dayDiff(current.last, date) === 1
      ? { length: current.length + 1, first: current.first, last: date }
      : { length: 1, first: date, last: date };
    if (!streak || current.length > streak.length) streak = current;
  }

  return {
    totals: { gym: total("gym"), supplements: total("supplements"), other: total("other") },
    months, best, streak,
    names: countNames(logs),
    weight: weightStats(within(data.weights, range))
  };
}

export function firstEntryDate(data) {
  const candidates = data.weights.map(entry => entry.date);
  const firstKey = Object.keys(data.days).sort()[0];
  if (firstKey) candidates.push(dateOf(firstKey).getTime());
  return candidates.length ? new Date(candidates.reduce((a, b) => Math.min(a, b))) : null;
}

// MARK: Plik CSV, ten sam co w aplikacji na iPhone'a

const columns = ["Date", "Time", "Weight (kg)", "Gym", "Supplements", "Other activity", "Activity name"];
export const newID = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function toCSV(data) {
  // Excel oczekuje średników tam, gdzie przecinek oddziela ułamki.
  const separator = region.decimal === "," ? ";" : ",";
  const quoted = value => /["\n\r]/.test(value) || value.includes(separator) ? `"${value.replaceAll('"', '""')}"` : value;
  const byDay = {};
  for (const entry of data.weights) (byDay[keyOf(new Date(entry.date))] ||= []).push(entry);

  const rows = [columns];
  for (const key of [...new Set([...Object.keys(byDay), ...Object.keys(data.days)])].sort()) {
    const entries = (byDay[key] || []).sort((a, b) => a.date - b.date);
    const log = data.days[key] || emptyLog();
    for (let index = 0; index < Math.max(1, entries.length); index++) {
      const entry = entries[index];
      const date = entry && new Date(entry.date);
      rows.push([
        key,
        entry ? `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` : "",
        entry ? (Number.isInteger(entry.kg) ? entry.kg.toFixed(1) : String(entry.kg)).replace(".", region.decimal) : "",
        ...(index ? ["", "", "", ""]
          : [log.gym ? "Yes" : "", log.supplements ? "Yes" : "", log.other ? "Yes" : "", log.text])
      ]);
    }
  }
  // Znacznik na początku mówi Excelowi, że to UTF-8.
  return "\uFEFF" + rows.map(row => row.map(quoted).join(separator)).join("\r\n") + "\r\n";
}

export function fromCSV(input) {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const rows = parseRows(text, text.split("\n", 1)[0].includes(";") ? ";" : ",");
  const positions = columns.map(name => (rows[0] || []).indexOf(name));
  if (positions.includes(-1)) throw new Error("This doesn't look like a file exported from Routine.");

  const data = { weights: [], days: {} };
  rows.forEach((row, index) => {
    if (index === 0 || row.every(cell => !cell)) return;
    const fail = () => { throw new Error(`Row ${index + 1} couldn't be read, so nothing was imported.`); };
    const cells = positions.map(position => row[position] || "");
    const key = parseDay(cells[0]);
    if (!key) fail();

    if (cells[2]) {
      const value = parseWeight(cells[2]);
      const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(cells[1] || "12:00");
      if (value === null || !time || time[1] > 23 || time[2] > 59 || (time[3] || 0) > 59) fail();
      const date = dateOf(key);
      date.setHours(+time[1], +time[2], +(time[3] || 0));
      data.weights.push({ id: newID(), date: date.getTime(), kg: value });
    }

    const flags = cells.slice(3, 6).map(cell => cell.trim().toLowerCase());
    if (!flags.every(flag => ["", "yes", "no"].includes(flag))) fail();
    const log = data.days[key] || emptyLog();
    if (flags[0] === "yes") log.gym = true;
    if (flags[1] === "yes") log.supplements = true;
    if (flags[2] === "yes") { log.other = true; log.text = cells[6]; }
    if (!isEmptyLog(log)) data.days[key] = log;
  });
  data.weights.sort((a, b) => b.date - a.date);
  return data;
}

/** Przyjmuje „2026-12-27” oraz „27.12.2026”, bo tak datę zapisuje polski Excel. */
function parseDay(text) {
  const polish = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  const key = polish ? `${polish[3]}-${pad(polish[2])}-${pad(polish[1])}` : text;
  return dateOf(key) ? key : null;
}

function parseRows(text, separator) {
  const rows = [];
  let row = [], cell = "", isQuoted = false;
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (isQuoted) {
      if (character !== '"') cell += character;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else isQuoted = false;
    } else if (character === '"' && !cell) isQuoted = true;
    else if (character === separator) { row.push(cell); cell = ""; }
    else if (character === "\n") { rows.push([...row, cell]); row = []; cell = ""; }
    else cell += character;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
