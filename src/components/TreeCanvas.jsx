import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { layoutTree, CARD_W, CARD_H } from "../model/layout.js";
import { displayName } from "../model/graph.js";
import { Avatar, yearsText } from "./ui.jsx";

const PAD = 160;
const MEDAL = 92;          // portrait size
const MEDAL_TOP = 6;       // portrait offset inside the card
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Cubic branch from parents to child, plus a point/angle halfway for a leaf
function branch(e) {
  const { x: sx, y: sy } = e.from;
  const cx = e.to.x, cy = e.to.y + MEDAL_TOP;
  const dy = cy - sy;
  const c1 = [sx, sy + dy * 0.62], c2 = [cx, cy - dy * 0.62];
  const d = `M${sx},${sy} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${cx},${cy}`;
  const t = 0.42, mt = 1 - t;
  const px = mt ** 3 * sx + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t ** 3 * cx;
  const py = mt ** 3 * sy + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t ** 3 * cy;
  const tx = 3 * mt * mt * (c1[0] - sx) + 6 * mt * t * (c2[0] - c1[0]) + 3 * t * t * (cx - c2[0]);
  const ty = 3 * mt * mt * (c1[1] - sy) + 6 * mt * t * (c2[1] - c1[1]) + 3 * t * t * (cy - c2[1]);
  return { d, px, py, angle: (Math.atan2(ty, tx) * 180) / Math.PI };
}

const Leaf = ({ x, y, angle, flip }) => (
  <path className="leaf" transform={`translate(${x},${y}) rotate(${angle + (flip ? 55 : -55)})`} d="M0,0 C6,-7 16,-7 22,0 C16,7 6,7 0,0 Z" />
);

