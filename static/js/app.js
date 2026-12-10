/* Application bootstrap, route table and role guards. */
(function () {
  "use strict";

  const TMA = window.TMA;
  const { createApp, computed, watch } = Vue;
  const { store } = TMA;

  const routes = {
    "/": "HomeView",
    "/treks": "TreksView",
    "/about": "AboutView",
    "/login": "LoginView",
    "/register": "RegisterView",
    "/app": "UserDashboardView",
    "/app/bookings": "BookingsView",
    "/app/history": "HistoryView",
    "/app/profile": "ProfileView",
    "/staff": "StaffDashboardView",
    "/admin": "AdminDashboardView",
    "/admin/treks": "AdminTreksView",
    "/admin/staff": "AdminStaffView",
    "/admin/users": "AdminUsersView",
    "/admin/bookings": "AdminBookingsView",
    "/admin/reports": "AdminReportsView",
    "/admin/exports": "AdminExportsView",
    "/admin/activity": "AdminActivityView",
  };

  function resolveView(path, segments) {
    if (path.startsWith("/treks/") && segments[1]) return "TrekDetailView";
    if (path.startsWith("/staff/treks/") && segments[2]) return "StaffTrekView";
    return routes[path] || "NotFoundView";
  }

  const TITLES = {
    "/": "Trailblaze · Trekking Management",
    "/treks": "Explore treks · Trailblaze",
    "/about": "Why Trailblaze",
    "/login": "Sign in · Trailblaze",
    "/register": "Create account · Trailblaze",
    "/app": "Trekker dashboard · Trailblaze",
    "/app/bookings": "My bookings · Trailblaze",
    "/app/history": "Trek history · Trailblaze",
    "/app/profile": "Profile · Trailblaze",
    "/staff": "Staff dashboard · Trailblaze",
    "/admin": "Admin console · Trailblaze",
    "/admin/treks": "Manage treks · Trailblaze",
    "/admin/staff": "Trek staff · Trailblaze",
    "/admin/users": "Trekkers · Trailblaze",
    "/admin/bookings": "Bookings · Trailblaze",
    "/admin/reports": "Reports & jobs · Trailblaze",
    "/admin/exports": "Data exports · Trailblaze",
    "/admin/activity": "Activity log · Trailblaze",
  };

  const Splash = {
    template: `
      <div class="route-splash">
        <div class="boot-mark"><svg viewBox="0 0 64 64" width="40" height="40"><path d="M6 50 L24 18 L36 38 L44 26 L58 50 Z" fill="#123f33"/><circle cx="47" cy="15" r="6" fill="#d9b26a"/></svg></div>
        <p>Finding the trail…</p>
      </div>`,
  };

  const Root = {
    components: { Splash },
    setup() {
      const ready = computed(() => store.state.ready);
      const user = computed(() => store.state.auth.user);
      const route = computed(() => store.state.route);
      const isAuthPage = computed(() => ["/login", "/register"].includes(route.value.path));

      const requiresAuth = computed(() =>
        ["/app", "/staff", "/admin"].some((p) => route.value.path === p || route.value.path.startsWith(p + "/"))
      );

      const roleAllowed = computed(() => {
        if (!requiresAuth.value) return true;
        if (!user.value) return false;
        const path = route.value.path;
        if (path === "/app/profile") return true;
        if (path.startsWith("/admin")) return user.value.role === "admin";
        if (path.startsWith("/staff")) return user.value.role === "staff";
        if (path.startsWith("/app")) return user.value.role === "user";
        return true;
      });

      const view = computed(() => {
        if (!ready.value) return "Splash";
        if (requiresAuth.value && !roleAllowed.value) return "Splash";
        if (store.state.design === "advanced" && route.value.path === "/") return "AdvancedHomeView";
        return resolveView(route.value.path, route.value.segments);
      });

      watch(
        () => [ready.value, route.value.path, user.value && user.value.role],
        () => {
          if (!ready.value) return;
          document.title = TITLES[route.value.path] || "Trailblaze";
          if (requiresAuth.value && !user.value) {
            store.navigate("/login?redirect=" + encodeURIComponent(route.value.path + TMA.utils.queryString(route.value.query)), { replace: true });
            return;
          }
          if (requiresAuth.value && !roleAllowed.value) {
            store.toast("That area is not available for your account.", "error");
            store.navigate(store.roleHome(user.value.role), { replace: true });
          }
        },
        { immediate: true }
      );

      watch(
        () => [user.value && user.value.role, route.value.path],
        () => {
          if (user.value && ["/login", "/register"].includes(route.value.path) && ready.value) {
            store.navigate(store.roleHome(user.value.role), { replace: true });
          }
        }
      );

      const onUnauthorized = () => {
        if (store.state.auth.user) {
          store.state.auth.user = null;
          store.state.auth.token = "";
        }
        if (requiresAuth.value) {
          store.navigate("/login", { replace: true });
          store.toast("Your session expired. Please sign in again.", "info");
        }
      };

      window.addEventListener("tma:unauthorized", onUnauthorized);
      window.addEventListener("storage", (event) => {
        if (event.key === "tma.token" && !event.newValue && store.state.auth.user) {
          store.state.auth.user = null;
          store.state.auth.token = "";
          store.navigate("/login");
        }
      });

      Vue.onMounted(() => {
        if (TMA.flash) {
          store.toast(TMA.flash, "info");
          TMA.flash = "";
        }
        store.bootstrap();
      });

      return { s: store.state, view, isAuthPage, ready, user };
    },
    template: `
      <div class="app-root">
        <site-header v-if="!isAuthPage" />
        <main class="app-main">
          <transition name="page" mode="out-in">
            <component :is="view" :key="s.route.path" />
          </transition>
        </main>
        <site-footer v-if="!isAuthPage" />
        <design-switcher />
        <toast-stack />
        <confirm-dialog />
      </div>`,
  };

  const app = createApp(Root);

  Object.entries(TMA.components).forEach(([name, component]) => {
    app.component(name, component);
  });

  Object.entries(TMA.views).forEach(([name, component]) => {
    app.component(name, component);
  });

  app.config.errorHandler = (err, instance, info) => {
    console.error("[Trailblaze]", info, err);
    if (TMA.store) TMA.store.toast("Something went wrong while rendering this page.", "error");
  };

  app.mount("#app");
})();
