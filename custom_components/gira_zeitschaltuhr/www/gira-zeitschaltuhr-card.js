/*
 * Gira Zeitschaltuhr für Home Assistant
 * Zeitschaltuhren im Stil der Gira Smart Home App, gespeichert in der
 * Scheduler-Integration (nielsfaber/scheduler-component).
 *
 * 1) Kachel mit Uhr-Symbol (pro Gerät, öffnet die Zeitschaltuhren als Popup):
 *      type: custom:gira-zeitschaltuhr-tile
 *      entity: cover.rollade_wohnzimmer
 *      card:                      (optional, beliebige Karte; Standard: tile)
 *        type: tile
 *        entity: cover.rollade_wohnzimmer
 *        features: [{type: cover-open-close}]
 *
 * 2) Geräteliste (z. B. für eine Übersicht):
 *      type: custom:gira-zeitschaltuhr-card
 *      title: Zeitschaltuhren
 *      entities: [cover.a, {entity: light.b, name: Esstisch}]
 */

const GZ_VERSION = "2.3.0b2";
const RANDOM_SCRIPT = "script.gira_zeitschaltuhr_zufall";   // ohne Integration (bis v1.5.0)
const RANDOM_SERVICE = "gira_zeitschaltuhr.zufall";         // mit Integration
const RANDOM_MIN = 15;                                     // Standard: ±15 min
const RANDOM_CHOICES = [5, 10, 15, 20, 30, 45, 60];       // wählbares Zufallsfenster (± Minuten)
const RANDOM_MAX = 6 * 60;                                 // eigene Zeit: höchstens ±6 Std.
const WD = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const WD_DE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const ITEM_H = 56;
// Helligkeit als Auslöser. Mit Integration kommen Sensor und Schwelle aus deren Optionen
// (WebSocket gira_zeitschaltuhr/config); ohne Integration gelten die Werte von v1.5.0.
const LUX_SENSOR = "binary_sensor.dammerung";              // an = dunkel (unter der Schwelle)
const LUX_THRESHOLD = "input_number.dammerungsschwelle";
const LUX_VALUE = "sensor.wetterstation_aussenhelligkeit";
const LUX_WINDOW_MIN = 12 * 60;                            // Fenster ab "frühestens", max. bis 23:59
const isLuxMode = (m) => m === "dark" || m === "bright";
// Nur ohne Integration: Auslöser "Helligkeit" wird angeboten, wenn binary_sensor.dammerung
// existiert, und lässt sich über die Ressourcen-URL abschalten (…&helligkeit=aus).
const LUX_URL_OFF = (() => {
  try {
    const v = new URL(import.meta.url).searchParams.get("helligkeit");
    return v !== null && ["aus", "off", "0", "false", "nein"].includes(v.toLowerCase());
  } catch (e) {
    return false;
  }
})();

/* Einstellungen der Integration (null = Integration nicht installiert/eingerichtet) */
const GZConfig = {
  cfg: null,
  loaded: false,
  _hass: null,
  _fetching: null,
  _listeners: new Set(),
  async fetch(hass) {
    if (hass) this._hass = hass;
    if (!this._hass || this._fetching) return this._fetching;
    this._fetching = (async () => {
      let cfg = null;
      try {
        const r = await this._hass.callWS({ type: "gira_zeitschaltuhr/config" });
        cfg = r && r.configured ? r : null;
      } catch (e) {
        cfg = null;
      }
      const changed = JSON.stringify(cfg) !== JSON.stringify(this.cfg) || !this.loaded;
      this.cfg = cfg;
      this.loaded = true;
      this._fetching = null;
      if (changed) this._listeners.forEach((cb) => cb());
    })();
    return this._fetching;
  },
  listen(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  },
};
const luxSensorId = () => (GZConfig.cfg ? GZConfig.cfg.dusk_entity : LUX_SENSOR);
const luxEnabled = (hass) => {
  const c = GZConfig.cfg;
  if (c) return !!(c.lux_enabled && c.dusk_entity && hass?.states?.[c.dusk_entity]);
  return !LUX_URL_OFF && !!hass?.states?.[LUX_SENSOR];
};
const isLuxCondition = (c) =>
  c && (c.entity_id === LUX_SENSOR || (!!GZConfig.cfg?.dusk_entity && c.entity_id === GZConfig.cfg.dusk_entity));
const LINKABLE_EXCLUDE =/^cover\.ev\d_/; // Autofenster nicht als Verknüpfung anbieten

const pad2 = (n) => String(n).padStart(2, "0");
const fmtHM = (min) => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;
const fmtHMS = (min) => `${fmtHM(min)}:00`;
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseClock(str) {
  const p = String(str).split(":").map((x) => parseInt(x, 10) || 0);
  return (p[0] || 0) * 60 + (p[1] || 0);
}

/* "07:00:00" | "sunrise+01:00:00" | "sunset-00:30:00" -> {mode, minutes} */
function parseStart(start) {
  const m = /^(sunrise|sunset)([+-])([0-9:]+)$/.exec(start || "");
  if (m) {
    const off = parseClock(m[3]);
    return { mode: m[1], minutes: m[2] === "-" ? -off : off };
  }
  return { mode: "time", minutes: parseClock(start) };
}

function daysFromWeekdays(weekdays) {
  const d = [false, false, false, false, false, false, false];
  for (const w of weekdays || []) {
    if (w === "daily") d.fill(true);
    else if (w === "workday") [0, 1, 2, 3, 4].forEach((i) => (d[i] = true));
    else if (w === "weekend") { d[5] = true; d[6] = true; }
    else if (WD.includes(w)) d[WD.indexOf(w)] = true;
  }
  return d;
}

function rotateDays(days, shift) {
  const out = new Array(7).fill(false);
  days.forEach((on, i) => { if (on) out[(i + shift + 7) % 7] = true; });
  return out;
}

function daysLabel(days, special) {
  if (special === "workday") return "Werktage";
  const idx = days.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
  if (idx.length === 7) return "Mo-So";
  if (!idx.length) return "-";
  const parts = [];
  let s = idx[0], prev = idx[0];
  const flush = () => {
    if (prev - s >= 2) parts.push(`${WD_DE[s]}-${WD_DE[prev]}`);
    else if (prev - s === 1) parts.push(WD_DE[s], WD_DE[prev]);
    else parts.push(WD_DE[s]);
  };
  for (const i of idx.slice(1)) {
    if (i === prev + 1) { prev = i; continue; }
    flush(); s = prev = i;
  }
  flush();
  return parts.join(", ");
}

/* Dauer als Text: 90 -> "1 Std. 30 Min.", 30 -> "30 Min." */
function durationLabel(min) {
  const a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
  if (!h) return `${m} Min.`;
  return m ? `${h} Std. ${m} Min.` : `${h} Std.`;
}

const sunName = (mode) => (mode === "sunrise" ? "Sonnenaufgang" : "Sonnenuntergang");

/* Versatz zum Sonnenstand als Text: "30 Min. vor Sonnenuntergang", "genau bei Sonnenaufgang" */
function sunOffsetLabel(mode, min) {
  if (!min) return `genau bei ${sunName(mode)}`;
  return `${durationLabel(min)} ${min < 0 ? "vor" : "nach"} ${sunName(mode)}`;
}

/* ---------- Aktionen je Gerätetyp ---------- */

function percentValues(from = 0, to = 100, step = 10) {
  const v = [];
  for (let i = from; i <= to; i += step) v.push(i);
  return v;
}

function actionDefs(stateObj, entityId) {
  const domain = entityId.split(".")[0];
  const attr = stateObj?.attributes || {};
  const sf = attr.supported_features || 0;
  const defs = [];
  if (domain === "cover") {
    defs.push({ key: "open", label: "auffahren", service: "cover.open_cover", data: {} });
    defs.push({ key: "close", label: "zufahren", service: "cover.close_cover", data: {} });
    if (sf & 4)
      defs.push({
        key: "pos", label: "Behanghöhe", unit: "%", values: percentValues(), input: { min: 0, max: 100 },
        service: "cover.set_cover_position",
        toData: (v) => ({ position: 100 - v }), fromData: (d) => 100 - Number(d.position),
        match: (s, d) => s === "cover.set_cover_position" && d.position !== undefined,
      });
    if (sf & 128)
      defs.push({
        key: "tilt", label: "Lamellenposition", unit: "%", values: percentValues(), input: { min: 0, max: 100 },
        service: "cover.set_cover_tilt_position",
        toData: (v) => ({ tilt_position: 100 - v }), fromData: (d) => 100 - Number(d.tilt_position),
        match: (s) => s === "cover.set_cover_tilt_position",
      });
  } else if (domain === "valve") {
    defs.push({ key: "open", label: "öffnen", service: "valve.open_valve", data: {} });
    defs.push({ key: "close", label: "schließen", service: "valve.close_valve", data: {} });
  } else if (domain === "climate") {
    const min = Math.ceil(attr.min_temp ?? 5), max = Math.floor(attr.max_temp ?? 30);
    defs.push({
      key: "temp", label: "Solltemperatur", unit: " °C", values: percentValues(min, max, 1),
      service: "climate.set_temperature",
      toData: (v) => ({ temperature: v }), fromData: (d) => Number(d.temperature),
      match: (s) => s === "climate.set_temperature",
    });
    if (sf & 128) defs.push({ key: "on", label: "einschalten", service: "climate.turn_on", data: {} });
    if (sf & 256) defs.push({ key: "off", label: "ausschalten", service: "climate.turn_off", data: {} });
  } else {
    const d = ["light", "switch", "fan", "input_boolean", "media_player", "siren", "humidifier"].includes(domain) ? domain : "homeassistant";
    defs.push({ key: "on", label: "einschalten", service: `${d}.turn_on`, data: {} });
    defs.push({ key: "off", label: "ausschalten", service: `${d}.turn_off`, data: {} });
    const modes = attr.supported_color_modes || [];
    if (domain === "light" && modes.some((m) => m !== "onoff"))
      defs.push({
        key: "dim", label: "einschalten mit Helligkeit", unit: "%", values: percentValues(10, 100, 10),
        service: "light.turn_on",
        toData: (v) => ({ brightness_pct: v }), fromData: (d) => Number(d.brightness_pct),
        match: (s, d) => s === "light.turn_on" && d.brightness_pct !== undefined,
      });
  }
  return defs;
}

function matchAction(defs, service, data) {
  data = data || {};
  for (const def of defs) if (def.values && def.match(service, data)) return { key: def.key, value: def.fromData(data) };
  for (const def of defs) if (!def.values && def.service === service) return { key: def.key, value: null };
  return null;
}

