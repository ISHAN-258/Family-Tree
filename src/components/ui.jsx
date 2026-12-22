import { useEffect, useMemo, useRef, useState } from "react";
import { displayName } from "../model/graph.js";

export function Avatar({ person, size = 56 }) {
  const ph = person?.placeholder;
  const initials = displayName(person).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span className={`avatar${ph ? " ph" : ""} ${person?.gender === "F" ? "f" : person?.gender === "M" ? "m" : ""}`} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {person?.photo ? <img src={person.photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : ph ? "?" : initials || "?"}
    </span>
  );
}

/** Modal on desktop, bottom sheet on phones. */
export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    ref.current?.querySelector("input, button, select, textarea")?.focus();
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Band karein">✕</button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N} ]/gu, "");

/** Search-as-you-type list of people. */
export function PersonPicker({ tree, onPick, exclude = [], placeholderText = "Naam likhiye…", autoFocus = false, selected = null }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const all = Object.values(tree.people).filter((p) => !exclude.includes(p.id));
    const nq = norm(q);
    const scored = all
      .map((p) => ({ p, n: norm(displayName(p) + " " + (p.hint || "") + " " + (p.place || "")) }))
      .filter((x) => !nq || x.n.includes(nq))
      .sort((a, b) => (a.p.placeholder - b.p.placeholder) || displayName(a.p).localeCompare(displayName(b.p)));
    return scored.slice(0, 40).map((x) => x.p);
  }, [tree, q, exclude]);
  return (
    <div className="picker">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholderText} autoFocus={autoFocus} aria-label="Vyakti dhoondhiye" />
      <ul role="listbox">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" className={`pick-row${selected === p.id ? " on" : ""}`} onClick={() => onPick(p.id)} role="option" aria-selected={selected === p.id}>
              <Avatar person={p} size={36} />
              <span className="pick-text">
                <span className="pick-name">{displayName(p)}</span>
                {(p.placeholder ? p.hint : p.place || (p.born && p.born.slice(0, 4))) && <span className="pick-sub">{p.placeholder ? p.hint : [p.place, p.born && p.born.slice(0, 4)].filter(Boolean).join(", ")}</span>}
              </span>
            </button>
          </li>
        ))}
        {!list.length && <li className="muted pad">Is naam se koi nahi mila.</li>}
      </ul>
    </div>
  );
}

export function useToasts() {
  const [items, setItems] = useState([]);
  const push = (text, kind = "") => {
    const id = Math.random();
    setItems((x) => [...x, { id, text, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3600);
  };
  const view = (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
    </div>
  );
  return [push, view];
}

export function yearsText(p) {
  const b = /(\d{4})/.exec(p?.born || "")?.[1];
  const d = /(\d{4})/.exec(p?.died || "")?.[1];
  if (b && d) return `${b} – ${d}`;
  if (b) return `Janm ${b}`;
  if (d) return `Swargvaas ${d}`;
  return "";
}
