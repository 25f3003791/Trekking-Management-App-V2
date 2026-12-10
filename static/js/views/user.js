/* Trekker-facing pages: dashboard, bookings, history, profile. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  TMA.views = TMA.views || {};
  const { api, store, utils } = TMA;

  const BookingPass = {
    components: {},
    props: { booking: { type: Object, required: true } },
    computed: {
      matrix() {
        const seed = String(this.booking.reference || "TRB").split("").reduce((a, c) => a + c.charCodeAt(0), 0);
        const cells = [];
        for (let r = 0; r < 9; r++) {
          for (let c = 0; c < 9; c++) {
            const on = (r * 7 + c * 13 + seed + r * c) % 3 !== 0 || (r < 2 && c < 2) || (r > 6 && c > 6);
            cells.push(on);
          }
        }
        return cells;
      },
    },
    template: `
      <div class="booking-pass">
        <div class="pass-left">
          <div class="mini-label">Trailblaze booking pass</div>
          <div class="pass-name">{{ booking.trek.name }}</div>
          <div class="pass-meta">
            <span><i class="bi bi-geo-alt"></i>{{ booking.trek.location }}</span>
            <span><i class="bi bi-calendar3"></i>{{ utils.fmtDateRange(booking.trek.start_date, booking.trek.end_date) }}</span>
          </div>
          <div class="pass-grid">
            <div><span>Reference</span><strong>{{ booking.reference }}</strong></div>
            <div><span>Travellers</span><strong>{{ booking.seats }}</strong></div>
            <div><span>Amount</span><strong>{{ utils.currency(booking.amount) }}</strong></div>
            <div><span>Payment</span><strong>{{ utils.titleCase(booking.payment_status) }}</strong></div>
          </div>
        </div>
        <div class="pass-right">
          <div class="qr-grid">
            <span v-for="(on, i) in matrix" :key="i" :class="{ on }"></span>
          </div>
          <div class="pass-code">{{ booking.reference }}</div>
        </div>
      </div>`,
  };

  const UserDashboardView = {
    components: {},
    setup() {
      const data = Vue.ref(null);
      const recommended = Vue.ref([]);
      const loading = Vue.ref(true);
      const user = Vue.computed(() => store.state.auth.user);

      const load = async () => {
        loading.value = true;
        try {
          const [dash, recs] = await Promise.all([
            api.dashboard.user(),
            api.treks.list({ available: 1, per_page: 3, sort: "date" }),
          ]);
          data.value = dash.data;
          recommended.value = recs.data || [];
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      Vue.onMounted(load);

      const greeting = Vue.computed(() => {
        const h = new Date().getHours();
        if (h < 12) return "Good morning";
        if (h < 17) return "Good afternoon";
        return "Good evening";
      });

      const next = Vue.computed(() => (data.value && data.value.next_trek ? data.value.next_trek : null));
      const daysToGo = Vue.computed(() => (next.value ? utils.daysUntil(next.value.trek.start_date) : null));

      const recent = Vue.computed(() => (data.value ? data.value.history.slice(0, 4) : []));

      return { data, loading, user, greeting, next, daysToGo, recent, recommended, utils, go: (to) => store.navigate(to) };
    },
    template: `
      <div class="section">
        <div class="shell">
          <div class="dash-head">
            <div>
              <span class="eyebrow">Trekker dashboard</span>
              <h1 class="display-lg mb-1">{{ greeting }}, {{ user ? user.name.split(' ')[0] : 'trekker' }}.</h1>
              <p class="lead-soft mb-0">Here is where you stand with the mountains.</p>
            </div>
            <a class="btn btn-brand" href="#/treks" @click.prevent="go('/treks')"><i class="bi bi-compass"></i> Find a trek</a>
          </div>

          <div v-if="loading" class="mt-4"><loading-block :rows="4" height="90px" /></div>

          <template v-else-if="data">
            <div class="stat-grid">
              <stat-card label="Active bookings" :value="data.cards.active_bookings" icon="ticket-perforated" hint="Confirmed seats" />
              <stat-card label="Upcoming treks" :value="data.cards.upcoming" icon="calendar-check" hint="On the calendar" tone="amber" />
              <stat-card label="Treks completed" :value="data.cards.completed_treks" icon="flag" hint="Stamps in your passport" tone="green" />
              <stat-card label="Lifetime spend" :value="utils.currency(data.cards.total_spent)" icon="wallet2" hint="Across all bookings" />
            </div>

            <div class="row g-4 mt-1">
              <div class="col-lg-7">
                <div class="panel">
                  <div class="panel-head">
                    <h2>Your next departure</h2>
                    <a class="link-arrow" href="#/app/bookings" @click.prevent="go('/app/bookings')">All bookings <i class="bi bi-arrow-right"></i></a>
                  </div>
                  <div v-if="next" class="next-trek">
                    <div class="next-cover"><trek-cover :seed="next.trek.cover_seed" :name="next.trek.name" /></div>
                    <div class="next-body">
                      <div class="d-flex justify-content-between align-items-start gap-2">
                        <div>
                          <div class="mini-label">Departing in {{ daysToGo }} {{ daysToGo === 1 ? 'day' : 'days' }}</div>
                          <h3 class="mb-1">{{ next.trek.name }}</h3>
                          <div class="text-muted-soft" style="font-size:.85rem"><i class="bi bi-geo-alt me-1"></i>{{ next.trek.location }}</div>
                        </div>
                        <status-badge kind="booking" :value="next.status" />
                      </div>
                      <div class="next-facts">
                        <div><span>Dates</span><strong>{{ utils.fmtDateRange(next.trek.start_date, next.trek.end_date) }}</strong></div>
                        <div><span>Travellers</span><strong>{{ next.seats }}</strong></div>
                        <div><span>Reference</span><strong>{{ next.reference }}</strong></div>
                      </div>
                      <div class="d-flex gap-2 mt-3">
                        <button class="btn btn-sm btn-brand" @click="go('/app/bookings')">Manage booking</button>
                        <button class="btn btn-sm btn-outline-brand" @click="go('/treks/' + next.trek.id)">Trek details</button>
                      </div>
                    </div>
                  </div>
                  <div v-else class="p-2">
                    <empty-state icon="calendar-plus" title="No upcoming trek yet" message="The calendar is wide open. Pick a route and we will see you at the trailhead." action-label="Explore treks" action-to="/treks" />
                  </div>
                </div>

                <div class="panel mt-4">
                  <div class="panel-head">
                    <h2>Recent bookings</h2>
                    <a class="link-arrow" href="#/app/history" @click.prevent="go('/app/history')">Trek history <i class="bi bi-arrow-right"></i></a>
                  </div>
                  <div v-if="recent.length" class="table-responsive">
                    <table class="table align-middle mb-0">
                      <thead><tr><th>Trek</th><th>Dates</th><th>Status</th><th class="text-end">Amount</th></tr></thead>
                      <tbody>
                        <tr v-for="b in recent" :key="b.id">
                          <td><div class="fw-semibold" style="font-size:.88rem">{{ b.trek.name }}</div><div class="text-muted-soft" style="font-size:.75rem">{{ b.reference }}</div></td>
                          <td class="text-muted-soft" style="font-size:.8rem">{{ utils.fmtDateShort(b.trek.start_date) }}</td>
                          <td><status-badge kind="booking" :value="b.status" /></td>
                          <td class="text-end" style="font-size:.85rem">{{ utils.currency(b.amount) }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div v-else class="text-muted-soft p-3" style="font-size:.86rem">Your bookings will appear here.</div>
                </div>
              </div>

              <div class="col-lg-5">
                <div class="panel profile-rail">
                  <div class="d-flex align-items-center gap-3">
                    <span class="avatar lg">{{ user.initials }}</span>
                    <div>
                      <h3 class="mb-0" style="font-size:1.05rem">{{ user.name }}</h3>
                      <div class="text-muted-soft" style="font-size:.8rem">{{ user.email }}</div>
                      <span class="badge-soft green mt-1">Verified trekker</span>
                    </div>
                  </div>
                  <div class="rail-stats">
                    <div><strong>{{ data.cards.trail_days }} days</strong><span>on the trail</span></div>
                    <div><strong>{{ data.cards.completed_treks }}</strong><span>summits</span></div>
                  </div>
                  <button class="btn btn-sm btn-outline-brand w-100" @click="go('/app/profile')"><i class="bi bi-person-gear"></i> Edit profile</button>
                </div>

                <div class="panel mt-4">
                  <div class="panel-head"><h2>Suggested for you</h2></div>
                  <div class="mini-trek-list">
                    <a v-for="t in recommended" :key="t.id" class="mini-trek" href="#/treks" @click.prevent="go('/treks/' + t.id)">
                      <div class="mini-trek-cover"><trek-cover :seed="t.cover_seed" /></div>
                      <div class="flex-grow-1">
                        <div class="name">{{ t.name }}</div>
                        <div class="meta">{{ utils.fmtDateShort(t.start_date) }} · {{ utils.currency(t.price) }}</div>
                      </div>
                      <i class="bi bi-arrow-right text-muted-soft"></i>
                    </a>
                    <div v-if="!recommended.length" class="text-muted-soft" style="font-size:.83rem">No open departures right now.</div>
                  </div>
                </div>

                <div class="panel mt-4 support-card">
                  <i class="bi bi-life-preserver"></i>
                  <h3>Need a hand?</h3>
                  <p>Our base-camp team answers within a working day.</p>
                  <a class="link-arrow" href="mailto:hello@trailblaze.in">hello@trailblaze.in <i class="bi bi-arrow-up-right"></i></a>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>`,
  };

  const BookingsView = {
    components: { BookingPass },
    setup() {
      const tab = Vue.ref(store.state.route.query.tab || "upcoming");
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const page = Vue.ref(1);
      const selected = Vue.ref(null);
      const busy = Vue.ref(false);

      const tabs = [
        { key: "upcoming", label: "Upcoming", params: { upcoming: 1 } },
        { key: "active", label: "Confirmed", params: { status: "booked" } },
        { key: "completed", label: "Completed", params: { status: "completed" } },
        { key: "cancelled", label: "Cancelled", params: { status: "cancelled" } },
      ];

      const load = async () => {
        loading.value = true;
        const active = tabs.find((t) => t.key === tab.value) || tabs[0];
        try {
          const res = await api.bookings.list(Object.assign({ page: page.value, per_page: 8 }, active.params));
          items.value = res.data || [];
          meta.value = res.meta || {};
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const setTab = (key) => {
        tab.value = key;
        page.value = 1;
        store.navigate("/app/bookings?tab=" + key, { replace: true });
        load();
      };

      const cancel = async (booking) => {
        const ok = await store.confirm({
          title: "Cancel this booking?",
          message: `We will release your ${booking.seats} seat(s) on ${booking.trek.name} and refund ${utils.currency(booking.amount)} to your original payment method.`,
          confirmLabel: "Yes, cancel booking",
          danger: true,
        });
        if (!ok) return;
        busy.value = true;
        try {
          const res = await api.bookings.cancel(booking.id);
          store.toast(res.message, "success");
          selected.value = null;
          store.loadNotifications();
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      const canCancel = (b) => b.status === "booked" && utils.daysUntil(b.trek.start_date) >= 0 && b.trek.status !== "completed";

      const exportJob = Vue.ref(null);
      const exportBusy = Vue.ref(false);
      let exportTimer = null;

      const watchExport = () => {
        if (exportTimer) return;
        exportTimer = setInterval(async () => {
          if (!exportJob.value) return;
          try {
            const res = await api.exports.status(exportJob.value.token);
            exportJob.value = res.data;
            if (res.data.status === "completed" || res.data.status === "failed") {
              clearInterval(exportTimer);
              exportTimer = null;
              if (res.data.status === "completed") store.toast("Your CSV export is ready to download.", "success");
            }
          } catch (err) {
            clearInterval(exportTimer);
            exportTimer = null;
          }
        }, 2500);
      };

      const startExport = async () => {
        exportBusy.value = true;
        try {
          const res = await api.exports.request();
          exportJob.value = res.data;
          store.toast(res.message, "success");
          store.loadNotifications();
          if (res.data.status !== "completed") watchExport();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          exportBusy.value = false;
        }
      };

      const downloadExport = async () => {
        try {
          await api.exports.download(exportJob.value.token);
          store.toast("Download started.", "success");
        } catch (err) {
          store.toast(err.message, "error");
        }
      };

      const loadLatestExport = async () => {
        try {
          const res = await api.exports.mine();
          const latest = (res.data || [])[0];
          if (latest && latest.status !== "failed") {
            exportJob.value = latest;
            if (latest.status === "queued" || latest.status === "running") watchExport();
          }
        } catch (err) {
          /* exports are optional; the bookings list still works */
        }
      };

      Vue.onMounted(() => {
        load();
        loadLatestExport();
      });
      Vue.onBeforeUnmount(() => exportTimer && clearInterval(exportTimer));

      return {
        tab, tabs, items, meta, loading, page, selected, busy,
        exportJob, exportBusy, startExport, downloadExport,
        setTab, cancel, canCancel, load, utils, go: (to) => store.navigate(to),
      };
    },
    template: `
      <div class="section">
        <div class="shell">
          <div class="dash-head">
            <div>
              <span class="eyebrow">Your bookings</span>
              <h1 class="display-lg mb-1">Seats you have claimed.</h1>
              <p class="lead-soft mb-0">Every confirmed departure, past summit and cancelled plan.</p>
            </div>
            <div class="d-flex gap-2 flex-wrap">
              <button class="btn btn-outline-brand" :disabled="exportBusy || (exportJob && (exportJob.status === 'queued' || exportJob.status === 'running'))" @click="startExport">
                <span v-if="exportBusy" class="spinner-border spinner-border-sm"></span>
                <template v-else><i class="bi bi-download"></i> Export CSV</template>
              </button>
              <a class="btn btn-brand" href="#/treks" @click.prevent="go('/treks')"><i class="bi bi-plus-lg"></i> Book another trek</a>
            </div>
          </div>

          <div v-if="exportJob" class="alert-soft info d-flex align-items-center justify-content-between gap-3 mb-3" style="font-size:.84rem">
            <span><i class="bi bi-file-earmark-spreadsheet me-2"></i>
              <template v-if="exportJob.status === 'completed'">Your booking history CSV is ready.</template>
              <template v-else>Preparing your CSV in the background… you can keep browsing.</template>
            </span>
            <button v-if="exportJob.status === 'completed'" class="btn btn-sm btn-brand" @click="downloadExport"><i class="bi bi-download"></i> Download</button>
            <span v-else class="spinner-border spinner-border-sm"></span>
          </div>

          <div class="tab-bar">
            <button v-for="t in tabs" :key="t.key" class="tab-btn" :class="{ active: tab === t.key }" @click="setTab(t.key)">
              {{ t.label }}
              <span v-if="tab === t.key && meta.total !== undefined" class="tab-count">{{ meta.total }}</span>
            </button>
          </div>

          <div v-if="loading" class="mt-3"><loading-block :rows="4" height="110px" /></div>

          <div v-else-if="items.length" class="booking-list">
            <div v-for="b in items" :key="b.id" class="booking-card" :class="{ muted: b.status === 'cancelled' }">
              <div class="booking-cover"><trek-cover :seed="b.trek.cover_seed" :name="b.trek.name" /></div>
              <div class="booking-body">
                <div class="d-flex flex-wrap justify-content-between gap-2">
                  <div>
                    <div class="d-flex align-items-center gap-2 mb-1">
                      <span class="mono-ref">{{ b.reference }}</span>
                      <status-badge kind="booking" :value="b.status" />
                    </div>
                    <h3 class="mb-1"><a href="#/treks" @click.prevent="go('/treks/' + b.trek.id)">{{ b.trek.name }}</a></h3>
                    <div class="text-muted-soft" style="font-size:.83rem">
                      <i class="bi bi-geo-alt me-1"></i>{{ b.trek.location }}
                      <span class="mx-2">·</span>
                      <i class="bi bi-calendar3 me-1"></i>{{ utils.fmtDateRange(b.trek.start_date, b.trek.end_date) }}
                    </div>
                  </div>
                  <div class="text-md-end">
                    <div class="fw-bold" style="font-size:1.05rem">{{ utils.currency(b.amount) }}</div>
                    <div class="text-muted-soft" style="font-size:.75rem">{{ b.seats }} traveller(s) · {{ utils.titleCase(b.payment_status) }}</div>
                  </div>
                </div>
                <div class="booking-actions">
                  <span class="me-auto text-muted-soft" style="font-size:.75rem"><i class="bi bi-clock me-1"></i>Booked {{ utils.fmtDate(b.booking_date) }}</span>
                  <button class="btn btn-sm btn-outline-brand" @click="selected = b"><i class="bi bi-eye"></i> View pass</button>
                  <button v-if="canCancel(b)" class="btn btn-sm btn-outline-clay" :disabled="busy" @click="cancel(b)"><i class="bi bi-x-circle"></i> Cancel</button>
                  <button v-if="b.status === 'completed'" class="btn btn-sm btn-outline-brand" @click="go('/app/history')">View history</button>
                </div>
              </div>
            </div>
            <pagination :meta="meta" @change="(p) => { page = p; load(); }" />
          </div>

          <div v-else class="panel mt-3">
            <empty-state icon="ticket" :title="tab === 'upcoming' ? 'No upcoming treks' : tab === 'cancelled' ? 'Nothing cancelled' : tab === 'completed' ? 'No summits yet' : 'No confirmed bookings'"
              :message="tab === 'upcoming' ? 'Your next adventure is a click away. Browse open departures and reserve a seat.' : 'When you have bookings in this state they will show up here.'"
              action-label="Browse treks" action-to="/treks" />
          </div>
        </div>

        <modal :show="!!selected" title="Booking pass" subtitle="Show this at the trailhead" @close="selected = null" wide>
          <booking-pass v-if="selected" :booking="selected" />
          <div v-if="selected" class="d-flex flex-wrap gap-2 mt-3">
            <button class="btn btn-sm btn-outline-brand" @click="go('/treks/' + selected.trek.id)"><i class="bi bi-map"></i> Trek details</button>
            <button v-if="canCancel(selected)" class="btn btn-sm btn-outline-clay ms-auto" @click="cancel(selected)"><i class="bi bi-x-circle"></i> Cancel booking</button>
          </div>
          <template #footer>
            <button class="btn btn-sm btn-brand" @click="selected = null">Done</button>
          </template>
        </modal>
      </div>`,
  };

  const HistoryView = {
    components: {},
    setup() {
      const data = Vue.ref(null);
      const loading = Vue.ref(true);

      Vue.onMounted(async () => {
        try {
          const res = await api.bookings.history();
          data.value = res.data;
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      });

      return { data, loading, utils, go: (to) => store.navigate(to) };
    },
    template: `
      <div class="section">
        <div class="shell">
          <div class="dash-head">
            <div>
              <span class="eyebrow">Trekking history</span>
              <h1 class="display-lg mb-1">Your summit log.</h1>
              <p class="lead-soft mb-0">Completed departures, stamped and remembered.</p>
            </div>
            <a class="btn btn-brand" href="#/treks" @click.prevent="go('/treks')"><i class="bi bi-compass"></i> Plan the next one</a>
          </div>

          <div v-if="loading" class="mt-4"><loading-block :rows="3" height="120px" /></div>
          <template v-else-if="data">
            <div class="stat-grid">
              <stat-card label="Treks completed" :value="data.summary.treks_completed" icon="flag" />
              <stat-card label="Seats travelled" :value="data.summary.seats" icon="people" tone="amber" />
              <stat-card label="Invested in altitude" :value="utils.currency(data.summary.total_spent)" icon="wallet2" tone="green" />
            </div>

            <div v-if="data.items.length" class="history-list">
              <div v-for="b in data.items" :key="b.id" class="history-item">
                <div class="history-cover"><trek-cover :seed="b.trek.cover_seed" :name="b.trek.name" /></div>
                <div class="history-body">
                  <div class="mini-label">Completed {{ utils.fmtDate(b.trek.end_date) }}</div>
                  <h3>{{ b.trek.name }}</h3>
                  <div class="text-muted-soft" style="font-size:.84rem">{{ b.trek.location }} · {{ b.trek.duration_days }} days · {{ b.seats }} traveller(s)</div>
                  <div class="stamp">SUMMITED · {{ b.reference }}</div>
                </div>
                <div class="history-actions">
                  <span class="stars">★★★★★</span>
                  <button class="btn btn-sm btn-outline-brand" @click="go('/treks/' + b.trek.id)">View route</button>
                </div>
              </div>
            </div>
            <div v-else class="panel mt-3">
              <empty-state icon="flag" title="Your log is still blank" message="Complete your first trek and it will be stamped here forever." action-label="Find your first trek" action-to="/treks" />
            </div>
          </template>
        </div>
      </div>`,
  };

  const ProfileView = {
    components: {},
    setup() {
      const user = Vue.computed(() => store.state.auth.user);
      const form = Vue.reactive({ name: "", email: "", phone: "", city: "" });
      const errors = Vue.reactive({});
      const saving = Vue.ref(false);
      const pwd = Vue.reactive({ current_password: "", new_password: "", confirm: "" });
      const pwdErrors = Vue.reactive({});
      const pwdMessage = Vue.ref("");
      const pwdOk = Vue.ref(false);
      const pwdBusy = Vue.ref(false);
      const roleLabel = Vue.computed(() => {
        const role = user.value ? user.value.role : "user";
        return (role === "admin" ? "Administrator" : role === "staff" ? "Trek staff" : "Trekker") + " account";
      });

      const hydrate = () => {
        if (!user.value) return;
        form.name = user.value.name || "";
        form.email = user.value.email || "";
        form.phone = user.value.phone || "";
        form.city = user.value.city || "";
      };

      Vue.watch(user, hydrate, { immediate: true });

      const save = async () => {
        Object.keys(errors).forEach((k) => delete errors[k]);
        if (!form.name.trim()) errors.name = "Name is required.";
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) errors.email = "Enter a valid email.";
        if (form.phone && !/^[0-9+\-\s()]{7,20}$/.test(form.phone)) errors.phone = "Enter a valid phone number.";
        if (Object.keys(errors).length) return;
        saving.value = true;
        try {
          const res = await api.auth.profile({ name: form.name, email: form.email, phone: form.phone, city: form.city });
          await store.refreshUser();
          store.toast(res.message || "Profile updated.", "success");
        } catch (err) {
          store.toast(err.message, "error");
          if (err.errors) Object.assign(errors, err.errors);
        } finally {
          saving.value = false;
        }
      };

      const changePassword = async () => {
        Object.keys(pwdErrors).forEach((k) => delete pwdErrors[k]);
        pwdMessage.value = "";
        pwdOk.value = false;
        if (!pwd.current_password) pwdErrors.current_password = "Enter your current password.";
        if (!pwd.new_password || pwd.new_password.length < 8) pwdErrors.new_password = "Use at least 8 characters.";
        if (pwd.new_password !== pwd.confirm) pwdErrors.confirm = "Passwords do not match.";
        if (Object.keys(pwdErrors).length) return;
        pwdBusy.value = true;
        try {
          const res = await api.auth.changePassword({ current_password: pwd.current_password, new_password: pwd.new_password });
          pwdMessage.value = res.message || "Password changed.";
          pwdOk.value = true;
          store.toast("Password changed successfully.", "success");
          pwd.current_password = pwd.new_password = pwd.confirm = "";
        } catch (err) {
          pwdMessage.value = err.message;
          if (err.errors) Object.assign(pwdErrors, err.errors);
        } finally {
          pwdBusy.value = false;
        }
      };

      return { user, form, errors, saving, save, pwd, pwdErrors, pwdMessage, pwdOk, pwdBusy, changePassword, roleLabel, utils, store };
    },
    template: `
      <div class="section">
        <div class="shell" v-if="user">
          <div class="dash-head">
            <div>
              <span class="eyebrow">Account</span>
              <h1 class="display-lg mb-1">Profile & settings.</h1>
              <p class="lead-soft mb-0">Keep your details current so trek briefs reach you.</p>
            </div>
          </div>

          <div class="row g-4">
            <div class="col-lg-7">
              <div class="panel">
                <div class="panel-head"><h2>Personal details</h2></div>
                <form @submit.prevent="save" novalidate>
                  <div class="row g-3">
                    <div class="col-md-6">
                      <label class="form-label" for="pf-name">Full name</label>
                      <input id="pf-name" v-model.trim="form.name" class="form-control" :class="{ 'is-invalid': errors.name }" />
                      <div v-if="errors.name" class="invalid-feedback d-block">{{ errors.name }}</div>
                    </div>
                    <div class="col-md-6">
                      <label class="form-label" for="pf-email">Email</label>
                      <input id="pf-email" v-model.trim="form.email" type="email" class="form-control" :class="{ 'is-invalid': errors.email }" />
                      <div v-if="errors.email" class="invalid-feedback d-block">{{ errors.email }}</div>
                    </div>
                    <div class="col-md-6">
                      <label class="form-label" for="pf-phone">Phone</label>
                      <input id="pf-phone" v-model.trim="form.phone" class="form-control" :class="{ 'is-invalid': errors.phone }" placeholder="+91 …" />
                      <div v-if="errors.phone" class="invalid-feedback d-block">{{ errors.phone }}</div>
                    </div>
                    <div class="col-md-6">
                      <label class="form-label" for="pf-city">City</label>
                      <input id="pf-city" v-model.trim="form.city" class="form-control" :class="{ 'is-invalid': errors.city }" />
                      <div v-if="errors.city" class="invalid-feedback d-block">{{ errors.city }}</div>
                    </div>
                  </div>
                  <button class="btn btn-brand mt-3" type="submit" :disabled="saving">
                    <span v-if="saving" class="spinner-border spinner-border-sm"></span>
                    <template v-else><i class="bi bi-check2"></i> Save changes</template>
                  </button>
                </form>
              </div>

              <div class="panel mt-4">
                <div class="panel-head"><h2>Change password</h2></div>
                <div v-if="pwdMessage" class="alert-soft mb-3" :class="pwdOk ? 'green' : 'clay'" style="font-size:.84rem">{{ pwdMessage }}</div>
                <form @submit.prevent="changePassword" novalidate>
                  <div class="row g-3">
                    <div class="col-md-4">
                      <label class="form-label" for="pwd-current">Current</label>
                      <input id="pwd-current" v-model="pwd.current_password" type="password" class="form-control" :class="{ 'is-invalid': pwdErrors.current_password }" autocomplete="current-password" />
                      <div v-if="pwdErrors.current_password" class="invalid-feedback d-block">{{ pwdErrors.current_password }}</div>
                    </div>
                    <div class="col-md-4">
                      <label class="form-label" for="pwd-new">New password</label>
                      <input id="pwd-new" v-model="pwd.new_password" type="password" class="form-control" :class="{ 'is-invalid': pwdErrors.new_password }" autocomplete="new-password" />
                      <div v-if="pwdErrors.new_password" class="invalid-feedback d-block">{{ pwdErrors.new_password }}</div>
                    </div>
                    <div class="col-md-4">
                      <label class="form-label" for="pwd-confirm">Confirm new</label>
                      <input id="pwd-confirm" v-model="pwd.confirm" type="password" class="form-control" :class="{ 'is-invalid': pwdErrors.confirm }" autocomplete="new-password" />
                      <div v-if="pwdErrors.confirm" class="invalid-feedback d-block">{{ pwdErrors.confirm }}</div>
                    </div>
                  </div>
                  <button class="btn btn-outline-brand mt-3" type="submit" :disabled="pwdBusy">
                    <span v-if="pwdBusy" class="spinner-border spinner-border-sm"></span>
                    <template v-else><i class="bi bi-shield-lock"></i> Update password</template>
                  </button>
                </form>
              </div>
            </div>

            <div class="col-lg-5">
              <div class="panel text-center">
                <span class="avatar xl mx-auto">{{ user.initials }}</span>
                <h3 class="mt-3 mb-1">{{ user.name }}</h3>
                <div class="text-muted-soft" style="font-size:.84rem">{{ user.email }}</div>
                <span class="badge-soft green mt-2">{{ roleLabel }}</span>
                <div class="side-sep my-3"></div>
                <div class="profile-facts">
                  <div><span>Member since</span><strong>{{ utils.fmtDate(user.created_at) }}</strong></div>
                  <div><span>Last sign-in</span><strong>{{ user.last_login_at ? utils.fmtDateTime(user.last_login_at) : '—' }}</strong></div>
                  <div><span>Phone</span><strong>{{ user.phone || 'Not added' }}</strong></div>
                  <div><span>City</span><strong>{{ user.city || 'Not added' }}</strong></div>
                </div>
              </div>

              <div class="panel mt-4 support-card">
                <i class="bi bi-shield-check"></i>
                <h3>Your data</h3>
                <p>We only store what is needed to run your treks: contact details, bookings and trek history.</p>
              </div>
            </div>
          </div>
        </div>
      </div>`,
  };

  Object.assign(TMA.views, { UserDashboardView, BookingsView, HistoryView, ProfileView });
})();
