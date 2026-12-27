import * as L from "./logic.js";
import { store } from "./store.js";

const $ = id => document.getElementById(id);
const escapeHTML = text => String(text).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const icon = (paths, extra = "") => `<svg class="icon ${extra}" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const icons = {
  gym: '<path d="M4 8v8M7.5 6v12M16.5 6v12M20 8v8M7.5 12h9"/>',
  supplements: '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="m9.2 9.2 5.6 5.6"/>',
  other: '<circle cx="13" cy="4" r="1.6" fill="currentColor"/><path d="m12.5 8.5-1 6 3 2.5 1 4.5M11.5 14.5 10 18l-3 3.5M12.5 8.5 9 10.5 8 14M12.5 8.5l2 3 3 1"/>',
  today: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.7L16 9.5"/>',
  weight: '<circle cx="12" cy="5" r="2"/><path d="M6.5 8h11l2.5 12H4z"/>',
  workouts: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8V6M16 2.8V6"/>',
  summary: '<path d="M5.5 20v-6M12 20V9M18.5 20V4"/>',
  settings: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
  left: '<path d="m14.5 5-7 7 7 7"/>',
  right: '<path d="m9.5 5 7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  export: '<path d="M12 15V3.5M8 7l4-3.8L16 7M6 11H5v9.5h14V11h-1"/>',
  import: '<path d="M12 3.5V15M8 11.3l4 3.8 4-3.8M6 9H5v11.5h14V9h-1"/>',
  trash: '<path d="M4 6.5h16M9 6V3.5h6V6M6 6.5 7 21h10l1-14.5M10 10.5v6.5M14 10.5v6.5"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9"/>'
};

const activities = [
  { flag: "gym", name: "Gym" },
  { flag: "supplements", name: "Supplements" },
  { flag: "other", name: "Other activity" }
];
const tabs = [["today", "Today"], ["weight", "Weight"], ["workouts", "Workouts"], ["summary", "Summary"]];
const ranges = [["month", "30 days"], ["quarter", "3 mo"], ["year", "Year"], ["all", "All"], ["custom", "Custom"]];

let today = L.startOfDay(new Date());
const state = {
  tab: "today",
  monthOffset: 0,          // wspólne dla kalendarza i podsumowania
  draft: null,             // wpisana, jeszcze niezapisana waga na ekranie Today
  range: "month", from: L.addMonths(today, -1), to: today, selected: null, showsAll: false,
  summary: "month", summaryFrom: null, summaryTo: null, charted: "gym"
};

// MARK: Wspólne elementy

const row = (title, value, detail = "", caption = "") => `<div class="row">
  <span class="grow">${escapeHTML(title)}${caption ? `<small>${escapeHTML(caption)}</small>` : ""}</span>
  <span class="value">${escapeHTML(value)}${detail ? `<small>${escapeHTML(detail)}</small>` : ""}</span></div>`;

const section = (title, body, footer = "") => `<section>${title ? `<h2>${title}</h2>` : ""}
  <div class="card">${body}</div>${footer ? `<p class="note">${footer}</p>` : ""}</section>`;

const segmented = (action, options, current, label) => `<div class="segmented" role="group" aria-label="${label}">
  ${options.map(([value, name]) => `<button data-act="${action}" data-value="${value}" aria-pressed="${value === current}">${name}</button>`).join("")}</div>`;

const header = (title, left = "", right = "") => `<header><div class="bar"><div>${left}</div><div>${right}</div></div><h1>${escapeHTML(title)}</h1></header>`;
const roundButton = (action, name, image, attributes = "") =>
  `<button class="round" data-act="${action}" aria-label="${name}" ${attributes}>${icon(icons[image])}</button>`;
const settingsButton = () => roundButton("settings", "Settings", "settings");
const monthArrows = () => `<div class="pair">${roundButton("month", "Previous month", "left", 'data-step="-1"')}
  ${roundButton("month", "Next month", "right", `data-step="1" ${state.monthOffset >= 0 ? "disabled" : ""}`)}</div>`;

const activityRows = log => activities.map(({ flag, name }) => `<button class="row check" data-act="toggle" data-flag="${flag}" aria-pressed="${log[flag]}">
  ${icon(icons[flag], flag)}<span class="grow">${name}</span><span class="tick">${log[flag] ? icon('<path d="m6.5 12.5 3.7 3.5 7.3-8"/>') : ""}</span></button>`).join("")
  + (log.other ? `<div class="row"><input class="text" data-input="activity" value="${escapeHTML(log.text)}" maxlength="200"
    placeholder="Which activity? e.g. swimming" aria-label="Activity name" enterkeyhint="done"></div>` : "");

const weightInput = value => `<div class="row stepper">
  <button data-step="-0.1" aria-label="Decrease by 0.1 kg">${icon(icons.minus)}</button>
  <label><input data-input="weight" inputmode="decimal" autocomplete="off" value="${escapeHTML(value)}" maxlength="6"
    placeholder="${L.weightText(72.5)}" aria-label="Weight in kilograms"><span>kg</span></label>
  <button data-step="0.1" aria-label="Increase by 0.1 kg">${icon(icons.plus)}</button></div>`;

const dateInput = (label, name, date, { min, max } = {}) => `<label class="row"><span class="grow">${label}</span>
  <input type="date" data-date="${name}" value="${L.keyOf(date)}" ${min ? `min="${L.keyOf(min)}"` : ""} ${max ? `max="${L.keyOf(max)}"` : ""} required></label>`;

const shortDate = date => L.formatDate(date, { day: "numeric", month: "short", year: "numeric" });
const latestText = () => store.weights.length ? L.weightText(store.weights[0].kg) : "";

// MARK: Today

function todayView() {
  const entry = store.weights.find(({ date }) => L.keyOf(new Date(date)) === L.keyOf(today));
  const needsInstall = /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone;
  const weight = entry
    ? `<button class="row" data-act="edit" data-id="${escapeHTML(entry.id)}"><span class="grow big">${L.kg(entry.kg)}
        <small>Saved at ${L.formatDate(new Date(entry.date), { hour: "2-digit", minute: "2-digit" })}</small></span><span class="link">Edit</span></button>`
    : `${weightInput(state.draft ?? latestText())}<button class="row action" data-act="saveToday">Save weight</button>`;

  return header("Today")
    + (needsInstall ? `<section><div class="card tip"><b>Add Routine to your Home Screen first</b>
        <p>Tap Share, then Add to Home Screen, and open it from there. In Safari your entries are kept separately and may be deleted after 7 days without a visit.</p></div></section>` : "")
    + section(L.formatDate(today, { weekday: "long", day: "numeric", month: "long" }), activityRows(store.log(today)), "Saved automatically.")
    + section("Weight", weight);
}

// MARK: Weight

function weightView() {
  const add = roundButton("add", "Add weight", "plus");
  if (!store.weights.length) {
    return `${header("Weight", "", add)}<div class="empty">${icon(icons.weight)}<b>No weigh-ins yet</b><p>Tap + to add your weight.</p></div>`;
  }
  const [latest, previous] = store.weights;
  const current = L.weightStats(L.within(store.weights, L.lastDays(30, today)));
  const before = L.weightStats(L.within(store.weights, L.lastDays(30, today, 30)));
  const tile = (title, value, change, comparison) => `<div><span>${title}</span><b>${value}</b>
    ${change === null ? "" : `<small>${L.signedKg(change)} ${comparison}</small>`}</div>`;

  const dates = L.weightDates(state.range, store.weights, today, state.from, state.to);
  const entries = L.within(store.weights, dates).reverse();
  const stats = L.weightStats(entries);
  const stat = (name, value) => `<div><small>${name}</small><b>${value}</b></div>`;
  const history = state.showsAll ? store.weights : store.weights.slice(0, 20);

  return header("Weight", "", add)
    + `<section><div class="card tiles">
        ${tile("Latest", L.kg(latest.kg), previous ? latest.kg - previous.kg : null, "vs previous")}
        ${tile("30-day average", current ? L.kg(current.average) : "–", current && before ? current.average - before.average : null, "vs previous 30 days")}
      </div></section>`
    + section("Chart", `<div class="pad">${segmented("range", ranges, state.range, "Range")}</div>
        ${state.range === "custom" ? dateInput("From", "from", state.from, { max: state.to }) + dateInput("To", "to", state.to, { min: state.from, max: today }) : ""}
        ${stats ? `${weightChart(entries, dates)}<div class="stats">
          ${stat("Change", stats.change === null ? "–" : L.signedKg(stats.change))}${stat("Average", L.kg(stats.average))}
          ${stat("Lowest", L.kg(stats.lowest.kg))}${stat("Highest", L.kg(stats.highest.kg))}</div>`
          : '<p class="none">No weigh-ins in this range</p>'}`)
    + section("History", history.map(entry => `<button class="row" data-act="edit" data-id="${escapeHTML(entry.id)}">
        <span class="grow">${shortDate(new Date(entry.date))}</span><b>${L.kg(entry.kg)}</b></button>`).join("")
        + (history.length < store.weights.length ? `<button class="row action" data-act="showAll">Show all ${store.weights.length}</button>` : ""),
        "Tap an entry to edit or delete it.");
}

function weightChart(entries, dates) {
  const width = 340, height = 215, left = 8, right = 304, top = 42, bottom = 190, week = 7 * 86400000;
  const end = dates.end.getTime();
  // Co najmniej tydzień na osi, żeby jeden dzień nie rozciągał się na cały wykres.
  const start = Math.min(dates.start.getTime(), end - week);
  const values = entries.map(entry => entry.kg);
  let low = values.reduce((a, b) => Math.min(a, b)), high = values.reduce((a, b) => Math.max(a, b));
  if (high - low < 1) { low -= 0.5; high += 0.5; }
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find(size => Math.ceil(high / size) - Math.floor(low / size) <= 5);
  low = Math.floor(low / step) * step;
  high = Math.ceil(high / step) * step;

  const x = time => left + (time - start) / (end - start) * (right - left);
  const y = value => bottom - (value - low) / (high - low) * (bottom - top);
  const isLong = end - start > 26 * week;
  const points = entries.map(entry => `${x(entry.date).toFixed(1)},${y(entry.kg).toFixed(1)}`);
  const selected = entries.find(entry => entry.id === state.selected);

  let grid = "";
  for (let value = low; value <= high + step / 2; value += step) {
    grid += `<line class="grid" x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"/>
      <text x="${right + 6}" y="${y(value) + 4}">${L.formatNumber(value, step < 1 ? 1 : 0)}</text>`;
  }
  for (let i = 0; i < 4; i++) {
    const date = L.addDays(new Date(start), Math.round((end - start) / 86400000 * i / 4));
    grid += `<line class="grid dash" x1="${x(date)}" x2="${x(date)}" y1="${top}" y2="${bottom}"/>
      <text x="${x(date)}" y="${bottom + 17}">${L.formatDate(date, isLong ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" })}</text>`;
  }
  let bubble = "";
  if (selected) {
    const at = x(selected.date), label = Math.min(Math.max(at, 45), right - 15);
    bubble = `<line class="mark" x1="${at}" x2="${at}" y1="${top}" y2="${bottom}"/><circle cx="${at}" cy="${y(selected.kg)}" r="5.5"/>
      <text class="strong" x="${label}" y="16" text-anchor="middle">${L.kg(selected.kg)}</text>
      <text x="${label}" y="32" text-anchor="middle">${shortDate(new Date(selected.date))}</text>`;
  }
  return `<svg class="chart" data-chart="weight" viewBox="0 0 ${width} ${height}" role="img" aria-label="Weight chart, ${entries.length} weigh-ins">
    ${grid}<polyline points="${points.join(" ")}"/>
    ${entries.map(entry => `<circle cx="${x(entry.date).toFixed(1)}" cy="${y(entry.kg).toFixed(1)}" r="${entries.length > 60 ? 1.5 : 3}" data-id="${escapeHTML(entry.id)}"/>`).join("")}${bubble}</svg>`;
}