function actionLabel(defs, sel, service) {
  if (!sel) return service || "?";
  const def = defs.find((d) => d.key === sel.key);
  if (!def) return service;
  return def.values ? `${def.label} ${sel.value}${def.unit}` : def.label;
}

/* Service + Daten für ein Gerät aus Aktions-Schlüssel und Wert (mit Ersatz, falls das Gerät die Aktion nicht kann) */
function resolveAction(stateObj, entityId, key, value) {
  const defs = actionDefs(stateObj, entityId);
  let def = defs.find((d) => d.key === key);
  if (!def && key === "dim") def = defs.find((d) => d.key === "on");
  if (!def && (key === "pos" || key === "tilt")) def = defs.find((d) => d.key === (value >= 50 ? "close" : "open"));
  if (!def) return null;
  return { service: def.service, data: def.values ? def.toData(value ?? def.values[0]) : { ...(def.data || {}) } };
}

/* ---------- Scheduler-Daten ---------- */

const toList = (x) => (Array.isArray(x) ? x : x ? [x] : []);

function isRandomScript(a) {
  return (a.service || a.action) === "script.turn_on" && a.entity_id === RANDOM_SCRIPT;
}
function isRandomService(a) {
  return (a.service || a.action) === RANDOM_SERVICE;
}
function isRandomAction(a) {
  return isRandomScript(a) || isRandomService(a);
}
/* Variablen der Zufallsschaltung (Skript: service_data.variables, Dienst: service_data) */
function randomVars(a) {
  const sd = a.service_data || a.data || {};
  return (isRandomScript(a) ? sd.variables : sd) || null;
}
/* Zufallsaktion bauen: mit Integration als Dienst, sonst über das Skript */
function randomAction(v, asService) {
  if (asService) return { service: RANDOM_SERVICE, service_data: v };
  return { service: "script.turn_on", entity_id: RANDOM_SCRIPT, service_data: { variables: v } };
}

function targetsOfAction(a) {
  const sd = a.service_data || a.data || {};
  if (isRandomAction(a)) return toList(randomVars(a)?.ziel);
  return toList(a.entity_id || sd.entity_id);
}

function scheduleTargets(schedule) {
  const set = new Set();
  for (const ts of schedule.timeslots || []) for (const a of ts.actions || []) targetsOfAction(a).forEach((t) => set.add(t));
  return [...set];
}

/* Timeslots ohne ein Gerät, bereinigt für das Scheduler-Schema */
function slotsWithout(schedule, entityId) {
  return (schedule.timeslots || []).map((ts) => {
    const actions = [];
    for (const a of ts.actions || []) {
      if (isRandomAction(a)) {
        const v = { ...(randomVars(a) || {}) };
        const rest = toList(v.ziel).filter((t) => t !== entityId);
        if (!rest.length) continue;
        v.ziel = rest.length === 1 ? rest[0] : rest;
        actions.push(randomAction(v, isRandomService(a)));
      } else if (!targetsOfAction(a).includes(entityId)) {
        actions.push({ service: a.service || a.action, entity_id: a.entity_id, service_data: a.service_data || {} });
      }
    }
    const out = { start: ts.start, actions };
    if (ts.stop) out.stop = ts.stop;
    if (ts.conditions && ts.conditions.length) {
      out.conditions = ts.conditions;
      if (ts.condition_type) out.condition_type = ts.condition_type;
      if (ts.track_conditions) out.track_conditions = ts.track_conditions;
    }
    return out;
  });
}

function parseSchedule(s) {
  const slots = s.timeslots || [];
  if (slots.length !== 1) return [{ unsupported: true, schedule: s, targets: scheduleTargets(s) }];
  const slot = slots[0];
  const items = [];
  for (const a of slot.actions || []) {
    const service = a.service || a.action;
    const sd = a.service_data || a.data || {};
    if (isRandomAction(a) && randomVars(a)) {
      const v = randomVars(a);
      for (const t of toList(v.ziel))
        items.push({ target: t, service: v.aktion, data: v.daten || {}, random: true, shift: Number(v.versatz ?? RANDOM_MIN) });
    } else {
      const { entity_id, ...rest } = sd;
      for (const t of targetsOfAction(a)) items.push({ target: t, service, data: rest, random: false, shift: 0 });
    }
  }
  const spec = parseStart(slot.start);
  // Helligkeit als Auslöser: Zeitfenster ab "frühestens" + Bedingung auf den Dämmerungs-Sensor
  const luxCond = (slot.conditions || []).find(isLuxCondition);
  if (luxCond && slot.track_conditions) spec.mode = String(luxCond.value) === "on" ? "dark" : "bright";
  const shift = items[0]?.shift || 0;
  let days = daysFromWeekdays(s.weekdays);
  let special = (s.weekdays || []).length === 1 && ["workday", "weekend", "daily"].includes(s.weekdays[0]) ? s.weekdays[0] : null;
  let minutes = spec.minutes + shift;
  if (spec.mode === "time" && minutes >= 1440) {
    minutes -= 1440;
    days = rotateDays(days, 1);
    special = null;
  }
  const targets = [...new Set(items.map((i) => i.target))];
  return items.map((it) => ({
    schedule: s, target: it.target, targets, service: it.service, data: it.data,
    random: it.random, randomMin: it.random ? Math.abs(it.shift) || RANDOM_MIN : 0,
    mode: spec.mode, minutes, days, special,
  }));
}

/* Gemeinsamer Datenspeicher (eine Abfrage für alle Karten) */
const GZStore = {
  hass: null,
  schedules: [],
  loaded: false,
  error: null,
  _listeners: new Set(),
  _subscribed: false,
  _fetching: null,
  setHass(hass) {
    this.hass = hass;
    if (!this._subscribed && hass?.connection) {
      this._subscribed = true;
      GZConfig.listen(() => this._listeners.forEach((cb) => cb()));
      GZConfig.fetch(hass);
      hass.connection
        .subscribeMessage(() => this.refreshSoon(), { type: "scheduler_updated" })
        .catch(() => { this._subscribed = false; });
      this.fetch();
    }
    // Neue/gelöschte Zeitpläne auch über die Entitätsliste erkennen: Die Scheduler-Meldung kommt
    // teils, bevor der neue Plan abrufbar ist, und bleibt bei Verbindungsabbrüchen ganz aus.
    if (hass?.entities && hass.entities !== this._entitiesRef) {
      this._entitiesRef = hass.entities;
      let n = 0;
      for (const id in hass.entities) if (hass.entities[id]?.platform === "scheduler") n++;
      if (this.loaded && n !== this._schedulerCount) this.refreshSoon();
      this._schedulerCount = n;
    }
  },
  /* Neu laden, kurz danach noch einmal (falls der Scheduler noch nicht fertig war) */
  refreshSoon() {
    clearTimeout(this._t);
    clearTimeout(this._t2);
    this._t = setTimeout(() => this.fetch(), 300);
    this._t2 = setTimeout(() => this.fetch(), 2000);
  },
  /* Alle Geräte, die in mindestens einer Zeitschaltuhr vorkommen */
  allTargets() {
    const set = new Set();
    for (const s of this.schedules) scheduleTargets(s).forEach((t) => set.add(t));
    return [...set];
  },
  async fetch() {
    if (!this.hass) return;
    if (this._fetching) return this._fetching;
    this._fetching = (async () => {
      try {
        GZConfig.fetch(this.hass);
        this.schedules = (await this.hass.callWS({ type: "scheduler" })) || [];
        this.loaded = true;
        this.error = null;
      } catch (err) {
        this.error = "Scheduler-Integration nicht erreichbar: " + (err.message || err);
      }
      this._fetching = null;
      this._listeners.forEach((cb) => cb());
    })();
    return this._fetching;
  },
  listen(cb) {
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  },
  entriesFor(entityId) {
    const out = [];
    for (const s of this.schedules)
      for (const e of parseSchedule(s)) {
        if (e.unsupported) { if (e.targets.includes(entityId)) out.push(e); }
        else if (e.target === entityId) out.push(e);
      }
    return out;
  },
};

/* ---------- Zeitschaltuhr-Panel (Liste / Gerät / Editor) ---------- */

class GiraZeitschaltuhrCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._view = "list";
    this._device = null;
    this._editMode = false;
    this._selected = new Set();
    this._draft = null;
    this._busy = false;
  }

  setConfig(config) {
    if (!config) throw new Error("Konfiguration fehlt");
    this._config = config;
    this._entityConf = null;
    if (config.device) {
      this._device = config.device;
      this._view = "device";
    }
    this._render();
  }

  static getStubConfig() {
    return { title: "Zeitschaltuhren", auto: true };
  }

  /* Visueller Editor (Formular von Home Assistant) */
  static getConfigForm() {
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "auto", selector: { boolean: {} } },
        { name: "entities", selector: { entity: { multiple: true, domain: GZ_DOMAINS } } },
      ],
      computeLabel: (s) => ({
        title: "Titel",
        auto: "Alle Geräte mit Zeitschaltuhren automatisch anzeigen",
        entities: "Geräte (zusätzlich bzw. ohne Automatik)",
      }[s.name]),
      computeHelper: (s) => (s.name === "auto"
        ? "Neue Zeitschaltuhren erscheinen dann sofort in der Liste. Ohne ausgewählte Geräte ist das immer so."
        : undefined),
      assertConfig: (c) => {
        if (c.device || c.include || (c.entities || []).some((e) => typeof e !== "string"))
          throw new Error("Eigene Namen, include oder device lassen sich nur im YAML-Editor bearbeiten.");
      },
    };
  }

  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }

  set hass(hass) {
    this._hass = hass;
    GZStore.setHass(hass);
    if (this._view === "edit" || this._view === "pick" || this._view === "links") return;
    const sig = this._stateSig();
    if (sig !== this._lastSig) {
      this._lastSig = sig;
      this._render();
    }
  }

  connectedCallback() {
    this._unlisten = GZStore.listen(() => {
      this._lastSig = this._stateSig();
      if (this._view !== "edit" && this._view !== "pick" && this._view !== "links") this._render();
    });
  }

  disconnectedCallback() {
    if (this._unlisten) this._unlisten();
  }

  _stateSig() {
    if (!this._hass) return "";
    const parts = [GZStore.schedules.length];
    const ents = this._device ? [{ entity: this._device }] : this._entities();
    for (const e of ents) parts.push(e.entity, this._hass.states[e.entity]?.state);
    for (const s of GZStore.schedules) {
      const st = this._hass.states[s.entity_id];
      parts.push(s.entity_id, st?.state, st?.attributes?.next_trigger);
    }
    const sun = this._hass.states["sun.sun"];
    parts.push(sun?.attributes?.next_rising, sun?.attributes?.next_setting);
    return parts.join("|");
  }

  /* --- Gerätekonfiguration --- */
  /* Automatik: alle Geräte mit Zeitschaltuhren (an, oder wenn keine Geräte eingetragen sind) */
  _auto() {
    const c = this._config || {};
    if (c.device) return false;
    return c.auto === true || (c.auto !== false && !(c.entities || []).length && !(c.include || []).length);
  }

  _entities() {
    if (this._entityConf) return this._entityConf;
    const c = this._config || {};
    const out = [];
    const seen = new Set();
    const add = (entity, name) => {
      if (!entity || seen.has(entity)) return;
      seen.add(entity);
      out.push({ entity, name });
    };
    for (const e of c.entities || []) {
      if (typeof e === "string") add(e);
      else add(e.entity, e.name);
    }
    for (const inc of c.include || []) {
      if (inc.includes(".")) add(inc, c.customize?.[inc]?.name);
      else if (this._hass)
        Object.keys(this._hass.states).filter((id) => id.startsWith(inc + ".")).sort().forEach((id) => add(id, c.customize?.[id]?.name));
    }
    if (this._auto() && this._hass) {
      GZStore.allTargets()
        .map((id) => ({ id, name: this._name(id), area: this._area(id) }))
        .sort((a, b) => (a.area || "~").localeCompare(b.area || "~", "de") || a.name.localeCompare(b.name, "de"))
        .forEach((x) => add(x.id, c.customize?.[x.id]?.name));
    }
    // Feste Liste merken; mit Automatik oder include jedes Mal neu bilden
    if (this._hass && !this._auto() && !(c.include || []).length) this._entityConf = out;
    return out;
  }

  _name(entityId) {
    if (entityId === this._config?.device && this._config?.name) return this._config.name;
    const c = this._config || {};
    const conf = (c.entities || []).find((e) => typeof e === "object" && e?.entity === entityId);
    if (conf?.name) return conf.name;
    if (c.customize?.[entityId]?.name) return c.customize[entityId].name;
    const st = this._hass?.states[entityId];
    return st?.attributes?.friendly_name || entityId;
  }

  _area(entityId) {
    const h = this._hass;
    if (!h?.entities) return "";
    const ent = h.entities[entityId];
    const areaId = ent?.area_id || (ent?.device_id && h.devices?.[ent.device_id]?.area_id);
    return (areaId && h.areas?.[areaId]?.name) || "";
  }

  _entriesFor(entityId) {
    return GZStore.entriesFor(entityId).sort((a, b) => this._sortKey(a) - this._sortKey(b));
  }

  _sunMinutes(mode) {
    const sun = this._hass?.states["sun.sun"];
    const iso = sun?.attributes?.[mode === "sunrise" ? "next_rising" : "next_setting"];
    if (!iso) return null;
    const d = new Date(iso);
    return d.getHours() * 60 + d.getMinutes();
  }

  _effectiveMinutes(e) {
    if (e.mode === "time" || isLuxMode(e.mode)) return e.minutes;
    const base = this._sunMinutes(e.mode);
    return base === null ? null : (base + e.minutes + 1440) % 1440;
  }

  _sortKey(e) {
    if (e.unsupported) return 99999;
    const m = this._effectiveMinutes(e);
    return m === null ? 9999 : m;
  }

  _nextTrigger(entityId) {
    let best = null;
    for (const e of GZStore.entriesFor(entityId)) {
      if (e.unsupported || !e.schedule.enabled) continue;
      const nt = this._hass?.states[e.schedule.entity_id]?.attributes?.next_trigger;
      if (!nt) continue;
      const d = new Date(nt);
      if (e.random) d.setMinutes(d.getMinutes() + (e.randomMin || RANDOM_MIN));
      if (!best || d < best) best = d;
    }
    return best;
  }

  _close() {
    this.dispatchEvent(new CustomEvent("gz-close", { bubbles: true, composed: true }));
  }

  /* --- Render --- */
  _render() {
    if (!this.shadowRoot || !this._config) return;
    let body;
    if (this._view === "device") body = this._renderDevice();
    else if (this._view === "edit") body = this._renderEdit();
    else if (this._view === "pick") body = this._renderPick();
    else if (this._view === "links") body = this._renderLinks();
    else body = this._renderList();
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card class="${this._config.device ? "dialog" : ""}">${body}</ha-card>`;
    this._bind();
  }

  /* Neu zeichnen, ohne dass der Dialog nach oben springt */
  _renderKeepScroll() {
    const sc = this.closest?.(".panel") || this.parentElement;
    const top = sc ? sc.scrollTop : 0;
    const winTop = window.scrollY;
    this._render();
    if (sc) sc.scrollTop = top;
    if (window.scrollY !== winTop) window.scrollTo(0, winTop);
  }

  _renderList() {
    const ents = this._entities();
    const title = this._config.title ?? "Zeitschaltuhren";
    const rows = ents
      .map((e) => {
        const st = this._hass?.states[e.entity];
        const entries = GZStore.loaded ? GZStore.entriesFor(e.entity) : [];
        const active = entries.filter((x) => x.schedule.enabled).length;
        const next = this._nextTrigger(e.entity);
        let sub = "keine Schaltzeiten";
        if (entries.length) {
          sub = `${entries.length} Schaltzeit${entries.length > 1 ? "en" : ""}`;
          if (active < entries.length) sub += ` · ${entries.length - active} inaktiv`;
          if (next) sub += ` · nächste ${WD_DE[(next.getDay() + 6) % 7]} ${fmtHM(next.getHours() * 60 + next.getMinutes())}`;
        }
        return `
        <div class="dev" data-open="${esc(e.entity)}">
          <div class="dev-icon">${st ? `<ha-state-icon></ha-state-icon>` : ""}</div>
          <div class="dev-text">
            <div class="dev-name">${esc(this._name(e.entity))}</div>
            <div class="dev-sub">${esc(sub)}</div>
          </div>
          <div class="dev-clock ${active ? "on" : ""}">${CLOCK_SVG}</div>
          <div class="chev">›</div>
        </div>`;
      })
      .join("");
    return `
      ${title ? `<div class="card-title">${esc(title)}</div>` : ""}
      ${GZStore.error ? `<div class="error">${esc(GZStore.error)}</div>` : ""}
      <div class="devs">${rows || `<div class="hint">${this._auto() ? (GZStore.loaded ? "Noch keine Zeitschaltuhren angelegt." : "Lade …") : "Keine Geräte konfiguriert."}</div>`}</div>`;
  }

  _head(id, withBack) {
    const area = this._area(id);
    return `
      <div class="head">
        ${withBack ? `<div class="back" data-back>←</div>` : ""}
        <div class="head-text">
          <div class="head-name">${esc(this._name(id))}</div>
          ${area ? `<div class="head-area">${esc(area)}</div>` : ""}
        </div>
      </div>`;
  }

  _renderDevice() {
    const id = this._device;
    const entries = this._entriesFor(id);
    const defs = actionDefs(this._hass?.states[id], id);
    const allOn = entries.length > 0 && entries.every((e) => e.schedule.enabled);
    const rows = entries
      .map((e, i) => {
        const sid = e.schedule.schedule_id;
        const selBox = this._editMode ? `<div class="sel ${this._selected.has(sid) ? "on" : ""}" data-sel="${sid}"></div>` : "";
        if (e.unsupported)
          return `<div class="entry muted-entry">${selBox}
            <div class="entry-text"><div class="entry-days">Spezialplan</div>
            <div class="entry-action">mehrere Zeitfenster – nur in der Scheduler-Karte bearbeitbar</div></div></div>`;
        const sel = matchAction(defs, e.service, e.data);
        const eff = this._effectiveMinutes(e);
        const lux = isLuxMode(e.mode);
        const timeBig = lux
          ? (e.mode === "dark" ? "wird dunkel" : "wird hell")
          : e.mode === "time" ? fmtHM(e.minutes) : eff === null ? "--:--" : fmtHM(eff);
        const extras = [];
        if (lux) extras.push(`frühestens ab ${fmtHM(e.minutes)} Uhr`);
        else if (e.mode !== "time") extras.push(sunOffsetLabel(e.mode, e.minutes));
        if (e.random) extras.push(`Zufall ±${durationLabel(e.randomMin || RANDOM_MIN)}`);
        const others = e.targets.filter((t) => t !== id);
        const icon = e.mode === "time" ? clockSvg(e.minutes) : lux ? luxSvg(e.mode) : sunSvg(e.mode);
        return `
          <div class="entry ${e.schedule.enabled ? "" : "disabled"}" ${this._editMode ? "" : `data-edit="${i}"`}>
            ${selBox}
            <div class="entry-text">
              <div class="entry-days">${esc(daysLabel(e.days, e.special))}</div>
              <div class="entry-time">${e.mode === "time" || lux ? "" : "≈ "}${timeBig}</div>
              <div class="entry-action">${esc(actionLabel(defs, sel, e.service))}${extras.length ? " · " + esc(extras.join(" · ")) : ""}</div>
              ${others.length ? `<div class="entry-link">🔗 schaltet mit: ${esc(others.map((t) => this._name(t)).join(", "))}</div>` : ""}
            </div>
            <div class="entry-icon">${icon}</div>
            ${this._editMode ? "" : `<div class="toggle small ${e.schedule.enabled ? "on" : ""}" data-toggle="${e.schedule.entity_id}"><div></div></div><div class="chev">→</div>`}
          </div>`;
      })
      .join("");
    return `
      ${this._head(id, true)}
      <div class="bar">Zeitschaltuhren</div>
      <div class="btnrow">
        <button class="pill" data-editmode ${entries.length ? "" : "disabled"}>${this._editMode ? "löschen" : "bearbeiten"}</button>
        <button class="plus" data-add ${this._editMode ? "disabled" : ""}>+</button>
        <button class="pill" data-ok>${this._editMode ? "abbrechen" : "ok"}</button>
      </div>
      ${entries.length && !this._editMode
        ? `<div class="allrow"><span>alles aktiv</span><div class="toggle ${allOn ? "on" : ""}" data-all><div></div></div></div>`
        : ""}
      ${this._editMode && entries.length ? `<div class="allrow muted"><span>Schaltzeiten zum Löschen markieren. Bei verknüpften Schaltzeiten wird nur dieses Gerät entfernt.</span></div>` : ""}
      ${GZStore.error ? `<div class="error">${esc(GZStore.error)}</div>` : ""}
      ${rows || `<div class="hint">Legen Sie mit der Schaltfläche „+“ eine neue Schalthandlung an. Löschen Sie über die Schaltfläche „bearbeiten“ einzelne Schalthandlungen.</div>`}
    `;
  }

  _renderEdit() {
    const d = this._draft;
    const defs = actionDefs(this._hass?.states[this._device], this._device);
    const chips = WD_DE.map((n, i) => `<div class="chip ${d.days[i] ? "on" : ""}" data-day="${i}">${n}</div>`).join("");
    const isLux = isLuxMode(d.mode);
    const showLux = isLux || luxEnabled(this._hass);
    const isSun = d.mode === "sunrise" || d.mode === "sunset";
    const neg = d.minutes < 0 || d.negative;
    const absOff = Math.abs(d.minutes);
    const wh = isSun ? Math.floor(absOff / 60) : Math.floor(d.minutes / 60);
    const wm = isSun ? absOff % 60 : d.minutes % 60;
    const hours = isSun ? [...Array(7).keys()] : [...Array(24).keys()];
    const actions = defs
      .map((def) => {
        const on = d.action?.key === def.key;
        if (def.input) {
          const val = on && d.action.value !== null ? d.action.value : "";
          return `<div class="arow" data-actnum="${def.key}"><span>${esc(def.label)}</span>
            <input class="num" type="number" inputmode="numeric" min="${def.input.min}" max="${def.input.max}" step="1"
              placeholder="0–${def.input.max}" value="${val}" data-num="${def.key}"><span class="unit">${esc(def.unit.trim())}</span>
            <span class="rad ${on ? "on" : ""}"></span></div>`;
        }
        if (def.values) {
          const val = on ? d.action.value : def.values[0];
          return `<div class="arow" data-pick="${def.key}"><span>${esc(def.label)} (${val}${def.unit})</span>
            <span class="rad ${on ? "on" : ""}"></span><span class="chev">→</span></div>`;
        }
        return `<div class="arow" data-act="${def.key}"><span>${esc(def.label)}</span><span class="rad ${on ? "on" : ""}"></span></div>`;
      })
      .join("");
    const linkNames = d.links.map((t) => this._name(t) + (this._area(t) ? ` (${this._area(t)})` : ""));
    return `
      ${this._head(this._device, false)}
      <div class="bar">Zeitschaltuhr</div>
      <div class="btnrow">
        <button class="pill" data-cancel>abbrechen</button>
        <button class="pill" data-save ${this._busy ? "disabled" : ""}>ok</button>
      </div>
      <div class="label">Timer einstellen</div>
      <div class="chips">${chips}</div>
      <div class="seg ${showLux ? "four" : "three"}">
        <div class="${d.mode === "time" ? "on" : ""}" data-mode="time">Uhrzeit</div>
        <div class="${d.mode === "sunrise" ? "on" : ""}" data-mode="sunrise">Sonnen&shy;aufgang</div>
        <div class="${d.mode === "sunset" ? "on" : ""}" data-mode="sunset">Sonnen&shy;untergang</div>
        ${showLux ? `<div class="${isLux ? "on" : ""}" data-mode="dark">Helligkeit</div>` : ""}
      </div>
      ${isSun ? `<div class="label center">Wann soll geschaltet werden?</div>
        <div class="seg sun">
          <div class="${neg ? "on" : ""}" data-sign="-1">vor ${sunName(d.mode)}</div>
          <div class="${neg ? "" : "on"}" data-sign="1">nach ${sunName(d.mode)}</div>
        </div>
        <div class="label center">Zeitabstand zum ${sunName(d.mode)} (Stunden : Minuten)</div>` : ""}
      ${isLux ? `<div class="seg small">
          <div class="${d.mode === "dark" ? "on" : ""}" data-lux="dark">wird dunkel</div>
          <div class="${d.mode === "bright" ? "on" : ""}" data-lux="bright">wird hell</div>
        </div>
        <div class="label center">frühestens ab</div>` : ""}
      <div class="wheels">
        ${wheelHTML("h", hours, wh)}
        <div class="colon">:</div>
        ${wheelHTML("m", [...Array(60).keys()], wm)}
      </div>
      <div class="suninfo">${esc(this._sunInfo())}</div>
      ${isLux ? "" : this._renderRandom()}
      <div class="label">Aktion wählen</div>
      <div class="actions">${actions}</div>
      <div class="label">Verknüpfung</div>
      <div class="actions">
        <div class="arow" data-links><span>Weitere Geräte mitschalten<div class="sub">${linkNames.length ? esc(linkNames.join(", ")) : "keine"}</div></span><span class="chev">→</span></div>
      </div>
      ${this._formError ? `<div class="error">${esc(this._formError)}</div>` : ""}
    `;
  }

  _sunInfo() {
    const d = this._draft;
    if (!d || d.mode === "time") return "";
    if (isLuxMode(d.mode)) {
      const st = this._hass?.states || {};
      const c = GZConfig.cfg;
      const thr = c ? null : st[LUX_THRESHOLD];
      const val = st[c ? c.lux_sensor : LUX_VALUE];
      const end = Math.min(d.minutes + LUX_WINDOW_MIN, 1439);
      const thrTxt = c && c.threshold !== null && c.threshold !== undefined ? `${Number(c.threshold)} lx`
        : thr ? `${Number(thr.state)} ${thr.attributes.unit_of_measurement || "lx"}` : "?";
      const nowTxt = val ? ` · jetzt ${val.state} ${val.attributes.unit_of_measurement || ""}`.trimEnd() : "";
      const where = c ? "in den Optionen der Integration „Gira Zeitschaltuhr“" : "im Außenbereich unter „Wetter“";
      if (!luxSensorId() || !st[luxSensorId()]) return "Dämmerungs-Sensor fehlt – Helligkeit kann nicht schalten.";
      return `Schaltet, sobald die Außenhelligkeit die Dämmerungsschwelle (${thrTxt}) ${d.mode === "dark" ? "unterschreitet" : "überschreitet"}, zwischen ${fmtHM(d.minutes)} und ${fmtHM(end)} Uhr${nowTxt}. Die Schwelle stellst du ${where} ein.`;
    }
    const neg = d.minutes < 0 || d.negative;
    const what = `Schaltet ${sunOffsetLabel(d.mode, neg ? -Math.abs(d.minutes) : Math.abs(d.minutes))}`;
    const base = this._sunMinutes(d.mode);
    if (base === null) return what + ".";
    return `${what} – heute ca. ${fmtHM((base + d.minutes + 1440) % 1440)} Uhr (${sunName(d.mode)} heute ${fmtHM(base)} Uhr). Die Uhrzeit wandert mit dem Sonnenstand.`;
  }

  _renderRandom() {
    const d = this._draft;
    const r = d.randomMin || RANDOM_MIN;
    const custom = d.randomCustom || !RANDOM_CHOICES.includes(r);
    return `
      <div class="allrow"><span>Zufall${d.random ? ` <span class="rndval">±${esc(durationLabel(r))}</span>` : ""}</span><div class="toggle ${d.random ? "on" : ""}" data-random><div></div></div></div>
      ${d.random ? `<div class="label">Zufallsfenster: ± Minuten oder eigene Zeit in Stunden und Minuten</div>
        <div class="chips rnd">${RANDOM_CHOICES.map((v) => `<div class="chip ${!custom && v === r ? "on" : ""}" data-rnd="${v}">${v}</div>`).join("")}
          <div class="chip wide ${custom ? "on" : ""}" data-rndcustom>eigene</div></div>
        ${custom ? `<div class="rndcustom">±
          <input class="num" type="number" inputmode="numeric" min="0" max="${RANDOM_MAX / 60}" step="1" value="${Math.floor(r / 60)}" data-rndh><span class="unit">Std.</span>
          <input class="num" type="number" inputmode="numeric" min="0" max="59" step="1" value="${r % 60}" data-rndm><span class="unit">Min.</span></div>` : ""}
        <div class="suninfo rndinfo">${esc(this._randomInfo())}</div>` : ""}`;
  }

  _randomInfo() {
    const r = this._draft.randomMin || RANDOM_MIN;
    return `Schaltet jeden Tag zu einer anderen Zeit, bis zu ${durationLabel(r)} früher oder später als eingestellt.`;
  }

  _renderPick() {
    const def = actionDefs(this._hass?.states[this._device], this._device).find((x) => x.key === this._pickKey);
    const cur = this._draft.action?.key === def.key ? this._draft.action.value : null;
    const rows = def.values
      .map((v) => `<div class="arow" data-val="${v}"><span>${v}${def.unit} ${esc(def.label)}</span><span class="rad ${cur === v ? "on" : ""}"></span></div>`)
      .join("");
    return `
      ${this._head(this._device, false)}
      <div class="bar">${esc(def.label)}</div>
      <div class="btnrow"><button class="pill" data-pickcancel>abbrechen</button></div>
      <div class="actions">${rows}</div>`;
  }

  _linkCandidates() {
    const domain = this._device.split(".")[0];
    return Object.keys(this._hass?.states || {})
      .filter((id) => id.startsWith(domain + ".") && id !== this._device && !LINKABLE_EXCLUDE.test(id))
      .filter((id) => !this._hass.entities?.[id]?.hidden && !this._hass.entities?.[id]?.entity_category)
      .map((id) => ({ id, name: this._name(id), area: this._area(id) }))
      .sort((a, b) => (a.area || "~").localeCompare(b.area || "~", "de") || a.name.localeCompare(b.name, "de"));
  }

  _renderLinks() {
    const sel = new Set(this._linkDraft);
    let lastArea = null;
    const rows = this._linkCandidates()
      .map((c) => {
        const head = c.area !== lastArea ? `<div class="group">${esc(c.area || "Ohne Raum")}</div>` : "";
        lastArea = c.area;
        return `${head}<div class="arow" data-link="${esc(c.id)}"><span>${esc(c.name)}</span><span class="check ${sel.has(c.id) ? "on" : ""}"></span></div>`;
      })
      .join("");
    return `
      ${this._head(this._device, false)}
      <div class="bar">Weitere Geräte mitschalten</div>
      <div class="btnrow">
        <button class="pill" data-linkcancel>abbrechen</button>
        <button class="pill" data-linkok>ok</button>
      </div>
      <div class="hint">Die Schaltzeit gilt dann auch für die markierten Geräte und wird dort ebenfalls angezeigt.</div>
      <div class="actions">${rows || `<div class="hint">Keine gleichartigen Geräte gefunden.</div>`}</div>`;
  }

  /* --- Events --- */
  _bind() {
    const root = this.shadowRoot;
    const on = (sel, fn) => root.querySelectorAll(sel).forEach((el) => el.addEventListener("click", (ev) => fn(el, ev)));

    root.querySelectorAll(".dev").forEach((el) => {
      const ic = el.querySelector("ha-state-icon");
      if (ic) { ic.hass = this._hass; ic.stateObj = this._hass.states[el.dataset.open]; }
    });

    on("[data-open]", (el) => {
      if (this._config.open_as_dialog) return openGiraDialog(this._hass, el.dataset.open, this._name(el.dataset.open));
      this._device = el.dataset.open;
      this._view = "device";
      this._editMode = false;
      this._render();
    });
    on("[data-back]", () => this._goBack());
    on("[data-ok]", () => {
      if (this._editMode) {
        this._editMode = false;
        this._selected.clear();
        this._render();
      } else this._goBack();
    });
    on("[data-add]", () => this._openEditor(null));
    on("[data-edit]", (el, ev) => {
      if (ev.target.closest("[data-toggle]")) return;
      this._openEditor(this._entriesFor(this._device)[Number(el.dataset.edit)]);
    });
    on("[data-toggle]", (el, ev) => {
      ev.stopPropagation();
      const turnOn = !el.classList.contains("on");
      el.classList.toggle("on", turnOn);
      this._call("switch", turnOn ? "turn_on" : "turn_off", { entity_id: el.dataset.toggle });
    });
    on("[data-all]", (el) => {
      const turnOn = !el.classList.contains("on");
      const ids = this._entriesFor(this._device).filter((e) => !e.unsupported).map((e) => e.schedule.entity_id);
      if (ids.length) this._call("switch", turnOn ? "turn_on" : "turn_off", { entity_id: ids });
      el.classList.toggle("on", turnOn);
    });
    on("[data-editmode]", async () => {
      if (!this._editMode) {
        this._editMode = true;
        this._selected.clear();
        this._render();
        return;
      }
      const ids = [...this._selected];
      const scheds = GZStore.schedules.filter((s) => ids.includes(s.schedule_id));
      this._editMode = false;
      this._selected.clear();
      for (const s of scheds) await this._removeDeviceFrom(s, this._device);
      await GZStore.fetch();
    });
    on("[data-sel]", (el) => {
      const sid = el.dataset.sel;
      if (this._selected.has(sid)) this._selected.delete(sid);
      else this._selected.add(sid);
      el.classList.toggle("on");
    });

    /* Editor */
    on("[data-day]", (el) => {
      const i = Number(el.dataset.day);
      this._draft.days[i] = !this._draft.days[i];
      this._draft.daysChanged = true;
      el.classList.toggle("on", this._draft.days[i]);
    });
    on("[data-mode]", (el) => {
      const mode = el.dataset.mode;
      const cur = this._draft.mode;
      if (mode === cur || (isLuxMode(mode) && isLuxMode(cur))) return;
      if (mode === "time") this._draft.minutes = isLuxMode(cur) ? this._draft.minutes : 7 * 60;
      else if (isLuxMode(mode)) this._draft.minutes = cur === "time" ? this._draft.minutes : 16 * 60;
      else if (cur === "time" || isLuxMode(cur)) this._draft.minutes = 0;
      this._draft.negative = false;
      if (isLuxMode(mode)) this._draft.random = false;
      this._draft.mode = mode;
      this._render();
    });
    on("[data-lux]", (el) => {
      const mode = el.dataset.lux;
      if (mode === this._draft.mode) return;
      this._draft.mode = mode;
      // sinnvolle Vorgabe: abends dunkel, morgens hell
      if (mode === "bright" && this._draft.minutes >= 12 * 60) this._draft.minutes = 5 * 60;
      if (mode === "dark" && this._draft.minutes < 12 * 60) this._draft.minutes = 15 * 60;
      this._render();
    });
    on("[data-sign]", (el) => {
      const sign = Number(el.dataset.sign);
      const abs = Math.abs(this._draft.minutes);
      this._draft.minutes = sign < 0 ? -abs : abs;
      this._draft.negative = sign < 0;
      this._renderKeepScroll();
    });
    on("[data-random]", () => {
      this._draft.random = !this._draft.random;
      this._renderKeepScroll();
    });
    on("[data-rnd]", (el) => {
      this._draft.randomMin = Number(el.dataset.rnd);
      this._draft.randomCustom = false;
      this._renderKeepScroll();
    });
    on("[data-rndcustom]", () => {
      this._draft.randomCustom = true;
      this._renderKeepScroll();
      const m = this.shadowRoot.querySelector("[data-rndm]");
      if (m) { m.focus(); m.select(); }
    });
    const rndInputs = () => {
      const h = root.querySelector("[data-rndh]"), m = root.querySelector("[data-rndm]");
      if (!h || !m) return;
      const hv = Math.max(0, Math.min(RANDOM_MAX / 60, Math.round(Number(h.value) || 0)));
      const mv = Math.max(0, Math.min(59, Math.round(Number(m.value) || 0)));
      const total = Math.min(RANDOM_MAX, hv * 60 + mv);
      this._draft.randomMin = total || null; // 0 = ungültig, wird beim Speichern gemeldet
      const val = root.querySelector(".rndval");
      if (val) val.textContent = total ? `±${durationLabel(total)}` : "±?";
      const info = root.querySelector(".rndinfo");
      if (info) info.textContent = total ? this._randomInfo() : "Bitte eine Zeit größer als 0 eingeben.";
      return { h, m, hv, mv, total };
    };
    root.querySelectorAll("[data-rndh], [data-rndm]").forEach((input) => {
      input.addEventListener("input", rndInputs);
      input.addEventListener("change", () => {
        const x = rndInputs();
        if (!x) return;
        x.h.value = Math.floor(x.total / 60);
        x.m.value = x.total % 60;
      });
    });
    on("[data-act]", (el) => {
      this._draft.action = { key: el.dataset.act, value: null };
      root.querySelectorAll(".rad").forEach((r) => r.classList.remove("on"));
      el.querySelector(".rad").classList.add("on");
    });
    const selectNum = (key, input) => {
      const raw = input.value.trim();
      const v = raw === "" ? null : Math.max(Number(input.min), Math.min(Number(input.max), Math.round(Number(raw))));
      this._draft.action = { key, value: Number.isFinite(v) ? v : null };
      root.querySelectorAll(".rad").forEach((r) => r.classList.remove("on"));
      input.closest(".arow").querySelector(".rad").classList.add("on");
    };
    root.querySelectorAll("[data-num]").forEach((input) => {
      input.addEventListener("input", () => selectNum(input.dataset.num, input));
      input.addEventListener("change", () => {
        selectNum(input.dataset.num, input);
        if (this._draft.action.value !== null) input.value = this._draft.action.value;
      });
      input.addEventListener("click", (ev) => ev.stopPropagation());
    });
    on("[data-actnum]", (el) => {
      const input = el.querySelector("input");
      selectNum(el.dataset.actnum, input);
      input.focus();
    });
    on("[data-pick]", (el) => {
      this._pickKey = el.dataset.pick;
      this._view = "pick";
      this._render();
    });
    on("[data-val]", (el) => {
      this._draft.action = { key: this._pickKey, value: Number(el.dataset.val) };
      this._view = "edit";
      this._render();
    });
    on("[data-pickcancel]", () => { this._view = "edit"; this._render(); });
    on("[data-links]", () => {
      this._linkDraft = [...this._draft.links];
      this._view = "links";
      this._render();
    });
    on("[data-link]", (el) => {
      const id = el.dataset.link;
      const i = this._linkDraft.indexOf(id);
      if (i >= 0) this._linkDraft.splice(i, 1);
      else this._linkDraft.push(id);
      el.querySelector(".check").classList.toggle("on", i < 0);
    });
    on("[data-linkok]", () => { this._draft.links = [...this._linkDraft]; this._view = "edit"; this._render(); });
    on("[data-linkcancel]", () => { this._view = "edit"; this._render(); });
    on("[data-cancel]", () => {
      this._view = "device";
      this._draft = null;
      this._formError = null;
      this._render();
    });
    on("[data-save]", () => this._save());

    root.querySelectorAll(".wheel").forEach((w) => this._initWheel(w));
  }

  _initWheel(w) {
    const idx = Number(w.dataset.idx);
    let ready = false;
    const place = () => { w.scrollTop = idx * ITEM_H; };
    place();
    setTimeout(place, 0);
    setTimeout(() => { place(); ready = true; }, 80);
    let t = null;
    const settle = () => {
      if (!ready) return;
      const items = w.querySelectorAll(".wi");
      const i = Math.max(0, Math.min(items.length - 1, Math.round(w.scrollTop / ITEM_H)));
      items.forEach((it, j) => it.classList.toggle("sel", j === i));
      this._setWheel(w.dataset.wheel, Number(items[i].dataset.v));
    };
    w.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(settle, 120); }, { passive: true });

    // Ziehen mit der Maus (am PC); Touch scrollt der Browser selbst.
    let drag = null, moved = false;
    const snapTo = (top) => {
      const max = w.scrollHeight - w.clientHeight;
      const target = Math.max(0, Math.min(max, Math.round(top / ITEM_H) * ITEM_H));
      w.style.scrollSnapType = "";
      w.scrollTo({ top: target, behavior: "smooth" });
    };
    w.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      drag = { y: e.clientY, top: w.scrollTop, lastY: e.clientY, lastT: e.timeStamp, v: 0 };
      moved = false;
      e.preventDefault();
    });
    w.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (!moved) {
        if (Math.abs(e.clientY - drag.y) <= 3) return;
        moved = true;
        w.setPointerCapture(e.pointerId);
        w.style.scrollSnapType = "none";
        w.style.cursor = "grabbing";
      }
      w.scrollTop = drag.top - (e.clientY - drag.y);
      const dt = e.timeStamp - drag.lastT;
      if (dt > 0) drag.v = (drag.lastY - e.clientY) / dt; // px pro ms, positiv = nach unten scrollen
      drag.lastY = e.clientY; drag.lastT = e.timeStamp;
    });
    const end = (e) => {
      if (!drag) return;
      const v = e.timeStamp - drag.lastT < 100 ? drag.v : 0;
      drag = null;
      if (!moved) return; // einfacher Klick: der Klick-Handler der Zahl übernimmt
      w.style.cursor = "";
      snapTo(w.scrollTop + v * 250); // Schwung wie beim Wischen
    };
    w.addEventListener("pointerup", end);
    w.addEventListener("pointercancel", end);

    w.querySelectorAll(".wi").forEach((it, j) => it.addEventListener("click", () => {
      if (moved) { moved = false; return; }
      w.scrollTo({ top: j * ITEM_H, behavior: "smooth" });
    }));
  }

  _setWheel(which, v) {
    const d = this._draft;
    if (!d) return;
    if (d.mode === "time" || isLuxMode(d.mode)) {
      const h = Math.floor(d.minutes / 60), m = d.minutes % 60;
      d.minutes = which === "h" ? v * 60 + m : h * 60 + v;
    } else {
      const neg = d.minutes < 0 || d.negative;
      const a = Math.abs(d.minutes);
      const h = Math.floor(a / 60), m = a % 60;
      const abs = which === "h" ? v * 60 + m : h * 60 + v;
      d.minutes = neg ? -abs : abs;
      d.negative = neg;
    }
    const info = this.shadowRoot.querySelector(".suninfo");
    if (info) info.textContent = this._sunInfo();
  }

  /* Eine Ebene zurück (für Zurück-Geste). true = intern erledigt, false = nichts mehr zurück */
  handleBack() {
    if (this._view === "pick" || this._view === "links") {
      this._view = "edit";
      this._render();
      return true;
    }
    if (this._view === "edit") {
      this._view = "device";
      this._draft = null;
      this._formError = null;
      this._render();
      return true;
    }
    if (this._editMode) {
      this._editMode = false;
      this._selected.clear();
      this._render();
      return true;
    }
    return false;
  }

  _goBack() {
    if (this._config.device) return this._close();
    this._view = "list";
    this._device = null;
    this._editMode = false;
    this._render();
  }

  _openEditor(entry) {
    const defs = actionDefs(this._hass?.states[this._device], this._device);
    if (entry && entry.unsupported) return;
    if (entry) {
      this._draft = {
        schedule: entry.schedule,
        days: [...entry.days],
        special: entry.special,
        daysChanged: false,
        mode: entry.mode,
        minutes: entry.minutes,
        negative: entry.minutes < 0,
        random: entry.random,
        randomMin: entry.randomMin || this._deviceRandomMin(),
        randomCustom: !!entry.randomMin && !RANDOM_CHOICES.includes(entry.randomMin),
        action: matchAction(defs, entry.service, entry.data),
        keepAction: { service: entry.service, data: entry.data },
        links: entry.targets.filter((t) => t !== this._device),
      };
    } else {
      const now = new Date();
      this._draft = {
        schedule: null,
        days: new Array(7).fill(true),
        special: null,
        daysChanged: true,
        mode: "time",
        minutes: now.getHours() * 60 + now.getMinutes(),
        negative: false,
        random: false,
        randomMin: this._deviceRandomMin(),
        action: defs[0] ? { key: defs[0].key, value: defs[0].values ? defs[0].values[0] : null } : null,
        links: [],
      };
    }
    this._formError = null;
    this._view = "edit";
    this._render();
    // Optionen könnten sich geändert haben (Helligkeit an/aus)
    GZConfig.fetch(this._hass).then(() => { if (this._view === "edit") this._render(); });
  }

  /* Vorgabe für neue Schaltzeiten: Zufallsfenster, das das Gerät zuletzt hatte */
  _deviceRandomMin() {
    const e = GZStore.entriesFor(this._device || "").find((x) => x.random && x.randomMin);
    return e ? e.randomMin : RANDOM_MIN;
  }

  async _save() {
    const d = this._draft;
    const id = this._device;
    if (!d.days.some(Boolean)) return this._fail("Bitte mindestens einen Wochentag wählen.");
    if (!d.action && !d.keepAction) return this._fail("Bitte eine Aktion wählen.");
    const numDef = d.action && actionDefs(this._hass?.states[id], id).find((x) => x.key === d.action.key && x.input);
    if (numDef && (d.action.value === null || d.action.value === undefined))
      return this._fail(`Bitte eine ${numDef.label} von ${numDef.input.min} bis ${numDef.input.max} eingeben.`);

    const targets = [id, ...d.links.filter((t) => t !== id)];
    const perTarget = [];
    const skipped = [];
    for (const t of targets) {
      let r = d.action ? resolveAction(this._hass.states[t], t, d.action.key, d.action.value) : null;
      if (!r && t === id && d.keepAction) r = d.keepAction;
      if (!r) skipped.push(this._name(t));
      else perTarget.push({ target: t, ...r });
    }
    if (skipped.length) return this._fail(`Diese Aktion ist bei ${skipped.join(", ")} nicht möglich.`);

    const lux = isLuxMode(d.mode);
    if (lux) {
      d.random = false;
      const luxId = luxSensorId();
      if (!luxId || !this._hass.states[luxId]) return this._fail(`Dämmerungs-Sensor „${luxId || LUX_SENSOR}“ fehlt.`);
    }
    if (d.random && !(d.randomMin > 0)) return this._fail("Bitte für den Zufall eine Zeit größer als 0 eingeben.");
    const rnd = d.random ? Math.min(RANDOM_MAX, d.randomMin) : 0;
    const shift = rnd;
    let start, dayShift = 0;
    if (lux) start = fmtHMS(d.minutes);
    else if (d.mode === "time") {
      let t = d.minutes - shift;
      if (t < 0) { t += 1440; dayShift = -1; }
      start = fmtHMS(t);
    } else {
      const off = d.minutes - shift;
      start = `${d.mode}${off < 0 ? "-" : "+"}${fmtHMS(Math.abs(off))}`;
    }

    let weekdays;
    if (d.special && !d.daysChanged && dayShift === 0) weekdays = [d.special];
    else {
      const days = rotateDays(d.days, dayShift);
      weekdays = days.every(Boolean) ? ["daily"] : WD.filter((_, i) => days[i]);
    }

    let actions;
    if (d.random) {
      const asService = !!GZConfig.cfg;
      if (!asService && !this._hass.states[RANDOM_SCRIPT])
        return this._fail("Zufallsfunktion fehlt: Integration „Gira Zeitschaltuhr“ oder Skript „gira_zeitschaltuhr_zufall“ einrichten.");
      // gleiche Aktion -> gemeinsamer Zufall, damit verknüpfte Geräte zusammen schalten
      const groups = new Map();
      for (const p of perTarget) {
        const k = p.service + JSON.stringify(p.data);
        if (!groups.has(k)) groups.set(k, { service: p.service, data: p.data, targets: [] });
        groups.get(k).targets.push(p.target);
      }
      actions = [...groups.values()].map((g) =>
        randomAction({
          ziel: g.targets.length === 1 ? g.targets[0] : g.targets,
          aktion: g.service, daten: g.data, versatz: rnd, fenster: 2 * rnd,
        }, asService));
    } else actions = perTarget.map((p) => ({ service: p.service, entity_id: p.target, service_data: p.data }));

    const slot = { start, actions };
    if (lux) {
      // Zeitfenster ab "frühestens"; schaltet, sobald der Dämmerungs-Sensor darin passend wechselt
      slot.stop = fmtHMS(Math.min(d.minutes + LUX_WINDOW_MIN, 1439));
      slot.conditions = [{ entity_id: luxSensorId(), value: d.mode === "dark" ? "on" : "off", match_type: "is" }];
      slot.condition_type = "and";
      slot.track_conditions = true;
    }
    const payload = { weekdays, timeslots: [slot], repeat_type: "repeat" };
    this._busy = true;
    try {
      if (d.schedule) await this._hass.callService("scheduler", "edit", { entity_id: d.schedule.entity_id, ...payload });
      else await this._hass.callService("scheduler", "add", payload);
    } catch (err) {
      this._busy = false;
      return this._fail("Speichern fehlgeschlagen: " + (err.message || err));
    }
    this._busy = false;
    this._draft = null;
    this._formError = null;
    this._view = "device";
    await GZStore.fetch();
    this._render();
  }

  /* Entfernt ein Gerät aus einem Zeitplan; löscht den Plan nur, wenn kein anderes Gerät übrig bleibt. */
  async _removeDeviceFrom(schedule, entityId) {
    const others = scheduleTargets(schedule).filter((t) => t !== entityId);
    try {
      if (!others.length) await this._hass.callService("scheduler", "remove", { entity_id: schedule.entity_id });
      else {
        const timeslots = slotsWithout(schedule, entityId).filter((ts) => ts.actions.length);
        await this._hass.callService("scheduler", "edit", { entity_id: schedule.entity_id, timeslots });
      }
    } catch (err) {
      this._notify(`Fehler: ${err.message || err}`);
    }
  }

  _fail(msg) {
    this._formError = msg;
    const box = this.shadowRoot.querySelector(".error");
    if (box) box.textContent = msg;
    else this._render();
  }

  _notify(message) {
    this.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true }));
  }

  async _call(domain, service, data) {
    try {
      await this._hass.callService(domain, service, data);
    } catch (err) {
      this._notify(`Fehler: ${err.message || err}`);
    }
  }
}

/* ---------- Popup (über HAs Dialog-Mechanismus, damit "Zurück" richtig funktioniert) ---------- */

function openGiraDialog(hass, entity, name) {
  const ha = document.querySelector("home-assistant");
  if (!ha) return;
  ha.dispatchEvent(
    new CustomEvent("show-dialog", {
      detail: {
        dialogTag: "gira-zeitschaltuhr-dialog",
        dialogImport: () => Promise.resolve(),
        dialogParams: { entity, name },
        addHistory: true,
      },
      bubbles: true,
      composed: true,
    })
  );
}

class GiraZeitschaltuhrDialog extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>
      dialog { padding: 0; border: none; width: min(480px, 100vw); max-width: 100vw; max-height: 100dvh; overflow: hidden;
               border-radius: var(--ha-dialog-border-radius, 24px); box-shadow: 0 10px 40px rgba(0,0,0,.4);
               background: var(--ha-dialog-surface-background, var(--card-background-color, #fff)); color: var(--primary-text-color); }
      dialog::backdrop { background: rgba(0,0,0,.45); }
      .panel { max-height: min(90dvh, 900px); overflow-y: auto; overscroll-behavior: contain; }
      @media (max-width: 520px) {
        dialog { margin: 0; inset: 0; width: 100vw; height: 100dvh; max-height: 100dvh; border-radius: 0; box-sizing: border-box;
                 padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); }
        .panel { height: 100%; max-height: none; }
      }
    </style><dialog><div class="panel"></div></dialog>`;
    const dialog = this.shadowRoot.querySelector("dialog");
    dialog.addEventListener("click", (ev) => { if (ev.target === dialog) this.closeDialog(); });
    dialog.addEventListener("cancel", (ev) => { ev.preventDefault(); this.closeDialog(); });
    this.addEventListener("gz-close", () => this.closeDialog());
  }

  set hass(hass) {
    this._hass = hass;
    if (this._card) this._card.hass = hass;
  }

  /* Von HA aufgerufen */
  showDialog(params) {
    const panel = this.shadowRoot.querySelector(".panel");
    panel.innerHTML = "";
    this._card = document.createElement("gira-zeitschaltuhr-card");
    this._card.setConfig({ device: params.entity, name: params.name });
    if (this._hass) this._card.hass = this._hass;
    panel.appendChild(this._card);
    // HA hängt das Element erst nach showDialog() ein -> Modal erst öffnen, wenn verbunden
    this._wantOpen = true;
    if (this.isConnected) this._openModal();
  }

  connectedCallback() {
    if (this._wantOpen) this._openModal();
  }

  _openModal() {
    const dialog = this.shadowRoot.querySelector("dialog");
    if (!dialog.open) dialog.showModal();
  }

  /* Von HA bei "Zurück" aufgerufen, oder von uns (ok / ← / Esc / Klick daneben) */
  closeDialog() {
    const dialog = this.shadowRoot.querySelector("dialog");
    this._wantOpen = false;
    if (!dialog.open) return;
    dialog.close();
    this.shadowRoot.querySelector(".panel").innerHTML = "";
    this._card = null;
    this.dispatchEvent(new CustomEvent("dialog-closed", { detail: { dialog: this.localName }, bubbles: true, composed: true }));
  }
}

