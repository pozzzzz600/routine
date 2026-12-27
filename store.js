import { emptyLog, isEmptyLog, keyOf, newID } from "./logic.js";

// Dane zostają w pamięci przeglądarki na tym urządzeniu; nic nie jest nigdzie wysyłane.
const prefix = "routine.";
const mainKey = `${prefix}data`;

export const store = {
  weights: [], // od najnowszych
  days: {},    // klucz „2026-12-27”
  undoable: null, // { kind: "import" | "delete", data }
  error: null,

  load() {
    this.weights = [];
    this.days = {};
    let text = null;
    try {
      text = localStorage.getItem(mainKey);
      if (!text) return;
      const data = JSON.parse(text);
      if (!Array.isArray(data.weights) || typeof data.days !== "object" || !data.days) throw new Error("format");
      this.weights = data.weights;
      this.days = data.days;
    } catch {
      // Odkładamy nieczytelne dane na bok, żeby kolejny zapis ich nie nadpisał.
      try { if (text) localStorage.setItem(`${prefix}damaged-${Date.now()}`, text); } catch { /* brak miejsca */ }
      this.error = "Your saved data couldn't be read. A copy has been kept.";
    }
  },

  /** Zapisuje nowy stan, a dopiero potem go przyjmuje, więc nieudany zapis niczego nie zmienia. */
  commit(weights, days) {
    try {
      localStorage.setItem(mainKey, JSON.stringify({ weights, days }));
    } catch {
      this.error = "Your data couldn't be saved. Check that your browser isn't in private mode and has free space.";
      return false;
    }
    this.weights = weights;
    this.days = days;
    this.undoable = null;
    navigator.storage?.persist?.().catch(() => {});
    return true;
  },

  get data() { return { weights: this.weights, days: this.days }; },
  get isEmpty() { return !this.weights.length && !Object.keys(this.days).length; },

  log(date) { return { ...(this.days[keyOf(date)] || emptyLog()) }; },

  setLog(date, log) {
    const days = { ...this.days };
    if (isEmptyLog(log)) delete days[keyOf(date)];
    else days[keyOf(date)] = { ...log, text: log.other ? log.text : "" };
    return this.commit(this.weights, days);
  },

  /** Dodaje pomiar albo zastępuje istniejący o tym samym `id`. */
  putWeight(entry) {
    const rest = this.weights.filter(other => other.id !== entry.id);
    return this.commit([...rest, { ...entry, id: entry.id || newID() }].sort((a, b) => b.date - a.date), this.days);
  },

  removeWeight(id) { return this.commit(this.weights.filter(entry => entry.id !== id), this.days); },

  replaceAll(data) {
    const previous = this.data;
    if (!this.commit(data.weights, data.days)) return false;
    this.undoable = { kind: "import", data: previous };
    return true;
  },

  deleteAll() {
    const previous = this.data;
    if (!this.commit([], {})) return false;
    Object.keys(localStorage)
      .filter(key => key.startsWith(prefix) && key !== mainKey)
      .forEach(key => localStorage.removeItem(key));
    this.undoable = { kind: "delete", data: previous };
    return true;
  },

  undoAll() { return this.undoable ? this.commit(this.undoable.data.weights, this.undoable.data.days) : false; },

  isOwnKey: key => key === mainKey || key === null
};