// MARK: Workouts

const monthTitle = date => L.formatDate(date, { month: "long", year: "numeric" });

function workoutsView() {
  const month = L.monthStart(today, state.monthOffset);
  const cells = L.monthGrid(month).map(date => {
    if (!date) return "<i></i>";
    const log = store.log(date);
    const done = activities.filter(({ flag }) => log[flag]);
    const label = [L.formatDate(date, { day: "numeric", month: "long" }), ...done.map(({ name }) => name)].join(", ");
    return `<button class="day ${L.keyOf(date) === L.keyOf(today) ? "now" : ""}" data-act="day" data-key="${L.keyOf(date)}"
      aria-label="${label}" ${date > today ? "disabled" : ""}><span>${date.getDate()}</span>${done.map(({ flag }) => icon(icons[flag], flag)).join("")}</button>`;
  });
  return header(monthTitle(month), "", monthArrows())
    + `<div class="calendar">${L.weekdayNames().map(name => `<b>${name}</b>`).join("")}${cells.join("")}</div>
      <div class="legend">${activities.map(({ flag, name }) => `<span>${icon(icons[flag], flag)}${name}</span>`).join("")}</div>`;
}

// MARK: Summary

function summaryView() {
  const isMonth = state.summary === "month";
  const month = L.monthStart(today, state.monthOffset);
  return header(isMonth ? monthTitle(month) : "Summary", settingsButton(), isMonth ? monthArrows() : "")
    + `<section>${segmented("summary", [["month", "Month"], ["custom", "Custom range"]], state.summary, "Period")}</section>`
    + (isMonth ? monthSections(L.monthSummary(store.data, month, today)) : rangeSections());
}

