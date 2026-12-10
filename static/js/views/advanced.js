/* Advanced experience: a cinematic, editorial front door. Shares all APIs and state. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  TMA.views = TMA.views || {};
  const { api, store, utils } = TMA;

  const AdvancedHomeView = {
    setup() {
      const landing = Vue.ref(null);
      const treks = Vue.ref([]);
      const loading = Vue.ref(true);
      const hero = Vue.ref(null);
      const art = Vue.ref(null);
      const counters = Vue.reactive({ routes: 0, trekkers: 0 });
      let frame = 0;
      let cleanup = [];

      const reduced = () =>
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const animateCount = (target, key) => {
        if (reduced()) { counters[key] = target; return; }
        const start = performance.now();
        const duration = 1100;
        const tick = (now) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          counters[key] = Math.round(target * eased);
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      };

      const load = async () => {
        loading.value = true;
        try {
          const [statsRes, treksRes] = await Promise.all([
            api.treks.landing(),
            api.treks.list({ available: 1, sort: "date", per_page: 6 }),
          ]);
          landing.value = statsRes.data;
          treks.value = treksRes.data || [];
          animateCount(landing.value.total_treks || 0, "routes");
          animateCount(landing.value.participants || 0, "trekkers");
        } catch (err) {
          store.toast(err.message, "error");
        } finally {
          loading.value = false;
        }
      };

      const nextTrek = Vue.computed(() => treks.value[0] || null);
      const isAuthed = Vue.computed(() => !!store.state.auth.user);
      const go = (to) => store.navigate(to);

      Vue.onMounted(() => {
        load();
        if (reduced()) return;
        const onMove = (event) => {
          if (!hero.value) return;
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            const rect = hero.value.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width - 0.5;
            const y = (event.clientY - rect.top) / rect.height - 0.5;
            hero.value.style.setProperty("--hx", x.toFixed(3));
            hero.value.style.setProperty("--hy", y.toFixed(3));
          });
        };
        const onScroll = () => {
          if (!hero.value || !art.value) return;
          const y = Math.min(180, window.scrollY * 0.18);
          art.value.style.transform = `translate3d(0, ${y}px, 0) scale(1.06)`;
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("scroll", onScroll, { passive: true });
        cleanup.push(() => window.removeEventListener("pointermove", onMove));
        cleanup.push(() => window.removeEventListener("scroll", onScroll));
      });
      Vue.onBeforeUnmount(() => {
        cancelAnimationFrame(frame);
        cleanup.forEach((fn) => fn());
      });

      return { landing, treks, loading, counters, nextTrek, isAuthed, go, utils, hero, art };
    },
    template: `
      <div class="adv-home">
        <section class="adv-hero" ref="hero">
          <div class="adv-hero-art" ref="art" aria-hidden="true">
            <img src="/static/img/advanced/hero-expedition.jpg?v=20261209a" alt="" />
          </div>
          <div class="adv-hero-wash" aria-hidden="true"></div>
          <div class="adv-hero-grain" aria-hidden="true"></div>
          <div class="adv-rail adv-rail-left" aria-hidden="true"><span>28° 35′ N</span><i></i><span>77° 12′ E</span></div>
          <div class="adv-rail adv-rail-right" aria-hidden="true"><span>ALT. 4,270 M</span><i></i><span>EST. 2012</span></div>

          <div class="shell-wide adv-hero-shell">
            <div class="adv-hero-grid">
              <div class="adv-hero-copy">
                <div class="adv-overline adv-rise" style="--d:.05s"><span>01</span> Indian Himalaya &amp; Western Ghats</div>
                <h1 class="adv-rise" style="--d:.12s">Go where<br/>the air is <em>thin.</em></h1>
                <p class="adv-hero-lede adv-rise" style="--d:.2s">
                  Small teams. Certified leaders. Routes scouted long before they are sold.
                  This is the quiet, careful way to walk the high country.
                </p>
                <div class="adv-hero-actions adv-rise" style="--d:.28s">
                  <a class="adv-btn adv-btn-gold" style="color:#14251b" href="#/treks" @click.prevent="go('/treks')">
                    Explore the collection <i class="bi bi-arrow-up-right"></i>
                  </a>
                  <a v-if="!isAuthed" class="adv-btn adv-btn-ghost" href="#/register" @click.prevent="go('/register')">Join the next departure</a>
                  <a v-else class="adv-btn adv-btn-ghost" href="#/app/bookings" @click.prevent="go('/app/bookings')">Your journeys</a>
                </div>
                <div class="adv-hero-note adv-rise" style="--d:.36s">
                  <span class="adv-avatars" style="gap:0"><span style="width:32px;height:32px;font-size:.62rem;background:#8a5a36;color:#fffaf0;border-color:rgba(255,248,232,.6)">RS</span><span style="width:32px;height:32px;font-size:.62rem;background:#2e5b45;color:#fffaf0;border-color:rgba(255,248,232,.6)">AV</span><span style="width:32px;height:32px;font-size:.62rem;background:#315c5a;color:#fffaf0;border-color:rgba(255,248,232,.6)">IM</span></span>
                  <span><strong>4.8 / 5</strong> from 640 trekkers who came back different.</span>
                </div>
              </div>

              <aside v-if="nextTrek" class="adv-next-card adv-rise" style="--d:.32s">
                <div class="adv-next-top"><span>Next departure</span><span>{{ utils.fmtDateShort(nextTrek.start_date) }}</span></div>
                <div class="adv-next-image">
                  <img :src="utils.advancedCover(nextTrek.cover_seed)" :alt="nextTrek.name" />
                  <span class="adv-next-seats">{{ nextTrek.available_slots }} seats</span>
                </div>
                <div class="adv-next-body">
                  <div class="adv-next-place"><i class="bi bi-geo-alt"></i>{{ nextTrek.location }}</div>
                  <h2>{{ nextTrek.name }}</h2>
                  <div class="adv-next-meta">
                    <span>{{ nextTrek.duration_days }} days</span>
                    <span>{{ utils.difficultyMeta(nextTrek.difficulty).label }}</span>
                    <span>{{ utils.currency(nextTrek.price) }}</span>
                  </div>
                  <button type="button" class="adv-next-link" @click="go('/treks/' + nextTrek.id)">
                    View expedition <i class="bi bi-arrow-right"></i>
                  </button>
                </div>
              </aside>
            </div>

            <div class="adv-hero-foot">
              <div class="adv-scroll-cue"><span></span> Scroll to the trailhead</div>
              <div class="adv-hero-mini">
                <div><strong>{{ counters.routes || '—' }}</strong><span>Live routes</span></div>
                <div><strong>{{ counters.trekkers || '—' }}</strong><span>Trekkers hosted</span></div>
                <div><strong>1 : 6</strong><span>Leader ratio</span></div>
              </div>
            </div>
          </div>
          <div class="adv-hero-horizon" aria-hidden="true"></div>
        </section>

        <div class="adv-marquee" aria-hidden="true">
          <div class="adv-marquee-track">
            <span>Himalayan high passes</span><i>✦</i><span>Western Ghats monsoons</span><i>✦</i>
            <span>Certified wilderness leaders</span><i>✦</i><span>Small groups, always</span><i>✦</i>
            <span>Himalayan high passes</span><i>✦</i><span>Western Ghats monsoons</span><i>✦</i>
            <span>Certified wilderness leaders</span><i>✦</i><span>Small groups, always</span><i>✦</i>
          </div>
        </div>

        <section class="adv-section adv-collection">
          <div class="shell-wide">
            <header class="adv-section-head">
              <div>
                <span class="adv-index">02 / The collection</span>
                <h2>Six trails.<br/><em>One horizon.</em></h2>
              </div>
              <div class="adv-head-aside">
                <p>Every departure is led by a Trailblaze leader, capped at twelve walkers and priced without surprises at base camp.</p>
                <a class="adv-text-link" href="#/treks" @click.prevent="go('/treks')">Browse all {{ landing ? landing.total_treks : '—' }} routes <i class="bi bi-arrow-right"></i></a>
              </div>
            </header>

            <trek-skeleton-grid v-if="loading" :count="3" />
            <div v-else-if="treks.length" class="adv-trek-grid">
              <trek-card v-for="(trek, i) in treks" :key="trek.id" :trek="trek" :style="'--i:' + i" />
            </div>
            <empty-state v-else icon="compass" title="New routes are being scouted" message="Our team is mapping the next season. Check back shortly." />
          </div>
        </section>

        <section class="adv-story">
          <div class="adv-story-media">
            <img src="/static/img/advanced/trek-snow.jpg?v=20261208f" alt="Snow-covered high pass at first light" loading="lazy" />
            <div class="adv-story-caption"><span>Field note 014</span><span>Kedarkantha · 3,810 m</span></div>
          </div>
          <div class="adv-story-copy">
            <span class="adv-index">03 / Field notes</span>
            <h2>We plan the boring parts.<br/><em>The mountain does the rest.</em></h2>
            <p>
              Permits filed early. Ratios kept small. Leaders paid properly. A plan B for the pass
              that closes overnight. The romance of the trail is built on unromantic preparation.
            </p>
            <p>
              We have walked these routes in every season. That is why we can tell you, honestly,
              which one is right for your legs and your head — and which one can wait a year.
            </p>
            <div class="adv-facts">
              <div><strong>12</strong><span>years guiding</span></div>
              <div><strong>180+</strong><span>departures</span></div>
              <div><strong>0</strong><span>summits forced</span></div>
            </div>
            <a class="adv-text-link" href="#/about" @click.prevent="go('/about')">Read our safety philosophy <i class="bi bi-arrow-right"></i></a>
          </div>
        </section>

        <section class="adv-acts">
          <div class="shell-wide">
            <header class="adv-section-head adv-section-head-tight">
              <div>
                <span class="adv-index">04 / How it works</span>
                <h2>Three steps<br/><em>to the trailhead.</em></h2>
              </div>
            </header>
            <div class="adv-act-grid">
              <article class="adv-act">
                <span class="adv-act-number">01</span>
                <i class="bi bi-binoculars"></i>
                <h3>Find your route</h3>
                <p>Filter by difficulty, altitude, season and budget. Real seat counts, not a waitlist.</p>
              </article>
              <article class="adv-act">
                <span class="adv-act-number">02</span>
                <i class="bi bi-ticket-perforated"></i>
                <h3>Reserve your seat</h3>
                <p>A minute to book. Instant confirmation, a clear packing brief and one named leader.</p>
              </article>
              <article class="adv-act">
                <span class="adv-act-number">03</span>
                <i class="bi bi-backpack"></i>
                <h3>Show up and walk</h3>
                <p>Meeting points, permits, stays and weather calls are handled before you reach base camp.</p>
              </article>
            </div>
          </div>
        </section>

        <section class="adv-manifesto">
          <div class="shell">
            <span class="adv-index">05 / The Trailblaze standard</span>
            <blockquote>“The best view comes after the hardest climb. The climb should never be careless.”</blockquote>
            <div class="adv-manifesto-foot">
              <span>Aarav Menon · Founder &amp; lead guide</span>
              <span class="adv-signature">Trailblaze</span>
            </div>
          </div>
        </section>

        <section class="adv-cta">
          <img src="/static/img/advanced/hero-expedition.jpg?v=20261209a" alt="" aria-hidden="true" loading="lazy" />
          <div class="adv-cta-wash"></div>
          <div class="shell adv-cta-inner">
            <span class="adv-index">The next story is yours</span>
            <h2>The trail is already<br/><em>out there.</em></h2>
            <p>Create a free account, save your details once, and book your first departure in under a minute.</p>
            <div class="adv-hero-actions">
              <a class="adv-btn adv-btn-gold" href="#/register" @click.prevent="go('/register')">Start trekking <i class="bi bi-arrow-up-right"></i></a>
              <a class="adv-btn adv-btn-ghost" href="#/treks" @click.prevent="go('/treks')">See all departures</a>
            </div>
          </div>
        </section>
      </div>`,
  };

  TMA.views.AdvancedHomeView = AdvancedHomeView;
})();
