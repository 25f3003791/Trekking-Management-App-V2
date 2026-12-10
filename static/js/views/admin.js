/* Administrator console: overview, treks, staff, users, bookings, reports, activity, exports. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  TMA.views = TMA.views || {};
  const { api, store, utils } = TMA;

  const NAV = [
    { to: "/admin", label: "Overview", icon: "grid-1x2" },
    { to: "/admin/treks", label: "Treks", icon: "map" },
    { to: "/admin/staff", label: "Trek staff", icon: "person-badge" },
    { to: "/admin/users", label: "Trekkers", icon: "people" },
    { to: "/admin/bookings", label: "Bookings", icon: "ticket-perforated" },
    { to: "/admin/reports", label: "Reports & jobs", icon: "file-earmark-bar-graph" },
    { to: "/admin/exports", label: "Data exports", icon: "download" },
    { to: "/admin/activity", label: "Activity log", icon: "activity" },
  ];

  const AdminShell = {
    props: {
      title: String,
      subtitle: String,
      eyebrow: { type: String, default: "Admin console" },
    },
    setup() {
      const active = (to) => {
        const path = store.state.route.path;
        if (to === "/admin") return path === "/admin";
        return path === to || path.startsWith(to + "/");
      };
      return { nav: NAV, active, go: (to) => store.navigate(to), user: Vue.computed(() => store.state.auth.user) };
    },
    template: `
      <div class="admin-shell">
        <div class="shell shell-wide">
          <div class="admin-layout">
            <aside class="admin-nav">
              <div class="admin-nav-head">
                <span class="avatar sm amber">{{ user.initials }}</span>
                <div>
                  <div class="fw-bold" style="font-size:.84rem">{{ user.name }}</div>
                  <div class="text-muted-soft" style="font-size:.7rem">Administrator</div>
                </div>
              </div>
              <nav>
                <a v-for="link in nav" :key="link.to" class="admin-link" :class="{ active: active(link.to) }"
                   :href="'#' + link.to" @click.prevent="go(link.to)">
                  <i class="bi" :class="'bi-' + link.icon"></i>{{ link.label }}
                </a>
              </nav>
              <div class="admin-nav-foot">
                <div class="mini-label">Environment</div>
                <div class="d-flex align-items-center gap-2 mt-1" style="font-size:.74rem;color:#cfd8d2">
                  <span class="status-dot"></span> Local · SQLite
                </div>
              </div>
            </aside>

            <main class="admin-main">
              <div class="admin-head">
                <div>
                  <span class="eyebrow">{{ eyebrow }}</span>
                  <h1 class="display-md mb-1">{{ title }}</h1>
                  <p v-if="subtitle" class="lead-soft mb-0">{{ subtitle }}</p>
                </div>
                <div class="d-flex gap-2 flex-wrap"><slot name="actions"></slot></div>
              </div>
              <slot></slot>
            </main>
          </div>
        </div>
      </div>`,
  };

  const AdminDashboardView = {
    components: { AdminShell },
    setup() {
      const data = Vue.ref(null);
      const jobs = Vue.ref(null);
      const loading = Vue.ref(true);

      const load = async () => {
        loading.value = true;
        try {
          const [dash, schedule] = await Promise.all([api.admin.dashboard(), api.admin.jobSchedule().catch(() => null)]);
          data.value = dash.data;
          jobs.value = schedule ? schedule.data : null;
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      Vue.onMounted(load);

      const revenueSeries = Vue.computed(() => {
        if (!data.value) return { labels: [], datasets: [] };
        return {
          labels: data.value.monthly.labels,
          datasets: [
            {
              label: "Bookings",
              data: data.value.monthly.bookings,
              borderColor: "#123f33",
              backgroundColor: "rgba(18,63,51,.10)",
              fill: true,
              tension: 0.35,
              pointRadius: 3,
              pointBackgroundColor: "#123f33",
              borderWidth: 2,
            },
            {
              label: "Participants",
              data: data.value.monthly.participants,
              borderColor: "#d9b26a",
              backgroundColor: "rgba(217,178,106,.08)",
              fill: true,
              tension: 0.35,
              pointRadius: 3,
              pointBackgroundColor: "#d9b26a",
              borderWidth: 2,
            },
          ],
        };
      });

      const chartOptions = {
        plugins: {
          legend: { display: true, position: "bottom", labels: { usePointStyle: true, boxWidth: 8, padding: 18, font: { family: "Inter", size: 11 } } },
        },
      };

      const difficultyData = Vue.computed(() => {
        if (!data.value) return { labels: [], datasets: [] };
        return {
          labels: ["Easy", "Moderate", "Hard"],
          datasets: [
            {
              data: ["easy", "moderate", "hard"].map((k) => data.value.difficulty[k] || 0),
              backgroundColor: ["#5f8a5b", "#d9b26a", "#b86a4b"],
              borderWidth: 0,
              hoverOffset: 4,
            },
          ],
        };
      });

      const statuses = Vue.computed(() => {
        if (!data.value) return [];
        return Object.entries(data.value.status_counts).map(([key, value]) => ({
          key,
          value,
          meta: utils.trekStatusMeta(key),
        }));
      });

      const activityIcon = (action) => {
        if (action.startsWith("booking")) return "ticket-perforated";
        if (action.startsWith("trek")) return "map";
        if (action.startsWith("staff")) return "person-badge";
        if (action.startsWith("user")) return "person";
        if (action.startsWith("report")) return "file-earmark-bar-graph";
        if (action.startsWith("reminder")) return "alarm";
        return "activity";
      };

      return { data, jobs, loading, revenueSeries, chartOptions, difficultyData, statuses, activityIcon, utils, go: (to) => store.navigate(to) };
    },
    template: `
      <admin-shell title="Base camp overview" subtitle="Everything happening across trails, treks and trekkers.">
        <template #actions>
          <button class="btn btn-sm btn-outline-brand" @click="go('/admin/reports')"><i class="bi bi-file-earmark-text"></i> Monthly report</button>
          <button class="btn btn-sm btn-brand" @click="go('/admin/treks?create=1')"><i class="bi bi-plus-lg"></i> New trek</button>
        </template>

        <div v-if="loading"><loading-block :rows="5" height="96px" /></div>

        <template v-else-if="data">
          <div class="stat-grid">
            <stat-card label="Gross revenue" :value="utils.currency(data.cards.revenue)" icon="currency-rupee" hint="Non-cancelled bookings" tone="green" />
            <stat-card label="Total treks" :value="data.cards.total_treks" icon="map" :hint="data.cards.upcoming_treks + ' upcoming departures'" />
            <stat-card label="Trekkers" :value="data.cards.total_users" icon="people" :hint="data.cards.participants + ' seats booked'" tone="amber" />
            <stat-card label="Trek staff" :value="data.cards.total_staff" icon="person-badge" hint="Certified leaders" />
          </div>

          <div class="row g-4 mt-1">
            <div class="col-xl-8">
              <div class="panel">
                <div class="panel-head">
                  <div><h2>Booking momentum</h2><div class="panel-sub">Last six months</div></div>
                  <span class="badge-soft green"><i class="bi bi-graph-up-arrow"></i> Live data</span>
                </div>
                <chart-canvas type="line" :data="revenueSeries" :options="chartOptions" />
              </div>
            </div>
            <div class="col-xl-4">
              <div class="panel h-100">
                <div class="panel-head"><div><h2>Difficulty mix</h2><div class="panel-sub">Across all treks</div></div></div>
                <chart-canvas type="doughnut" :data="difficultyData" :options="{ cutout: '62%' }" />
                <div class="legend-row">
                  <span><i style="background:#5f8a5b"></i>Easy</span>
                  <span><i style="background:#d9b26a"></i>Moderate</span>
                  <span><i style="background:#b86a4b"></i>Hard</span>
                </div>
              </div>
            </div>
          </div>

          <div class="row g-4 mt-1">
            <div class="col-xl-7">
              <div class="panel">
                <div class="panel-head">
                  <h2>Recent bookings</h2>
                  <a class="link-arrow" href="#/admin/bookings" @click.prevent="go('/admin/bookings')">All bookings <i class="bi bi-arrow-right"></i></a>
                </div>
                <div class="table-responsive">
                  <table class="table align-middle mb-0">
                    <thead><tr><th>Trekker</th><th>Trek</th><th>Status</th><th class="text-end">Amount</th></tr></thead>
                    <tbody>
                      <tr v-for="b in data.recent_bookings" :key="b.id">
                        <td>
                          <div class="fw-semibold" style="font-size:.82rem">{{ b.user ? b.user.name : '—' }}</div>
                          <div class="text-muted-soft" style="font-size:.7rem">{{ b.reference }}</div>
                        </td>
                        <td style="font-size:.8rem">{{ b.trek ? b.trek.name : '—' }}<div class="text-muted-soft" style="font-size:.7rem">{{ b.seats }} seat(s)</div></td>
                        <td><status-badge kind="booking" :value="b.status" /></td>
                        <td class="text-end" style="font-size:.82rem">{{ utils.currency(b.amount) }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="panel mt-4">
                <div class="panel-head"><h2>Trek pipeline</h2><a class="link-arrow" href="#/admin/treks" @click.prevent="go('/admin/treks')">Manage <i class="bi bi-arrow-right"></i></a></div>
                <div class="pipeline">
                  <div v-for="s in statuses" :key="s.key" class="pipeline-item">
                    <div class="pipeline-count">{{ s.value }}</div>
                    <div class="pipeline-label">{{ s.meta.label }}</div>
                    <div class="pipeline-bar"><span :class="s.meta.tone" :style="{ width: Math.min(100, (s.value / Math.max(1, data.cards.total_treks)) * 100) + '%' }"></span></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="col-xl-5">
              <div class="panel">
                <div class="panel-head"><h2>Popular treks</h2><span class="panel-sub">by seats sold</span></div>
                <div class="popular-list">
                  <div v-for="(t, i) in data.popular" :key="t.id" class="popular-item">
                    <span class="popular-rank">{{ i + 1 }}</span>
                    <div class="flex-grow-1">
                      <div class="fw-semibold" style="font-size:.84rem">{{ t.name }}</div>
                      <div class="text-muted-soft" style="font-size:.72rem">{{ t.location }} · {{ utils.titleCase(t.difficulty) }}</div>
                    </div>
                    <span class="badge-soft slate">{{ t.participants }} seats</span>
                  </div>
                  <div v-if="!data.popular.length" class="text-muted-soft" style="font-size:.84rem">No bookings yet.</div>
                </div>
              </div>

              <div class="panel mt-4">
                <div class="panel-head"><h2>Recent activity</h2><a class="link-arrow" href="#/admin/activity" @click.prevent="go('/admin/activity')">Log <i class="bi bi-arrow-right"></i></a></div>
                <div class="activity-feed">
                  <div v-for="a in data.recent_activity" :key="a.id" class="activity-item">
                    <span class="activity-icon"><i class="bi" :class="'bi-' + activityIcon(a.action)"></i></span>
                    <div>
                      <div class="activity-text">{{ a.description }}</div>
                      <div class="activity-time">{{ utils.fmtTimeAgo(a.created_at) }}</div>
                    </div>
                  </div>
                  <div v-if="!data.recent_activity.length" class="text-muted-soft" style="font-size:.84rem">No activity yet.</div>
                </div>
              </div>

              <div class="panel mt-4">
                <div class="panel-head"><h2>System health</h2></div>
                <div class="profile-facts">
                  <div><span>Cache driver</span><strong>{{ data.cache.backend || 'memory' }}</strong></div>
                  <div><span>Cache keys</span><strong>{{ data.cache.keys || 0 }}</strong></div>
                  <div><span>Celery broker</span><strong>{{ jobs && jobs.broker_online ? 'Connected' : 'Offline · inline jobs' }}</strong></div>
                  <div><span>Blacklisted users</span><strong>{{ data.cards.blacklisted }}</strong></div>
                </div>
                <button class="btn btn-sm btn-outline-brand w-100 mt-3" @click="go('/admin/reports')"><i class="bi bi-gear"></i> Job settings</button>
              </div>
            </div>
          </div>
        </template>
      </admin-shell>`,
  };

  const emptyTrekForm = () => {
    const start = new Date();
    start.setDate(start.getDate() + 30);
    const end = new Date(start);
    end.setDate(end.getDate() + 4);
    return {
      name: "",
      location: "",
      region: "",
      difficulty: "easy",
      duration_days: 5,
      total_slots: 15,
      price: 8500,
      start_date: utils.localISODate(start),
      end_date: utils.localISODate(end),
      status: "pending",
      assigned_staff_id: "",
      description: "",
      highlights: "",
      meeting_point: "",
    };
  };

  const AdminTreksView = {
    components: { AdminShell },
    setup() {
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const staffOptions = Vue.ref([]);
      const filters = Vue.reactive({ q: "", status: "", difficulty: "", sort: "start_desc" });
      const page = Vue.ref(1);

      const showForm = Vue.ref(false);
      const mode = Vue.ref("create");
      const form = Vue.reactive(emptyTrekForm());
      const errors = Vue.reactive({});
      const saving = Vue.ref(false);

      const participantsFor = Vue.ref(null);
      const showParticipants = Vue.ref(false);
      const busy = Vue.ref(false);

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.admin.treks(Object.assign({ page: page.value, per_page: 10 }, filters));
          items.value = res.data || [];
          meta.value = res.meta || {};
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const loadStaff = async () => {
        try {
          const res = await api.admin.staff({ per_page: 100, status: "active" });
          staffOptions.value = res.data || [];
        } catch (err) {
          /* non-fatal */
        }
      };

      const applyFilters = () => {
        page.value = 1;
        load();
      };

      const resetForm = () => {
        Object.assign(form, emptyTrekForm());
        Object.keys(errors).forEach((k) => delete errors[k]);
      };

      const openCreate = () => {
        mode.value = "create";
        resetForm();
        showForm.value = true;
      };

      const openEdit = (trek) => {
        mode.value = "edit";
        Object.keys(errors).forEach((k) => delete errors[k]);
        Object.assign(form, {
          name: trek.name,
          location: trek.location,
          region: trek.region || "",
          difficulty: trek.difficulty,
          duration_days: trek.duration_days,
          total_slots: trek.total_slots,
          price: trek.price,
          start_date: trek.start_date,
          end_date: trek.end_date,
          status: trek.status,
          assigned_staff_id: trek.staff ? trek.staff.id : "",
          description: "",
          highlights: "",
          meeting_point: "",
        });
        showForm.value = true;
        // Load full detail for long fields.
        api.admin.trek(trek.id).then((res) => {
          const full = res.data;
          form.description = full.description || "";
          form.highlights = (full.highlights || []).join("\n");
          form.meeting_point = full.meeting_point || "";
        }).catch(() => {});
      };

      const save = async () => {
        Object.keys(errors).forEach((k) => delete errors[k]);
        saving.value = true;
        const payload = {
          name: form.name,
          location: form.location,
          region: form.region || null,
          difficulty: form.difficulty,
          duration_days: Number(form.duration_days),
          total_slots: Number(form.total_slots),
          price: Number(form.price),
          start_date: form.start_date,
          end_date: form.end_date,
          description: form.description || null,
          highlights: form.highlights || null,
          meeting_point: form.meeting_point || null,
          assigned_staff_id: form.assigned_staff_id ? Number(form.assigned_staff_id) : null,
        };
        if (mode.value === "edit") payload.status = form.status;
        try {
          if (mode.value === "create") {
            const res = await api.admin.createTrek(payload);
            store.toast(res.message, "success");
          } else {
            const res = await api.admin.updateTrek(formId.value, payload);
            store.toast(res.message, "success");
          }
          showForm.value = false;
          await load();
        } catch (err) {
          if (err.errors) Object.assign(errors, err.errors);
          store.toast(err.message, "error");
        } finally {
          saving.value = false;
        }
      };

      const formId = Vue.ref(null);

      const openEditWithId = (trek) => {
        formId.value = trek.id;
        openEdit(trek);
      };

      const changeStatus = async (trek, status) => {
        busy.value = true;
        try {
          const res = await api.admin.trekStatus(trek.id, status);
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      const assign = async (trek, staffId) => {
        try {
          const res = await api.admin.assignStaff(trek.id, staffId ? Number(staffId) : null);
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        }
      };

      const remove = async (trek) => {
        const ok = await store.confirm({
          title: "Delete this trek?",
          message: `“${trek.name}” will be permanently removed. Treks with bookings cannot be deleted — close them instead.`,
          confirmLabel: "Delete trek",
          danger: true,
        });
        if (!ok) return;
        try {
          const res = await api.admin.deleteTrek(trek.id);
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        }
      };

      const viewParticipants = async (trek) => {
        showParticipants.value = true;
        participantsFor.value = null;
        try {
          const res = await api.admin.participants(trek.id);
          participantsFor.value = res.data;
        } catch (err) {
          store.toast(err.message, "error");
          showParticipants.value = false;
        }
      };

      Vue.onMounted(() => {
        load();
        loadStaff();
        if (store.state.route.query.create === "1") openCreate();
      });

      return {
        items, meta, loading, staffOptions, filters, page,
        showForm, mode, form, errors, saving, formId,
        participantsFor, showParticipants, busy,
        load, applyFilters, openCreate, openEditWithId, save,
        changeStatus, assign, remove, viewParticipants,
        utils,
      };
    },
    template: `
      <admin-shell title="Trek catalogue" subtitle="Create departures, approve routes and assign leaders.">
        <template #actions>
          <button class="btn btn-sm btn-brand" @click="openCreate"><i class="bi bi-plus-lg"></i> New trek</button>
        </template>

        <div class="panel">
          <div class="toolbar">
            <div class="search-field">
              <i class="bi bi-search"></i>
              <input v-model.trim="filters.q" placeholder="Search by trek, location or ID…" @keyup.enter="applyFilters" />
            </div>
            <select class="form-select form-select-sm" v-model="filters.status" @change="applyFilters">
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="completed">Completed</option>
            </select>
            <select class="form-select form-select-sm" v-model="filters.difficulty" @change="applyFilters">
              <option value="">Any difficulty</option>
              <option value="easy">Easy</option>
              <option value="moderate">Moderate</option>
              <option value="hard">Hard</option>
            </select>
            <select class="form-select form-select-sm" v-model="filters.sort" @change="applyFilters">
              <option value="start_desc">Newest departures</option>
              <option value="start_asc">Soonest first</option>
              <option value="name">Name A–Z</option>
              <option value="slots">Fewest seats</option>
            </select>
            <button class="btn btn-sm btn-outline-brand ms-auto" @click="load"><i class="bi bi-arrow-clockwise"></i> Refresh</button>
          </div>

          <div v-if="loading"><loading-block :rows="5" height="58px" /></div>
          <div v-else-if="items.length" class="table-responsive">
            <table class="table align-middle admin-table mb-0">
              <thead><tr><th>Trek</th><th>Dates</th><th>Difficulty</th><th>Seats</th><th>Leader</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
              <tbody>
                <tr v-for="t in items" :key="t.id">
                  <td>
                    <div class="d-flex align-items-center gap-2">
                      <div class="table-thumb"><trek-cover :seed="t.cover_seed" /></div>
                      <div>
                        <div class="fw-semibold" style="font-size:.85rem">{{ t.name }}</div>
                        <div class="text-muted-soft" style="font-size:.72rem"><i class="bi bi-geo-alt"></i> {{ t.location }}</div>
                      </div>
                    </div>
                  </td>
                  <td style="font-size:.78rem">{{ utils.fmtDateRange(t.start_date, t.end_date) }}<div class="text-muted-soft">{{ t.duration_days }} days</div></td>
                  <td><span class="badge-soft" :class="utils.difficultyMeta(t.difficulty).tone">{{ utils.difficultyMeta(t.difficulty).label }}</span></td>
                  <td style="font-size:.8rem">{{ t.available_slots }}/{{ t.total_slots }}<div class="text-muted-soft" style="font-size:.7rem">{{ utils.currency(t.price) }}</div></td>
                  <td>
                    <select class="form-select form-select-sm" style="min-width:130px;font-size:.76rem" :value="t.staff ? t.staff.id : ''" @change="assign(t, $event.target.value)">
                      <option value="">Unassigned</option>
                      <option v-for="s in staffOptions" :key="s.id" :value="s.id">{{ s.name }}</option>
                    </select>
                  </td>
                  <td><status-badge :value="t.status" /></td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1">
                      <button class="icon-btn sm" title="Participants" @click="viewParticipants(t)"><i class="bi bi-people"></i></button>
                      <button class="icon-btn sm" title="Edit" @click="openEditWithId(t)"><i class="bi bi-pencil"></i></button>
                      <div class="dropdown">
                        <button class="icon-btn sm" title="Status" data-bs-toggle="dropdown"><i class="bi bi-three-dots"></i></button>
                        <ul class="dropdown-menu dropdown-menu-end">
                          <li v-if="t.status === 'pending'"><button class="dropdown-item" @click="changeStatus(t, 'approved')">Approve route</button></li>
                          <li v-if="['approved', 'closed'].includes(t.status)"><button class="dropdown-item" @click="changeStatus(t, 'open')">Open bookings</button></li>
                          <li v-if="t.status === 'open'"><button class="dropdown-item" @click="changeStatus(t, 'closed')">Close bookings</button></li>
                          <li v-if="t.status !== 'completed'"><button class="dropdown-item" @click="changeStatus(t, 'completed')">Mark completed</button></li>
                          <li v-if="t.status === 'completed'"><button class="dropdown-item" @click="changeStatus(t, 'closed')">Reopen as closed</button></li>
                          <li><hr class="dropdown-divider"></li>
                          <li><button class="dropdown-item text-clay" @click="remove(t)">Delete trek</button></li>
                        </ul>
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <empty-state v-else icon="map" title="No treks match" message="Adjust the filters or create a new departure.">
            <button class="btn btn-sm btn-brand" @click="openCreate">Create trek</button>
          </empty-state>

          <div class="p-3 border-top"><pagination :meta="meta" @change="(p) => { page = p; load(); }" /></div>
        </div>

        <modal :show="showForm" :title="mode === 'create' ? 'Create a new trek' : 'Edit trek'" subtitle="Published details appear on the public catalogue." @close="showForm = false" wide>
          <div class="row g-3">
            <div class="col-md-8">
              <label class="form-label">Trek name</label>
              <input v-model.trim="form.name" class="form-control" :class="{ 'is-invalid': errors.name }" placeholder="e.g. Kedarkantha Winter Summit" />
              <div v-if="errors.name" class="invalid-feedback d-block">{{ errors.name }}</div>
            </div>
            <div class="col-md-4">
              <label class="form-label">Difficulty</label>
              <select v-model="form.difficulty" class="form-select" :class="{ 'is-invalid': errors.difficulty }">
                <option value="easy">Easy</option>
                <option value="moderate">Moderate</option>
                <option value="hard">Hard</option>
              </select>
              <div v-if="errors.difficulty" class="invalid-feedback d-block">{{ errors.difficulty }}</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">Location</label>
              <input v-model.trim="form.location" class="form-control" :class="{ 'is-invalid': errors.location }" placeholder="Sankri, Uttarakhand" />
              <div v-if="errors.location" class="invalid-feedback d-block">{{ errors.location }}</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">Region</label>
              <input v-model.trim="form.region" class="form-control" placeholder="Garhwal Himalaya" />
            </div>
            <div class="col-md-3">
              <label class="form-label">Duration (days)</label>
              <input v-model.number="form.duration_days" type="number" min="1" max="60" class="form-control" :class="{ 'is-invalid': errors.duration_days }" />
              <div v-if="errors.duration_days" class="invalid-feedback d-block">{{ errors.duration_days }}</div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Total slots</label>
              <input v-model.number="form.total_slots" type="number" min="1" max="200" class="form-control" :class="{ 'is-invalid': errors.total_slots }" />
              <div v-if="errors.total_slots" class="invalid-feedback d-block">{{ errors.total_slots }}</div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Price (₹)</label>
              <input v-model.number="form.price" type="number" min="0" class="form-control" :class="{ 'is-invalid': errors.price }" />
              <div v-if="errors.price" class="invalid-feedback d-block">{{ errors.price }}</div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Status</label>
              <select v-model="form.status" class="form-select" :disabled="mode === 'create'">
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
                <option value="completed">Completed</option>
              </select>
              <div v-if="mode === 'create'" class="form-text">New treks start pending.</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">Start date</label>
              <input v-model="form.start_date" type="date" class="form-control" :class="{ 'is-invalid': errors.start_date }" />
              <div v-if="errors.start_date" class="invalid-feedback d-block">{{ errors.start_date }}</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">End date</label>
              <input v-model="form.end_date" type="date" class="form-control" :class="{ 'is-invalid': errors.end_date }" />
              <div v-if="errors.end_date" class="invalid-feedback d-block">{{ errors.end_date }}</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">Trek leader</label>
              <select v-model="form.assigned_staff_id" class="form-select" :class="{ 'is-invalid': errors.assigned_staff_id }">
                <option value="">Unassigned</option>
                <option v-for="s in staffOptions" :key="s.id" :value="s.id">{{ s.name }} — {{ s.staff_profile ? s.staff_profile.designation : 'Trek Leader' }}</option>
              </select>
              <div v-if="errors.assigned_staff_id" class="invalid-feedback d-block">{{ errors.assigned_staff_id }}</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">Meeting point</label>
              <input v-model.trim="form.meeting_point" class="form-control" placeholder="Dehradun railway station, 06:00" />
            </div>
            <div class="col-12">
              <label class="form-label">Description</label>
              <textarea v-model="form.description" class="form-control" rows="3" placeholder="What makes this route special?"></textarea>
            </div>
            <div class="col-12">
              <label class="form-label">Highlights <span class="text-muted-soft">(one per line)</span></label>
              <textarea v-model="form.highlights" class="form-control" rows="3" placeholder="Sunrise from the summit&#10;Local homestay meals"></textarea>
            </div>
          </div>
          <template #footer>
            <button class="btn btn-sm btn-outline-brand" @click="showForm = false">Cancel</button>
            <button class="btn btn-sm btn-brand" :disabled="saving" @click="save">
              <span v-if="saving" class="spinner-border spinner-border-sm"></span>
              <template v-else>{{ mode === 'create' ? 'Create trek' : 'Save changes' }}</template>
            </button>
          </template>
        </modal>

        <modal :show="showParticipants" title="Trek participants" subtitle="All bookings for this departure" @close="showParticipants = false" wide>
          <div v-if="!participantsFor"><loading-block :rows="3" height="50px" /></div>
          <template v-else>
            <div class="d-flex justify-content-between mb-3">
              <div><strong>{{ participantsFor.trek.name }}</strong><div class="text-muted-soft" style="font-size:.8rem">{{ utils.fmtDateRange(participantsFor.trek.start_date, participantsFor.trek.end_date) }}</div></div>
              <span class="badge-soft green">{{ participantsFor.participants.filter(p => p.status === 'booked').length }} active</span>
            </div>
            <div class="table-responsive">
              <table class="table align-middle mb-0">
                <thead><tr><th>Trekker</th><th>Seats</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead>
                <tbody>
                  <tr v-for="p in participantsFor.participants" :key="p.id">
                    <td><div class="fw-semibold" style="font-size:.82rem">{{ p.user ? p.user.name : '—' }}</div><div class="text-muted-soft" style="font-size:.72rem">{{ p.user ? p.user.email : '' }}</div></td>
                    <td>{{ p.seats }}</td>
                    <td style="font-size:.8rem">{{ utils.currency(p.amount) }}</td>
                    <td><status-badge kind="booking" :value="p.status" /></td>
                    <td style="font-size:.74rem">{{ p.reference }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <template #footer><button class="btn btn-sm btn-brand" @click="showParticipants = false">Close</button></template>
        </modal>
      </admin-shell>`,
  };


  const AdminStaffView = {
    components: { AdminShell },
    setup() {
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const filters = Vue.reactive({ q: "", status: "" });
      const page = Vue.ref(1);
      const showForm = Vue.ref(false);
      const mode = Vue.ref("create");
      const formId = Vue.ref(null);
      const form = Vue.reactive({
        name: "", email: "", phone: "", city: "", designation: "Trek Leader",
        experience_years: 1, specialization: "", bio: "", password: "",
      });
      const errors = Vue.reactive({});
      const saving = Vue.ref(false);
      const credentials = Vue.ref(null);

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.admin.staff(Object.assign({ page: page.value, per_page: 10 }, filters));
          items.value = res.data || [];
          meta.value = res.meta || {};
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const reset = () => {
        Object.assign(form, { name: "", email: "", phone: "", city: "", designation: "Trek Leader", experience_years: 1, specialization: "", bio: "", password: "" });
        Object.keys(errors).forEach((k) => delete errors[k]);
      };

      const openCreate = () => {
        mode.value = "create";
        formId.value = null;
        reset();
        showForm.value = true;
      };

      const openEdit = (member) => {
        mode.value = "edit";
        formId.value = member.id;
        Object.keys(errors).forEach((k) => delete errors[k]);
        const profile = member.staff_profile || {};
        Object.assign(form, {
          name: member.name,
          email: member.email,
          phone: member.phone || "",
          city: member.city || "",
          designation: profile.designation || "Trek Leader",
          experience_years: profile.experience_years || 1,
          specialization: profile.specialization || "",
          bio: profile.bio || "",
          password: "",
        });
        showForm.value = true;
      };

      const save = async () => {
        Object.keys(errors).forEach((k) => delete errors[k]);
        saving.value = true;
        const payload = {
          name: form.name,
          email: form.email,
          phone: form.phone || null,
          city: form.city || null,
          designation: form.designation,
          experience_years: Number(form.experience_years),
          specialization: form.specialization,
          bio: form.bio,
        };
        if (form.password) payload.password = form.password;
        try {
          if (mode.value === "create") {
            const res = await api.admin.createStaff(payload);
            store.toast(res.message, "success");
            credentials.value = res.data;
            showForm.value = false;
          } else {
            const res = await api.admin.updateStaff(formId.value, payload);
            store.toast(res.message, "success");
            showForm.value = false;
          }
          await load();
        } catch (err) {
          if (err.errors) Object.assign(errors, err.errors);
          store.toast(err.message, "error");
        } finally {
          saving.value = false;
        }
      };

      const setStatus = async (member, status) => {
        const labels = { active: "reactivate", inactive: "deactivate", blacklisted: "blacklist" };
        if (status !== "active") {
          const ok = await store.confirm({
            title: labels[status].replace(/^./, (c) => c.toUpperCase()) + " this staff account?",
            message: status === "blacklisted"
              ? "Their active treks will be unassigned and closed immediately. They will not be able to sign in."
              : "They will not be able to sign in until reactivated.",
            confirmLabel: "Yes, " + labels[status],
            danger: true,
          });
          if (!ok) return;
        }
        try {
          const res = await api.admin.staffStatus(member.id, status);
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        }
      };

      const remove = async (member) => {
        const ok = await store.confirm({
          title: "Delete staff account?",
          message: `This permanently removes ${member.name}. Treks must be reassigned first.`,
          confirmLabel: "Delete account",
          danger: true,
        });
        if (!ok) return;
        try {
          const res = await api.admin.deleteStaff(member.id);
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        }
      };

      Vue.onMounted(load);
      return { items, meta, loading, filters, page, showForm, mode, form, errors, saving, credentials, load, openCreate, openEdit, save, setStatus, remove, utils };
    },
    template: `
      <admin-shell title="Trek staff" subtitle="The leaders who run your departures. Staff accounts are created here only.">
        <template #actions><button class="btn btn-sm btn-brand" @click="openCreate"><i class="bi bi-person-plus"></i> Add staff</button></template>

        <div class="panel">
          <div class="toolbar">
            <div class="search-field"><i class="bi bi-search"></i><input v-model.trim="filters.q" placeholder="Search staff by name, email or ID…" @keyup.enter="page = 1; load()" /></div>
            <select class="form-select form-select-sm" v-model="filters.status" @change="page = 1; load()">
              <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="blacklisted">Blacklisted</option>
            </select>
            <button class="btn btn-sm btn-outline-brand ms-auto" @click="page = 1; load()"><i class="bi bi-search"></i> Apply</button>
          </div>

          <div v-if="loading"><loading-block :rows="4" height="64px" /></div>
          <div v-else-if="items.length" class="table-responsive">
            <table class="table align-middle admin-table mb-0">
              <thead><tr><th>Staff member</th><th>Designation</th><th>Experience</th><th>Treks</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
              <tbody>
                <tr v-for="m in items" :key="m.id">
                  <td>
                    <div class="d-flex align-items-center gap-2">
                      <span class="avatar sm amber">{{ m.initials }}</span>
                      <div><div class="fw-semibold" style="font-size:.85rem">{{ m.name }}</div><div class="text-muted-soft" style="font-size:.72rem">{{ m.email }}</div></div>
                    </div>
                  </td>
                  <td style="font-size:.8rem">{{ m.staff_profile ? m.staff_profile.designation : 'Trek Leader' }}<div class="text-muted-soft" style="font-size:.72rem">{{ m.staff_profile ? m.staff_profile.specialization : '' }}</div></td>
                  <td style="font-size:.8rem">{{ m.staff_profile ? m.staff_profile.experience_years : 0 }} yrs</td>
                  <td><span class="badge-soft slate">{{ m.trek_count }} total</span> <span class="badge-soft green">{{ m.active_trek_count }} active</span></td>
                  <td><status-badge kind="account" :value="m.status" /></td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1">
                      <button class="icon-btn sm" title="Edit" @click="openEdit(m)"><i class="bi bi-pencil"></i></button>
                      <div class="dropdown">
                        <button class="icon-btn sm" data-bs-toggle="dropdown"><i class="bi bi-three-dots"></i></button>
                        <ul class="dropdown-menu dropdown-menu-end">
                          <li><button class="dropdown-item" v-if="m.status !== 'active'" @click="setStatus(m, 'active')">Activate</button></li>
                          <li><button class="dropdown-item" v-if="m.status !== 'inactive'" @click="setStatus(m, 'inactive')">Deactivate</button></li>
                          <li><button class="dropdown-item text-clay" v-if="m.status !== 'blacklisted'" @click="setStatus(m, 'blacklisted')">Blacklist</button></li>
                          <li><hr class="dropdown-divider"></li>
                          <li><button class="dropdown-item text-clay" @click="remove(m)">Delete permanently</button></li>
                        </ul>
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <empty-state v-else icon="person-badge" title="No staff yet" message="Create the first trek leader account to start assigning departures.">
            <button class="btn btn-sm btn-brand" @click="openCreate">Add staff</button>
          </empty-state>
          <div class="p-3 border-top"><pagination :meta="meta" @change="(p) => { page = p; load(); }" /></div>
        </div>

        <modal :show="showForm" :title="mode === 'create' ? 'Add trek staff' : 'Edit staff member'" subtitle="Staff can sign in but cannot self-register." @close="showForm = false" wide>
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label">Full name</label><input v-model.trim="form.name" class="form-control" :class="{ 'is-invalid': errors.name }" /><div v-if="errors.name" class="invalid-feedback d-block">{{ errors.name }}</div></div>
            <div class="col-md-6"><label class="form-label">Email</label><input v-model.trim="form.email" type="email" class="form-control" :class="{ 'is-invalid': errors.email }" /><div v-if="errors.email" class="invalid-feedback d-block">{{ errors.email }}</div></div>
            <div class="col-md-6"><label class="form-label">Phone</label><input v-model.trim="form.phone" class="form-control" :class="{ 'is-invalid': errors.phone }" /><div v-if="errors.phone" class="invalid-feedback d-block">{{ errors.phone }}</div></div>
            <div class="col-md-6"><label class="form-label">City</label><input v-model.trim="form.city" class="form-control" /></div>
            <div class="col-md-6"><label class="form-label">Designation</label><input v-model.trim="form.designation" class="form-control" placeholder="Senior Trek Leader" /></div>
            <div class="col-md-6"><label class="form-label">Experience (years)</label><input v-model.number="form.experience_years" type="number" min="0" max="50" class="form-control" :class="{ 'is-invalid': errors.experience_years }" /><div v-if="errors.experience_years" class="invalid-feedback d-block">{{ errors.experience_years }}</div></div>
            <div class="col-12"><label class="form-label">Specialisation</label><input v-model.trim="form.specialization" class="form-control" placeholder="High altitude, winter expeditions" /></div>
            <div class="col-12"><label class="form-label">Short bio</label><textarea v-model="form.bio" class="form-control" rows="2" placeholder="Optional background shared with trekkers"></textarea></div>
            <div class="col-md-6" v-if="mode === 'create'">
              <label class="form-label">Temporary password <span class="text-muted-soft">(optional)</span></label>
              <input v-model="form.password" class="form-control" :class="{ 'is-invalid': errors.password }" placeholder="Leave blank to auto-generate" />
              <div v-if="errors.password" class="invalid-feedback d-block">{{ errors.password }}</div>
              <div class="form-text">Credentials are emailed to the staff member.</div>
            </div>
          </div>
          <template #footer>
            <button class="btn btn-sm btn-outline-brand" @click="showForm = false">Cancel</button>
            <button class="btn btn-sm btn-brand" :disabled="saving" @click="save"><span v-if="saving" class="spinner-border spinner-border-sm"></span><template v-else>{{ mode === 'create' ? 'Create account' : 'Save changes' }}</template></button>
          </template>
        </modal>

        <modal :show="!!credentials" title="Staff account created" subtitle="Share these credentials securely" @close="credentials = null">
          <div v-if="credentials" class="credential-box">
            <div><span>Name</span><strong>{{ credentials.name }}</strong></div>
            <div><span>Email</span><strong>{{ credentials.email }}</strong></div>
            <div v-if="credentials.temporary_password"><span>Temporary password</span><strong class="mono">{{ credentials.temporary_password }}</strong></div>
            <p class="text-muted-soft mb-0 mt-2" style="font-size:.8rem">An email with these credentials was written to the mail outbox. The staff member should change the password after first sign-in.</p>
          </div>
          <template #footer><button class="btn btn-sm btn-brand" @click="credentials = null">Done</button></template>
        </modal>
      </admin-shell>`,
  };

  const AdminUsersView = {
    components: { AdminShell },
    setup() {
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const filters = Vue.reactive({ q: "", status: "", role: "user" });
      const page = Vue.ref(1);
      const detail = Vue.ref(null);
      const detailLoading = Vue.ref(false);

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.admin.users(Object.assign({ page: page.value, per_page: 10 }, filters));
          items.value = res.data || [];
          meta.value = res.meta || {};
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const openDetail = async (user) => {
        detailLoading.value = true;
        detail.value = { id: user.id };
        try {
          const res = await api.admin.user(user.id);
          detail.value = res.data;
        } catch (err) {
          store.toast(err.message, "error");
          detail.value = null;
        } finally {
          detailLoading.value = false;
        }
      };

      const setStatus = async (user, status) => {
        const verb = status === "active" ? "reactivate" : status === "blacklisted" ? "blacklist" : "deactivate";
        const ok = await store.confirm({
          title: verb.replace(/^./, (c) => c.toUpperCase()) + " this trekker?",
          message: status === "active"
            ? "They will be able to sign in and book treks again."
            : "All their active bookings will be cancelled, seats released and refunds marked. This is recorded in the activity log.",
          confirmLabel: "Yes, " + verb,
          danger: status !== "active",
        });
        if (!ok) return;
        try {
          const res = await api.admin.userStatus(user.id, status);
          store.toast(res.message, "success");
          if (detail.value) detail.value.status = status;
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        }
      };

      Vue.onMounted(load);
      return { items, meta, loading, filters, page, detail, detailLoading, load, openDetail, setStatus, utils };
    },
    template: `
      <admin-shell title="Trekkers" subtitle="Everyone who has signed up to walk with you.">
        <div class="panel">
          <div class="toolbar">
            <div class="search-field"><i class="bi bi-search"></i><input v-model.trim="filters.q" placeholder="Search by name, email or ID…" @keyup.enter="page = 1; load()" /></div>
            <select class="form-select form-select-sm" v-model="filters.role" @change="page = 1; load()">
              <option value="user">Trekkers</option><option value="staff">Staff</option>
            </select>
            <select class="form-select form-select-sm" v-model="filters.status" @change="page = 1; load()">
              <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="blacklisted">Blacklisted</option>
            </select>
            <button class="btn btn-sm btn-outline-brand ms-auto" @click="page = 1; load()"><i class="bi bi-search"></i> Apply</button>
          </div>

          <div v-if="loading"><loading-block :rows="4" height="62px" /></div>
          <div v-else-if="items.length" class="table-responsive">
            <table class="table align-middle admin-table mb-0">
              <thead><tr><th>Account</th><th>Location</th><th>Bookings</th><th>Completed</th><th>Status</th><th>Joined</th><th class="text-end">Actions</th></tr></thead>
              <tbody>
                <tr v-for="u in items" :key="u.id">
                  <td>
                    <div class="d-flex align-items-center gap-2">
                      <span class="avatar sm">{{ u.initials }}</span>
                      <div><div class="fw-semibold" style="font-size:.84rem">{{ u.name }}</div><div class="text-muted-soft" style="font-size:.72rem">{{ u.email }} · #{{ u.id }}</div></div>
                    </div>
                  </td>
                  <td style="font-size:.78rem">{{ u.city || '—' }}<div class="text-muted-soft" style="font-size:.72rem">{{ u.phone || '' }}</div></td>
                  <td><span class="badge-soft slate">{{ u.booking_count }}</span></td>
                  <td><span class="badge-soft green">{{ u.treks_completed }}</span></td>
                  <td><status-badge kind="account" :value="u.status" /></td>
                  <td class="text-muted-soft" style="font-size:.76rem">{{ utils.fmtDate(u.created_at) }}</td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1">
                      <button class="icon-btn sm" title="View profile" @click="openDetail(u)"><i class="bi bi-eye"></i></button>
                      <div class="dropdown">
                        <button class="icon-btn sm" data-bs-toggle="dropdown"><i class="bi bi-three-dots"></i></button>
                        <ul class="dropdown-menu dropdown-menu-end">
                          <li><button class="dropdown-item" v-if="u.status !== 'active'" @click="setStatus(u, 'active')">Activate</button></li>
                          <li><button class="dropdown-item" v-if="u.status !== 'inactive'" @click="setStatus(u, 'inactive')">Deactivate</button></li>
                          <li><button class="dropdown-item text-clay" v-if="u.status !== 'blacklisted'" @click="setStatus(u, 'blacklisted')">Blacklist</button></li>
                        </ul>
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <empty-state v-else icon="people" title="No accounts match" message="Try a different search term or status filter." />
          <div class="p-3 border-top"><pagination :meta="meta" @change="(p) => { page = p; load(); }" /></div>
        </div>

        <modal :show="!!detail" title="Account profile" :subtitle="detail && detail.email ? detail.email : ''" @close="detail = null" wide>
          <div v-if="detailLoading || !detail || !detail.name"><loading-block :rows="3" height="56px" /></div>
          <div v-else>
            <div class="d-flex align-items-center gap-3 mb-3">
              <span class="avatar lg">{{ detail.initials }}</span>
              <div class="flex-grow-1">
                <h3 class="mb-0" style="font-size:1.1rem">{{ detail.name }}</h3>
                <div class="text-muted-soft" style="font-size:.8rem">{{ detail.city || 'No city' }} · joined {{ utils.fmtDate(detail.created_at) }}</div>
              </div>
              <status-badge kind="account" :value="detail.status" />
            </div>
            <div class="stat-grid" style="grid-template-columns:repeat(3,1fr)">
              <div class="mini-stat"><span>Bookings</span><strong>{{ detail.stats.bookings }}</strong></div>
              <div class="mini-stat"><span>Completed</span><strong>{{ detail.stats.completed }}</strong></div>
              <div class="mini-stat"><span>Spent</span><strong>{{ utils.currency(detail.stats.spent) }}</strong></div>
            </div>
            <h4 style="font-size:.9rem;margin:1rem 0 .5rem">Booking history</h4>
            <div class="table-responsive" style="max-height:260px;overflow:auto">
              <table class="table align-middle mb-0">
                <thead><tr><th>Trek</th><th>Seats</th><th>Status</th><th class="text-end">Amount</th></tr></thead>
                <tbody>
                  <tr v-for="b in detail.bookings" :key="b.id">
                    <td style="font-size:.8rem">{{ b.trek ? b.trek.name : '—' }}<div class="text-muted-soft" style="font-size:.7rem">{{ b.reference }}</div></td>
                    <td>{{ b.seats }}</td>
                    <td><status-badge kind="booking" :value="b.status" /></td>
                    <td class="text-end" style="font-size:.8rem">{{ utils.currency(b.amount) }}</td>
                  </tr>
                  <tr v-if="!detail.bookings.length"><td colspan="4" class="text-muted-soft text-center" style="font-size:.82rem">No bookings yet.</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <template #footer>
            <button v-if="detail && detail.name && detail.status !== 'blacklisted'" class="btn btn-sm btn-outline-clay" @click="setStatus(detail, 'blacklisted')">Blacklist</button>
            <button v-if="detail && detail.name && detail.status !== 'active'" class="btn btn-sm btn-outline-brand" @click="setStatus(detail, 'active')">Activate</button>
            <button class="btn btn-sm btn-brand" @click="detail = null">Close</button>
          </template>
        </modal>
      </admin-shell>`,
  };


  const AdminBookingsView = {
    components: { AdminShell },
    setup() {
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const filters = Vue.reactive({ q: "", status: "", from: "", to: "" });
      const page = Vue.ref(1);
      const busy = Vue.ref(false);

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.admin.bookings(Object.assign({ page: page.value, per_page: 12 }, filters));
          items.value = res.data || [];
          meta.value = res.meta || {};
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const setStatus = async (booking, status) => {
        const cancel = status === "cancelled";
        const ok = await store.confirm({
          title: cancel ? "Cancel this booking?" : "Mark booking completed?",
          message: cancel
            ? `${booking.seats} seat(s) will be released and ${utils.currency(booking.amount)} refunded to ${booking.user ? booking.user.name : 'the trekker'}.`
            : "The trekker will be notified that their trek is complete.",
          confirmLabel: cancel ? "Cancel booking" : "Mark completed",
          danger: cancel,
        });
        if (!ok) return;
        busy.value = true;
        try {
          const res = await api.admin.bookingStatus(booking.id, status);
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      Vue.onMounted(load);
      return { items, meta, loading, filters, page, busy, load, setStatus, utils };
    },
    template: `
      <admin-shell title="Bookings" subtitle="Every seat sold, cancelled or completed.">
        <template #actions><button class="btn btn-sm btn-outline-brand" @click="load"><i class="bi bi-arrow-clockwise"></i> Refresh</button></template>

        <div class="panel">
          <div class="toolbar">
            <div class="search-field"><i class="bi bi-search"></i><input v-model.trim="filters.q" placeholder="Trekker, trek, email or booking ID…" @keyup.enter="page = 1; load()" /></div>
            <select class="form-select form-select-sm" v-model="filters.status" @change="page = 1; load()">
              <option value="">All statuses</option><option value="booked">Booked</option><option value="cancelled">Cancelled</option><option value="completed">Completed</option>
            </select>
            <input type="date" class="form-control form-control-sm" style="max-width:150px" v-model="filters.from" @change="page = 1; load()" aria-label="From date" />
            <input type="date" class="form-control form-control-sm" style="max-width:150px" v-model="filters.to" @change="page = 1; load()" aria-label="To date" />
            <button class="btn btn-sm btn-brand ms-auto" @click="page = 1; load()"><i class="bi bi-funnel"></i> Filter</button>
          </div>

          <div class="summary-strip" v-if="meta.summary">
            <div><span>Bookings</span><strong>{{ meta.summary.count }}</strong></div>
            <div><span>Seats</span><strong>{{ meta.summary.seats }}</strong></div>
            <div><span>Value</span><strong>{{ utils.currency(meta.summary.amount) }}</strong></div>
          </div>

          <div v-if="loading"><loading-block :rows="4" height="58px" /></div>
          <div v-else-if="items.length" class="table-responsive">
            <table class="table align-middle admin-table mb-0">
              <thead><tr><th>Booking</th><th>Trekker</th><th>Trek</th><th>Seats</th><th>Amount</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
              <tbody>
                <tr v-for="b in items" :key="b.id">
                  <td><div class="fw-semibold" style="font-size:.8rem">{{ b.reference }}</div><div class="text-muted-soft" style="font-size:.7rem">{{ utils.fmtDate(b.booking_date) }}</div></td>
                  <td><div style="font-size:.82rem">{{ b.user ? b.user.name : '—' }}</div><div class="text-muted-soft" style="font-size:.7rem">{{ b.user ? b.user.email : '' }}</div></td>
                  <td style="font-size:.8rem">{{ b.trek ? b.trek.name : '—' }}<div class="text-muted-soft" style="font-size:.7rem">{{ b.trek ? utils.fmtDateShort(b.trek.start_date) : '' }}</div></td>
                  <td>{{ b.seats }}</td>
                  <td style="font-size:.8rem">{{ utils.currency(b.amount) }}<div class="text-muted-soft" style="font-size:.7rem">{{ utils.titleCase(b.payment_status) }}</div></td>
                  <td><status-badge kind="booking" :value="b.status" /></td>
                  <td class="text-end">
                    <div class="d-inline-flex gap-1">
                      <button v-if="b.status === 'booked'" class="btn btn-sm btn-outline-clay" :disabled="busy" @click="setStatus(b, 'cancelled')">Cancel</button>
                      <button v-if="b.status === 'booked'" class="btn btn-sm btn-outline-brand" :disabled="busy" @click="setStatus(b, 'completed')">Complete</button>
                      <span v-if="b.status !== 'booked'" class="text-muted-soft" style="font-size:.75rem">—</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <empty-state v-else icon="ticket-perforated" title="No bookings match" message="Adjust the filters to see more results." />
          <div class="p-3 border-top"><pagination :meta="meta" @change="(p) => { page = p; load(); }" /></div>
        </div>
      </admin-shell>`,
  };

  const AdminActivityView = {
    components: { AdminShell },
    setup() {
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const page = Vue.ref(1);

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.admin.activity({ page: page.value, per_page: 20 });
          items.value = res.data || [];
          meta.value = res.meta || {};
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const icon = (action) => {
        if (action.includes("booking")) return "ticket-perforated";
        if (action.includes("trek")) return "map";
        if (action.includes("staff")) return "person-badge";
        if (action.includes("user")) return "person";
        if (action.includes("report")) return "file-earmark-bar-graph";
        if (action.includes("reminder")) return "alarm";
        if (action.includes("cache")) return "database";
        return "activity";
      };

      Vue.onMounted(load);
      return { items, meta, loading, page, load, icon, utils };
    },
    template: `
      <admin-shell title="Activity log" subtitle="An audit trail of every consequential action in the system.">
        <div class="panel">
          <div v-if="loading"><loading-block :rows="6" height="46px" /></div>
          <div v-else-if="items.length" class="activity-log">
            <div v-for="a in items" :key="a.id" class="log-row">
              <span class="activity-icon"><i class="bi" :class="'bi-' + icon(a.action)"></i></span>
              <div class="flex-grow-1">
                <div class="log-text">{{ a.description }}</div>
                <div class="log-meta">
                  <span><i class="bi bi-person"></i> {{ a.actor ? a.actor.name : 'System' }}</span>
                  <span><i class="bi bi-tag"></i> {{ a.action }}</span>
                  <span v-if="a.entity_type"><i class="bi bi-link-45deg"></i> {{ a.entity_type }} #{{ a.entity_id }}</span>
                </div>
              </div>
              <time>{{ utils.fmtDateTime(a.created_at) }}</time>
            </div>
          </div>
          <empty-state v-else icon="activity" title="No activity recorded" message="Actions such as creating treks or cancelling bookings will be logged here." />
          <div class="p-3 border-top"><pagination :meta="meta" @change="(p) => { page = p; load(); }" /></div>
        </div>
      </admin-shell>`,
  };

  const AdminReportsView = {
    components: { AdminShell },
    setup() {
      const now = new Date();
      const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const month = Vue.ref(utils.localMonthKey(previousMonth));
      const report = Vue.ref(null);
      const loading = Vue.ref(false);
      const sending = Vue.ref(false);
      const sendResult = Vue.ref(null);
      const jobs = Vue.ref(null);
      const reminders = Vue.ref(null);
      const reminderBusy = Vue.ref(false);
      const cache = Vue.ref(null);
      const cacheBusy = Vue.ref(false);

      const loadJobs = async () => {
        try {
          const [sched, cacheRes] = await Promise.all([api.admin.jobSchedule(), api.admin.cache()]);
          jobs.value = sched.data;
          cache.value = cacheRes.data;
        } catch (err) {
          /* non-fatal */
        }
      };

      const preview = async () => {
        loading.value = true;
        try {
          const res = await api.admin.monthlyReport(month.value);
          report.value = res.data;
          sendResult.value = null;
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const send = async () => {
        sending.value = true;
        try {
          const res = await api.admin.sendMonthlyReport(month.value);
          sendResult.value = { message: res.message, mode: res.data.mode, email: res.data.email };
          store.toast(res.message, "success");
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          sending.value = false;
        }
      };

      const triggerReminders = async () => {
        const ok = await store.confirm({
          title: "Send trek reminders now?",
          message: "Every trekker with a departure in the next 7 days will receive one reminder notification and email. Duplicate sends are suppressed.",
          confirmLabel: "Send reminders",
        });
        if (!ok) return;
        reminderBusy.value = true;
        try {
          const res = await api.admin.triggerReminders();
          reminders.value = { message: res.message, data: res.data };
          store.toast(res.message, "success");
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          reminderBusy.value = false;
        }
      };

      const clearCache = async () => {
        const ok = await store.confirm({
          title: "Clear the cache?",
          message: "Cached trek listings, filters and landing stats will be recomputed on the next request. This is safe.",
          confirmLabel: "Clear cache",
        });
        if (!ok) return;
        cacheBusy.value = true;
        try {
          const res = await api.admin.clearCache();
          cache.value = res.data;
          store.toast(res.message, "success");
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          cacheBusy.value = false;
        }
      };

      Vue.onMounted(() => {
        preview();
        loadJobs();
      });

      return { month, report, loading, sending, sendResult, jobs, reminders, reminderBusy, cache, cacheBusy, preview, send, triggerReminders, clearCache, utils };
    },
    template: `
      <admin-shell title="Reports & scheduled jobs" subtitle="Monthly performance, reminder automation and cache control.">
        <template #actions><button class="btn btn-sm btn-outline-brand" @click="preview"><i class="bi bi-arrow-clockwise"></i> Refresh preview</button></template>

        <div class="row g-4">
          <div class="col-xl-8">
            <div class="panel">
              <div class="panel-head">
                <div><h2>Monthly activity report</h2><div class="panel-sub">Branded HTML emailed to the administrator</div></div>
                <div class="d-flex gap-2 align-items-center">
                  <input type="month" class="form-control form-control-sm" style="max-width:170px" v-model="month" @change="preview" />
                  <button class="btn btn-sm btn-brand" :disabled="sending || !report" @click="send">
                    <span v-if="sending" class="spinner-border spinner-border-sm"></span>
                    <template v-else><i class="bi bi-envelope"></i> Email report</template>
                  </button>
                </div>
              </div>

              <div v-if="sendResult" class="alert-soft green mb-3" style="font-size:.84rem">
                <i class="bi bi-check-circle me-2"></i>{{ sendResult.message }}
                <span v-if="sendResult.email" class="d-block mt-1 text-muted-soft" style="font-size:.76rem">Archived to {{ sendResult.email.path || 'instance/mail_outbox' }}</span>
              </div>

              <div v-if="loading" class="p-3"><loading-block :rows="2" height="180px" /></div>
              <iframe v-else-if="report" class="report-frame" :srcdoc="report.html" title="Monthly report preview"></iframe>
              <empty-state v-else icon="file-earmark-bar-graph" title="No preview yet" message="Choose a month and refresh the preview." />
            </div>

            <div class="panel mt-4">
              <div class="panel-head"><h2>Scheduled jobs</h2><span class="badge-soft" :class="jobs && jobs.broker_online ? 'green' : 'clay'">{{ jobs && jobs.broker_online ? 'Celery worker online' : 'Inline fallback active' }}</span></div>
              <table class="table align-middle mb-0" v-if="jobs">
                <thead><tr><th>Job</th><th>Task</th><th>Schedule</th></tr></thead>
                <tbody>
                  <tr v-for="job in jobs.schedule" :key="job.task">
                    <td><div class="fw-semibold" style="font-size:.84rem">{{ job.name }}</div><div class="text-muted-soft" style="font-size:.72rem">{{ job.next }}</div></td>
                    <td><code style="font-size:.72rem">{{ job.task }}</code></td>
                    <td style="font-size:.8rem">{{ job.cron }}</td>
                  </tr>
                </tbody>
              </table>
              <div class="d-flex flex-wrap gap-2 p-3 border-top">
                <button class="btn btn-sm btn-brand" :disabled="reminderBusy" @click="triggerReminders">
                  <span v-if="reminderBusy" class="spinner-border spinner-border-sm"></span>
                  <template v-else><i class="bi bi-send"></i> Run daily reminders now</template>
                </button>
                <span class="text-muted-soft align-self-center" style="font-size:.76rem">Daily at 08:00 IST · monthly on the 1st at 09:00 IST</span>
              </div>
              <div v-if="reminders" class="alert-soft info m-3" style="font-size:.82rem">
                <i class="bi bi-info-circle me-2"></i>{{ reminders.message }}
                <span v-if="reminders.data && reminders.data.treks !== undefined" class="d-block mt-1">Treks: {{ reminders.data.treks }} · Reminders created: {{ reminders.data.reminders }} · Emails: {{ reminders.data.emails }}</span>
              </div>
            </div>
          </div>

          <div class="col-xl-4">
            <div class="panel">
              <div class="panel-head"><h2>Cache</h2><span class="badge-soft green">{{ cache ? cache.backend : '—' }}</span></div>
              <div class="profile-facts" v-if="cache">
                <div><span>Keys stored</span><strong>{{ cache.keys || 0 }}</strong></div>
                <div><span>Hits</span><strong>{{ cache.hits || 0 }}</strong></div>
                <div><span>Misses</span><strong>{{ cache.misses || 0 }}</strong></div>
                <div><span>Hit rate</span><strong>{{ cache.hit_rate || 0 }}%</strong></div>
              </div>
              <button class="btn btn-sm btn-outline-brand w-100 mt-3" :disabled="cacheBusy" @click="clearCache"><i class="bi bi-trash3"></i> Clear cache</button>
              <div class="panel-note">Listings and landing stats fall back to an in-process TTL cache if Redis is offline.</div>
            </div>

            <div class="panel mt-4">
              <div class="panel-head"><h2>Report contents</h2></div>
              <ul class="check-list">
                <li><i class="bi bi-check2"></i> Treks conducted & participants</li>
                <li><i class="bi bi-check2"></i> Revenue and booking totals</li>
                <li><i class="bi bi-check2"></i> Most popular routes</li>
                <li><i class="bi bi-check2"></i> New trekker sign-ups</li>
                <li><i class="bi bi-check2"></i> Occupancy by difficulty</li>
              </ul>
            </div>

            <div class="panel mt-4 support-card">
              <i class="bi bi-clock-history"></i>
              <h3>Celery beat</h3>
              <p>Run <code>celery -A tasks.celery worker</code> and <code>celery -A tasks.celery beat</code> alongside Redis to switch from inline execution to background workers.</p>
            </div>
          </div>
        </div>
      </admin-shell>`,
  };

  const AdminExportsView = {
    components: { AdminShell },
    setup() {
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const page = Vue.ref(1);
      let timer = null;

      const load = async (silent) => {
        if (!silent) loading.value = true;
        try {
          const res = await api.admin.exports({ page: page.value, per_page: 12 });
          items.value = res.data || [];
          meta.value = res.meta || {};
          const pending = items.value.some((j) => j.status === "queued" || j.status === "running");
          if (pending && !timer) {
            timer = setInterval(() => load(true), 4000);
          } else if (!pending && timer) {
            clearInterval(timer);
            timer = null;
          }
        } catch (err) {
          if (!silent) store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const download = async (job) => {
        try {
          await api.exports.download(job.token);
          store.toast("Download started.", "success");
        } catch (err) {
          store.toast(err.message, "error");
        }
      };

      Vue.onMounted(() => load());
      Vue.onBeforeUnmount(() => timer && clearInterval(timer));

      return { items, meta, loading, page, load, download, utils };
    },
    template: `
      <admin-shell title="Data exports" subtitle="Asynchronous CSV jobs generated by trekkers and processed in the background.">
        <template #actions><button class="btn btn-sm btn-outline-brand" @click="load()"><i class="bi bi-arrow-clockwise"></i> Refresh</button></template>

        <div class="panel">
          <div class="panel-head">
            <div><h2>Export queue</h2><div class="panel-sub">Completed jobs stay downloadable while their file exists on disk</div></div>
            <span class="badge-soft amber"><i class="bi bi-cpu"></i> {{ items.filter(j => j.status === 'queued' || j.status === 'running').length }} processing</span>
          </div>

          <div v-if="loading"><loading-block :rows="4" height="54px" /></div>
          <div v-else-if="items.length" class="table-responsive">
            <table class="table align-middle admin-table mb-0">
              <thead><tr><th>Trekker</th><th>Requested</th><th>Status</th><th>Rows</th><th>Finished</th><th class="text-end">File</th></tr></thead>
              <tbody>
                <tr v-for="j in items" :key="j.id">
                  <td><div style="font-size:.82rem">{{ j.user ? j.user.name : '—' }}</div><div class="text-muted-soft" style="font-size:.72rem">{{ j.user ? j.user.email : '' }}</div></td>
                  <td style="font-size:.78rem">{{ utils.fmtDateTime(j.created_at) }}</td>
                  <td><status-badge kind="export" :value="j.status" /></td>
                  <td style="font-size:.8rem">{{ j.row_count || '—' }}</td>
                  <td style="font-size:.78rem">{{ j.completed_at ? utils.fmtDateTime(j.completed_at) : '—' }}</td>
                  <td class="text-end">
                    <button v-if="j.status === 'completed'" class="btn btn-sm btn-outline-brand" @click="download(j)"><i class="bi bi-download"></i> CSV</button>
                    <span v-else class="text-muted-soft" style="font-size:.76rem"><span class="spinner-border spinner-border-sm me-1" v-if="j.status === 'running'"></span>Processing…</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <empty-state v-else icon="download" title="No exports requested" message="Trekker CSV export jobs will appear here with their status and download links." />
          <div class="p-3 border-top"><pagination :meta="meta" @change="(p) => { page = p; load(); }" /></div>
        </div>
      </admin-shell>`,
  };

  Object.assign(TMA.views, {
    AdminShell, AdminDashboardView, AdminTreksView, AdminStaffView, AdminUsersView,
    AdminBookingsView, AdminActivityView, AdminReportsView, AdminExportsView,
  });
})();