const countRow = ({ flag, name }, count, detail) => `<div class="row">${icon(icons[flag], flag)}<span class="grow">${name}</span>
  <span class="value">${L.daysText(count)}${detail ? `<small>${detail}</small>` : ""}</span></div>`;

const namesSection = names => section("Other activities", names.length
  ? names.map(({ name, count }) => row(name, `×${count}`)).join("") : '<p class="none">No other activities in this period</p>');

function weightSection(stats, withYear, emptyText) {
  if (!stats) return section("Weight", `<p class="none">${emptyText}</p>`);
  const options = { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}) };
  const entryRow = (title, entry) => row(title, L.kg(entry.kg), "", L.formatDate(new Date(entry.date), options));
  if (stats.change === null) return section("Weight", entryRow("Only weigh-in", stats.first));
  return section("Weight", entryRow("First weigh-in", stats.first) + entryRow("Latest", stats.last)
    + row("Change", L.signedKg(stats.change)) + row("Average", L.kg(stats.average))
    + (withYear ? entryRow("Lowest", stats.lowest) + entryRow("Highest", stats.highest) : ""));
}

function monthSections(summary) {
  const change = flag => {
    if (!summary.previousCounts) return "";
    const difference = summary.counts[flag] - summary.previousCounts[flag];
    return difference === 0 ? "no change" : `${difference > 0 ? "+" : "−"}${L.daysText(Math.abs(difference))}`;
  };
  const { start, end } = summary.previousPeriod;
  const period = summary.previousCounts && new Intl.DateTimeFormat(L.region.tag, { day: "numeric", month: "long" }).formatRange(start, L.addDays(end, -1));
  const percent = summary.elapsed ? Math.round(summary.counts.supplements / summary.elapsed * 100) : 0;

  return section("Activity", activities.map(activity => countRow(activity, summary.counts[activity.flag], change(activity.flag))).join(""),
      period ? `Compared with ${period}.` : "No entries last month to compare with.")
    + section("Supplement consistency", `<div class="progress"><b>${percent}%</b><span>${summary.counts.supplements} of ${L.daysText(summary.elapsed)}</span>
        <div><i style="width:${percent}%"></i></div></div>`)
    + weightSection(summary.weight, false, "No weigh-ins this month")
    + namesSection(summary.names);
}

