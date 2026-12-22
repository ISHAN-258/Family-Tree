import { useEffect, useMemo, useRef, useState } from "react";
import { displayName } from "../model/graph.js";
import { logIn, signUp } from "../store.js";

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
  const late = p?.title === "Late" || !!p?.died;
  if (b && d) return `${b} – ${d}`;
  if (late) return d ? `Swargvaas ${d}` : b ? `${b} – ` : "Late";
  if (b) return `Janm ${b}`;
  return "";
}

/** Optional extra fields, shared by the join form and the edit form. */
export function MoreFields({ form, setForm, open = false }) {
  const f = (k, label, ph, max = 80) => (
    <label className="field"><span>{label}</span>
      <input value={form[k] || ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder={ph} maxLength={max} />
    </label>
  );
  return (
    <details className="more" open={open}>
      <summary>Aur jaankari (zaroori nahi)</summary>
      <div className="two">
        {f("nickname", "Ghar ka naam", "Guddu, Pappu…", 40)}
        {f("occupation", "Kaam / naukri", "Teacher, kisan, business…")}
        {f("education", "Padhai", "MCA, 12th…")}
        {f("native", "Paitrik gaon", "Jaunpur")}
        {f("married", "Shaadi ki tareekh", "2001-05-14", 10)}
      </div>
      <label className="field"><span>Apne baare mein ek line</span>
        <input value={form.bio || ""} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Ghar ke sabse bade cricket fan" maxLength={200} />
      </label>
    </details>
  );
}

/** Login / create account for tree admins. */
export function AuthForm({ onDone, intro }) {
  const [tab, setTab] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { onDone(tab === "login" ? await logIn(f.email, f.password) : await signUp(f.name, f.email, f.password)); }
    catch (er) { setErr(er.message); setBusy(false); }
  };
  return (
    <form className="form" onSubmit={submit}>
      {intro && <p className="small">{intro}</p>}
      <div className="seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "login"} className={tab === "login" ? "on" : ""} onClick={() => setTab("login")}>Login</button>
        <button type="button" role="tab" aria-selected={tab === "signup"} className={tab === "signup" ? "on" : ""} onClick={() => setTab("signup")}>Naya account</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {tab === "signup" && <label className="field"><span>Aapka naam</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={80} autoComplete="name" /></label>}
      <label className="field"><span>Email</span><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoComplete="email" /></label>
      <label className="field"><span>Password{tab === "signup" ? " (kam se kam 8 akshar)" : ""}</span><input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={tab === "signup" ? 8 : 1} autoComplete={tab === "login" ? "current-password" : "new-password"} /></label>
      <button className="btn wide" disabled={busy}>{busy ? "Ruk jaiye…" : tab === "login" ? "Login kariye" : "Account banaiye"}</button>
    </form>
  );
}

const TITLE_OPTS = { M: ["Shri", "Master", "Late"], F: ["Smt", "Kumari", "Late"], "": ["Shri", "Smt", "Kumari", "Master", "Late"] };

/** Shri / Smt / Kumari / Master / Late. "Late" asks for the date of passing (optional). */
export function TitleAndDeath({ form, setForm }) {
  const opts = TITLE_OPTS[form.gender || ""];
  const late = form.title === "Late" || !!form.died;
  return (
    <>
      <div className="title-row" role="radiogroup" aria-label="Sambodhan">
        {opts.map((t) => (
          <button type="button" key={t} role="radio" aria-checked={form.title === t} className={`chip-sm${form.title === t ? " on" : ""}`}
            onClick={() => setForm({ ...form, title: form.title === t ? "" : t })}>{t}</button>
        ))}
      </div>
      {late && (
        <label className="field"><span>Swargvaas ki tareekh ya saal (zaroori nahi)</span>
          <input value={form.died || ""} onChange={(e) => setForm({ ...form, died: e.target.value })} placeholder="2019-12-30 ya 2019" maxLength={10} />
        </label>
      )}
    </>
  );
}

/** Name with title for headings, e.g. "Late Shrawan Kumar Tripathi". */
export function titledName(p) {
  const n = displayName(p);
  if (!p || p.placeholder) return n;
  const t = p.title || (p.died ? "Late" : "");
  return t ? `${t === "Smt" ? "Smt." : t} ${n}` : n;
}
