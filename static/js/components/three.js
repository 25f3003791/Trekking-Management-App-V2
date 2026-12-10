/* Advanced-only 3D route relief. The Three.js module is imported lazily, so
   Simple Mode and non-WebGL browsers never pay for it. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  TMA.components = TMA.components || {};

  const RouteTerrain = {
    props: { trek: { type: Object, required: true } },
    setup(props) {
      const stage = Vue.ref(null);
      const loading = Vue.ref(false);
      const live = Vue.ref(false);
      let handle = null;
      let cancelled = false;

      const altitude = Vue.computed(() => {
        const d = String(props.trek.difficulty || "").toLowerCase();
        return d === "easy" ? 3200 : d === "hard" ? 4900 : 3900;
      });

      Vue.onMounted(() => {
        if (!("WebGLRenderingContext" in window)) return;
        loading.value = true;
        import("/static/js/three/scenes.js?v=20261208e")
          .then((mod) => {
            if (cancelled || !stage.value) return null;
            handle = mod.mountRoute(stage.value, {
              seed: props.trek.id || props.trek.cover_seed || 4,
              duration: props.trek.duration_days,
              difficulty: props.trek.difficulty,
            });
            live.value = !!handle;
            return null;
          })
          .catch(() => { /* CSS relief stays in place */ })
          .finally(() => { loading.value = false; });
      });

      Vue.onBeforeUnmount(() => {
        cancelled = true;
        if (handle) handle.destroy();
        handle = null;
      });

      return { stage, loading, live, altitude };
    },
    template: `
      <section class="adv-route3d" aria-labelledby="route3d-title">
        <div class="adv-route3d-head">
          <div>
            <span class="adv-index">Geographic study · {{ trek.region || trek.location }}</span>
            <h2 id="route3d-title">The route, <em>in relief.</em></h2>
          </div>
          <p>An interactive reading of the terrain — <span class="adv-route3d-hint">drag to orbit</span>.</p>
        </div>

        <div class="adv-route3d-stage" ref="stage" :class="{ 'is-live': live, 'is-loading': loading }">
          <div class="adv-route3d-fallback" aria-hidden="true">
            <svg viewBox="0 0 900 420" preserveAspectRatio="none">
              <defs>
                <linearGradient id="routeFallbackSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#123c35"/>
                  <stop offset=".6" stop-color="#0b241d"/>
                  <stop offset="1" stop-color="#06120e"/>
                </linearGradient>
                <linearGradient id="routeFallbackRidge" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stop-color="#0c2d25"/>
                  <stop offset=".48" stop-color="#2c6b5a"/>
                  <stop offset="1" stop-color="#0b2720"/>
                </linearGradient>
                <radialGradient id="routeFallbackSun" cx=".28" cy=".38" r=".5">
                  <stop offset="0" stop-color="#ffd9a1" stop-opacity=".85"/>
                  <stop offset="1" stop-color="#ff9a52" stop-opacity="0"/>
                </radialGradient>
              </defs>
              <rect width="900" height="420" fill="url(#routeFallbackSky)"/>
              <circle cx="230" cy="155" r="160" fill="url(#routeFallbackSun)"/>
              <path d="M0 340 L110 210 L190 290 L310 150 L415 285 L520 190 L635 305 L740 200 L900 330 L900 420 L0 420 Z" fill="url(#routeFallbackRidge)"/>
              <path d="M0 375 L160 265 L260 330 L390 220 L500 330 L650 250 L790 330 L900 285 L900 420 L0 420 Z" fill="#071a14"/>
              <path d="M70 345 C 210 330, 255 240, 365 245 S 520 265, 590 190 S 760 170, 845 245" fill="none" stroke="#ffbe72" stroke-width="2.5" stroke-dasharray="7 6"/>
              <g fill="#ffd7a1">
                <circle cx="70" cy="345" r="3.5"/><circle cx="365" cy="245" r="3.5"/>
                <circle cx="590" cy="190" r="3.5"/><circle cx="845" cy="245" r="3.5"/>
              </g>
            </svg>
          </div>

          <div v-if="loading" class="adv-route3d-loading">
            <span class="adv-route3d-spinner" aria-hidden="true"></span>
            Building the relief…
          </div>

          <div class="adv-route3d-hud">
            <span><i class="bi bi-triangle"></i> High point ≈ {{ altitude.toLocaleString() }} m</span>
            <span><i class="bi bi-clock"></i> {{ trek.duration_days }} days</span>
            <span><i class="bi bi-geo"></i> {{ trek.location }}</span>
          </div>

          <div class="adv-route3d-legend" aria-hidden="true">
            <span><i class="dot dot-route"></i> Route</span>
            <span><i class="dot dot-camp"></i> High camp</span>
            <span class="adv-route3d-compass">N <i class="bi bi-caret-up-fill"></i></span>
          </div>
        </div>
      </section>`,
  };

  TMA.components.RouteTerrain = RouteTerrain;
})();
