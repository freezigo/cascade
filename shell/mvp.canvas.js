// Cascade — the workflow canvas (session 167, build 83).
//
// HIS ANSWERS, 5 Dec 2026:
//   - the builder is a canvas only
//   - boxes are placed by hand; arrows curve where he drags them
//   - only the computer edits the drawing; a phone views it, and its owner can
//     still tap a step to change its title, its doer or its due rule
//
// THIS FILE DRAWS AND MOVES, AND DECIDES NOTHING ABOUT A WORKFLOW. What an
// arrow may mean, which steps may still change, and what a change does are the
// builder's (`mvp.flow.js`) and the rules' (`flow.js`). The canvas asks the
// builder through `opts` every time, so the two can never disagree.
//
// Boxes are HTML, arrows are one SVG underneath them, both inside one layer
// moved by a single transform. Pan by dragging the empty canvas, zoom with the
// wheel (it zooms into whatever is under the pointer) or with two fingers.

const v = new URL(import.meta.url).search;
const { el, button } = await import(`./mvp.paint.js${v}`);
const F = await import(`./flow.js${v}`);

const NS = "http://www.w3.org/2000/svg";
const SNAP = 8;
const MIN_K = 0.35, MAX_K = 2.2;

const svg = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, String(val));
  return n;
};

