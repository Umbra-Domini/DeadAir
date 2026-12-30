// Drag, pinch, wheel zoom, and press-and-hold on the offline map.
(function (DA) {
  'use strict';
  const M = DA.map;
  M.attach = function (canvas, redraw) {
    const touches = new Map();
    let queued = false, hold = 0, start = null;
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = canvas.style.webkitUserSelect = canvas.style.webkitTouchCallout = 'none';
    const zoomAt = (px, py, k) => {
      const next = Math.max(0.05, Math.min(40, M.zoom * k));
      k = next / M.zoom; M.zoom = next;
      const r = canvas.getBoundingClientRect();
      const dx = px - r.left - r.width / 2, dy = py - r.top - r.height / 2;
      M.x = dx - (dx - M.x) * k; M.y = dy - (dy - M.y) * k;
    };
    const later = () => {
      if (!queued) requestAnimationFrame(() => { queued = false; redraw(); });
      queued = true;
    };
    const mid = () => {
      const [a, b] = [...touches.values()];
      return b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])] : [a[0], a[1], 0];
    };
    canvas.oncontextmenu = e => e.preventDefault();
    canvas.onpointerdown = e => {
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      clearTimeout(hold);
      if (touches.size > 1) return;
      start = [e.clientX, e.clientY];
      hold = setTimeout(() => {
        const r = canvas.getBoundingClientRect();
        const at = M.ready && M.pointAt(start[0] - r.left, start[1] - r.top);
        if (at && DA.places) DA.places.hold(at);
      }, 600);
    };
    canvas.onpointermove = e => {
      if (!touches.has(e.pointerId)) return;
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 8) clearTimeout(hold);
      const old = mid();
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      const now = mid();
      M.x += now[0] - old[0]; M.y += now[1] - old[1];
      if (old[2] && now[2]) zoomAt(now[0], now[1], now[2] / old[2]);
      later();
    };
    canvas.onpointerup = canvas.onpointercancel = e => { clearTimeout(hold); touches.delete(e.pointerId); };
    canvas.onwheel = e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.2 : 1 / 1.2); later(); };
  };
})(window.DA);
