/* Reactive application store: auth, router, notifications, toasts, confirms. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  const { reactive, computed } = Vue;
  const api = TMA.api;

  const DESIGN_KEY = "tma.design";
  const THEME_KEY = "tma.theme";
  const readPreference = (key, allowed, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return allowed.includes(value) ? value : fallback;
    } catch (err) {
      return fallback;
    }
  };

  const state = reactive({
    ready: false,
    design: readPreference(DESIGN_KEY, ["simple", "advanced"], "simple"),
    theme: readPreference(THEME_KEY, ["light", "dark"], "light"),
    auth: {
      token: api.token(),
      user: null,
    },
    route: {
      path: "/",
      query: {},
      segments: [],
    },
    notifications: [],
    unread: 0,
    notifOpen: false,
    userMenuOpen: false,
    mobileOpen: false,
    toasts: [],
    confirmState: null,
    globalSearch: "",
  });

  let resolveConfirm = null;
  let toastId = 0;
  let notifTimer = null;
  let appearanceTimer = null;

  function applyAppearance() {
    const root = document.documentElement;
    root.dataset.design = state.design;
    root.dataset.theme = state.theme;
    root.style.colorScheme = state.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        "content",
        state.design === "advanced"
          ? (state.theme === "dark" ? "#07120e" : "#efe9dc")
          : (state.theme === "dark" ? "#0b1512" : "#123f33")
      );
    }
    document.dispatchEvent(new CustomEvent("tma:appearance", { detail: { design: state.design, theme: state.theme } }));
  }

  function announceAppearance() {
    const root = document.documentElement;
    if (appearanceTimer) clearTimeout(appearanceTimer);
    root.classList.add("appearance-changing");
    appearanceTimer = setTimeout(() => root.classList.remove("appearance-changing"), 520);
  }

  function changeAppearance(key, value) {
    const update = () => {
      state[key] = value;
      try { localStorage.setItem(key === "design" ? DESIGN_KEY : THEME_KEY, value); } catch (err) { /* private mode */ }
      applyAppearance();
    };
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    announceAppearance();
    if (!reduce && document.startViewTransition) {
      const transition = document.startViewTransition(async () => {
        update();
        await Vue.nextTick();
      });
      if (transition && transition.finished) transition.finished.catch(() => {});
      return;
    }
    if (!reduce) {
      document.documentElement.classList.add("appearance-fading");
      setTimeout(() => {
        update();
        setTimeout(() => document.documentElement.classList.remove("appearance-fading"), 280);
      }, 170);
      return;
    }
    update();
  }

  function setDesign(mode) {
    if (!["simple", "advanced"].includes(mode) || mode === state.design) return;
    changeAppearance("design", mode);
  }

  function setTheme(theme) {
    if (!["light", "dark"].includes(theme) || theme === state.theme) return;
    changeAppearance("theme", theme);
  }

  function toggleTheme() {
    setTheme(state.theme === "dark" ? "light" : "dark");
  }

  applyAppearance();

  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#/, "") || "/";
    const [pathPart, queryPart] = raw.split("?");
    const path = pathPart || "/";
    const query = {};
    if (queryPart) {
      new URLSearchParams(queryPart).forEach((value, key) => {
        query[key] = value;
      });
    }
    return { path, query, segments: path.split("/").filter(Boolean) };
  }

  function syncRoute() {
    const parsed = parseHash();
    state.route.path = parsed.path;
    state.route.query = parsed.query;
    state.route.segments = parsed.segments;
    state.mobileOpen = false;
    state.userMenuOpen = false;
    state.notifOpen = false;
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  function navigate(path, options) {
    const target = path.startsWith("#") ? path : "#" + (path.startsWith("/") ? path : "/" + path);
    if (location.hash === target && !(options && options.replace)) {
      syncRoute();
      return;
    }
    if (options && options.replace) {
      const url = location.pathname + location.search + target;
      history.replaceState(null, "", url);
      syncRoute();
    } else {
      location.hash = target;
    }
  }

  function roleHome(role) {
    if (role === "admin") return "/admin";
    if (role === "staff") return "/staff";
    return "/app";
  }

  function toast(message, type) {
    const id = ++toastId;
    state.toasts.push({ id, message, type: type || "info" });
    setTimeout(() => {
      const index = state.toasts.findIndex((t) => t.id === id);
      if (index >= 0) state.toasts.splice(index, 1);
    }, type === "error" ? 6000 : 4200);
  }

  function dismissToast(id) {
    const index = state.toasts.findIndex((t) => t.id === id);
    if (index >= 0) state.toasts.splice(index, 1);
  }

  function confirm(options) {
    if (resolveConfirm) resolveConfirm(false);
    state.confirmState = {
      title: options.title || "Are you sure?",
      message: options.message || "",
      confirmLabel: options.confirmLabel || "Confirm",
      cancelLabel: options.cancelLabel || "Keep it",
      danger: !!options.danger,
    };
    return new Promise((resolve) => {
      resolveConfirm = resolve;
    });
  }

  function closeConfirm(result) {
    state.confirmState = null;
    if (resolveConfirm) {
      resolveConfirm(!!result);
      resolveConfirm = null;
    }
  }

  async function loadNotifications() {
    if (!state.auth.user) return;
    try {
      const res = await api.notifications.list();
      state.notifications = res.data || [];
      state.unread =
        res.meta && typeof res.meta.unread === "number"
          ? res.meta.unread
          : state.notifications.filter((n) => !n.is_read).length;
    } catch (err) {
      /* silent: notifications are non-critical */
    }
  }

  async function markAllRead() {
    try {
      await api.notifications.readAll();
      state.notifications.forEach((n) => (n.is_read = true));
      state.unread = 0;
      toast("All notifications marked as read.", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function markOneRead(notification) {
    if (notification.is_read) return;
    try {
      await api.notifications.read(notification.id);
      notification.is_read = true;
      state.unread = Math.max(0, state.unread - 1);
    } catch (err) {
      /* ignore */
    }
  }

  function startNotificationPolling() {
    stopNotificationPolling();
    notifTimer = setInterval(() => {
      if (state.auth.user) loadNotifications();
    }, 60000);
  }

  function stopNotificationPolling() {
    if (notifTimer) clearInterval(notifTimer);
    notifTimer = null;
  }

  async function bootstrap() {
    if (state.auth.token) {
      try {
        const res = await api.auth.me();
        state.auth.user = res.data;
        await loadNotifications();
        startNotificationPolling();
      } catch (err) {
        api.setToken("");
        state.auth.token = "";
        state.auth.user = null;
      }
    }
    syncRoute();
    state.ready = true;
  }

  async function login(credentials) {
    const res = await api.auth.login(credentials);
    const payload = res.data || {};
    state.auth.token = payload.token;
    state.auth.user = payload.user;
    api.setToken(payload.token);
    await loadNotifications();
    startNotificationPolling();
    return payload.user;
  }

  async function adoptSession(payload) {
    state.auth.token = payload.token;
    state.auth.user = payload.user;
    api.setToken(payload.token);
    await loadNotifications();
    startNotificationPolling();
    return payload.user;
  }

  async function register(payload) {
    const res = await api.auth.register(payload);
    return adoptSession(res.data || {});
  }

  async function logout() {
    try {
      await api.auth.logout();
    } catch (err) {
      /* logging out locally is enough */
    }
    api.setToken("");
    state.auth.token = "";
    state.auth.user = null;
    state.notifications = [];
    state.unread = 0;
    stopNotificationPolling();
    toast("Signed out. See you on the trail.", "info");
    navigate("/");
  }

  async function refreshUser() {
    if (!state.auth.token) return null;
    try {
      const res = await api.auth.me();
      state.auth.user = res.data;
      return res.data;
    } catch (err) {
      return null;
    }
  }

  const isAuthenticated = computed(() => !!state.auth.user);
  const role = computed(() => (state.auth.user ? state.auth.user.role : null));
  const isAdmin = computed(() => role.value === "admin");
  const isStaff = computed(() => role.value === "staff");
  const isUser = computed(() => role.value === "user");
  const isAdvanced = computed(() => state.design === "advanced");

  window.addEventListener("hashchange", syncRoute);
  window.addEventListener("storage", (event) => {
    if (event.key === DESIGN_KEY && ["simple", "advanced"].includes(event.newValue)) {
      state.design = event.newValue;
      applyAppearance();
    }
    if (event.key === THEME_KEY && ["light", "dark"].includes(event.newValue)) {
      state.theme = event.newValue;
      applyAppearance();
    }
  });
  if (window.matchMedia) {
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    if (scheme.addEventListener) {
      scheme.addEventListener("change", () => {
        try { if (localStorage.getItem(THEME_KEY)) return; } catch (err) { return; }
        // Only follow the OS while the visitor has not chosen a theme.
        setTheme(scheme.matches ? "dark" : "light");
      });
    }
  }

  TMA.store = {
    state,
    isAuthenticated,
    role,
    isAdmin,
    isStaff,
    isUser,
    isAdvanced,
    setDesign,
    setTheme,
    toggleTheme,
    navigate,
    syncRoute,
    roleHome,
    toast,
    dismissToast,
    confirm,
    closeConfirm,
    loadNotifications,
    markAllRead,
    markOneRead,
    bootstrap,
    login,
    register,
    adoptSession,
    logout,
    refreshUser,
    startNotificationPolling,
  };

  TMA.flash = sessionStorage.getItem("tma.flash") || "";
  sessionStorage.removeItem("tma.flash");
})();