/** Where a line from a box's centre towards `p` leaves the box. */
function edgePoint(box, p) {
  const cx = box.x + F.BOX_W / 2, cy = box.y + F.BOX_H / 2;
  const dx = p.x - cx, dy = p.y - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const sx = (F.BOX_W / 2 + 4) / Math.abs(dx || 1e-9);
  const sy = (F.BOX_H / 2 + 4) / Math.abs(dy || 1e-9);
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

/**
 * ONE ARROW'S PATH. The curve is a quadratic through the point the owner
 * dragged its middle to (`bend`, an offset from the straight midpoint). An
 * arrow that goes back round a loop and has never been bent is bowed by
 * default, so it never lies on top of the arrow coming the other way.
 */
export function geometry(fromBox, toBox, bend, cycle) {
  const ca = { x: fromBox.x + F.BOX_W / 2, y: fromBox.y + F.BOX_H / 2 };
  const cb = { x: toBox.x + F.BOX_W / 2, y: toBox.y + F.BOX_H / 2 };
  let b = bend;
  if (!b && cycle) {
    const len = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1;
    b = [((cb.y - ca.y) / len) * 56, (-(cb.x - ca.x) / len) * 56];
  }
  const mid = { x: (ca.x + cb.x) / 2 + (b?.[0] ?? 0), y: (ca.y + cb.y) / 2 + (b?.[1] ?? 0) };
  const a = edgePoint(fromBox, b ? mid : cb);
  const z = edgePoint(toBox, b ? mid : ca);
  // The control point that makes the curve pass through `mid` at its halfway.
  const q = { x: 2 * mid.x - (a.x + z.x) / 2, y: 2 * mid.y - (a.y + z.y) / 2 };
  return {
    d: b ? `M${a.x},${a.y} Q${q.x},${q.y} ${z.x},${z.y}` : `M${a.x},${a.y} L${z.x},${z.y}`,
    mid,
    straightMid: { x: (ca.x + cb.x) / 2, y: (ca.y + cb.y) / 2 },
  };
}

export function mountCanvas(host, opts) {
  host.innerHTML = "";
  const wrap = el("div", "cv");
  const layer = el("div", "cv-layer");
  const lines = svg("svg", { class: "cv-lines", width: 1, height: 1 });
  const defs = svg("defs");
  for (const [id, cls] of [["cv-head", "cv-head"], ["cv-head-on", "cv-head cv-head-on"], ["cv-head-dim", "cv-head cv-head-dim"]]) {
    // In canvas units, so a bold arrow does not grow a bigger head.
    const m = svg("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse" });
    m.appendChild(svg("path", { d: "M0,0 L10,5 L0,10 z", class: cls }));
    defs.appendChild(m);
  }
  lines.appendChild(defs);
  const arrowsG = svg("g");
  const ghost = svg("path", { class: "cv-ghost", d: "" });
  lines.append(arrowsG, ghost);
  const boxes = el("div", "cv-boxes");
  const labels = el("div", "cv-labels");
  layer.append(lines, labels, boxes);
  const zoom = el("div", "cv-zoom");
  zoom.append(
    button("cv-z", "+", () => zoomBy(1.2)),
    button("cv-z", "−", () => zoomBy(1 / 1.2)),
    button("cv-z", "⤢", () => fit()),
  );
  const menu = el("div", "cv-menu");
  menu.style.display = "none";
  wrap.append(layer, zoom, menu);
  host.appendChild(wrap);

  let tx = 0, ty = 0, k = 1;
  let sel = null;
  // The bend dot being dragged. Redrawing the arrows must keep this very
  // element, because it holds the pointer; a new one would drop the drag.
  let dragging = null;
  const editable = () => Boolean(opts.canLayout());

  function apply() {
    layer.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
  }
  function toWorld(cx, cy) {
    const r = wrap.getBoundingClientRect();
    return { x: (cx - r.left - tx) / k, y: (cy - r.top - ty) / k };
  }
  function zoomAt(cx, cy, factor) {
    const r = wrap.getBoundingClientRect();
    const nk = Math.max(MIN_K, Math.min(MAX_K, k * factor));
    const px = cx - r.left, py = cy - r.top;
    tx = px - ((px - tx) * nk) / k;
    ty = py - ((py - ty) * nk) / k;
    k = nk;
    apply();
  }
  function zoomBy(f) {
    const r = wrap.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, f);
  }

  /** Every box in view, with a margin, and never larger than life. */
  function fit() {
    const steps = opts.getSteps();
    const r = wrap.getBoundingClientRect();
    if (!steps.length || !r.width) { tx = 20; ty = 20; k = 1; apply(); return; }
    const xs = steps.map((s) => s.box_x), ys = steps.map((s) => s.box_y);
    const minX = Math.min(...xs) - 30, minY = Math.min(...ys) - 30;
    const maxX = Math.max(...xs) + F.BOX_W + 30, maxY = Math.max(...ys) + F.BOX_H + 30;
    k = Math.max(MIN_K, Math.min(1, r.width / (maxX - minX), r.height / (maxY - minY)));
    tx = (r.width - (maxX - minX) * k) / 2 - minX * k;
    ty = (r.height - (maxY - minY) * k) / 2 - minY * k;
    apply();
  }

  const boxOf = (s) => ({ x: s.box_x, y: s.box_y });

  // ------------------------------------------------------------- drawing

  function draw() {
    const steps = opts.getSteps();
    const byKey = new Map(steps.map((s) => [s.key, s]));
    boxes.innerHTML = "";
    labels.innerHTML = "";
    for (const s of steps) boxes.appendChild(boxEl(s));
    drawArrows(steps, byKey);
  }

  function drawArrows(steps, byKey) {
    arrowsG.innerHTML = "";
    // Taking the dragged dot out of the page would end its drag (a removed
    // element loses its pointer capture), so it alone stays.
    for (const n of [...labels.children]) if (n !== dragging) n.remove();
    let maxX = 0, maxY = 0;
    for (const s of steps) { maxX = Math.max(maxX, s.box_x + F.BOX_W + 200); maxY = Math.max(maxY, s.box_y + F.BOX_H + 200); }
    lines.setAttribute("width", String(maxX));
    lines.setAttribute("height", String(maxY));
    for (const a of F.arrowsOf(steps)) {
      const from = byKey.get(a.from), to = byKey.get(a.to);
      if (!from || !to) continue;
      const g = geometry(boxOf(from), boxOf(to), a.bend, a.cycle);
      const look = opts.arrowLook?.(a, from, to) ?? "";
      const picked = sel?.type === "arrow" && sel.to === a.to && sel.index === a.index;
      const cls = `cv-arrow ${look ? `cv-arrow-${look}` : ""} ${a.on !== "done" || a.answer ? "cv-arrow-cond" : ""} ${picked ? "cv-arrow-picked" : ""}`;
      const head = look === "on" ? "cv-head-on" : look === "dim" ? "cv-head-dim" : "cv-head";
      const path = svg("path", { d: g.d, class: cls, "marker-end": `url(#${head})` });
      const hit = svg("path", { d: g.d, class: "cv-hit" });
      hit.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        pick({ type: "arrow", to: a.to, index: a.index });
      });
      arrowsG.append(path, hit);
      const words = F.arrowWords(a, steps);
      if (words) {
        const tag = el("div", `cv-tag ${look ? `cv-tag-${look}` : ""}`, words);
        tag.style.left = `${g.mid.x}px`;
        // Lifted clear of the bend dot while the arrow is picked.
        tag.style.top = `${picked && editable() ? g.mid.y - 18 : g.mid.y}px`;
        tag.addEventListener("pointerdown", (e) => { e.stopPropagation(); pick({ type: "arrow", to: a.to, index: a.index }); });
        labels.appendChild(tag);
      }
      if (picked && editable()) {
        if (dragging) {
          dragging.style.left = `${g.mid.x}px`;
          dragging.style.top = `${g.mid.y}px`;
        } else labels.appendChild(bendDot(a, g));
      }
    }
  }

  /** The dot in the middle of a picked arrow: drag to curve, double-click to straighten. */
  function bendDot(a, g) {
    const dot = el("div", "cv-bend");
    dot.title = "Drag to curve. Double-click to straighten.";
    dot.style.left = `${g.mid.x}px`;
    dot.style.top = `${g.mid.y}px`;
    dot.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      e.preventDefault();
      dot.setPointerCapture(e.pointerId);
      dragging = dot;
      const move = (ev) => {
        const p = toWorld(ev.clientX, ev.clientY);
        const w = waitOf(a);
        if (!w) return;
        w.bend = [Math.round(p.x - g.straightMid.x), Math.round(p.y - g.straightMid.y)];
        const steps = opts.getSteps();
        drawArrows(steps, new Map(steps.map((s) => [s.key, s])));
      };
      const up = () => {
        dot.removeEventListener("pointermove", move);
        dot.removeEventListener("pointerup", up);
        dragging = null;
        opts.onChange("bend");
      };
      dot.addEventListener("pointermove", move);
      dot.addEventListener("pointerup", up);
    });
    dot.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      const w = waitOf(a);
      if (w) delete w.bend;
      opts.onChange("bend");
      draw();
    });
    return dot;
  }

  const waitOf = (a) => opts.getSteps().find((s) => s.key === a.to)?.waits?.[a.index] ?? null;

  function boxEl(s) {
    const look = opts.stepLook?.(s) ?? "";
    const picked = sel?.type === "step" && sel.key === s.key;
    const b = el("div", `cv-box ${look ? `cv-${look}` : ""} ${picked ? "cv-picked" : ""}`);
    b.style.left = `${s.box_x}px`;
    b.style.top = `${s.box_y}px`;
    b.style.width = `${F.BOX_W}px`;
    b.style.height = `${F.BOX_H}px`;
    b.dataset.key = s.key;
    const title = el("div", "cv-box-title", (s.state === "done" ? "✓ " : "") + (s.title || "Untitled step"));
    const sub = el("div", "cv-box-sub", opts.stepSub?.(s) ?? "");
    b.append(title, sub);
    if (s.repeat_unit) b.appendChild(el("span", "cv-badge", "↻"));
    if (s.question) b.appendChild(el("span", "cv-badge cv-badge-q", "?"));
    b.addEventListener("pointerdown", (e) => startBoxDrag(e, s, b));
    if (editable() && opts.canConnectFrom(s)) {
      const handle = el("div", "cv-handle");
      handle.title = "Drag to another step to draw an arrow";
      handle.addEventListener("pointerdown", (e) => startConnect(e, s));
      b.appendChild(handle);
    }
    return b;
  }

  // ------------------------------------------------------------ pointers

  function pick(next) {
    sel = next;
    closeMenu();
    draw();
    opts.onSelect(sel);
  }

  function startBoxDrag(e, s, b) {
    // A PHONE MOVES NOTHING, his answer. The press goes on to the canvas, so a
    // drag that starts on a box still pans, and a tap picks the step there.
    if (!editable()) return;
    e.stopPropagation();
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const start = toWorld(e.clientX, e.clientY);
    const x0 = s.box_x, y0 = s.box_y;
    let moved = false;
    b.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const p = toWorld(ev.clientX, ev.clientY);
      const dx = p.x - start.x, dy = p.y - start.y;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      s.box_x = Math.round((x0 + dx) / SNAP) * SNAP;
      s.box_y = Math.round((y0 + dy) / SNAP) * SNAP;
      b.style.left = `${s.box_x}px`;
      b.style.top = `${s.box_y}px`;
      const steps = opts.getSteps();
      drawArrows(steps, new Map(steps.map((x) => [x.key, x])));
    };
    const up = () => {
      b.removeEventListener("pointermove", move);
      b.removeEventListener("pointerup", up);
      if (moved) opts.onChange("move");
      else pick({ type: "step", key: s.key });
    };
    b.addEventListener("pointermove", move);
    b.addEventListener("pointerup", up);
  }

  function startConnect(e, from) {
    e.stopPropagation();
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const a = { x: from.box_x + F.BOX_W, y: from.box_y + F.BOX_H / 2 };
    const move = (ev) => {
      const p = toWorld(ev.clientX, ev.clientY);
      ghost.setAttribute("d", `M${a.x},${a.y} L${p.x},${p.y}`);
    };
    const up = (ev) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      ghost.setAttribute("d", "");
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".cv-box");
      const to = under && opts.getSteps().find((s) => s.key === under.dataset.key);
      if (!to || to.key === from.key) return;
      openMenu(ev.clientX, ev.clientY, opts.connectOptions(from, to));
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  }

  // Panning and pinching the empty canvas, on every device.
  const pts = new Map();
  let pinch = null;
  wrap.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".cv-zoom, .cv-menu")) return;
    closeMenu();
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    wrap.setPointerCapture(e.pointerId);
    if (pts.size === 1) {
      wrap.dataset.tap = `${e.clientX},${e.clientY}`;
      wrap.dataset.tapBox = e.target.closest?.(".cv-box")?.dataset.key ?? "";
    }
    if (pts.size === 2) {
      const [p, q] = [...pts.values()];
      pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), k };
    }
  });
  wrap.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    const was = pts.get(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch) {
      const [p, q] = [...pts.values()];
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      zoomAt((p.x + q.x) / 2, (p.y + q.y) / 2, (pinch.k * (d / pinch.d)) / k);
      return;
    }
    tx += e.clientX - was.x;
    ty += e.clientY - was.y;
    apply();
  });
  const release = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    const tap = wrap.dataset.tap;
    if (tap && pts.size === 0) {
      const [x, y] = tap.split(",").map(Number);
      const box = wrap.dataset.tapBox;
      if (Math.hypot(e.clientX - x, e.clientY - y) < 6) {
        if (box) pick({ type: "step", key: box });
        else if (sel) pick(null);
      }
    }
    delete wrap.dataset.tap;
    delete wrap.dataset.tapBox;
  };
  wrap.addEventListener("pointerup", release);
  wrap.addEventListener("pointercancel", release);
  wrap.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  wrap.addEventListener("dblclick", (e) => {
    if (!editable() || e.target.closest(".cv-box, .cv-zoom, .cv-menu, .cv-tag, .cv-bend")) return;
    const p = toWorld(e.clientX, e.clientY);
    opts.onAddAt?.(Math.round((p.x - F.BOX_W / 2) / SNAP) * SNAP, Math.round((p.y - F.BOX_H / 2) / SNAP) * SNAP);
  });

  // THE DELETE KEY, on the computer, for whatever is picked. Never while a
  // field has the caret: there Delete deletes a letter.
  const onKey = (e) => {
    if (e.key === "Escape") { closeMenu(); return; }
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    const t = document.activeElement;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (!sel || !editable() || !host.isConnected) return;
    e.preventDefault();
    opts.onDelete(sel);
  };
  document.addEventListener("keydown", onKey);

  // ---------------------------------------------------------------- menu

  /** The menu that opens where an arrow was dropped: what does it mean? */
  function openMenu(cx, cy, choices) {
    const r = wrap.getBoundingClientRect();
    menu.innerHTML = "";
    menu.appendChild(el("div", "cv-menu-head", "This arrow means"));
    for (const c of choices) {
      if (c.note) { menu.appendChild(el("div", "cv-menu-note", c.note)); continue; }
      const b = button("cv-menu-item", "", () => { closeMenu(); c.apply(); });
      b.append(el("span", "", c.label), el("span", "cv-menu-hint", c.hint ?? ""));
      menu.appendChild(b);
    }
    menu.style.display = "";
    menu.style.left = `${Math.min(cx - r.left, r.width - 230)}px`;
    menu.style.top = `${Math.min(cy - r.top, r.height - menu.offsetHeight - 8)}px`;
  }
  function closeMenu() { menu.style.display = "none"; }

  apply();
  draw();
  requestAnimationFrame(() => fit());

  return {
    draw,
    fit,
    pick,
    selected: () => sel,
    /** The middle of what is on screen, in canvas units, for a new box. */
    centre() {
      const r = wrap.getBoundingClientRect();
      const p = toWorld(r.left + r.width / 2, r.top + r.height / 2);
      return { x: Math.round((p.x - F.BOX_W / 2) / SNAP) * SNAP, y: Math.round((p.y - F.BOX_H / 2) / SNAP) * SNAP };
    },
    /** Pan just enough to bring one box into view, as a new one may not be. */
    reveal(step) {
      const r = wrap.getBoundingClientRect();
      const x = step.box_x * k + tx, y = step.box_y * k + ty;
      const w = F.BOX_W * k, h = F.BOX_H * k, m = 24;
      if (x < m) tx += m - x;
      else if (x + w > r.width - m) tx -= x + w - (r.width - m);
      if (y < m) ty += m - y;
      else if (y + h > r.height - m) ty -= y + h - (r.height - m);
      apply();
    },
    destroy() { document.removeEventListener("keydown", onKey); },
  };
}