function summaryDates() {
  const to = state.summaryTo || today;
  const from = state.summaryFrom || L.firstEntryDate(store.data) || today;
  return { from: from < to ? L.startOfDay(from) : to, to };
}

function rangeSections() {
  const { from, to } = summaryDates();
  const range = L.daysThrough(from, to);
  const summary = L.rangeSummary(store.data, range);
  const several = summary.months.length > 1;
  const best = several ? summary.best : null, streak = summary.streak;
  const records = (best ? row("Best gym month", L.daysText(best.counts.gym), "", monthTitle(best.start)) : "")
    + (streak ? row("Longest supplement streak", L.daysText(streak.length), "",
      streak.length === 1 ? shortDate(streak.first) : `${shortDate(streak.first)} – ${shortDate(streak.last)}`) : "");

  return section("", dateInput("From", "summaryFrom", from, { max: to }) + dateInput("To", "summaryTo", to, { min: from, max: today })
      + (state.summaryFrom || state.summaryTo ? '<button class="row action" data-act="allTime">Show all time</button>' : ""),
      `Selected period: ${L.daysText(L.dayDiff(range.start, range.end))}.`)
    + section("Activity", activities.map(activity => {
      const total = summary.totals[activity.flag];
      return countRow(activity, total.count, total.perWeek === null ? "" : `${L.formatNumber(total.perWeek)} per week`);
    }).join(""), "Weekly averages start from the first time you logged each activity.")
    + (several ? section("Month by month", `<div class="pad">${segmented("charted", [["gym", "Gym"], ["supplements", "Supplements"], ["other", "Other"]], state.charted, "Activity")}</div>${monthChart(summary.months)}`,
      "Days per month. Tap a bar to open that month.") : "")
    + (records ? section("Records", records) : "")
    + weightSection(summary.weight, true, "No weigh-ins in this period")
    + namesSection(summary.names);
}

