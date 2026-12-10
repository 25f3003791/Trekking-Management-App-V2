/* Lazy entrance for the four-state WebGL atmosphere. The CSS scene is always
   present, so the page is complete before this file resolves. WebGL, network
   or module failures simply leave that art-directed CSS fallback in place. */
(function () {
  "use strict";

  const root = document.documentElement;
  const host = document.getElementById("trail-ambient");
  if (!host) return;

  function syncRoute() {
    const raw = (location.hash || "#/").replace(/^#/, "") || "/";
    const path = raw.split("?")[0] || "/";
    root.dataset.ambientRoute = path === "/" ? "home" : "inner";
  }
  syncRoute();
  window.addEventListener("hashchange", syncRoute, { passive: true });

  function webglAvailable() {
    try {
      const probe = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (probe.getContext("webgl2") || probe.getContext("webgl")));
    } catch (err) {
      return false;
    }
  }

  if (!webglAvailable()) {
    host.classList.add("ambient-fallback");
    return;
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    import("/static/js/three/ambient-scene.js?v=20261209i")
      .then((mod) => mod.mountTrailAmbient(host))
      .catch(() => {
        root.classList.remove("ambient-live");
        host.classList.add("ambient-fallback");
      });
  }

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(start, { timeout: 1100 });
  } else {
    window.setTimeout(start, 360);
  }
})();
