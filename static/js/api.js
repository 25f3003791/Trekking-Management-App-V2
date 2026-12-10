/* Thin fetch wrapper + typed API surface. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  const TOKEN_KEY = "tma.token";

  class ApiError extends Error {
    constructor(message, status, errors, code) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.errors = errors || {};
      this.code = code || null;
    }
  }

  function token() {
    return localStorage.getItem(TOKEN_KEY) || "";
  }

  function setToken(value) {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  }

  async function request(method, path, body, options) {
    const opts = options || {};
    const headers = { Accept: "application/json" };
    const authToken = token();
    if (authToken) headers.Authorization = "Bearer " + authToken;
    if (body !== undefined && !(body instanceof FormData)) headers["Content-Type"] = "application/json";

    let response;
    try {
      response = await fetch(path, {
        method,
        headers,
        body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      });
    } catch (networkError) {
      throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
    }

    let payload = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      payload = await response.json().catch(() => null);
    }

    if (!response.ok) {
      if (response.status === 401 && !opts.silentAuth) {
        setToken("");
        sessionStorage.setItem("tma.flash", "Your session expired. Please sign in again.");
        window.dispatchEvent(new CustomEvent("tma:unauthorized"));
      }
      const message =
        (payload && payload.message) ||
        (response.status === 403 ? "You do not have permission to do that." : "Request failed.");
      throw new ApiError(message, response.status, payload && payload.errors, payload && payload.code);
    }

    if (opts.raw) return response;
    return payload || { success: true, data: null };
  }

  async function download(path, fallbackName) {
    const response = await request("GET", path, undefined, { raw: true });
    const blob = await response.blob();
    let filename = fallbackName || "download";
    const disposition = response.headers.get("content-disposition") || "";
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    if (match) filename = decodeURIComponent(match[1]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return filename;
  }

  const api = {
    ApiError,
    token,
    setToken,
    request,
    download,

    auth: {
      register: (payload) => request("POST", "/api/auth/register", payload, { silentAuth: true }),
      login: (payload) => request("POST", "/api/auth/login", payload, { silentAuth: true }),
      me: () => request("GET", "/api/auth/me"),
      profile: (payload) => request("PUT", "/api/auth/profile", payload),
      changePassword: (payload) => request("POST", "/api/auth/change-password", payload),
      logout: () => request("POST", "/api/auth/logout"),
    },

    notifications: {
      list: () => request("GET", "/api/notifications"),
      unreadCount: () => request("GET", "/api/notifications/unread-count"),
      read: (id) => request("PATCH", "/api/notifications/" + id + "/read"),
      readAll: () => request("POST", "/api/notifications/read"),
    },

    treks: {
      list: (params) => request("GET", "/api/treks" + TMA.utils.queryString(params)),
      get: (id) => request("GET", "/api/treks/" + id),
      filters: () => request("GET", "/api/treks/meta/filters"),
      landing: () => request("GET", "/api/stats/landing"),
    },

    bookings: {
      create: (payload) => request("POST", "/api/bookings", payload),
      list: (params) => request("GET", "/api/bookings" + TMA.utils.queryString(params)),
      get: (id) => request("GET", "/api/bookings/" + id),
      cancel: (id) => request("PATCH", "/api/bookings/" + id + "/cancel"),
      history: () => request("GET", "/api/bookings/history"),
    },

    exports: {
      request: () => request("POST", "/api/exports/bookings"),
      status: (token) => request("GET", "/api/exports/jobs/" + token),
      mine: () => request("GET", "/api/exports/mine"),
      download: (token) => download("/api/exports/jobs/" + token + "/download"),
    },

    dashboard: {
      user: () => request("GET", "/api/dashboard/user"),
    },

    staff: {
      dashboard: () => request("GET", "/api/staff/dashboard"),
      treks: (params) => request("GET", "/api/staff/treks" + TMA.utils.queryString(params)),
      trek: (id) => request("GET", "/api/staff/treks/" + id),
      updateTrek: (id, payload) => request("PATCH", "/api/staff/treks/" + id, payload),
      startTrek: (id) => request("POST", "/api/staff/treks/" + id + "/start"),
      completeTrek: (id) => request("POST", "/api/staff/treks/" + id + "/complete"),
      participants: (id) => request("GET", "/api/staff/treks/" + id + "/participants"),
      removeParticipant: (id, reason) =>
        request("PATCH", "/api/staff/bookings/" + id + "/cancel", { reason: reason }),
    },

    admin: {
      dashboard: () => request("GET", "/api/admin/dashboard"),
      treks: (params) => request("GET", "/api/admin/treks" + TMA.utils.queryString(params)),
      trek: (id) => request("GET", "/api/admin/treks/" + id),
      createTrek: (payload) => request("POST", "/api/admin/treks", payload),
      updateTrek: (id, payload) => request("PUT", "/api/admin/treks/" + id, payload),
      deleteTrek: (id) => request("DELETE", "/api/admin/treks/" + id),
      trekStatus: (id, status) => request("PATCH", "/api/admin/treks/" + id + "/status", { status }),
      assignStaff: (id, staffId) => request("POST", "/api/admin/treks/" + id + "/assign-staff", { staff_id: staffId }),
      participants: (id) => request("GET", "/api/admin/treks/" + id + "/participants"),

      staff: (params) => request("GET", "/api/admin/staff" + TMA.utils.queryString(params)),
      createStaff: (payload) => request("POST", "/api/admin/staff", payload),
      updateStaff: (id, payload) => request("PUT", "/api/admin/staff/" + id, payload),
      staffStatus: (id, status) => request("PATCH", "/api/admin/staff/" + id + "/status", { status }),
      deleteStaff: (id) => request("DELETE", "/api/admin/staff/" + id),

      users: (params) => request("GET", "/api/admin/users" + TMA.utils.queryString(params)),
      user: (id) => request("GET", "/api/admin/users/" + id),
      userStatus: (id, status) => request("PATCH", "/api/admin/users/" + id + "/status", { status }),

      bookings: (params) => request("GET", "/api/admin/bookings" + TMA.utils.queryString(params)),
      bookingStatus: (id, status) => request("PATCH", "/api/admin/bookings/" + id, { status }),

      search: (q) => request("GET", "/api/admin/search" + TMA.utils.queryString({ q })),

      monthlyReport: (month) => request("GET", "/api/admin/reports/monthly" + TMA.utils.queryString({ month })),
      sendMonthlyReport: (month) => request("POST", "/api/admin/reports/monthly/send", { month }),
      triggerReminders: () => request("POST", "/api/admin/jobs/reminders"),
      jobSchedule: () => request("GET", "/api/admin/jobs/schedule"),
      activity: (params) => request("GET", "/api/admin/activity" + TMA.utils.queryString(params)),
      exports: (params) => request("GET", "/api/admin/exports" + TMA.utils.queryString(params)),
      cache: () => request("GET", "/api/admin/cache"),
      clearCache: () => request("POST", "/api/admin/cache/clear"),
    },
  };

  TMA.api = api;
})();