function monthChart(months) {
  const width = 340, height = 180, left = 8, right = 332, top = 20, bottom = 155;
  const slot = (right - left) / months.length;
  const highest = months.reduce((top, month) => Math.max(top, month.counts[state.charted]), 4);
  const every = Math.ceil(months.length / 6);
  return `<svg class="chart ${state.charted}" viewBox="0 0 ${width} ${height}" role="group" aria-label="Days per month">
    <line class="grid" x1="${left}" x2="${right}" y1="${bottom}" y2="${bottom}"/>
    ${months.map((month, index) => {
      const count = month.counts[state.charted], size = count / highest * (bottom - top), at = left + slot * index;
      const middle = at + slot / 2;
      return `<g data-act="openMonth" data-key="${L.keyOf(month.start)}" role="button" aria-label="${monthTitle(month.start)}, ${L.daysText(count)}">
        <rect class="hit" x="${at}" y="0" width="${slot}" height="${height}"/>
        <rect x="${at + slot * 0.14}" y="${bottom - size}" width="${slot * 0.72}" height="${size}" rx="${Math.min(3, slot / 6)}"/>
        ${count && months.length <= 12 ? `<text x="${middle}" y="${bottom - size - 5}" text-anchor="middle">${count}</text>` : ""}
        ${index % every === 0 ? `<text x="${middle}" y="${bottom + 17}" text-anchor="middle">${L.formatDate(month.start, months.length > 12 ? { month: "short", year: "2-digit" } : { month: "short" })}</text>` : ""}</g>`;
    }).join("")}</svg>`;
}

// MARK: Rysowanie

const views = { today: todayView, weight: weightView, workouts: workoutsView, summary: summaryView };

function render() {
  $("view").innerHTML = views[state.tab]();
  $("tabs").innerHTML = tabs.map(([tab, name]) => `<button data-act="tab" data-value="${tab}" ${tab === state.tab ? 'aria-current="page"' : ""}>
    ${icon(icons[tab])}<span>${name}</span></button>`).join("");
  updateWeightInputs($("view"));
  if (store.error) {
    const message = store.error;
    store.error = null;
    showAlert("Something went wrong", message);
  }
}

/** Blokuje zapis i przyciski − i +, gdy wpisana waga jest niepoprawna. */
function updateWeightInputs(root) {
  const input = root.querySelector('[data-input="weight"]');
  if (!input) return;
  root.querySelectorAll("[data-step]").forEach(button => {
    if (button.closest(".stepper")) button.disabled = L.adjustWeight(input.value, Number(button.dataset.step)) === null;
  });
  const save = root.querySelector('[data-act="saveToday"], [data-act="saveWeight"]');
  if (save) save.disabled = L.parseWeight(input.value) === null;
}

