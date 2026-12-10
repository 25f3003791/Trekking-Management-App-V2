/* Global presentational components. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  const { store, utils } = TMA;
  const { computed } = Vue;

  const BrandMark = {
    template: `
      <svg class="brand-mark" viewBox="0 0 64 64" role="img" aria-label="Trailblaze">
        <rect width="64" height="64" rx="16" fill="#123f33"/>
        <circle cx="46" cy="16" r="6" fill="#d9b26a"/>
        <path d="M8 48 L24 20 L35 39 L42 28 L56 48 Z" fill="#f4f0e8"/>
        <path d="M22 26 L24 20 L29 29 L26 33 Z" fill="#d9b26a"/>
        <path d="M8 52 H56" stroke="#2a6d58" stroke-width="2"/>
      </svg>`,
  };

  const SiteHeader = {
    components: { BrandMark },
    setup() {
      const links = computed(() => {
        const role = store.state.auth.user ? store.state.auth.user.role : null;
        const base = [{ label: "Explore treks", to: "/treks" }];
        if (role === "admin") return [{ label: "Dashboard", to: "/admin" }, ...base];
        if (role === "staff") return [{ label: "My treks", to: "/staff" }, ...base];
        if (role === "user")
          return [
            { label: "Dashboard", to: "/app" },
            { label: "My bookings", to: "/app/bookings" },
            ...base,
          ];
        return [{ label: "Home", to: "/" }, ...base, { label: "Why Trailblaze", to: "/about" }];
      });

      const active = (to) => {
        if (to === "/") return store.state.route.path === "/";
        return store.state.route.path === to || store.state.route.path.startsWith(to + "/");
      };

      const go = (to) => store.navigate(to);
      const closeMenus = () => {
        store.state.userMenuOpen = false;
        store.state.notifOpen = false;
      };

      return { s: store.state, store, links, active, go, closeMenus, utils };
    },
    template: `
      <header class="site-header">
        <div class="shell shell-wide">
          <div class="nav-row">
            <a class="brand" href="#/" @click.prevent="go('/')" aria-label="Trailblaze home">
              <brand-mark />
              <span class="brand-text">
                <span class="brand-name">Trailblaze</span>
                <span class="brand-sub">Trek management</span>
              </span>
            </a>

            <nav class="nav-links" aria-label="Main navigation">
              <a v-for="link in links" :key="link.to" class="nav-link" :class="{ active: active(link.to) }"
                 :href="'#' + link.to" @click.prevent="go(link.to)">{{ link.label }}</a>
            </nav>

            <div class="nav-actions">
              <template v-if="s.auth.user">
                <div class="position-relative">
                  <button class="icon-btn" type="button" aria-label="Notifications"
                          @click.stop="s.notifOpen = !s.notifOpen; s.userMenuOpen = false">
                    <i class="bi bi-bell"></i>
                    <span v-if="s.unread" class="dot"></span>
                  </button>
                  <div v-if="s.notifOpen" class="dropdown-panel notif-panel" @click.stop>
                    <div class="d-flex justify-content-between align-items-center px-2 py-1">
                      <strong style="font-size:.85rem">Notifications</strong>
                      <button v-if="s.unread" class="filter-reset" style="font-size:.72rem" @click="store.markAllRead()">Mark all read</button>
                    </div>
                    <div v-if="!s.notifications.length" class="p-3 text-center text-muted-soft" style="font-size:.82rem">
                      <i class="bi bi-bell-slash d-block mb-1" style="font-size:1.2rem"></i>
                      You are all caught up.
                    </div>
                    <button v-for="n in s.notifications.slice(0, 8)" :key="n.id" type="button"
                            class="notif-item w-100 text-start border-0" :class="{ unread: !n.is_read }"
                            @click="store.markOneRead(n); go(n.link || '/app')">
                      <i class="bi" :class="n.is_read ? 'bi-bell' : 'bi-bell-fill'" style="color:#2a6d58"></i>
                      <span class="flex-grow-1">
                        <span class="notif-title d-block">{{ n.title }}</span>
                        <span class="notif-body d-block">{{ n.body }}</span>
                        <span class="notif-body d-block text-muted-soft mt-1">{{ utils.fmtTimeAgo(n.created_at) }}</span>
                      </span>
                    </button>
                  </div>
                </div>

                <div class="user-menu">
                  <button class="user-menu-btn" type="button" @click.stop="s.userMenuOpen = !s.userMenuOpen; s.notifOpen = false">
                    <span class="avatar sm" :class="{ amber: s.auth.user.role === 'admin' }">{{ s.auth.user.initials }}</span>
                    <span class="d-none d-sm-inline">{{ s.auth.user.name.split(' ')[0] }}</span>
                    <i class="bi bi-chevron-down" style="font-size:.65rem;color:#6d7d75"></i>
                  </button>
                  <div v-if="s.userMenuOpen" class="dropdown-panel" @click.stop>
                    <div class="dropdown-head">
                      <div class="fw-bold" style="font-size:.9rem">{{ s.auth.user.name }}</div>
                      <div class="text-muted-soft" style="font-size:.76rem">{{ s.auth.user.email }}</div>
                      <span class="badge-soft mt-2" :class="{ amber: s.auth.user.role === 'admin' }">{{ utils.titleCase(s.auth.user.role) }}</span>
                    </div>
                    <button class="dropdown-item" v-if="s.auth.user.role === 'user'" @click="go('/app'); closeMenus()"><i class="bi bi-speedometer2"></i> Dashboard</button>
                    <button class="dropdown-item" v-if="s.auth.user.role === 'user'" @click="go('/app/bookings'); closeMenus()"><i class="bi bi-ticket-perforated"></i> My bookings</button>
                    <button class="dropdown-item" v-if="s.auth.user.role === 'user'" @click="go('/app/history'); closeMenus()"><i class="bi bi-clock-history"></i> Trekking history</button>
                    <button class="dropdown-item" v-if="s.auth.user.role === 'staff'" @click="go('/staff'); closeMenus()"><i class="bi bi-map"></i> Staff dashboard</button>
                    <button class="dropdown-item" v-if="s.auth.user.role === 'admin'" @click="go('/admin'); closeMenus()"><i class="bi bi-speedometer2"></i> Admin console</button>
                    <button class="dropdown-item" @click="go('/app/profile'); closeMenus()"><i class="bi bi-person-gear"></i> Profile & settings</button>
                    <div class="side-sep"></div>
                    <button class="dropdown-item" @click="store.logout()"><i class="bi bi-box-arrow-right"></i> Sign out</button>
                  </div>
                </div>
              </template>

              <template v-else>
                <a class="btn btn-sm btn-outline-brand" href="#/login" @click.prevent="go('/login')">Sign in</a>
                <a class="btn btn-sm btn-brand" href="#/register" @click.prevent="go('/register')">
                  <span class="btn-text">Start trekking</span>
                  <i class="bi bi-arrow-up-right"></i>
                </a>
              </template>

              <button class="icon-btn mobile-toggle" type="button" aria-label="Menu" @click="s.mobileOpen = !s.mobileOpen">
                <i class="bi" :class="s.mobileOpen ? 'bi-x-lg' : 'bi-list'"></i>
              </button>
            </div>
          </div>
        </div>

        <div v-if="s.mobileOpen" class="mobile-drawer">
          <div class="shell">
            <a v-for="link in links" :key="link.to" class="nav-link" :href="'#' + link.to" @click.prevent="go(link.to)">{{ link.label }}</a>
            <a v-if="!s.auth.user" class="nav-link" href="#/login" @click.prevent="go('/login')">Sign in</a>
            <a v-if="s.auth.user" class="nav-link" href="#/app/profile" @click.prevent="go('/app/profile')">Profile & settings</a>
            <a v-if="s.auth.user" class="nav-link" href="#" @click.prevent="store.logout()">Sign out</a>
          </div>
        </div>
      </header>
      <div v-if="s.userMenuOpen || s.notifOpen" class="menu-scrim" @click="closeMenus"></div>
    `,
  };

  const SiteFooter = {
    components: { BrandMark },
    setup() {
      return { go: (to) => store.navigate(to), year: new Date().getFullYear() };
    },
    template: `
      <footer class="site-footer">
        <div class="shell">
          <div class="row g-4">
            <div class="col-lg-4">
              <a class="brand" href="#/" @click.prevent="go('/')">
                <brand-mark />
                <span class="brand-text"><span class="brand-name">Trailblaze</span><span class="brand-sub">Trek management</span></span>
              </a>
              <p class="footer-note">Small-group treks across the Indian Himalayas and Western Ghats, managed end to end by certified trek leaders.</p>
              <div class="d-flex gap-2 mt-3">
                <a class="social-dot" href="#" aria-label="Instagram"><i class="bi bi-instagram"></i></a>
                <a class="social-dot" href="#" aria-label="YouTube"><i class="bi bi-youtube"></i></a>
                <a class="social-dot" href="#" aria-label="Email"><i class="bi bi-envelope"></i></a>
              </div>
            </div>
            <div class="col-6 col-lg-2">
              <h4>Explore</h4>
              <ul class="footer-links">
                <li><a href="#/treks" @click.prevent="go('/treks')">All treks</a></li>
                <li><a href="#/treks?difficulty=easy" @click.prevent="go('/treks?difficulty=easy')">Beginner treks</a></li>
                <li><a href="#/treks?difficulty=hard" @click.prevent="go('/treks?difficulty=hard')">High altitude</a></li>
                <li><a href="#/about" @click.prevent="go('/about')">Why Trailblaze</a></li>
              </ul>
            </div>
            <div class="col-6 col-lg-2">
              <h4>Account</h4>
              <ul class="footer-links">
                <li><a href="#/login" @click.prevent="go('/login')">Sign in</a></li>
                <li><a href="#/register" @click.prevent="go('/register')">Create account</a></li>
                <li><a href="#/app/bookings" @click.prevent="go('/app/bookings')">My bookings</a></li>
                <li><a href="#/app/profile" @click.prevent="go('/app/profile')">Profile</a></li>
              </ul>
            </div>
            <div class="col-lg-4">
              <h4>Base camp</h4>
              <p class="footer-note mb-2">Indiranagar, Bengaluru 560038<br/>Mon–Sat · 9:00–18:00 IST</p>
              <p class="footer-note mb-1"><i class="bi bi-envelope me-2"></i>hello@trailblaze.in</p>
              <p class="footer-note"><i class="bi bi-telephone me-2"></i>+91 80 4123 8890</p>
            </div>
          </div>
          <div class="footer-bottom">
            <span>© {{ year }} Trailblaze Trekking Company. Built for IIT Madras MAD-2.</span>
            <span class="d-flex gap-3"><a href="#/about" @click.prevent="go('/about')">Safety</a><a href="#/about" @click.prevent="go('/about')">Terms</a><span>Made with care in India</span></span>
          </div>
        </div>
      </footer>
    `,
  };

  const StatusBadge = {
    props: { kind: { type: String, default: "trek" }, value: { type: String, default: "" } },
    setup(props) {
      const meta = computed(() => {
        if (props.kind === "booking") return utils.bookingStatusMeta(props.value);
        if (props.kind === "difficulty") return utils.difficultyMeta(props.value);
        if (props.kind === "account") return utils.accountStatusMeta(props.value);
        if (props.kind === "export") return utils.jobStatusMeta(props.value);
        return utils.trekStatusMeta(props.value);
      });
      return { meta };
    },
    template: `<span class="badge-soft" :class="meta.tone"><i class="bi" :class="'bi-' + meta.icon"></i>{{ meta.label }}</span>`,
  };

  const UserAvatar = {
    props: { user: { type: Object, default: () => ({}) }, size: { type: String, default: "" }, amber: Boolean },
    template: `<span class="avatar" :class="[size, { amber: amber || user.role === 'admin' }]" :title="user.name">{{ user.initials || initials }}</span>`,
    computed: {
      initials() {
        return utils.initials(this.user.name);
      },
    },
  };

  const StatCard = {
    props: {
      label: String,
      value: [String, Number],
      hint: String,
      icon: { type: String, default: "graph-up" },
      tone: { type: String, default: "" },
    },
    template: `
      <div class="stat-card">
        <div class="stat-icon" :class="tone"><i class="bi" :class="'bi-' + icon"></i></div>
        <div class="stat-label">{{ label }}</div>
        <div class="stat-value">{{ value }}</div>
        <div v-if="hint" class="stat-hint">{{ hint }}</div>
      </div>`,
  };

  const EmptyState = {
    props: {
      icon: { type: String, default: "compass" },
      title: { type: String, default: "Nothing here yet" },
      message: { type: String, default: "" },
      actionLabel: String,
      actionTo: String,
    },
    setup() {
      return { go: (to) => store.navigate(to) };
    },
    template: `
      <div class="empty-state">
        <div class="empty-icon"><i class="bi" :class="'bi-' + icon"></i></div>
        <h3>{{ title }}</h3>
        <p v-if="message">{{ message }}</p>
        <button v-if="actionLabel && actionTo" class="btn btn-brand btn-sm" @click="go(actionTo)">
          {{ actionLabel }} <i class="bi bi-arrow-right"></i>
        </button>
        <slot></slot>
      </div>`,
  };

  const Pagination = {
    props: { meta: { type: Object, default: () => ({}) } },
    emits: ["change"],
    computed: {
      pages() {
        const total = this.meta.pages || 1;
        const current = this.meta.page || 1;
        const list = [];
        const start = Math.max(1, current - 2);
        const end = Math.min(total, start + 4);
        for (let i = start; i <= end; i++) list.push(i);
        return list;
      },
    },
    template: `
      <div class="pagination-row" v-if="(meta.pages || 1) > 1">
        <button class="page-btn" :disabled="!meta.has_prev" @click="$emit('change', meta.page - 1)" aria-label="Previous page"><i class="bi bi-chevron-left"></i></button>
        <button v-for="p in pages" :key="p" class="page-btn" :class="{ active: p === meta.page }" @click="$emit('change', p)">{{ p }}</button>
        <button class="page-btn" :disabled="!meta.has_next" @click="$emit('change', meta.page + 1)" aria-label="Next page"><i class="bi bi-chevron-right"></i></button>
      </div>`,
  };

  const Modal = {
    props: {
      show: Boolean,
      title: String,
      subtitle: String,
      wide: Boolean,
      narrow: Boolean,
      closeOnMask: { type: Boolean, default: true },
    },
    emits: ["close"],
    setup(props, { emit }) {
      const onKey = (event) => {
        if (event.key === "Escape" && props.show) emit("close");
      };
      Vue.onMounted(() => document.addEventListener("keydown", onKey));
      Vue.onBeforeUnmount(() => document.removeEventListener("keydown", onKey));
      return { onKey };
    },
    template: `
      <teleport to="body">
        <transition name="fade">
          <div v-if="show" class="modal-mask" @click.self="closeOnMask && $emit('close')">
            <div class="modal-card" :class="{ wide, narrow }" role="dialog" aria-modal="true">
              <div class="modal-head">
                <div>
                  <h3>{{ title }}</h3>
                  <div v-if="subtitle" class="sub">{{ subtitle }}</div>
                </div>
                <button class="modal-close" type="button" aria-label="Close" @click="$emit('close')"><i class="bi bi-x-lg"></i></button>
              </div>
              <div class="modal-body"><slot></slot></div>
              <div class="modal-foot" v-if="$slots.footer"><slot name="footer"></slot></div>
            </div>
          </div>
        </transition>
      </teleport>`,
  };

  const ToastStack = {
    setup() {
      return { s: store.state, dismiss: store.dismissToast };
    },
    template: `
      <teleport to="body">
        <div class="toast-stack" aria-live="polite">
          <div v-for="t in s.toasts" :key="t.id" class="toast-item" :class="t.type">
            <i class="bi" :class="t.type === 'success' ? 'bi-check-circle-fill' : t.type === 'error' ? 'bi-exclamation-octagon-fill' : 'bi-info-circle-fill'"></i>
            <div class="flex-grow-1">{{ t.message }}</div>
            <button class="toast-close" @click="dismiss(t.id)" aria-label="Dismiss"><i class="bi bi-x-lg"></i></button>
          </div>
        </div>
      </teleport>`,
  };

  const ConfirmDialog = {
    setup() {
      return { s: store.state, close: store.closeConfirm };
    },
    template: `
      <teleport to="body">
        <transition name="fade">
          <div v-if="s.confirmState" class="modal-mask" @click.self="close(false)">
            <div class="modal-card narrow">
              <div class="modal-head">
                <h3>{{ s.confirmState.title }}</h3>
                <button class="modal-close" @click="close(false)"><i class="bi bi-x-lg"></i></button>
              </div>
              <div class="modal-body"><p class="mb-0 text-muted-soft">{{ s.confirmState.message }}</p></div>
              <div class="modal-foot">
                <button class="btn btn-sm btn-outline-brand" @click="close(false)">{{ s.confirmState.cancelLabel }}</button>
                <button class="btn btn-sm" :class="s.confirmState.danger ? 'btn-clay' : 'btn-brand'" @click="close(true)">{{ s.confirmState.confirmLabel }}</button>
              </div>
            </div>
          </div>
        </transition>
      </teleport>`,
  };

  const ChartCanvas = {
    props: {
      type: { type: String, default: "bar" },
      data: { type: Object, required: true },
      options: { type: Object, default: () => ({}) },
    },
    setup(props) {
      const canvas = Vue.ref(null);
      let chart = null;
      const dark = () => store.state.theme === "dark";
      const advanced = () => store.state.design === "advanced";

      const tickColor = () => (dark() ? (advanced() ? "#9aab9f" : "#9aab9f") : (advanced() ? "#6d796f" : "#6d7d75"));
      const gridColor = () => (dark() ? "rgba(223,232,217,.09)" : "rgba(227,220,205,.6)");
      const baseOptions = () => ({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
            labels: { font: { family: "Inter", size: 11 }, usePointStyle: true, boxWidth: 8, color: tickColor() },
          },
          tooltip: {
            backgroundColor: dark() ? "#0b1c14" : "#0b2a22",
            padding: 10,
            cornerRadius: advanced() ? 2 : 8,
            titleFont: { family: "Inter", size: 12 },
            bodyFont: { family: "Inter", size: 12 },
          },
        },
        scales: props.type === "doughnut" || props.type === "pie" ? {} : {
          x: { grid: { display: false }, ticks: { font: { family: "Inter", size: 11 }, color: tickColor() } },
          y: { beginAtZero: true, grid: { color: gridColor() }, ticks: { font: { family: "Inter", size: 11 }, color: tickColor(), precision: 0 } },
        },
      });

      const themedData = () => {
        const isAdvanced = advanced();
        if (!dark() && !isAdvanced) return props.data;
        const data = Object.assign({}, props.data);
        const ctx = canvas.value ? canvas.value.getContext("2d") : null;
        const area = (from, to) => {
          if (!ctx) return to;
          const g = ctx.createLinearGradient(0, 0, 0, 300);
          g.addColorStop(0, from);
          g.addColorStop(1, "rgba(0,0,0,0)");
          return g;
        };
        data.datasets = (props.data.datasets || []).map((set) => {
          const next = Object.assign({}, set);
          const border = String(set.borderColor || "").toLowerCase();
          const bg = String(set.backgroundColor || "").toLowerCase();
          if (dark()) {
            if (border === "#123f33") next.borderColor = "#9fc4ad";
            if (border === "#1b5745") next.borderColor = "#d9b26a";
            if (bg.includes("18,63,51")) next.backgroundColor = "rgba(159,196,173,.12)";
            if (bg.includes("217,178,106")) next.backgroundColor = "rgba(217,178,106,.12)";
          }
          if (isAdvanced) {
            if (props.type === "doughnut" || props.type === "pie") {
              next.backgroundColor = dark()
                ? ["#65e0c4", "#f0b26f", "#e07a55"]
                : ["#2a8a77", "#d3a05d", "#bc6440"];
              next.borderColor = dark() ? "#0d1c15" : "#faf5ea";
              next.borderWidth = 2;
              next.hoverOffset = 6;
            } else if (String(next.label).toLowerCase() === "bookings") {
              next.borderColor = dark() ? "#65e0c4" : "#1f7a68";
              next.pointBackgroundColor = next.borderColor;
              next.backgroundColor = area(dark() ? "rgba(101,224,196,.22)" : "rgba(31,122,104,.16)");
            } else if (String(next.label).toLowerCase() === "participants") {
              next.borderColor = dark() ? "#f0b26f" : "#c47a3f";
              next.pointBackgroundColor = next.borderColor;
              next.backgroundColor = area(dark() ? "rgba(240,178,111,.18)" : "rgba(196,122,63,.13)");
            }
          }
          return next;
        });
        return data;
      };

      const render = () => {
        if (!canvas.value) return;
        if (chart) chart.destroy();
        const base = baseOptions();
        const override = props.options || {};
        const options = Object.assign({}, base, override);
        options.plugins = Object.assign({}, base.plugins, override.plugins || {});
        if (override.scales) options.scales = Object.assign({}, base.scales, override.scales);
        chart = new Chart(canvas.value, { type: props.type, data: themedData(), options });
      };

      Vue.onMounted(render);
      Vue.watch(() => props.data, render, { deep: true });
      Vue.watch(() => props.type, render);
      Vue.watch(() => [store.state.theme, store.state.design], render);
      Vue.onBeforeUnmount(() => chart && chart.destroy());
      return { canvas };
    },
    template: `<div class="chart-box"><canvas ref="canvas"></canvas></div>`,
  };

  const LoadingBlock = {
    props: { rows: { type: Number, default: 3 }, height: { type: String, default: "76px" } },
    template: `
      <div class="d-flex flex-column gap-2">
        <div v-for="i in rows" :key="i" class="skeleton" :style="{ height }"></div>
      </div>`,
  };

  Object.assign(TMA.components = TMA.components || {}, {
    BrandMark,
    SiteHeader,
    SiteFooter,
    StatusBadge,
    UserAvatar,
    StatCard,
    EmptyState,
    Pagination,
    Modal,
    ToastStack,
    ConfirmDialog,
    ChartCanvas,
    LoadingBlock,
  });
})();
