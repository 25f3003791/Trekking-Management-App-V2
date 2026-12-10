/* Persistent design-mode + theme switcher. One control, available on every route. */
(function () {
  "use strict";

  const TMA = (window.TMA = window.TMA || {});
  const { store } = TMA;

  const DesignSwitcher = {
    setup() {
      const state = store.state;
      const setDesign = store.setDesign;
      const toggleTheme = store.toggleTheme;
      const choose = (mode) => {
        setDesign(mode);
        const label = mode === "advanced" ? "Advanced experience enabled." : "Simple experience restored.";
        if (TMA.store && TMA.store.toast) window.setTimeout(() => store.toast(label, "info"), 220);
      };
      const swapTheme = () => {
        const next = state.theme === "dark" ? "light" : "dark";
        toggleTheme();
        window.setTimeout(() => store.toast(next === "dark" ? "Night trail enabled." : "Daylight trail enabled.", "info"), 220);
      };
      return { state, choose, swapTheme };
    },
    template: `
      <teleport to="body">
        <div class="experience-dock" role="group" aria-label="Experience and appearance">
          <span class="dock-kicker">Experience</span>
          <div class="dock-modes" role="group" aria-label="Design mode">
            <button type="button" class="dock-mode" :class="{ active: state.design === 'simple' }"
                    :aria-pressed="state.design === 'simple'" @click="choose('simple')" title="Original Trailblaze interface">
              <i class="bi bi-layout-text-window-reverse" aria-hidden="true"></i><span>Simple</span>
            </button>
            <button type="button" class="dock-mode" :class="{ active: state.design === 'advanced' }"
                    :aria-pressed="state.design === 'advanced'" @click="choose('advanced')" title="Immersive expedition interface">
              <i class="bi bi-stars" aria-hidden="true"></i><span>Advanced</span>
            </button>
          </div>
          <span class="dock-rule" aria-hidden="true"></span>
          <button type="button" class="dock-theme" @click="swapTheme"
                  :aria-label="state.theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance'"
                  :title="state.theme === 'dark' ? 'Switch to light' : 'Switch to dark'">
            <i class="bi" :class="state.theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'" aria-hidden="true"></i>
          </button>
          <span class="dock-state" aria-hidden="true">{{ state.theme === 'dark' ? 'Night' : 'Day' }}</span>
        </div>
      </teleport>`,
  };

  Object.assign(TMA.components = TMA.components || {}, { DesignSwitcher });
})();