let toastTimer;
function showUndo(text, undo) {
  clearTimeout(toastTimer);
  const toast = $("toast");
  toast.innerHTML = `<span>${escapeHTML(text)}</span><button>Undo</button>`;
  toast.querySelector("button").onclick = () => { hideUndo(); undo(); render(); };
  toast.hidden = false;
  toastTimer = setTimeout(hideUndo, 8000);
}
function hideUndo() {
  clearTimeout(toastTimer);
  $("toast").hidden = true;
}

// MARK: Okna

function openSheet(title, body, left, right) {
  const sheet = $("sheet");
  sheet.innerHTML = `<div class="sheetbar"><div>${left}</div><b>${escapeHTML(title)}</b><div>${right}</div></div>${body}`;
  if (!sheet.open) { sheet.showModal(); sheet.focus(); } // bez ramki wokół pierwszego przycisku
  updateWeightInputs(sheet);
}
const closeSheet = () => $("sheet").close();

function showAlert(title, message, action = null) {
  return new Promise(resolve => {
    const dialog = $("alert");
    dialog.innerHTML = `<b>${escapeHTML(title)}</b><p>${escapeHTML(message)}</p><div>
      ${action ? '<button value="cancel">Cancel</button>' : ""}<button value="ok" class="${action ? "danger" : ""}">${action || "OK"}</button></div>`;
    let isConfirmed = false;
    dialog.onclick = event => {
      const button = event.target.closest("button");
      if (button) { isConfirmed = button.value === "ok"; dialog.close(); }
    };
    dialog.onclose = () => resolve(isConfirmed);
    if (!dialog.open) { dialog.showModal(); dialog.focus(); }
  });
}

let edited = null; // pomiar otwarty w oknie; bez `id`, gdy jest nowy
function openWeight(entry) {
  edited = entry || { date: Date.now() };
  const date = new Date(edited.date);
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  openSheet(entry ? "Edit weigh-in" : "New weigh-in", `<div class="card">${weightInput(entry ? L.weightText(entry.kg) : latestText())}
      ${dateInput("Date", "date", date, { max: today })}
      <label class="row"><span class="grow">Time</span><input type="time" data-time value="${time}" required></label></div>
    <p class="note" data-error></p>
    ${entry ? '<div class="card"><button class="row danger" data-act="deleteWeight">Delete weigh-in</button></div>' : ""}`,
    '<button data-act="close">Cancel</button>', '<button class="strong" data-act="saveWeight">Save</button>');
}

let editedDay = null; // { date, log }
function openDay() {
  openSheet(L.formatDate(editedDay.date, { day: "numeric", month: "long" }), `<div class="card">${activityRows(editedDay.log)}</div>`,
    '<button data-act="close">Cancel</button>', '<button class="strong" data-act="saveDay">Done</button>');
}

function openSettings() {
  const undoButton = name => `<button class="row action" data-act="undoAll">${icon(icons.undo)}${name}</button>`;
  const kind = store.undoable?.kind, isEmpty = store.isEmpty;
  openSheet("Settings", `<h2>Your data</h2><div class="card">
      <button class="row action" data-act="export" ${isEmpty ? "disabled" : ""}>${icon(icons.export)}Export data</button>
      <button class="row action" data-act="import">${icon(icons.import)}Import data</button>
      ${kind === "import" ? undoButton("Undo import") : ""}</div>
    <p class="note">Your entries are stored only on this device. Export them from time to time, and before you change phones. You can also open the file in Excel.</p>
    <div class="card">${kind === "delete" ? undoButton("Undo delete")
      : `<button class="row danger" data-act="deleteAll" ${isEmpty ? "disabled" : ""}>${icon(icons.trash)}Delete all data</button>`}</div>
    ${kind === "delete" ? '<p class="note">You can undo until you add something new or close the app.</p>' : ""}`,
    "", '<button class="strong" data-act="close">Done</button>');
}

const contents = ({ weights, days }) => {
  const dayCount = Object.keys(days).length;
  return `${weights.length} ${weights.length === 1 ? "weigh-in" : "weigh-ins"} and ${L.daysText(dayCount)} with activities`;
};