const TreeCanvas = forwardRef(function TreeCanvas({ tree, selectedId, meId, onSelect, onQuickAdd, highlight = [] }, ref) {
  const wrap = useRef(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [anim, setAnim] = useState(false);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const moved = useRef(false);

  const L = useMemo(() => layoutTree(tree), [tree]);
  const pos = useMemo(() => Object.fromEntries(L.nodes.map((n) => [n.id, n])), [L]);
  const hl = useMemo(() => new Set(highlight), [highlight]);
  const maxGen = useMemo(() => Math.max(0, ...L.nodes.map((n) => n.gen)), [L]);

  const animateTo = useCallback((v) => { setAnim(true); setView(v); setTimeout(() => setAnim(false), 420); }, []);

  const fit = useCallback(() => {
    const el = wrap.current; if (!el || !L.nodes.length) return;
    const b = L.bounds; const w = el.clientWidth, h = el.clientHeight;
    const bw = b.maxX - b.minX + 80, bh = b.maxY - b.minY + 80;
    const k = clamp(Math.min(w / bw, (h - 90) / bh), 0.22, 1.1);
    animateTo({ k, x: w / 2 - ((b.minX + b.maxX) / 2) * k, y: Math.max(70, h / 2 - ((b.minY + b.maxY) / 2) * k) });
  }, [L, animateTo]);

  const focus = useCallback((id, minK = 0.85) => {
    const n = pos[id]; const el = wrap.current; if (!n || !el) return;
    const k = Math.max(view.k, minK);
    const sheetOffset = el.clientWidth > 860 ? 190 : 0;     // detail sheet covers the right side on desktop
    const yShift = el.clientWidth > 860 ? 0 : el.clientHeight * 0.22; // bottom sheet on phones
    animateTo({ k, x: el.clientWidth / 2 - sheetOffset - n.x * k, y: el.clientHeight / 2 - yShift - (n.y + CARD_H / 2) * k });
  }, [pos, view.k, animateTo]);

  const zoomBy = useCallback((f, cx, cy) => {
    const el = wrap.current; if (!el) return;
    cx ??= el.clientWidth / 2; cy ??= el.clientHeight / 2;
    setView((v) => {
      const k = clamp(v.k * f, 0.15, 2.4);
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  }, []);

  useImperativeHandle(ref, () => ({ fit, focus, zoomBy }), [fit, focus, zoomBy]);

  // fit on first real layout
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !L.nodes.length) return;
    fitted.current = true;
    requestAnimationFrame(() => {
      const el = wrap.current;
      const b = L.bounds;
      const fitK = el ? Math.min(el.clientWidth / (b.maxX - b.minX + 80), (el.clientHeight - 90) / (b.maxY - b.minY + 80)) : 1;
      // if the whole tree would be too small to read, start at "me" (or the eldest) instead
      if (fitK < 0.45 || L.nodes.length > 40) {
        const start = (meId && pos[meId]) ? meId : [...L.nodes].sort((a, c) => a.gen - c.gen)[0].id;
        focus(start, 0.72);
      } else fit();
    });
  }, [L, fit, focus, meId, pos]);

  // wheel zoom (non-passive so the page doesn't scroll)
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
      else setView((v) => ({ ...v, x: v.x - e.deltaX }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  const onPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = false;
    const pts = [...pointers.current.values()];
    if (pts.length === 1) gesture.current = { type: "pan", sx: e.clientX, sy: e.clientY, v: view };
    else if (pts.length === 2) {
      const [a, b] = pts;
      gesture.current = { type: "pinch", dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, v: view };
    }
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current; if (!g) return;
    if (g.type === "pan") {
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      if (!moved.current && Math.abs(dx) + Math.abs(dy) > 5) {
        moved.current = true;
        // capture only once it's a drag, so taps still reach the cards
        try { wrap.current.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      if (moved.current) setView({ ...g.v, x: g.v.x + dx, y: g.v.y + dy });
    } else if (g.type === "pinch" && pointers.current.size === 2) {
      moved.current = true;
      const [a, b] = [...pointers.current.values()];
      const r = wrap.current.getBoundingClientRect();
      const k = clamp(g.v.k * (Math.hypot(a.x - b.x, a.y - b.y) / g.dist), 0.15, 2.4);
      const cx = g.cx - r.left, cy = g.cy - r.top;
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      setView({ k, x: mx - ((cx - g.v.x) * k) / g.v.k, y: my - ((cy - g.v.y) * k) / g.v.k });
    }
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
    else if (pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      gesture.current = { type: "pan", sx: p.x, sy: p.y, v: view };
    }
  };

  const onKey = (e) => {
    if (e.target !== wrap.current) return;
    const step = 60;
    const map = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (map[e.key]) { e.preventDefault(); setView((v) => ({ ...v, x: v.x + map[e.key][0], y: v.y + map[e.key][1] })); }
    if (e.key === "+" || e.key === "=") zoomBy(1.2);
    if (e.key === "-") zoomBy(1 / 1.2);
    if (e.key === "0") fit();
  };

  const b = L.bounds || { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  const ox = b.minX - PAD, oy = b.minY - PAD;
  const sw = (gen) => Math.max(2.2, 9 - (gen - 1) * 1.6); // older branches are thicker
  const medalCY = MEDAL_TOP + MEDAL / 2;

  return (
    <div
      className="canvas" ref={wrap} tabIndex={0}
      aria-label="Family tree. Kheench kar ghumaiye, scroll ya do ungli se zoom kijiye."
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onKeyDown={onKey}
    >
      <div className={`layer${anim ? " anim" : ""}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        <svg className="branches" width={b.maxX - b.minX + PAD * 2} height={b.maxY - b.minY + PAD * 2}
             style={{ left: ox, top: oy }} viewBox={`${ox} ${oy} ${b.maxX - b.minX + PAD * 2} ${b.maxY - b.minY + PAD * 2}`} aria-hidden="true">
          {L.branches.map((e, i) => {
            const br = branch(e);
            const lit = hl.has(e.child) && e.parents.some((p) => hl.has(p));
            return (
              <g key={`b${e.child}`} className={lit ? "lit" : ""}>
                <path className="bark" d={br.d} strokeWidth={sw(e.gen)} />
                <path className="bark-hi" d={br.d} strokeWidth={Math.max(1, sw(e.gen) * 0.28)} />
                <Leaf x={br.px} y={br.py} angle={br.angle} flip={i % 2} />
              </g>
            );
          })}
          {L.cross.map((e) => {
            const br = branch(e);
            const lit = hl.has(e.child) && e.parents.some((p) => hl.has(p));
            return <path key={`c${e.child}`} className={`cross${lit ? " lit" : ""}`} d={br.d} />;
          })}
          {L.spouseLinks.map((s) => (
            <g key={`s${s.a}${s.b}`} className={`knot${hl.has(s.a) && hl.has(s.b) ? " lit" : ""}`}>
              <line x1={s.x1 + MEDAL / 2} x2={s.x2 - MEDAL / 2} y1={s.y + medalCY} y2={s.y + medalCY} />
              <circle cx={(s.x1 + s.x2) / 2} cy={s.y + medalCY} r="7" />
              <circle className="knot-in" cx={(s.x1 + s.x2) / 2} cy={s.y + medalCY} r="3" />
            </g>
          ))}
          {/* where couples' children start: a small node under the knot */}
          {[...new Map(L.branches.concat(L.cross).map((e) => [`${e.from.x},${e.from.y}`, e])).values()].map((e) => (
            <circle key={`n${e.from.x}${e.from.y}`} className="node-dot" cx={e.from.x} cy={e.from.y} r={Math.max(3, sw(e.gen) * 0.7)} />
          ))}
        </svg>

        {L.nodes.map((n) => {
          const p = tree.people[n.id];
          const cls = ["card", p.placeholder && "ph", (p.title === "Late" || p.died) && "late", selectedId === n.id && "sel", meId === n.id && "me", hl.has(n.id) && "lit", n.gen === 0 && maxGen > 0 && "eldest"].filter(Boolean).join(" ");
          return (
            <div key={n.id} className={cls} style={{ left: n.x - CARD_W / 2, top: n.y, width: CARD_W }}>
              <button
                type="button" className="card-hit"
                onClick={() => { if (!moved.current) onSelect(n.id); }}
                aria-label={`${displayName(p)}${p.placeholder ? ", naam abhi nahi joda gaya" : ""}`}
              >
                <span className="medal"><Avatar person={p} size={MEDAL} /></span>
                <span className="card-name">{p.placeholder ? (p.hint || "Naam pata nahi") : displayName(p)}</span>
                <span className="card-sub">{p.placeholder ? "Naam jodiye" : yearsText(p) || p.place || "\u00a0"}</span>
                {meId === n.id && <span className="me-tag">Aap</span>}
              </button>
              <button type="button" className="quick-add" onClick={() => { if (!moved.current) onQuickAdd(n.id); }} aria-label={`${displayName(p)} ka rishtedar jodiye`} title="Rishtedar jodiye">+</button>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default TreeCanvas;
