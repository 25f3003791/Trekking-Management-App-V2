/* Trek staff pages: assignment dashboard and on-trek management console. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  TMA.views = TMA.views || {};
  const { api, store, utils } = TMA;

  const StaffDashboardView = {
    components: {},
    setup() {
      const data = Vue.ref(null);
      const loading = Vue.ref(true);
      const filter = Vue.ref("upcoming");

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.staff.dashboard();
          data.value = res.data;
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      Vue.onMounted(load);

      const treks = Vue.computed(() => (data.value ? data.value.treks : []));
      const visible = Vue.computed(() => {
        const list = treks.value;
        if (filter.value === "completed") return list.filter((t) => t.status === "completed");
        if (filter.value === "active") return list.filter((t) => ["open", "approved", "closed"].includes(t.status));
        return list.filter((t) => utils.daysUntil(t.start_date) >= 0 && t.status !== "completed");
      });

      const occupancy = (trek) => {
        if (!trek.total_slots) return 0;
        return Math.round(((trek.total_slots - trek.available_slots) / trek.total_slots) * 100);
      };

      return { data, loading, filter, treks, visible, occupancy, utils, go: (to) => store.navigate(to) };
    },
    template: `
      <div class="section">
        <div class="shell">
          <div class="dash-head">
            <div>
              <span class="eyebrow">Trek staff</span>
              <h1 class="display-lg mb-1">Your assignments.</h1>
              <p class="lead-soft mb-0">Everything the admin has put you in charge of.</p>
            </div>
            <a class="btn btn-outline-brand" href="#/treks" @click.prevent="go('/treks')"><i class="bi bi-compass"></i> Browse catalogue</a>
          </div>

          <div v-if="loading" class="mt-4"><loading-block :rows="4" height="100px" /></div>
          <template v-else-if="data">
            <div class="stat-grid">
              <stat-card label="Assigned treks" :value="data.cards.assigned_treks" icon="map" hint="All time" />
              <stat-card label="Upcoming" :value="data.cards.upcoming" icon="calendar-check" tone="amber" hint="On your calendar" />
              <stat-card label="Trekkers in care" :value="data.cards.participants" icon="people" tone="green" hint="Seats across treks" />
              <stat-card label="Completed" :value="data.cards.completed" icon="flag" hint="Successfully led" />
            </div>

            <div class="row g-4 mt-1">
              <div class="col-lg-8">
                <div class="panel">
                  <div class="panel-head">
                    <h2>Assigned treks</h2>
                    <div class="seg-control">
                      <button :class="{ active: filter === 'upcoming' }" @click="filter = 'upcoming'">Upcoming</button>
                      <button :class="{ active: filter === 'active' }" @click="filter = 'active'">Active</button>
                      <button :class="{ active: filter === 'completed' }" @click="filter = 'completed'">Past</button>
                    </div>
                  </div>

                  <div v-if="visible.length" class="staff-trek-list">
                    <div v-for="t in visible" :key="t.id" class="staff-trek">
                      <div class="staff-trek-cover"><trek-cover :seed="t.cover_seed" :name="t.name" /></div>
                      <div class="flex-grow-1">
                        <div class="d-flex align-items-center gap-2 mb-1">
                          <status-badge :value="t.status" />
                          <span class="text-muted-soft" style="font-size:.74rem">{{ utils.difficultyMeta(t.difficulty).label }}</span>
                        </div>
                        <h3><a href="#/staff" @click.prevent="go('/staff/treks/' + t.id)">{{ t.name }}</a></h3>
                        <div class="text-muted-soft" style="font-size:.8rem">
                          <i class="bi bi-calendar3 me-1"></i>{{ utils.fmtDateRange(t.start_date, t.end_date) }}
                          <span class="mx-2">·</span>
                          <i class="bi bi-geo-alt me-1"></i>{{ t.location }}
                        </div>
                        <div class="occupancy mt-2">
                          <div class="occ-bar"><span :style="{ width: occupancy(t) + '%' }"></span></div>
                          <span>{{ t.total_slots - t.available_slots }}/{{ t.total_slots }} seats filled</span>
                        </div>
                      </div>
                      <div class="staff-trek-actions">
                        <button class="btn btn-sm btn-brand" @click="go('/staff/treks/' + t.id)">Manage <i class="bi bi-arrow-right"></i></button>
                      </div>
                    </div>
                  </div>
                  <empty-state v-else icon="clipboard-check" title="Nothing in this bucket" message="The admin has not assigned treks matching this filter yet." />
                </div>
              </div>

              <div class="col-lg-4">
                <div class="panel text-center">
                  <span class="avatar xl mx-auto">{{ data.profile.initials }}</span>
                  <h3 class="mt-3 mb-1">{{ data.profile.name }}</h3>
                  <div class="text-muted-soft" style="font-size:.82rem">{{ data.profile.email }}</div>
                  <span class="badge-soft amber mt-2">Trek staff</span>
                  <div class="side-sep my-3"></div>
                  <div class="profile-facts">
                    <div><span>Designation</span><strong>{{ data.profile.staff_profile ? data.profile.staff_profile.designation : 'Trek leader' }}</strong></div>
                    <div><span>Experience</span><strong>{{ data.profile.staff_profile ? data.profile.staff_profile.experience_years : '—' }} years</strong></div>
                    <div><span>Specialisation</span><strong>{{ data.profile.staff_profile && data.profile.staff_profile.specialization ? data.profile.staff_profile.specialization : '—' }}</strong></div>
                  </div>
                </div>
                <div class="panel mt-4">
                  <div class="panel-head"><h2>Leader checklist</h2></div>
                  <ul class="check-list">
                    <li><i class="bi bi-check2-circle"></i> Confirm roster 48h before departure</li>
                    <li><i class="bi bi-check2-circle"></i> Share meeting point with trekkers</li>
                    <li><i class="bi bi-check2-circle"></i> Mark trek started at the trailhead</li>
                    <li><i class="bi bi-check2-circle"></i> Complete the trek after descent</li>
                  </ul>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>`,
  };

  const StaffTrekView = {
    components: {},
    setup() {
      const trek = Vue.ref(null);
      const loading = Vue.ref(true);
      const busy = Vue.ref(false);
      const edit = Vue.reactive({ total_slots: 0, available_slots: 0, meeting_point: "" });
      const errors = Vue.reactive({});

      const id = Vue.computed(() => store.state.route.segments[2]);

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.staff.trek(id.value);
          trek.value = res.data;
          edit.total_slots = res.data.total_slots;
          edit.available_slots = res.data.available_slots;
          edit.meeting_point = res.data.meeting_point || "";
        } catch (err) {
          store.toast(err.message, "error");
          if (err.status === 404 || err.status === 403) store.navigate("/staff");
        } finally {
          loading.value = false;
        }
      };

      Vue.watch(id, load);
      Vue.onMounted(load);

      const participants = Vue.computed(() => (trek.value ? trek.value.participants : []));
      const seatsBooked = Vue.computed(() => participants.value.reduce((sum, p) => sum + p.seats, 0));
      const started = Vue.computed(() => !!(trek.value && trek.value.started_at));
      const completed = Vue.computed(() => !!(trek.value && trek.value.status === "completed"));

      const saveDetails = async () => {
        Object.keys(errors).forEach((k) => delete errors[k]);
        busy.value = true;
        try {
          const payload = {};
          const total = Number(edit.total_slots);
          const available = Number(edit.available_slots);
          if (total !== trek.value.total_slots) payload.total_slots = total;
          if (available !== trek.value.available_slots) payload.available_slots = available;
          if ((edit.meeting_point || "") !== (trek.value.meeting_point || "")) payload.meeting_point = edit.meeting_point;
          if (!Object.keys(payload).length) {
            store.toast("No changes to save.", "info");
            return;
          }
          const res = await api.staff.updateTrek(trek.value.id, payload);
          store.toast(res.message || "Trek updated.", "success");
          await load();
        } catch (err) {
          if (err.errors) Object.assign(errors, err.errors);
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      const toggleOpen = async () => {
        const target = trek.value.status === "open" ? "closed" : "open";
        busy.value = true;
        try {
          const res = await api.staff.updateTrek(trek.value.id, { status: target });
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      const start = async () => {
        const ok = await store.confirm({
          title: "Mark this trek as started?",
          message: "Bookings can no longer be cancelled once a trek is underway. Make sure the group is at the trailhead.",
          confirmLabel: "We are on the trail",
        });
        if (!ok) return;
        busy.value = true;
        try {
          const res = await api.staff.startTrek(trek.value.id);
          store.toast(res.message, "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      const complete = async () => {
        const ok = await store.confirm({
          title: "Complete this trek?",
          message: `All ${participants.value.length} active booking(s) will be marked completed and trekkers notified. This cannot be undone.`,
          confirmLabel: "Complete trek",
          danger: true,
        });
        if (!ok) return;
        busy.value = true;
        try {
          const res = await api.staff.completeTrek(trek.value.id);
          store.toast(res.message, "success");
          await load();
          store.loadNotifications();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      const remove = async (participant) => {
        const ok = await store.confirm({
          title: "Remove this participant?",
          message: `${participant.user.name} will lose their ${participant.seats} seat(s) on ${trek.value.name}. The seats are released and the booking is refunded in full.`,
          confirmLabel: "Remove participant",
          danger: true,
        });
        if (!ok) return;
        busy.value = true;
        try {
          const res = await api.staff.removeParticipant(participant.id, "Removed by trek staff");
          store.toast(res.message || "Participant removed.", "success");
          await load();
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          busy.value = false;
        }
      };

      return {
        trek, loading, busy, edit, errors, participants, seatsBooked, started, completed,
        saveDetails, toggleOpen, start, complete, remove, utils, go: (to) => store.navigate(to),
      };
    },
    template: `
      <div class="section" v-if="loading"><div class="shell"><loading-block :rows="4" height="110px" /></div></div>

      <div class="section" v-else-if="trek">
        <div class="shell">
          <a class="link-arrow mb-3 d-inline-flex" href="#/staff" @click.prevent="go('/staff')"><i class="bi bi-arrow-left"></i> Back to assignments</a>

          <div class="manage-head">
            <div class="manage-cover"><trek-cover :seed="trek.cover_seed" :name="trek.name" /></div>
            <div class="flex-grow-1">
              <div class="d-flex flex-wrap gap-2 mb-1">
                <status-badge :value="trek.status" />
                <span class="badge-soft" :class="utils.difficultyMeta(trek.difficulty).tone">{{ utils.difficultyMeta(trek.difficulty).label }}</span>
                <span v-if="started && !completed" class="badge-soft blue">On the trail</span>
              </div>
              <h1 class="display-md mb-1">{{ trek.name }}</h1>
              <div class="text-muted-soft" style="font-size:.88rem">
                <i class="bi bi-geo-alt me-1"></i>{{ trek.location }}
                <span class="mx-2">·</span>
                <i class="bi bi-calendar3 me-1"></i>{{ utils.fmtDateRange(trek.start_date, trek.end_date) }}
                <span class="mx-2">·</span>
                {{ trek.duration_days }} days
              </div>
            </div>
            <div class="manage-actions">
              <a class="btn btn-sm btn-outline-brand" href="#/treks" @click.prevent="go('/treks/' + trek.id)"><i class="bi bi-eye"></i> Public page</a>
              <button v-if="!completed && trek.status !== 'pending'" class="btn btn-sm btn-outline-brand" :disabled="busy" @click="toggleOpen">
                <i class="bi" :class="trek.status === 'open' ? 'bi-door-closed' : 'bi-door-open'"></i>
                {{ trek.status === 'open' ? 'Close bookings' : 'Open bookings' }}
              </button>
              <button v-if="!started && !completed && ['open', 'closed'].includes(trek.status)" class="btn btn-sm btn-brand" :disabled="busy" @click="start"><i class="bi bi-play-fill"></i> Start trek</button>
              <button v-if="!completed && ['open', 'closed'].includes(trek.status)" class="btn btn-sm btn-outline-clay" :disabled="busy" @click="complete"><i class="bi bi-flag"></i> Complete</button>
            </div>
          </div>

          <div class="stat-grid mt-1">
            <stat-card label="Seats booked" :value="seatsBooked + '/' + trek.total_slots" icon="people" />
            <stat-card label="Available" :value="trek.available_slots" icon="door-open" tone="green" />
            <stat-card label="Active bookings" :value="participants.length" icon="ticket-perforated" tone="amber" />
            <stat-card label="Revenue" :value="utils.currency(participants.reduce((s, p) => s + p.amount, 0))" icon="wallet2" />
          </div>

          <div class="row g-4 mt-1">
            <div class="col-lg-8">
              <div class="panel">
                <div class="panel-head">
                  <h2>Participant roster</h2>
                  <span class="text-muted-soft" style="font-size:.8rem">{{ participants.length }} booking(s)</span>
                </div>
                <div v-if="participants.length" class="table-responsive">
                  <table class="table align-middle mb-0">
                    <thead><tr><th>Trekker</th><th>Contact</th><th>Seats</th><th>Booked</th><th class="text-end">Actions</th></tr></thead>
                    <tbody>
                      <tr v-for="p in participants" :key="p.id">
                        <td>
                          <div class="d-flex align-items-center gap-2">
                            <span class="avatar sm">{{ utils.initials(p.user.name) }}</span>
                            <div><div class="fw-semibold" style="font-size:.85rem">{{ p.user.name }}</div><div class="text-muted-soft" style="font-size:.72rem">{{ p.reference }}</div></div>
                          </div>
                        </td>
                        <td style="font-size:.78rem"><div>{{ p.user.email }}</div><div class="text-muted-soft">{{ p.user.phone || '—' }}</div></td>
                        <td><span class="badge-soft slate">{{ p.seats }}</span></td>
                        <td class="text-muted-soft" style="font-size:.78rem">{{ utils.fmtDate(p.booking_date) }}</td>
                        <td class="text-end">
                          <button v-if="p.status === 'booked' && !completed" class="btn btn-sm btn-outline-clay" :disabled="busy" @click="remove(p)">Remove</button>
                          <status-badge v-else kind="booking" :value="p.status" />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <empty-state v-else icon="people" title="No trekkers yet" message="Bookings will appear here as soon as trekkers reserve a seat." />
              </div>

              <div class="panel mt-4">
                <div class="panel-head"><h2>Day plan</h2></div>
                <p class="text-muted-soft" style="font-size:.86rem">Highlights shared with trekkers on the public page:</p>
                <ul class="check-list">
                  <li v-for="(h, i) in utils.lineItems(trek.highlights)" :key="i"><i class="bi bi-check2"></i> {{ h }}</li>
                </ul>
                <div class="alert-soft info mt-3" style="font-size:.82rem"><i class="bi bi-info-circle me-2"></i>Public trek content is edited by the administrator. You can manage capacity and the meeting point here.</div>
              </div>
            </div>

            <div class="col-lg-4">
              <div class="panel">
                <div class="panel-head"><h2>Manage details</h2></div>
                <div class="mb-3">
                  <label class="form-label" for="mg-slots">Total slots</label>
                  <input id="mg-slots" v-model.number="edit.total_slots" type="number" min="1" max="200" class="form-control" :class="{ 'is-invalid': errors.total_slots }" :disabled="completed" />
                  <div v-if="errors.total_slots" class="invalid-feedback d-block">{{ errors.total_slots }}</div>
                  <div class="form-text">Cannot go below {{ trek.total_slots - trek.available_slots }} booked seats.</div>
                </div>
                <div class="mb-3">
                  <label class="form-label" for="mg-available">Available slots</label>
                  <input id="mg-available" v-model.number="edit.available_slots" type="number" min="0" max="200" class="form-control" :class="{ 'is-invalid': errors.available_slots }" :disabled="completed" />
                  <div v-if="errors.available_slots" class="invalid-feedback d-block">{{ errors.available_slots }}</div>
                  <div class="form-text">Open seats trekkers can still book. Set to 0 to show sold out.</div>
                </div>
                <div class="mb-3">
                  <label class="form-label" for="mg-meeting">Meeting point</label>
                  <input id="mg-meeting" v-model.trim="edit.meeting_point" class="form-control" :class="{ 'is-invalid': errors.meeting_point }" :disabled="completed" placeholder="e.g. Dehradun railway station, 06:00" />
                  <div v-if="errors.meeting_point" class="invalid-feedback d-block">{{ errors.meeting_point }}</div>
                </div>
                <button class="btn btn-brand w-100" :disabled="busy || completed" @click="saveDetails"><i class="bi bi-check2"></i> Save changes</button>
                <div class="panel-note">Changes are visible to trekkers immediately.</div>
              </div>

              <div class="panel mt-4">
                <div class="panel-head"><h2>Trek facts</h2></div>
                <div class="profile-facts">
                  <div><span>Status</span><strong>{{ utils.trekStatusMeta(trek.status).label }}</strong></div>
                  <div><span>Started</span><strong>{{ trek.started_at ? utils.fmtDateTime(trek.started_at) : 'Not yet' }}</strong></div>
                  <div><span>Completed</span><strong>{{ trek.completed_at ? utils.fmtDateTime(trek.completed_at) : '—' }}</strong></div>
                  <div><span>Price</span><strong>{{ utils.currency(trek.price) }}</strong></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`,
  };

  Object.assign(TMA.views, { StaffDashboardView, StaffTrekView });
})();