async function exportData() {
  const file = new File([L.toCSV(store.data)], `Routine ${L.keyOf(new Date())}.csv`, { type: "text/csv" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === "AbortError") return; // zamknięte okno udostępniania
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

$("file").addEventListener("change", async event => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    const data = L.fromCSV(await file.text());
    if (!data.weights.length && !Object.keys(data.days).length) {
      await showAlert("Your data", "This file has no entries, so nothing was imported.");
    } else if (store.isEmpty || await showAlert("Replace your data?",
      `The file has ${contents(data)}. It will replace what's in the app now: ${contents(store.data)}.`, "Replace")) {
      if (store.replaceAll(data)) {
        resetViews();
        await showAlert("Your data", `Imported ${contents(data)}.`);
      }
    }
  } catch (error) {
    await showAlert("Your data", error.message);
  }
  event.target.value = "";
  render();
  if ($("sheet").open) openSettings();
});

/** Po wymianie wszystkich danych stare zaznaczenia i zakresy tracą sens. */
function resetViews() {
  Object.assign(state, { draft: null, selected: null, showsAll: false, summaryFrom: null, summaryTo: null });
  hideUndo();
}

// MARK: Działania

const actions = {
  tab({ value }) {
    if (value !== state.tab) { state.tab = value; state.draft = null; }
    render();
    scrollTo(0, 0);
  },
  month({ step }) { state.monthOffset = Math.min(0, state.monthOffset + Number(step)); render(); },
  range({ value }) { state.range = value; state.selected = null; render(); },
  summary({ value }) { state.summary = value; render(); },
  charted({ value }) { state.charted = value; render(); },
  showAll() { state.showsAll = true; render(); },
  allTime() { state.summaryFrom = state.summaryTo = null; render(); },
  openMonth({ key }) {
    const date = L.dateOf(key);
    state.monthOffset = Math.min(0, (date.getFullYear() - today.getFullYear()) * 12 + date.getMonth() - today.getMonth());
    state.summary = "month";
    render();
    scrollTo(0, 0);
  },

  toggle({ flag }) {
    if ($("sheet").open) {
      editedDay.log[flag] = !editedDay.log[flag];
      openDay();
    } else {
      const log = store.log(today);
      log[flag] = !log[flag];
      store.setLog(today, log);
      render();
    }
  },
  day({ key }) {
    const date = L.dateOf(key);
    editedDay = { date, log: store.log(date) };
    openDay();
  },
  saveDay() {
    editedDay.log.text = editedDay.log.text.trim();
    if (store.setLog(editedDay.date, editedDay.log)) closeSheet();
    render();
  },

  saveToday() {
    const value = L.parseWeight($("view").querySelector('[data-input="weight"]').value);
    if (value !== null && store.putWeight({ date: Date.now(), kg: value })) state.draft = null;
    render();
  },
  add() { openWeight(); },
  edit({ id }) { openWeight(store.weights.find(entry => entry.id === id)); },
  saveWeight() {
    const sheet = $("sheet"), before = new Date(edited.date);
    const value = L.parseWeight(sheet.querySelector('[data-input="weight"]').value);
    const day = L.dateOf(sheet.querySelector("[data-date]").value);
    const [hours, minutes] = sheet.querySelector("[data-time]").value.split(":").map(Number);
    const fail = text => { sheet.querySelector("[data-error]").textContent = text; };
    if (value === null) return fail("Enter a weight between 20 and 400 kg.");
    if (!day || Number.isNaN(hours) || minutes === undefined) return fail("Choose a date and time.");
    day.setHours(hours, minutes);
    // Bez zmiany daty zostają też sekundy, żeby kolejność wpisów się nie zmieniła.
    const isSame = L.keyOf(day) === L.keyOf(before) && hours === before.getHours() && minutes === before.getMinutes();
    const date = isSame ? edited.date : day.getTime();
    if (date > Date.now()) return fail("The date can't be in the future.");
    if (store.putWeight({ id: edited.id, date, kg: value })) { state.draft = state.selected = null; closeSheet(); }
    render();
  },
  deleteWeight() {
    const entry = edited;
    if (store.removeWeight(entry.id)) {
      state.draft = state.selected = null;
      closeSheet();
      showUndo(`Deleted ${L.kg(entry.kg)}`, () => store.putWeight(entry));
    }
    render();
  },

  settings() { openSettings(); },
  close() { closeSheet(); },
  export() { return exportData(); },
  import() { $("file").click(); },
  async deleteAll() {
    if (!await showAlert("Delete all data?", `This removes ${contents(store.data)} from this device. Export your data first if you might need it later.`, "Delete")) return;
    if (store.deleteAll()) resetViews();
    render();
    openSettings();
  },
  undoAll() {
    if (store.undoAll()) resetViews();
    render();
    openSettings();
  }
};