/* ---------- Kachel mit Uhr-Symbol ---------- */

class GiraZeitschaltuhrTile extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config?.entity) throw new Error("entity fehlt");
    this._config = config;
    this._inner = null;
    this._build();
  }

  static getStubConfig(hass) {
    const e = Object.keys(hass?.states || {}).find((id) => id.startsWith("light.")) || "light.example";
    return { entity: e };
  }

  /* Visueller Editor: Gerät und Name; eine eigene innere Karte (card:) nur per YAML */
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: GZ_DOMAINS } } },
        { name: "name", selector: { text: {} } },
      ],
      computeLabel: (s) => ({ entity: "Gerät", name: "Name (optional)" }[s.name]),
      assertConfig: (c) => {
        if (c.card) throw new Error("Eine eigene Karte (card:) lässt sich nur im YAML-Editor bearbeiten.");
      },
    };
  }

  async _build() {
    const cardConf = this._config.card ||
      { type: "tile", entity: this._config.entity, ...(this._config.name ? { name: this._config.name } : {}) };
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; position: relative; height: 100%; }
      .wrap { position: relative; height: 100%; }
      .wrap > *:first-child { height: 100%; }
      .gz-btn { position: absolute; top: 6px; right: 6px; z-index: 2; width: 30px; height: 30px; border-radius: 50%;
                display: flex; align-items: center; justify-content: center; cursor: pointer;
                color: var(--secondary-text-color); background: var(--card-background-color, #fff);
                border: 1px solid var(--divider-color, #ddd); padding: 0; }
      .gz-btn svg { width: 20px; height: 20px; }
      .gz-btn.on { color: #a8c614; border-color: #a8c614; }
      .gz-btn:hover { filter: brightness(1.15); }
      .gz-btn.shift { right: 48px; top: 10px; }
    </style><div class="wrap"><button class="gz-btn ${cardConf.type === "media-control" ? "shift" : ""}" title="Zeitschaltuhren">${CLOCK_SVG}</button></div>`;
    this.shadowRoot.querySelector(".gz-btn").addEventListener("click", (ev) => {
      ev.stopPropagation();
      openGiraDialog(this._hass, this._config.entity, this._config.name || this._config.card?.name);
    });
    let el;
    try {
      const helpers = await window.loadCardHelpers();
      el = helpers.createCardElement(cardConf);
    } catch (err) {
      el = document.createElement("hui-error-card");
    }
    this._inner = el;
    if (this._hass) el.hass = this._hass;
    this.shadowRoot.querySelector(".wrap").prepend(el);
    this._updateBadge();
  }

  set hass(hass) {
    this._hass = hass;
    GZStore.setHass(hass);
    if (this._inner) this._inner.hass = hass;
    if (!this._unlisten) this._unlisten = GZStore.listen(() => this._updateBadge());
    this._updateBadge();
  }

  disconnectedCallback() {
    if (this._unlisten) { this._unlisten(); this._unlisten = null; }
  }

  _updateBadge() {
    const btn = this.shadowRoot.querySelector(".gz-btn");
    if (!btn) return;
    const entries = GZStore.entriesFor(this._config.entity);
    const active = entries.filter((e) => e.schedule.enabled).length;
    btn.classList.toggle("on", active > 0);
    btn.title = entries.length ? `Zeitschaltuhren: ${entries.length} (${active} aktiv)` : "Zeitschaltuhren";
  }

  getCardSize() {
    return this._inner?.getCardSize ? this._inner.getCardSize() : 1;
  }

  getGridOptions() {
    if (this._inner?.getGridOptions) return this._inner.getGridOptions();
    const card = this._config.card || { type: "tile" };
    if (card.type === "tile") {
      const feats = card.features_position === "inline" ? 0 : (card.features || []).length;
      return { columns: 6, rows: 1 + feats, min_rows: 1 };
    }
    return { columns: 12, rows: "auto" };
  }
}

/* ---------- Uhr-Symbol im HA-Gerätedialog (more-info) ---------- */

const GZ_DOMAINS = ["light", "cover", "switch", "valve", "climate", "fan", "media_player", "input_boolean"];

class GiraZeitschaltuhrMoreInfoButton extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>
      :host { position: absolute; right: 16px; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); z-index: 5; }
      button { width: 48px; height: 48px; border-radius: 50%; padding: 0; cursor: pointer; display: flex; align-items: center; justify-content: center;
               color: var(--secondary-text-color); background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
               border: 1px solid var(--divider-color, #ddd); box-shadow: 0 2px 6px rgba(0,0,0,.25); }
      button svg { width: 28px; height: 28px; }
      button.on { color: #a8c614; border-color: #a8c614; }
      button:hover { filter: brightness(1.15); }
    </style><button title="Zeitschaltuhren">${CLOCK_SVG}</button>`;
    this.shadowRoot.querySelector("button").addEventListener("click", (ev) => {
      ev.stopPropagation();
      const name = this._hass?.states[this._entity]?.attributes?.friendly_name;
      openGiraDialog(this._hass, this._entity, name);
    });
  }

  connectedCallback() {
    this._unlisten = GZStore.listen(() => this._update());
  }

  disconnectedCallback() {
    if (this._unlisten) this._unlisten();
  }

  setEntity(hass, entity) {
    this._hass = hass;
    if (entity !== this._entity) {
      this._entity = entity;
      this._update();
    }
  }

  _update() {
    const btn = this.shadowRoot.querySelector("button");
    const entries = GZStore.entriesFor(this._entity || "");
    const active = entries.filter((e) => e.schedule.enabled).length;
    btn.classList.toggle("on", active > 0);
    btn.title = entries.length ? `Zeitschaltuhren: ${entries.length} (${active} aktiv)` : "Zeitschaltuhren";
  }
}

function gzMoreInfoTick() {
  const ha = document.querySelector("home-assistant");
  const dlg = ha?.shadowRoot?.querySelector("ha-more-info-dialog");
  if (!dlg?.shadowRoot || !ha.hass) return;
  // Schwebend unten rechts; der Inhalt bekommt unten Platz, damit am Ende nichts verdeckt ist
  const wrapper = dlg.shadowRoot.querySelector(".content-wrapper");
  const content = wrapper?.querySelector(".content");
  const entity = dlg._entityId || dlg.entityId;
  let btn = wrapper?.querySelector(":scope > gira-zeitschaltuhr-mi-button");
  const show = content && entity && GZ_DOMAINS.includes(entity.split(".")[0]) && content.querySelector(":scope > ha-more-info-info");
  if (!show) {
    if (btn) btn.style.display = "none";
    if (content && content.dataset.gzPad) { content.style.paddingBottom = ""; delete content.dataset.gzPad; }
    return;
  }
  GZStore.setHass(ha.hass);
  if (!btn) {
    btn = document.createElement("gira-zeitschaltuhr-mi-button");
    if (getComputedStyle(wrapper).position === "static") wrapper.style.position = "relative";
    wrapper.appendChild(btn);
  }
  if (!content.dataset.gzPad) {
    content.style.paddingBottom = "calc(80px + env(safe-area-inset-bottom, 0px))";
    content.dataset.gzPad = "1";
  }
  btn.style.display = "";
  btn.setEntity(ha.hass, entity);
}

/* ---------- Grafiken & Stil ---------- */

function wheelHTML(id, values, selected) {
  const idx = Math.max(0, values.indexOf(selected));
  return `<div class="wheel" data-wheel="${id}" data-idx="${idx}">
    <div class="wpad"></div>
    ${values.map((v, i) => `<div class="wi ${i === idx ? "sel" : ""}" data-v="${v}">${pad2(v)}</div>`).join("")}
    <div class="wpad"></div></div>`;
}

const CLOCK_SVG = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

function clockSvg(minutes) {
  const h = (minutes / 60) % 12, m = minutes % 60;
  const ha = (h / 12) * 2 * Math.PI, ma = (m / 60) * 2 * Math.PI;
  const hx = 20 + 8 * Math.sin(ha), hy = 20 - 8 * Math.cos(ha);
  const mx = 20 + 12 * Math.sin(ma), my = 20 - 12 * Math.cos(ma);
  let ticks = "";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    ticks += `<line x1="${20 + 15 * Math.sin(a)}" y1="${20 - 15 * Math.cos(a)}" x2="${20 + 17 * Math.sin(a)}" y2="${20 - 17 * Math.cos(a)}" stroke="#ddd" stroke-width="1"/>`;
  }
  return `<svg viewBox="0 0 40 40" class="clock"><circle cx="20" cy="20" r="19" fill="#3a3a3a"/>${ticks}
    <line x1="20" y1="20" x2="${hx}" y2="${hy}" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
    <line x1="20" y1="20" x2="${mx}" y2="${my}" stroke="#c8dc1e" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="20" cy="20" r="1.5" fill="#fff"/></svg>`;
}

/* Helligkeit: Mond (wird dunkel) bzw. Sonne (wird hell) mit Pfeil */
function luxSvg(mode) {
  const symbol =
    mode === "dark"
      ? `<path d="M23 11a9 9 0 1 0 6 15a7 7 0 0 1-6-15z" fill="#c8dc1e"/>`
      : `<circle cx="20" cy="20" r="6" fill="#c8dc1e"/>` +
        [...Array(8).keys()].map((i) => {
          const a = (i / 8) * 2 * Math.PI;
          return `<line x1="${20 + 9 * Math.cos(a)}" y1="${20 + 9 * Math.sin(a)}" x2="${20 + 12 * Math.cos(a)}" y2="${20 + 12 * Math.sin(a)}" stroke="#c8dc1e" stroke-width="1.6" stroke-linecap="round"/>`;
        }).join("");
  const arrow = mode === "dark" ? "M33 27l-3 4-3-4z" : "M33 31l-3-4-3 4z";
  return `<svg viewBox="0 0 40 40" class="clock"><circle cx="20" cy="20" r="19" fill="#3a3a3a"/>${symbol}<path d="${arrow}" fill="#fff"/></svg>`;
}

function sunSvg(mode) {
  const arrow = mode === "sunrise" ? "M20 6l-4 5h8z" : "M20 11l-4-5h8z";
  let rays = "";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI - Math.PI;
    if (Math.sin(a) > 0.05) continue;
    rays += `<line x1="${20 + 10 * Math.cos(a)}" y1="${27 + 10 * Math.sin(a)}" x2="${20 + 13 * Math.cos(a)}" y2="${27 + 13 * Math.sin(a)}" stroke="#c8dc1e" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 40 40" class="clock"><circle cx="20" cy="20" r="19" fill="#3a3a3a"/>
    <path d="M13 27a7 7 0 0 1 14 0z" fill="#c8dc1e"/>${rays}
    <line x1="8" y1="28" x2="32" y2="28" stroke="#fff" stroke-width="1.4"/>
    <path d="${arrow}" fill="#fff"/></svg>`;
}

const STYLE = `
  :host { --gz-accent: #a8c614; --gz-line: var(--divider-color, #e0e0e0); --gz-muted: var(--secondary-text-color, #8a8a8a); --gz-text: var(--primary-text-color, #333); --gz-bar: var(--secondary-background-color, #ececec); display: block; }
  ha-card { overflow: hidden; padding-bottom: 8px; color: var(--gz-text); }
  ha-card.dialog { border: none; box-shadow: none; border-radius: 0; background: transparent; }
  .card-title { font-size: 20px; font-weight: 500; padding: 16px 16px 8px; }
  .hint { padding: 12px 16px; font-size: 13px; color: var(--gz-muted); }
  .error { margin: 8px 16px; padding: 8px 12px; border-radius: 8px; background: rgba(219,68,55,.12); color: var(--error-color, #db4437); font-size: 13px; }
  .dev { display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-top: 1px solid var(--gz-line); cursor: pointer; }
  .dev:hover { background: rgba(127,127,127,.06); }
  .dev-icon { width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; color: var(--gz-muted); }
  .dev-text { flex: 1; min-width: 0; }
  .dev-name { font-size: 16px; font-weight: 500; }
  .dev-sub { font-size: 12px; color: var(--gz-muted); margin-top: 2px; }
  .dev-clock { width: 26px; height: 26px; color: var(--gz-line); }
  .dev-clock.on { color: var(--gz-accent); }
  .chev { color: var(--gz-muted); font-size: 20px; padding-left: 6px; }
  .head { display: flex; align-items: center; gap: 12px; padding: 14px 16px 10px; }
  .back { width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--gz-line); display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 18px; flex: none; }
  .head-name { font-size: 22px; font-weight: 500; }
  .head-area { font-size: 18px; color: var(--gz-muted); }
  .bar { background: var(--gz-bar); font-size: 12px; font-weight: 600; padding: 6px 16px; color: var(--gz-muted); }
  .btnrow { display: flex; align-items: center; justify-content: space-between; padding: 8px 16px; border-bottom: 1px solid var(--gz-line); }
  .pill { font: inherit; font-size: 14px; color: var(--gz-text); background: transparent; border: 1px solid var(--gz-line); border-radius: 16px; padding: 4px 18px; min-width: 90px; cursor: pointer; }
  .pill:disabled, .plus:disabled { opacity: .4; cursor: default; }
  .plus { font: inherit; font-size: 22px; line-height: 1; width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--gz-line); background: transparent; color: var(--gz-text); cursor: pointer; }
  .allrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--gz-line); font-weight: 500; }
  .allrow.muted { color: var(--gz-muted); font-weight: 400; font-size: 13px; }
  .toggle { width: 44px; height: 24px; border-radius: 12px; background: var(--gz-line); position: relative; cursor: pointer; flex: none; transition: background .15s; }
  .toggle > div { position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: left .15s; }
  .toggle.on { background: var(--gz-accent); }
  .toggle.on > div { left: 22px; }
  .toggle.small { transform: scale(.85); }
  .entry { display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--gz-line); cursor: pointer; }
  .entry.disabled .entry-time, .entry.disabled .entry-days { opacity: .45; }
  .muted-entry { cursor: default; opacity: .7; }
  .entry-text { flex: 1; min-width: 0; }
  .entry-days { font-size: 18px; font-weight: 500; }
  .entry-time { font-size: 22px; font-weight: 600; color: var(--gz-muted); line-height: 1.1; }
  .entry-action { font-size: 11px; color: var(--gz-muted); margin-top: 2px; }
  .entry-link { font-size: 11px; color: var(--gz-accent); margin-top: 2px; }
  .entry-icon { flex: none; }
  .clock { width: 44px; height: 44px; display: block; }
  .sel { width: 22px; height: 22px; border-radius: 50%; border: 1px solid var(--gz-line); flex: none; cursor: pointer; }
  .sel.on { background: var(--gz-accent); border-color: var(--gz-accent); box-shadow: inset 0 0 0 4px var(--card-background-color, #fff); }
  .label { font-size: 12px; color: var(--gz-muted); padding: 12px 16px 4px; }
  .group { font-size: 12px; font-weight: 600; color: var(--gz-muted); padding: 10px 16px 4px; background: var(--gz-bar); }
  .chips { display: flex; justify-content: center; gap: 8px; padding: 6px 16px 10px; flex-wrap: wrap; }
  .chip { width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; cursor: pointer; border: 1px solid var(--gz-line); color: var(--gz-muted); user-select: none; }
  .chip.on { background: var(--gz-accent); border-color: var(--gz-accent); color: #fff; }
  .seg { display: flex; margin: 6px 16px; border: 1px solid var(--gz-line); border-radius: 18px; overflow: hidden; }
  .seg > div { flex: 1; text-align: center; padding: 7px 4px; font-size: 13px; cursor: pointer; user-select: none; }
  .seg > div.on { background: var(--gz-accent); color: #fff; font-weight: 600; }
  .seg.small { margin: 4px 25%; }
  .seg.four > div, .seg.three > div { font-size: 12px; padding: 7px 2px; hyphens: manual; line-height: 1.2; display: flex; align-items: center; justify-content: center; }
  .label.center { text-align: center; padding-top: 8px; }
  .suninfo { padding-left: 16px; padding-right: 16px; }
  .wheels { position: relative; display: flex; justify-content: center; align-items: center; gap: 4px; height: ${ITEM_H * 3}px; margin: 6px 0; }
  .wheels::before, .wheels::after { content: ""; position: absolute; left: 16px; right: 16px; height: 1px; background: var(--gz-line); pointer-events: none; }
  .wheels::before { top: ${ITEM_H}px; } .wheels::after { top: ${ITEM_H * 2}px; }
  .wheel { height: ${ITEM_H * 3}px; width: 84px; overflow-y: scroll; cursor: grab; touch-action: pan-y; scroll-snap-type: y mandatory; scrollbar-width: none; outline: none; -webkit-mask-image: linear-gradient(transparent, #000 30%, #000 70%, transparent); mask-image: linear-gradient(transparent, #000 30%, #000 70%, transparent); }
  .wheel::-webkit-scrollbar { display: none; }
  .wpad { height: ${ITEM_H}px; }
  .wi { height: ${ITEM_H}px; line-height: ${ITEM_H}px; text-align: center; font-size: 40px; font-weight: 500; color: var(--gz-muted); scroll-snap-align: center; cursor: pointer; user-select: none; font-variant-numeric: tabular-nums; }
  .wi.sel { color: var(--gz-text); font-size: 46px; width: auto; height: ${ITEM_H}px; border: none; border-radius: 0; }
  .colon { font-size: 44px; font-weight: 500; }
  .wheel-unit { font-size: 13px; line-height: 1.3; color: var(--gz-muted); margin-left: 6px; }
  .seg.sun { margin: 4px 16px; }
  .seg.sun > div { font-size: 13px; }
  .chips.rnd .chip { width: auto; min-width: 38px; padding: 0 6px; box-sizing: border-box; }
  .chips.rnd .chip.wide { padding: 0 12px; border-radius: 19px; }
  .rndcustom { display: flex; align-items: center; justify-content: center; gap: 6px; padding: 4px 16px 8px; font-size: 18px; }
  .suninfo { text-align: center; font-size: 12px; color: var(--gz-muted); padding-bottom: 6px; min-height: 4px; }
  .actions { border-top: 1px solid var(--gz-line); }
  .arow { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--gz-line); cursor: pointer; font-weight: 500; }
  .arow > span:first-child { flex: 1; }
  .arow .sub { font-size: 12px; font-weight: 400; color: var(--gz-muted); margin-top: 2px; }
  .rad { width: 20px; height: 20px; border-radius: 50%; border: 1px solid var(--gz-line); flex: none; }
  .num { width: 64px; font: inherit; font-size: 16px; text-align: right; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--gz-line);
         background: var(--gz-bar); color: var(--gz-text); -moz-appearance: textfield; }
  .num::-webkit-outer-spin-button, .num::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .num:focus { outline: none; border-color: var(--gz-accent); }
  .unit { color: var(--gz-muted); font-weight: 400; margin-right: 6px; }
  .rad.on { background: var(--gz-text); box-shadow: inset 0 0 0 5px var(--card-background-color, #fff); }
  .check { width: 20px; height: 20px; border-radius: 4px; border: 1px solid var(--gz-line); flex: none; position: relative; }
  .check.on { background: var(--gz-accent); border-color: var(--gz-accent); }
  .check.on::after { content: ""; position: absolute; left: 6px; top: 2px; width: 5px; height: 10px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
`;

/* ---------- Registrierung ---------- */

const gzDefine = (name, cls) => { if (!customElements.get(name)) customElements.define(name, cls); };
gzDefine("gira-zeitschaltuhr-card", GiraZeitschaltuhrCard);
gzDefine("gira-zeitschaltuhr-dialog", GiraZeitschaltuhrDialog);
gzDefine("gira-zeitschaltuhr-tile", GiraZeitschaltuhrTile);
gzDefine("gira-zeitschaltuhr-mi-button", GiraZeitschaltuhrMoreInfoButton);
if (!window.__gzMoreInfoTimer) window.__gzMoreInfoTimer = setInterval(gzMoreInfoTick, 400);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "gira-zeitschaltuhr-tile")) {
  window.customCards.push(
    { type: "gira-zeitschaltuhr-tile", name: "Gira Zeitschaltuhr – Kachel", description: "Beliebige Kachel mit Uhr-Symbol, das die Zeitschaltuhren des Geräts öffnet" },
    { type: "gira-zeitschaltuhr-card", name: "Gira Zeitschaltuhr – Liste", description: "Zeitschaltuhren mehrerer Geräte im Stil der Gira Smart Home App" }
  );
}
console.info(`%c GIRA-ZEITSCHALTUHR %c ${GZ_VERSION} `, "background:#a8c614;color:#fff", "");
