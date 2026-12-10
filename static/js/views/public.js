/* Public pages: landing, catalogue, trek detail, about. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  const { api, store, utils } = TMA;

  const HomeView = {
    components: {},
    setup() {
      const landing = Vue.ref(null);
      const treks = Vue.ref([]);
      const loading = Vue.ref(true);

      const load = async () => {
        loading.value = true;
        try {
          const [statsRes, treksRes] = await Promise.all([
            api.treks.landing(),
            api.treks.list({ available: 1, sort: "date", per_page: 6 }),
          ]);
          landing.value = statsRes.data;
          treks.value = treksRes.data || [];
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      Vue.onMounted(load);
      return {
        landing,
        treks,
        loading,
        utils,
        go: (to) => store.navigate(to),
        isAuthed: Vue.computed(() => !!store.state.auth.user),
      };
    },
    template: `
      <div>
        <section class="hero">
          <div class="hero-noise"></div>
          <div class="shell" style="position:relative">
            <div class="row align-items-center g-5">
              <div class="col-lg-7">
                <div class="hero-inner pb-0" style="padding-bottom:2rem!important">
                  <span class="eyebrow on-dark">Curated treks · India</span>
                  <h1 class="display-xl">Walk further.<br/>Come back <em>different.</em></h1>
                  <p class="hero-copy">
                    Hand-picked Himalayan and Western Ghats trails, led by certified trek leaders.
                    Discover a route, reserve your seat, and let us handle the rest.
                  </p>
                  <div class="hero-actions">
                    <a class="btn btn-amber btn-lg" href="#/treks" @click.prevent="go('/treks')">
                      Find your trek <i class="bi bi-arrow-up-right"></i>
                    </a>
                    <a v-if="!isAuthed" class="btn btn-ghost-light btn-lg" href="#/register" @click.prevent="go('/register')">Create account</a>
                    <a v-else class="btn btn-ghost-light btn-lg" href="#/app/bookings" @click.prevent="go('/app/bookings')">My bookings</a>
                  </div>
                  <div class="hero-meta">
                    <div>
                      <div class="stat-num">{{ landing ? landing.total_treks : '—' }}</div>
                      <div class="stat-label">Curated routes</div>
                    </div>
                    <div>
                      <div class="stat-num">{{ landing ? landing.participants : '—' }}</div>
                      <div class="stat-label">Trekkers hosted</div>
                    </div>
                    <div>
                      <div class="stat-num">4.8<span style="font-size:1rem">/5</span></div>
                      <div class="stat-label">Trekker rating</div>
                    </div>
                  </div>
                </div>
              </div>
              <div class="col-lg-5 d-none d-lg-block">
                <div class="hero-card" style="margin-bottom:6rem">
                  <div class="mini-label">Next departure</div>
                  <div class="mini-title" v-if="treks.length">{{ treks[0].name }}</div>
                  <div class="d-flex justify-content-between align-items-center mt-2" v-if="treks.length">
                    <span style="font-size:.8rem;opacity:.7"><i class="bi bi-calendar3 me-1"></i>{{ utils.fmtDate(treks[0].start_date) }}</span>
                    <span class="badge-soft amber">{{ treks[0].available_slots }} seats left</span>
                  </div>
                  <div class="divider" style="background:rgba(255,255,255,.14)"></div>
                  <div class="d-flex align-items-center gap-2" style="font-size:.8rem;opacity:.75">
                    <i class="bi bi-shield-check" style="color:#d9b26a"></i>
                    Certified leaders · safety-first itineraries
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="hero-art" aria-hidden="true">
            <svg viewBox="0 0 1440 260" preserveAspectRatio="none">
              <path d="M0 210 L170 120 L310 196 L470 92 L640 204 L790 132 L930 206 L1090 110 L1240 190 L1440 118 L1440 260 L0 260 Z" fill="#0d332a" opacity=".85"/>
              <path d="M0 236 L140 172 L280 226 L430 152 L580 234 L720 178 L880 240 L1030 166 L1200 232 L1330 186 L1440 224 L1440 260 L0 260 Z" fill="#09251e"/>
            </svg>
          </div>
        </section>

        <section class="section">
          <div class="shell">
            <div class="section-head">
              <div>
                <span class="eyebrow">The next seven days</span>
                <h2 class="display-lg">Departures worth<br/><span class="serif-italic">rearranging your week for.</span></h2>
                <p class="lead-soft">Every route is scouted, priced and led by our own team. No resellers, no surprises at base camp.</p>
              </div>
              <a class="btn btn-outline-brand" href="#/treks" @click.prevent="go('/treks')">All treks <i class="bi bi-arrow-right"></i></a>
            </div>

            <trek-skeleton-grid v-if="loading" :count="3" />
            <div v-else-if="treks.length" class="trek-grid">
              <trek-card v-for="trek in treks" :key="trek.id" :trek="trek" />
            </div>
            <empty-state v-else icon="compass" title="New routes are being scouted" message="Our team is mapping the next season. Check back shortly." />

            <div class="text-center mt-4">
              <a class="link-arrow" href="#/treks" @click.prevent="go('/treks')">Browse the full catalogue <i class="bi bi-arrow-right"></i></a>
            </div>
          </div>
        </section>

        <section class="section bg-paper-band">
          <div class="shell">
            <div class="section-head">
              <div>
                <span class="eyebrow">How it works</span>
                <h2 class="display-lg">Three steps between<br/>you and the trailhead.</h2>
              </div>
            </div>
            <div class="feature-grid">
              <div class="feature-card">
                <div class="feature-icon"><i class="bi bi-binoculars"></i></div>
                <h3>1 · Find your route</h3>
                <p>Filter by difficulty, altitude, duration and budget. Every listing shows real seat availability, not a waitlist.</p>
              </div>
              <div class="feature-card">
                <div class="feature-icon"><i class="bi bi-ticket-perforated"></i></div>
                <h3>2 · Reserve your seat</h3>
                <p>Book in under a minute. Slots update instantly, and your confirmation lands in your inbox and notification centre.</p>
              </div>
              <div class="feature-card">
                <div class="feature-icon"><i class="bi bi-backpack"></i></div>
                <h3>3 · Show up and walk</h3>
                <p>Your trek leader shares the meeting point, packing list and weather brief before departure. We handle permits and stays.</p>
              </div>
            </div>
          </div>
        </section>

        <section class="section">
          <div class="shell">
            <div class="split-band">
              <div class="band-visual">
                <svg viewBox="0 0 600 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                  <rect width="600" height="440" fill="#123f33"/>
                  <circle cx="440" cy="120" r="58" fill="#d9b26a" opacity=".9"/>
                  <path d="M0 330 L120 210 L230 300 L340 180 L460 300 L560 226 L600 250 L600 440 L0 440 Z" fill="#1b5745"/>
                  <path d="M0 380 L100 306 L210 362 L310 280 L430 368 L520 318 L600 356 L600 440 L0 440 Z" fill="#0d332a"/>
                  <g fill="#09251e">
                    <path d="M70 392 L88 344 L106 392 Z"/><path d="M120 400 L138 352 L156 400 Z"/><path d="M470 396 L488 348 L506 396 Z"/>
                  </g>
                  <g stroke="#f4f0e8" opacity=".5" fill="none" stroke-width="2">
                    <path d="M300 210 q8 -7 16 0 q8 -7 16 0"/>
                  </g>
                </svg>
                <div style="position:absolute;left:1.4rem;bottom:1.4rem;color:#f4f0e8">
                  <div class="mini-label" style="color:rgba(244,240,232,.6)">Field note</div>
                  <div class="mini-title" style="font-family:var(--font-display);font-size:1.4rem">12 years · 180+ departures</div>
                </div>
              </div>
              <div>
                <span class="eyebrow">Why Trailblaze</span>
                <h2 class="display-md mb-3">The mountain decides the weather.<br/><em class="serif-italic">We decide everything else.</em></h2>
                <p class="lead-soft">Trailblaze exists because good treks are run on boring details: permits filed early, ratios kept small, leaders paid properly, and a plan B for the pass that closes overnight.</p>
                <ul class="list-plain mt-3">
                  <li><span><i class="bi bi-check2-circle text-pine me-2"></i>1:6 leader-to-trekker ratio</span><strong>Safety</strong></li>
                  <li><span><i class="bi bi-check2-circle text-pine me-2"></i>Oxygen, oximeter and evacuation plan</span><strong>Prepared</strong></li>
                  <li><span><i class="bi bi-check2-circle text-pine me-2"></i>Local homestays and cooks</span><strong>Community</strong></li>
                  <li><span><i class="bi bi-check2-circle text-pine me-2"></i>Leave-no-trace, carry-back policy</span><strong>Responsible</strong></li>
                </ul>
                <div class="quote-card mt-3">
                  <blockquote>“The briefing started two weeks before the trek. By the time we reached Sankri, I knew exactly what to expect.”</blockquote>
                  <div class="d-flex align-items-center gap-2">
                    <span class="avatar sm">RS</span>
                    <div>
                      <div style="font-size:.84rem;font-weight:700">Rhea S.</div>
                      <div class="stars">★★★★★ <span class="text-muted-soft" style="font-size:.72rem;margin-left:.3rem">Kedarkantha</span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="section-tight">
          <div class="shell">
            <div class="testimonial-grid">
              <div class="quote-card">
                <div class="stars mb-2">★★★★★</div>
                <blockquote>“Small group, brilliant leader, and zero logistics anxiety. The Valley of Flowers exceeded every photo.”</blockquote>
                <div class="text-muted-soft" style="font-size:.8rem">Ananya S. · Bengaluru</div>
              </div>
              <div class="quote-card">
                <div class="stars mb-2">★★★★★</div>
                <blockquote>“I have done three treks with Trailblaze. The admin team is genuinely responsive, which is rare.”</blockquote>
                <div class="text-muted-soft" style="font-size:.8rem">Rohan V. · Mumbai</div>
              </div>
              <div class="quote-card">
                <div class="stars mb-2">★★★★☆</div>
                <blockquote>“The Goechala briefing was thorough and honest about the difficult sections. That trust matters.”</blockquote>
                <div class="text-muted-soft" style="font-size:.8rem">Ishita M. · Bengaluru</div>
              </div>
            </div>
          </div>
        </section>

        <section class="section-tight pb-5">
          <div class="shell">
            <div class="cta-band">
              <div class="row align-items-center g-4 position-relative" style="z-index:2">
                <div class="col-lg-8">
                  <span class="eyebrow on-dark">Your next story</span>
                  <h2 class="display-lg mb-2">The trail is already<br/>out there.</h2>
                  <p style="color:rgba(245,240,227,.7);max-width:44ch;margin-bottom:0">Create a free account, save your details once, and book your first departure in under a minute.</p>
                </div>
                <div class="col-lg-4 text-lg-end">
                  <a class="btn btn-amber btn-lg" href="#/register" @click.prevent="go('/register')">Start trekking <i class="bi bi-arrow-up-right"></i></a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>`,
  };

  const TreksView = {
    components: {},
    setup() {
      const query = store.state.route.query;
      const filters = Vue.reactive({
        q: query.q || "",
        difficulty: query.difficulty || "",
        location: query.location || "",
        duration: query.duration || "",
        max_price: query.max_price || "",
        available: query.available === "1",
        sort: query.sort || "date",
      });
      const items = Vue.ref([]);
      const meta = Vue.ref({});
      const loading = Vue.ref(true);
      const filterOptions = Vue.ref({ locations: [], price_min: 0, price_max: 0 });
      const showFilters = Vue.ref(false);
      const page = Vue.ref(Number(query.page || 1));
      let internalNav = false;

      const durations = [
        { key: "1-3", label: "1–3 days", min: 1, max: 3 },
        { key: "4-6", label: "4–6 days", min: 4, max: 6 },
        { key: "7-9", label: "7–9 days", min: 7, max: 9 },
        { key: "10+", label: "10+ days", min: 10, max: 60 },
      ];

      const difficultyOptions = [
        { value: "", label: "Any difficulty" },
        { value: "easy", label: "Easy · first-timers" },
        { value: "moderate", label: "Moderate · fit hikers" },
        { value: "hard", label: "Hard · experienced" },
      ];

      const params = () => {
        const out = { page: page.value, per_page: 9, sort: filters.sort };
        if (filters.q) out.q = filters.q;
        if (filters.difficulty) out.difficulty = filters.difficulty;
        if (filters.location) out.location = filters.location;
        if (filters.max_price) out.max_price = filters.max_price;
        if (filters.available) out.available = 1;
        const bucket = durations.find((d) => d.key === filters.duration);
        if (bucket) {
          out.min_duration = bucket.min;
          out.max_duration = bucket.max;
        }
        return out;
      };

      const syncUrl = () => {
        const qs = utils.queryString(params());
        internalNav = true;
        store.navigate("/treks" + qs, { replace: true });
      };

      const applyRouteQuery = (q) => {
        filters.q = q.q || "";
        filters.difficulty = q.difficulty || "";
        filters.location = q.location || "";
        filters.duration = q.duration || "";
        filters.max_price = q.max_price || "";
        filters.available = q.available === "1";
        filters.sort = q.sort || "date";
        page.value = Math.max(1, Number(q.page || 1) || 1);
      };

      const load = async () => {
        loading.value = true;
        try {
          const res = await api.treks.list(params());
          items.value = res.data || [];
          meta.value = res.meta || {};
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const apply = () => {
        page.value = 1;
        syncUrl();
        load();
      };

      const reset = () => {
        Object.assign(filters, { q: "", difficulty: "", location: "", duration: "", max_price: "", available: false, sort: "date" });
        apply();
      };

      const changePage = (next) => {
        page.value = next;
        syncUrl();
        load();
        window.scrollTo({ top: 0, behavior: "smooth" });
      };

      const loadFilters = async () => {
        try {
          const res = await api.treks.filters();
          filterOptions.value = res.data;
        } catch (err) {
          /* filters are a nice-to-have */
        }
      };

      const debouncedQ = utils.debounce(() => {
        apply();
      }, 420);

      Vue.watch(() => filters.q, debouncedQ);
      Vue.watch(
        () => store.state.route.query,
        (q) => {
          if (store.state.route.path !== "/treks") return;
          if (internalNav) {
            internalNav = false;
            return;
          }
          applyRouteQuery(q);
          load();
        },
        { deep: true }
      );
      const activeFilterCount = Vue.computed(() => {
        let count = 0;
        if (filters.difficulty) count++;
        if (filters.location) count++;
        if (filters.duration) count++;
        if (filters.max_price) count++;
        if (filters.available) count++;
        return count;
      });

      Vue.onMounted(() => {
        loadFilters();
        load();
      });

      return {
        filters,
        difficultyOptions,
        durations,
        filterOptions,
        items,
        meta,
        loading,
        page,
        showFilters,
        activeFilterCount,
        apply,
        reset,
        changePage,
        utils,
      };
    },
    template: `
      <div class="section catalog-page">
        <div class="shell">
          <div class="section-head compact">
            <div>
              <span class="eyebrow">The catalogue</span>
              <h1 class="display-lg mb-2">Find your next trek.</h1>
              <p class="lead-soft mb-0">{{ meta.total || 0 }} departures across the Himalayas and Western Ghats.</p>
            </div>
            <button class="btn btn-outline-brand d-lg-none" @click="showFilters = !showFilters">
              <i class="bi bi-sliders"></i> Filters <span v-if="activeFilterCount" class="badge-soft ms-1">{{ activeFilterCount }}</span>
            </button>
          </div>

          <div class="catalog-layout">
            <aside class="filter-panel" :class="{ 'd-none d-lg-block': !showFilters }">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h2 class="mb-0">Refine</h2>
                <button class="filter-reset" @click="reset">Reset all</button>
              </div>

              <div class="filter-group">
                <label class="form-label" for="filter-search">Search</label>
                <div class="position-relative">
                  <input id="filter-search" v-model.trim="filters.q" class="form-control" placeholder="Trek, region, valley…" />
                </div>
              </div>

              <div class="filter-group">
                <label class="form-label" for="filter-location">Where</label>
                <select id="filter-location" v-model="filters.location" class="form-select" @change="apply">
                  <option value="">Anywhere in India</option>
                  <option v-for="loc in filterOptions.locations" :key="loc" :value="loc">{{ loc }}</option>
                </select>
              </div>

              <div class="filter-group">
                <label class="form-label">Difficulty</label>
                <div class="d-flex flex-column gap-2">
                  <div class="form-check" v-for="d in difficultyOptions.slice(1)" :key="d.value">
                    <input class="form-check-input" type="radio" :id="'diff-' + d.value" :value="d.value" v-model="filters.difficulty" @change="apply" />
                    <label class="form-check-label" :for="'diff-' + d.value" style="font-size:.86rem">{{ d.label }}</label>
                  </div>
                </div>
              </div>

              <div class="filter-group">
                <label class="form-label" for="filter-duration">Duration</label>
                <select id="filter-duration" v-model="filters.duration" class="form-select" @change="apply">
                  <option value="">Any length</option>
                  <option v-for="d in durations" :key="d.key" :value="d.key">{{ d.label }}</option>
                </select>
              </div>

              <div class="filter-group">
                <label class="form-label" for="filter-price">Budget per person</label>
                <select id="filter-price" v-model="filters.max_price" class="form-select" @change="apply">
                  <option value="">Any budget</option>
                  <option value="5000">Under ₹5,000</option>
                  <option value="10000">Under ₹10,000</option>
                  <option value="15000">Under ₹15,000</option>
                  <option value="20000">Under ₹20,000</option>
                </select>
              </div>

              <div class="filter-group">
                <div class="form-check">
                  <input class="form-check-input" type="checkbox" id="available-only" v-model="filters.available" @change="apply" />
                  <label class="form-check-label" for="available-only" style="font-size:.86rem">Only treks with seats</label>
                </div>
              </div>

              <button class="btn btn-brand w-100 d-lg-none" @click="showFilters = false">Show results</button>
            </aside>

            <div>
              <div class="catalog-bar">
                <div class="result-count">
                  <strong>{{ meta.total || 0 }}</strong> treks found
                  <span v-if="filters.q"> for “{{ filters.q }}”</span>
                </div>
                <div class="d-flex align-items-center gap-2">
                  <label class="text-muted-soft" style="font-size:.8rem" for="sort">Sort</label>
                  <select id="sort" v-model="filters.sort" class="form-select form-select-sm sort-select" @change="apply">
                    <option value="date">Departure date</option>
                    <option value="price_asc">Price · low to high</option>
                    <option value="price_desc">Price · high to low</option>
                    <option value="duration">Shortest first</option>
                    <option value="popular">Filling fast</option>
                    <option value="name">Name A–Z</option>
                  </select>
                </div>
              </div>

              <trek-skeleton-grid v-if="loading" :count="6" />
              <div v-else-if="items.length" class="trek-grid">

                <trek-card v-for="trek in items" :key="trek.id" :trek="trek" />
              </div>
              <div v-else class="panel">
                <empty-state icon="search" title="No treks match those filters" message="Try widening your dates, budget or difficulty. New departures are added weekly." action-label="Clear filters" />
                <div class="text-center pb-4"><button class="btn btn-sm btn-brand" @click="reset">Clear all filters</button></div>
              </div>

              <pagination :meta="meta" @change="changePage" />
            </div>
          </div>
        </div>
      </div>`,
  };

  const TrekDetailView = {
    components: {},
    setup() {
      const trek = Vue.ref(null);
      const related = Vue.ref([]);
      const loading = Vue.ref(true);
      const seats = Vue.ref(1);
      const bookingBusy = Vue.ref(false);
      const notFound = Vue.ref(false);
      const isAdvanced = Vue.computed(() => store.state.design === "advanced");

      const id = Vue.computed(() => {
        const seg = store.state.route.segments;
        return seg[0] === "treks" ? seg[1] : null;
      });

      const load = async () => {
        loading.value = true;
        notFound.value = false;
        try {
          const res = await api.treks.get(id.value);
          trek.value = res.data;
          seats.value = 1;
          const rel = await api.treks.list({ location: trek.value.location, per_page: 3 });
          related.value = (rel.data || []).filter((t) => t.id !== trek.value.id).slice(0, 3);
        } catch (err) {
          notFound.value = true;
        } finally {
          loading.value = false;
        }
      };

      Vue.watch(id, load);
      Vue.onMounted(load);

      const user = Vue.computed(() => store.state.auth.user);
      const isTrekker = Vue.computed(() => user.value && user.value.role === "user");
      const maxSeats = Vue.computed(() => Math.min(4, trek.value ? trek.value.available_slots : 1));
      const total = Vue.computed(() => (trek.value ? trek.value.price * seats.value : 0));
      const canBook = Vue.computed(() => {
        if (!trek.value) return false;
        return trek.value.status === "open" && trek.value.available_slots > 0 && !trek.value.started_at && utils.daysUntil(trek.value.start_date) >= 0;
      });

      const itinerary = Vue.computed(() => {
        if (!trek.value) return [];
        const days = trek.value.duration_days;
        const plans = [
          { title: "Arrival & briefing", text: "Meet the group, gear check and a safety briefing over dinner." },
          { title: "Onto the trail", text: "A steady climb through forest and meadow to the first campsite." },
          { title: "Acclimatisation day", text: "Short acclimatisation walk, rope practice and an early night." },
          { title: "The high point", text: "Pre-dawn start for the summit or pass, then descend to camp." },
          { title: "Valley crossing", text: "Traverse shepherd trails and stream crossings to the next camp." },
          { title: "Descent & celebration", text: "Lose altitude through rhododendron forest; debrief and certificates." },
          { title: "Buffer day", text: "Weather buffer reserved by the leader for safe passage." },
          { title: "Drive back", text: "Transfer to the roadhead and onward to the base town." },
          { title: "Departure", text: "Breakfast, feedback and drop at the pickup point." },
        ];
        const out = [];
        for (let i = 0; i < days; i++) {
          const plan = plans[Math.min(i, plans.length - 1)];
          out.push({ day: i + 1, title: i === 0 ? "Arrival & briefing" : i === days - 1 ? "Departure" : plan.title, text: plan.text });
        }
        return out;
      });

      const book = async () => {
        if (!user.value) {
          store.toast("Sign in to reserve your seat.", "info");
          store.navigate("/login?redirect=" + encodeURIComponent("/treks/" + id.value));
          return;
        }
        if (!isTrekker.value) {
          store.toast("Only trekker accounts can make bookings.", "info");
          return;
        }
        bookingBusy.value = true;
        try {
          const res = await api.bookings.create({ trek_id: trek.value.id, seats: seats.value });
          store.toast(res.message, "success");
          store.loadNotifications();
          store.navigate("/app/bookings");
        } catch (err) {
          store.toast(err.message, "error");
          if (err.status === 409) load();
        } finally {
          bookingBusy.value = false;
        }
      };

      const share = async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          store.toast("Link copied to clipboard.", "success");
        } catch (err) {
          store.toast("Copy the URL from your address bar.", "info");
        }
      };

      const highlights = Vue.computed(() => (trek.value ? utils.lineItems(trek.value.highlights) : []));

      return {
        trek, related, loading, notFound, seats, bookingBusy, user, isTrekker, maxSeats, total,
        canBook, itinerary, highlights, utils, book, share, isAdvanced, go: (to) => store.navigate(to),
      };
    },
    template: `
      <div v-if="loading">
        <div class="detail-hero"><div class="detail-hero-inner shell"><div class="skeleton" style="height:26px;width:180px"></div><div class="skeleton mt-3" style="height:56px;width:60%"></div></div></div>
        <div class="shell section"><div class="skeleton" style="height:340px"></div></div>
      </div>

      <div v-else-if="notFound" class="section">
        <div class="shell"><empty-state icon="map" title="This trek has moved on" message="The route may have been archived by our team. Explore other departures instead." action-label="Browse treks" action-to="/treks" /></div>
      </div>

      <div v-else>
        <section class="detail-hero">
          <div class="detail-cover"><trek-cover :seed="trek.cover_seed" :name="trek.name" /></div>
          <div class="shell detail-hero-inner">
            <a class="d-inline-flex align-items-center gap-2 mb-3" href="#/treks" @click.prevent="go('/treks')" style="color:rgba(245,240,227,.7);font-size:.84rem">
              <i class="bi bi-arrow-left"></i> All treks
            </a>
            <div class="d-flex flex-wrap gap-2 mb-2">
              <span class="badge-soft amber">{{ utils.difficultyMeta(trek.difficulty).label }}</span>
              <span class="badge-soft" :class="utils.trekStatusMeta(trek.status).tone">{{ utils.trekStatusMeta(trek.status).label }}</span>
              <span v-if="trek.started_at && trek.status !== 'completed'" class="badge-soft blue">In progress</span>
            </div>
            <h1 class="display-xl">{{ trek.name }}</h1>
            <div class="detail-meta">
              <span><i class="bi bi-geo-alt"></i>{{ trek.location }}</span>
              <span><i class="bi bi-calendar3"></i>{{ utils.fmtDateRange(trek.start_date, trek.end_date) }}</span>
              <span><i class="bi bi-clock"></i>{{ trek.duration_days }} days</span>
              <span><i class="bi bi-people"></i>{{ trek.total_slots }} trekkers max</span>
              <span><i class="bi bi-star-fill" style="color:#d9b26a"></i>4.8 ({{ trek.total_slots }} reviews)</span>
            </div>
          </div>
        </section>

        <div class="shell">
          <route-terrain v-if="isAdvanced" :trek="trek" />
          <div class="detail-layout">
            <div class="detail-main">
              <h2>About this trek</h2>
              <p>{{ trek.description }}</p>

              <div class="row g-3 my-2">
                <div class="col-6 col-md-3">
                  <div class="panel-body tight" style="background:var(--sand);border-radius:12px">
                    <div class="mini-label">Difficulty</div>
                    <div style="font-weight:700;margin-top:.25rem">{{ utils.titleCase(trek.difficulty) }}</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="panel-body tight" style="background:var(--sand);border-radius:12px">
                    <div class="mini-label">Duration</div>
                    <div style="font-weight:700;margin-top:.25rem">{{ trek.duration_days }} days</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="panel-body tight" style="background:var(--sand);border-radius:12px">
                    <div class="mini-label">Trek leader</div>
                    <div style="font-weight:700;margin-top:.25rem;font-size:.85rem">{{ trek.staff ? trek.staff.name : 'To be assigned' }}</div>
                  </div>
                </div>
                <div class="col-6 col-md-3">
                  <div class="panel-body tight" style="background:var(--sand);border-radius:12px">
                    <div class="mini-label">Region</div>
                    <div style="font-weight:700;margin-top:.25rem;font-size:.85rem">{{ trek.region || 'India' }}</div>
                  </div>
                </div>
              </div>

              <h2>Day by day</h2>
              <ul class="itinerary">
                <li v-for="day in itinerary" :key="day.day">
                  <span class="day-badge">DAY {{ day.day }}</span>
                  <div class="day-text"><strong>{{ day.title }}</strong>{{ day.text }}</div>
                </li>
              </ul>

              <h2>What's included</h2>
              <div class="row g-2">
                <div class="col-md-6" v-for="(item, i) in highlights" :key="i">
                  <div class="d-flex gap-2" style="font-size:.9rem;color:var(--ink-soft)">
                    <i class="bi bi-check-circle-fill" style="color:var(--pine-500);margin-top:.15rem"></i><span>{{ item }}</span>
                  </div>
                </div>
              </div>

              <h2>Meeting point</h2>
              <p class="mb-2"><i class="bi bi-pin-map me-2 text-pine"></i>{{ trek.meeting_point || 'Shared with your confirmation email.' }}</p>
              <p class="text-muted-soft" style="font-size:.85rem">Your trek leader will send a weather brief and packing list 10 days before departure.</p>

              <div class="alert-soft info mt-3">
                <i class="bi bi-info-circle me-2"></i>
                Cancellations made before the trek begins are refunded in full to the original payment method.
              </div>
            </div>

            <aside>
              <div class="booking-panel">
                <div v-if="!canBook" class="soldout-banner">
                  <i class="bi bi-exclamation-circle me-1"></i>
                  {{ trek.status === 'completed' ? 'This trek is complete.' : trek.available_slots <= 0 ? 'This departure is sold out.' : trek.status !== 'open' ? 'Bookings are not open yet.' : 'This trek has already started.' }}
                </div>
                <div class="d-flex justify-content-between align-items-start">
                  <div>
                    <div class="price-row"><span class="price">{{ utils.currency(trek.price) }}</span><span class="per">/ person</span></div>
                    <div class="text-muted-soft" style="font-size:.78rem;margin-top:.25rem">All inclusive · GST extra</div>
                  </div>
                  <span class="badge-soft" :class="trek.available_slots <= 4 ? 'clay' : 'green'">{{ trek.available_slots }} left</span>
                </div>

                <div class="slot-meter">
                  <div class="meter"><span :style="{ width: Math.min(100, ((trek.total_slots - trek.available_slots) / trek.total_slots) * 100) + '%' }"></span></div>
                  <div class="meter-copy"><span>{{ trek.total_slots - trek.available_slots }} booked</span><span>{{ trek.total_slots }} capacity</span></div>
                </div>

                <div v-if="canBook && isTrekker" class="mb-3">
                  <label class="form-label" for="seats">Travellers</label>
                  <select id="seats" class="form-select" v-model.number="seats">
                    <option v-for="n in maxSeats" :key="n" :value="n">{{ n }} {{ n === 1 ? 'person' : 'people' }}</option>
                  </select>
                </div>

                <div v-if="trek.my_booking && trek.my_booking.status === 'booked'" class="alert-soft info mb-2" style="font-size:.8rem">
                  <i class="bi bi-check-circle me-1"></i> You already hold {{ trek.my_booking.seats }} seat(s) on this trek.
                </div>

                <div class="booking-summary" v-if="canBook">
                  <div class="row-line"><span>{{ seats }} × {{ utils.currency(trek.price) }}</span><span>{{ utils.currency(total) }}</span></div>
                  <div class="row-line"><span>Permits & stays</span><span>Included</span></div>
                  <div class="row-line total"><span>Total payable</span><span>{{ utils.currency(total) }}</span></div>
                </div>

                <button class="btn btn-brand w-100 mt-3" :disabled="!canBook || bookingBusy || !isTrekker || (trek.my_booking && trek.my_booking.status === 'booked')" @click="book">
                  <span v-if="bookingBusy" class="spinner-border spinner-border-sm"></span>
                  <template v-else>
                    <i class="bi bi-ticket-perforated"></i>
                    {{ !user ? 'Sign in to book' : isTrekker ? (canBook ? 'Reserve my seat' : 'Unavailable') : 'Trekkers only' }}
                  </template>
                </button>
                <div class="panel-note">Free cancellation before departure. No hidden fees.</div>

                <div v-if="trek.staff" class="staff-mini">
                  <span class="avatar">{{ utils.initials(trek.staff.name) }}</span>
                  <div class="flex-grow-1">
                    <div class="name">{{ trek.staff.name }}</div>
                    <div class="role">Trek leader</div>
                  </div>
                  <i class="bi bi-patch-check-fill" style="color:var(--pine-500)"></i>
                </div>

                <div class="d-flex gap-2 mt-3">
                  <button class="btn btn-sm btn-outline-brand flex-grow-1" @click="share"><i class="bi bi-share"></i> Share</button>
                  <a class="btn btn-sm btn-outline-brand flex-grow-1" href="#/treks" @click.prevent="go('/treks')"><i class="bi bi-compass"></i> More treks</a>
                </div>
              </div>
            </aside>
          </div>

          <section v-if="isAdvanced" class="adv-field" aria-labelledby="adv-field-title">
            <header class="adv-field-head">
              <div>
                <span class="adv-index">Field frames</span>
                <h2 id="adv-field-title">The places<br/><em>between the passes.</em></h2>
              </div>
              <p>A visual field guide to the ground we cover — high passes at first light, the quiet forest belt, and still water where the day ends.</p>
            </header>
            <div class="adv-field-grid">
              <figure class="adv-field-lead">
                <img src="/static/img/advanced/field-hikers.jpg?v=20261208f" alt="A line of trekkers climbing a high mountain ridge" loading="lazy" decoding="async" />
                <figcaption><span>01 / The approach</span><span>Early starts, thin air</span></figcaption>
              </figure>
              <figure>
                <img src="/static/img/advanced/field-forest.jpg?v=20261208f" alt="Sunlight falling through a dense green forest" loading="lazy" decoding="async" />
                <figcaption><span>02 / The forest belt</span><span>Cool shade below the tree line</span></figcaption>
              </figure>
              <figure>
                <img src="/static/img/advanced/field-lake.jpg?v=20261208f" alt="A still alpine lake beneath rocky mountain peaks" loading="lazy" decoding="async" />
                <figcaption><span>03 / High camp</span><span>Still water, thinner air</span></figcaption>
              </figure>
            </div>
            <p class="adv-field-credit">Photography via Unsplash contributors · <a href="https://unsplash.com/license" target="_blank" rel="noopener noreferrer">Unsplash License</a></p>
          </section>

          <section class="section" v-if="related.length">
            <div class="section-head compact">
              <div><span class="eyebrow">Same neighbourhood</span><h2 class="display-md">Other treks you may like</h2></div>
            </div>
            <div class="trek-grid">
              <trek-card v-for="t in related" :key="t.id" :trek="t" />
            </div>
          </section>
        </div>
      </div>`,
  };

  const AboutView = {
    setup() {
      return { go: (to) => store.navigate(to) };
    },
    template: `
      <div class="about-page">
        <section class="section bg-paper-band">
          <div class="shell">
            <div class="row g-5 align-items-center">
              <div class="col-lg-6">
                <span class="eyebrow">Since 2013</span>
                <h1 class="display-xl mb-3">We are a trekking company<br/><em class="serif-italic">run by trekkers.</em></h1>
                <p class="lead-soft">Trailblaze began with three friends leading weekend hikes around Pune. Twelve years later we run a small, deliberate calendar of Himalayan and Western Ghats departures — still scouted personally, still capped at small groups.</p>
                <p class="lead-soft">Our management platform exists so that the people leading your trek spend their time on the mountain, not on spreadsheets.</p>
                <div class="d-flex gap-2 mt-4">
                  <a class="btn btn-brand" href="#/treks" @click.prevent="go('/treks')">See our treks</a>
                  <a class="btn btn-outline-brand" href="#/register" @click.prevent="go('/register')">Join Trailblaze</a>
                </div>
              </div>
              <div class="col-lg-6">
                <div class="band-visual" style="min-height:420px">
                  <svg viewBox="0 0 600 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <rect width="600" height="460" fill="#123f33"/>
                    <circle cx="420" cy="130" r="64" fill="#d9b26a" opacity=".85"/>
                    <path d="M0 320 L120 200 L230 290 L340 170 L460 290 L560 216 L600 240 L600 460 L0 460 Z" fill="#1b5745"/>
                    <path d="M0 380 L100 300 L210 356 L310 274 L430 362 L520 312 L600 350 L600 460 L0 460 Z" fill="#0d332a"/>
                    <g fill="#09251e"><path d="M80 400 L98 350 L116 400 Z"/><path d="M130 410 L148 360 L166 410 Z"/><path d="M460 404 L478 354 L496 404 Z"/></g>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="section">
          <div class="shell">
            <div class="section-head"><div><span class="eyebrow">What we stand for</span><h2 class="display-lg">Three promises we keep.</h2></div></div>
            <div class="feature-grid">
              <div class="feature-card">
                <div class="feature-icon"><i class="bi bi-shield-check"></i></div>
                <h3>Safety is not a feature</h3>
                <p>Every leader is wilderness-first-aid certified, carries oxygen and a satellite communicator, and files a route plan before departure.</p>
              </div>
              <div class="feature-card">
                <div class="feature-icon"><i class="bi bi-people"></i></div>
                <h3>Small by design</h3>
                <p>We cap groups at 12–25 depending on the route. Fewer people means quieter trails and a leader who knows your name.</p>
              </div>
              <div class="feature-card">
                <div class="feature-icon"><i class="bi bi-tree"></i></div>
                <h3>Local first</h3>
                <p>We hire local guides, cooks and homestays, and pay them above the regional average. The mountain community keeps the mountain.</p>
              </div>
            </div>
          </div>
        </section>

        <section class="section-tight pb-5">
          <div class="shell">
            <div class="cta-band">
              <div class="row align-items-center g-4 position-relative" style="z-index:2">
                <div class="col-lg-8"><h2 class="display-md mb-2" style="color:#fbf7ec">Questions before you commit?</h2><p style="color:rgba(245,240,227,.7);margin:0">Write to hello@trailblaze.in or call +91 80 4123 8890. A human replies within a working day.</p></div>
                <div class="col-lg-4 text-lg-end"><a class="btn btn-amber" href="mailto:hello@trailblaze.in"><i class="bi bi-envelope"></i> Talk to us</a></div>
              </div>
            </div>
          </div>
        </section>
      </div>`,
  };

  const NotFoundView = {
    setup() {
      return { go: (to) => store.navigate(to) };
    },
    template: `
      <div class="section not-found-page">
        <div class="shell">
          <h1 class="visually-hidden">Page not found</h1>
          <empty-state icon="signpost-2" title="This trail is not on the map" message="The page you followed does not exist. Head back to base camp and pick a route." />
          <div class="text-center"><button class="btn btn-brand" @click="go('/')">Back to home</button></div>
        </div>
      </div>`,
  };

  Object.assign(TMA.views = TMA.views || {}, {
    HomeView,
    TreksView,
    TrekDetailView,
    AboutView,
    NotFoundView,
  });
})();
