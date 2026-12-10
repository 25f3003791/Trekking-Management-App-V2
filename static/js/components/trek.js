/* Trek-specific visual components: procedural covers and catalogue cards. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  const { utils } = TMA;

  const TrekCover = {
    props: {
      seed: { type: [Number, String], default: 1 },
      name: { type: String, default: "" },
    },
    setup(props) {
      const instance = Vue.getCurrentInstance();
      const uid = "cover" + (instance ? instance.uid : Math.random().toString(36).slice(2));
      const palette = Vue.computed(() => utils.coverPalette(props.seed));
      const variant = Vue.computed(() => Number(props.seed || 1) % 3);
      const advanced = Vue.computed(() => TMA.store.state.design === "advanced");
      const advancedCover = Vue.computed(() => utils.advancedCover(props.seed));
      return { uid, palette, variant, advanced, advancedCover };
    },
    template: `
      <img v-if="advanced" class="advanced-cover-img" :src="advancedCover" :alt="name || 'Trek landscape'" loading="lazy" decoding="async" />
      <svg v-else viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" :aria-label="name || 'Trek landscape'">
        <defs>
          <linearGradient :id="uid + '-sky'" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" :stop-color="palette.sky[0]" />
            <stop offset="100%" :stop-color="palette.sky[1]" />
          </linearGradient>
          <linearGradient :id="uid + '-haze'" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
          </linearGradient>
        </defs>

        <rect width="400" height="300" :fill="'url(#' + uid + '-sky)'" />
        <circle :cx="variant === 0 ? 300 : 110" cy="78" r="46" :fill="palette.sun" opacity="0.18" />
        <circle :cx="variant === 0 ? 300 : 110" cy="78" r="26" :fill="palette.sun" opacity="0.92" />

        <path v-if="variant === 2" d="M0 168 L70 120 L118 156 L176 96 L238 160 L300 118 L356 158 L400 132 L400 300 L0 300 Z" :fill="palette.far" opacity="0.62" />
        <path d="M0 196 L58 138 L106 178 L166 104 L226 172 L286 124 L346 176 L400 142 L400 300 L0 300 Z" :fill="palette.far" opacity="0.9" />
        <path d="M0 228 L54 184 L102 214 L158 152 L218 216 L278 174 L338 219 L400 188 L400 300 L0 300 Z" :fill="palette.mid" />
        <path d="M0 264 L42 232 L86 254 L132 214 L182 252 L242 220 L302 258 L352 228 L400 252 L400 300 L0 300 Z" :fill="palette.near" />
        <path d="M0 300 L0 282 L400 268 L400 300 Z" :fill="palette.near" />

        <g :fill="palette.near" opacity="0.95">
          <path v-for="i in 7" :key="i" :transform="'translate(' + (i * 58 - 20) + ', ' + (250 - (i % 3) * 8) + ')'" d="M0 22 L7 -4 L14 22 Z" />
        </g>
        <g stroke="#3c5a4c" stroke-width="1.2" fill="none" opacity="0.45">
          <path d="M70 66 q6 -5 12 0 q6 -5 12 0" />
          <path d="M250 52 q5 -4 10 0 q5 -4 10 0" />
        </g>
        <rect width="400" height="300" :fill="'url(#' + uid + '-haze)'" />
      </svg>`,
  };

  const TrekCard = {
    components: { TrekCover },
    props: { trek: { type: Object, required: true } },
    setup(props) {
      const slotsLabel = Vue.computed(() => {
        if (props.trek.available_slots <= 0) return "Sold out";
        if (props.trek.available_slots <= 4) return props.trek.available_slots + " seats left";
        return props.trek.available_slots + " seats";
      });
      const low = Vue.computed(() => props.trek.available_slots <= 4);
      const go = () => TMA.store.navigate("/treks/" + props.trek.id);
      return { utils, slotsLabel, low, go };
    },
    template: `
      <article class="trek-card">
        <a :href="'#/treks/' + trek.id" class="trek-cover" @click.prevent="go" :aria-label="trek.name">
          <trek-cover :seed="trek.cover_seed" :name="trek.name" />
          <div class="cover-badges">
            <status-badge value="difficulty" :kind="'difficulty'" v-if="false" />
            <span class="badge-soft" :class="utils.difficultyMeta(trek.difficulty).tone">
              <i class="bi" :class="'bi-' + utils.difficultyMeta(trek.difficulty).icon"></i>
              {{ utils.difficultyMeta(trek.difficulty).label }}
            </span>
            <span v-if="trek.status !== 'open'" class="badge-soft" :class="utils.trekStatusMeta(trek.status).tone">
              {{ utils.trekStatusMeta(trek.status).label }}
            </span>
          </div>
          <div class="cover-price">{{ utils.currency(trek.price) }} <span style="font-weight:400;opacity:.75">/ person</span></div>
          <div class="cover-slots" :class="{ low: low }">{{ slotsLabel }}</div>
        </a>
        <div class="trek-body">
          <div class="trek-loc"><i class="bi bi-geo-alt"></i>{{ trek.location }}</div>
          <h3 class="trek-title"><a :href="'#/treks/' + trek.id" @click.prevent="go">{{ trek.name }}</a></h3>
          <div class="trek-chips">
            <span class="chip"><i class="bi bi-calendar3"></i>{{ trek.duration_days }}D</span>
            <span class="chip"><i class="bi bi-signpost-split"></i>{{ trek.region || 'India' }}</span>
            <span class="rating ms-auto"><i class="bi bi-star-fill"></i>{{ (4.5 + (trek.id % 5) / 10).toFixed(1) }}</span>
          </div>
          <div class="trek-foot">
            <div class="trek-dates">
              <i class="bi bi-calendar-event me-1"></i>
              <strong>{{ utils.fmtDateRange(trek.start_date, trek.end_date) }}</strong>
            </div>
            <a class="link-arrow" :href="'#/treks/' + trek.id" @click.prevent="go">Details <i class="bi bi-arrow-right"></i></a>
          </div>
        </div>
      </article>`,
  };

  const TrekSkeletonGrid = {
    props: { count: { type: Number, default: 6 } },
    template: `
      <div class="trek-grid">
        <div v-for="i in count" :key="i" class="trek-card">
          <div class="skeleton" style="aspect-ratio:4/3;border-radius:0"></div>
          <div class="trek-body">
            <div class="skeleton mb-2" style="height:12px;width:45%"></div>
            <div class="skeleton mb-2" style="height:20px;width:80%"></div>
            <div class="skeleton" style="height:12px;width:60%"></div>
          </div>
        </div>
      </div>`,
  };

  Object.assign(TMA.components, { TrekCover, TrekCard, TrekSkeletonGrid });
})();
