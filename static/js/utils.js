/* Shared helpers exposed as window.TMA.utils */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function pad(n) { return String(n).padStart(2, "0"); }

  function toDate(value) {
    if (!value) return null;
    if (value instanceof Date) return value;
    const str = String(value);
    const d = new Date(str.length <= 10 ? str + "T00:00:00" : str);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(value, opts) {
    const d = toDate(value);
    if (!d) return "—";
    const options = opts || {};
    return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function fmtDateShort(value) {
    const d = toDate(value);
    if (!d) return "—";
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  /** Local (not UTC) YYYY-MM-DD, safe for date inputs and API payloads. */
  function localISODate(value) {
    const d = value instanceof Date ? value : toDate(value);
    if (!d) return "";
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /** Local (not UTC) YYYY-MM, safe for <input type="month">. */
  function localMonthKey(value) {
    const d = value instanceof Date ? value : toDate(value);
    if (!d) return "";
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }

  function fmtDateRange(start, end) {
    const a = toDate(start), b = toDate(end);
    if (!a) return "—";
    if (!b || a.getTime() === b.getTime()) return fmtDate(a);
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
      return `${a.getDate()}–${fmtDate(b)}`;
    }
    return `${fmtDateShort(a)} – ${fmtDate(b)}`;
  }

  function fmtDateTime(value) {
    const d = toDate(value);
    if (!d) return "—";
    let h = d.getHours();
    const suffix = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(h)}:${pad(d.getMinutes())} ${suffix}`;
  }

  function fmtTimeAgo(value) {
    const d = toDate(value);
    if (!d) return "";
    const secs = Math.floor((Date.now() - d.getTime()) / 1000);
    if (secs < 60) return "just now";
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return fmtDate(d);
  }

  function currency(value) {
    const num = Number(value || 0);
    return "₹" + num.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }

  function compactCurrency(value) {
    const num = Number(value || 0);
    if (num >= 10000000) return "₹" + (num / 10000000).toFixed(1) + "Cr";
    if (num >= 100000) return "₹" + (num / 100000).toFixed(1) + "L";
    if (num >= 1000) return "₹" + (num / 1000).toFixed(0) + "k";
    return "₹" + num;
  }

  function titleCase(value) {
    return String(value || "").replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function daysUntil(value) {
    const d = toDate(value);
    if (!d) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);
    return Math.round((d - today) / 86400000);
  }

  function initials(name) {
    return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
  }

  function trekStatusMeta(status) {
    const map = {
      pending: { label: "Pending approval", tone: "slate", icon: "hourglass" },
      approved: { label: "Approved", tone: "blue", icon: "patch-check" },
      open: { label: "Open for booking", tone: "green", icon: "door-open" },
      closed: { label: "Bookings closed", tone: "clay", icon: "door-closed" },
      completed: { label: "Completed", tone: "dark", icon: "flag" },
    };
    return map[status] || { label: titleCase(status), tone: "slate", icon: "circle" };
  }

  function bookingStatusMeta(status) {
    const map = {
      booked: { label: "Confirmed", tone: "green", icon: "check-circle" },
      cancelled: { label: "Cancelled", tone: "clay", icon: "x-circle" },
      completed: { label: "Completed", tone: "blue", icon: "flag" },
    };
    return map[status] || { label: titleCase(status), tone: "slate", icon: "circle" };
  }

  function difficultyMeta(difficulty) {
    const map = {
      easy: { label: "Easy", tone: "green", icon: "feather" },
      moderate: { label: "Moderate", tone: "amber", icon: "graph-up" },
      hard: { label: "Hard", tone: "clay", icon: "lightning-charge" },
    };
    return map[difficulty] || { label: titleCase(difficulty), tone: "slate", icon: "circle" };
  }

  function accountStatusMeta(status) {
    const map = {
      active: { label: "Active", tone: "green", icon: "check-circle" },
      inactive: { label: "Inactive", tone: "slate", icon: "pause-circle" },
      blacklisted: { label: "Blacklisted", tone: "clay", icon: "slash-circle" },
    };
    return map[status] || { label: titleCase(status), tone: "slate", icon: "circle" };
  }

  function jobStatusMeta(status) {
    const map = {
      queued: { label: "Queued", tone: "amber", icon: "hourglass" },
      running: { label: "Running", tone: "blue", icon: "arrow-repeat" },
      completed: { label: "Completed", tone: "green", icon: "check-circle" },
      failed: { label: "Failed", tone: "clay", icon: "x-circle" },
    };
    return map[status] || { label: titleCase(status), tone: "slate", icon: "circle" };
  }

  function queryString(params) {
    const parts = [];
    Object.keys(params || {}).forEach((key) => {
      const value = params[key];
      if (value === null || value === undefined || value === "") return;
      parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
    });
    return parts.length ? "?" + parts.join("&") : "";
  }

  function debounce(fn, wait) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait || 250);
    };
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function toCsv(rows, columns) {
    const escape = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const head = columns.map((c) => escape(c.label)).join(",");
    const body = rows.map((row) => columns.map((c) => escape(c.value(row))).join(",")).join("\n");
    return head + "\n" + body;
  }

  function coverPalette(seed) {
    const palettes = [
      { sky: ["#dfe9e6", "#f6efe0"], sun: "#e6b96b", far: "#9db8ac", mid: "#4f7c69", near: "#1c4a3a", accent: "#d9b26a" },
      { sky: ["#f6e3cf", "#fbf3e3"], sun: "#d9864e", far: "#d3a88c", mid: "#9a6f58", near: "#3d4c3f", accent: "#e0a15e" },
      { sky: ["#dce6ef", "#f4f1e8"], sun: "#e9c579", far: "#a9bccb", mid: "#5d7f92", near: "#25434d", accent: "#e3c078" },
      { sky: ["#e7e3d4", "#faf5e8"], sun: "#cf9c52", far: "#b8b59a", mid: "#71846a", near: "#2b4232", accent: "#d4ae67" },
      { sky: ["#e9dcd6", "#f8eee2"], sun: "#d78a63", far: "#c39d8d", mid: "#8a6d61", near: "#403b32", accent: "#ddab73" },
      { sky: ["#e3ebdf", "#f7f0dd"], sun: "#dfb35f", far: "#a8b992", mid: "#607a59", near: "#283f2c", accent: "#d8b264" },
      { sky: ["#e5e0ea", "#f7eee9"], sun: "#d79a76", far: "#b2a5b6", mid: "#756c85", near: "#38364a", accent: "#d6a87a" },
      { sky: ["#dee9e3", "#f4f0e4"], sun: "#e2b46a", far: "#91ae9d", mid: "#547b66", near: "#1f3f35", accent: "#dcb873" },
      { sky: ["#f0e4d2", "#faf4e5"], sun: "#d99a55", far: "#c9a98c", mid: "#8b735a", near: "#42402f", accent: "#d9a95f" },
      { sky: ["#dbe6ec", "#eef1e9"], sun: "#e5c06e", far: "#a3b8bb", mid: "#607f7f", near: "#264240", accent: "#ddb873" },
      { sky: ["#eee2dd", "#f9f1e5"], sun: "#cf8e63", far: "#c2a296", mid: "#8b6e66", near: "#433830", accent: "#d8a371" },
      { sky: ["#e2e9dc", "#f7f2e2"], sun: "#dfb05e", far: "#a8b891", mid: "#667e5e", near: "#2c4230", accent: "#dbb568" },
    ];
    return palettes[(Number(seed || 1) - 1) % palettes.length];
  }

  const ADVANCED_COVERS = [
    "trek-dawn", "trek-emerald", "trek-monsoon", "trek-snow", "trek-desert", "trek-night",
  ];

  function advancedCover(seed) {
    const index = Math.abs(Number(seed || 1) - 1) % ADVANCED_COVERS.length;
    return "/static/img/advanced/" + ADVANCED_COVERS[index] + ".jpg?v=20261208f";
  }

  function lineItems(text) {
    if (Array.isArray(text)) return text.filter(Boolean);
    return String(text || "")
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  TMA.utils = {
    MONTHS,
    pad,
    toDate,
    fmtDate,
    fmtDateShort,
    localISODate,
    localMonthKey,
    fmtDateRange,
    fmtDateTime,
    fmtTimeAgo,
    currency,
    compactCurrency,
    titleCase,
    daysUntil,
    initials,
    trekStatusMeta,
    bookingStatusMeta,
    difficultyMeta,
    accountStatusMeta,
    jobStatusMeta,
    queryString,
    debounce,
    downloadBlob,
    toCsv,
    coverPalette,
    advancedCover,
    lineItems,
  };
})();