document.addEventListener("click", event => {
  const chart = event.target.closest('[data-chart="weight"]');
  if (chart) return selectPoint(chart, event.clientX);
  if (event.target === $("sheet")) return closeSheet(); // dotknięcie tła
  const target = event.target.closest("[data-act]");
  if (target && !target.disabled) actions[target.dataset.act](target.dataset);
});

function selectPoint(chart, clientX) {
  let nearest = null, distance = Infinity;
  for (const point of chart.querySelectorAll("circle[data-id]")) {
    const box = point.getBoundingClientRect(), gap = Math.abs(box.left + box.width / 2 - clientX);
    if (gap < distance) { distance = gap; nearest = point.dataset.id; }
  }
  state.selected = nearest === state.selected ? null : nearest;
  render();
}

document.addEventListener("input", event => {
  const { target } = event, inSheet = $("sheet").contains(target);
  if (target.dataset.input === "weight") {
    if (!inSheet) state.draft = target.value;
    updateWeightInputs(inSheet ? $("sheet") : $("view"));
  } else if (target.dataset.input === "activity") {
    if (inSheet) editedDay.log.text = target.value;
    else store.setLog(today, { ...store.log(today), text: target.value });
  }
});

document.addEventListener("change", event => {
  const name = event.target.dataset.date;
  if (!name || name === "date") return;
  const date = L.dateOf(event.target.value);
  // Pole daty na iPhonie nie pilnuje samo zakresu.
  const { from, to } = name.startsWith("summary") ? summaryDates() : state;
  if (date) state[name] = name.toLowerCase().endsWith("from") ? new Date(Math.min(date, to)) : new Date(Math.min(today, Math.max(date, from)));
  state.selected = null;
  render();
});

document.addEventListener("focusin", event => {
  if (event.target.dataset.input === "weight") setTimeout(() => event.target.select(), 0);
});
document.addEventListener("keydown", event => {
  if (event.key === "Enter" && event.target.matches("input")) event.target.blur();
});

// Przyciski − i +: dotknięcie zmienia o 0,1 kg, a przytrzymanie powtarza.
let repeat;
const stopRepeat = () => { clearTimeout(repeat); repeat = null; };
function stepWeight(button) {
  const input = button.closest(".stepper").querySelector("input");
  const next = L.adjustWeight(input.value, Number(button.dataset.step));
  if (next === null) return false;
  input.value = next;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}
let wasHeld = false;
document.addEventListener("pointerdown", event => {
  const button = event.target.closest(".stepper [data-step]");
  if (!button) return;
  wasHeld = false;
  const tick = () => { wasHeld = true; repeat = stepWeight(button) ? setTimeout(tick, 90) : null; };
  stopRepeat();
  repeat = setTimeout(tick, 450);
});
["pointerup", "pointercancel"].forEach(name => document.addEventListener(name, stopRepeat));
document.addEventListener("click", event => {
  const button = event.target.closest(".stepper [data-step]");
  if (button && !wasHeld) stepWeight(button);
  wasHeld = false;
});

document.addEventListener("visibilitychange", () => {
  stopRepeat();
  if (document.hidden || L.keyOf(today) === L.keyOf(new Date())) return;
  if (L.keyOf(state.to) === L.keyOf(today)) state.to = L.startOfDay(new Date());
  today = L.startOfDay(new Date());
  state.draft = null;
  render();
});
// Zmiana zapisana w drugiej karcie przeglądarki.
addEventListener("storage", event => { if (store.isOwnKey(event.key)) { store.load(); render(); } });

L.setRegion(navigator.language || "en-GB");
store.load();
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
