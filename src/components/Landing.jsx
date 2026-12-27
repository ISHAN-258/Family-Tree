import { useEffect, useState } from "react";
import { createTree, recentTrees, getMode, getAuth, refreshAuth, logout, myTrees } from "../store.js";
import { AuthForm } from "./ui.jsx";

export default function Landing({ onOpen }) {
  const [form, setForm] = useState({ tree: "", name: getAuth()?.user?.name || "", gender: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const recent = recentTrees();
  const [mode, setMode] = useState(null);
  const [user, setUser] = useState(() => getAuth()?.user || null);
  const [mine, setMine] = useState([]);
  useEffect(() => { getMode().then(setMode); refreshAuth().then(setUser); }, []);
  useEffect(() => { if (user || mode === "local") myTrees().then(setMine).catch(() => setMine([])); }, [user, mode]);
  const needLogin = mode === "cloud" && !user;
  useEffect(() => { if (user?.name) setForm((f) => (f.name ? f : { ...f, name: user.name })); }, [user]);

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setErr("Apna naam likhiye."); return; }
    setBusy(true); setErr("");
    try {
      const t = await createTree(form.tree.trim() || `${form.name.trim().split(" ").slice(-1)[0]} Parivar`, { name: form.name, gender: form.gender });
      localStorage.setItem(`pv:me:${t.id}`, JSON.stringify(Object.keys(t.people)[0] || null));
      onOpen(t.id);
    } catch (er) { setErr(er.message); setBusy(false); }
  };

  const openLink = (e) => {
    e.preventDefault();
    const m = /[?&]t=([\w-]+)/.exec(link) || /^([\w-]{6,})$/.exec(link.trim());
    if (m) onOpen(m[1]); else setErr("Yeh tree ka link nahi lag raha.");
  };

  return (
    <main className="landing">
      <section className="land-hero">
        <svg className="land-art" viewBox="0 0 420 300" aria-hidden="true">
          <g className="art-branches">
            <path d="M210 70 C210 120 110 110 110 170" /><path d="M210 70 C210 120 310 110 310 170" />
            <path d="M110 206 C110 240 60 236 60 270" /><path d="M110 206 C110 240 160 236 160 270" />
            <path d="M310 206 C310 240 310 236 310 270" />
          </g>
          <g className="art-leaves">
            <path transform="translate(160,118) rotate(-30)" d="M0,0 C6,-7 16,-7 22,0 C16,7 6,7 0,0Z" />
            <path transform="translate(262,118) rotate(200)" d="M0,0 C6,-7 16,-7 22,0 C16,7 6,7 0,0Z" />
            <path transform="translate(84,236) rotate(-20)" d="M0,0 C6,-7 16,-7 22,0 C16,7 6,7 0,0Z" />
          </g>
          {[[190, 50], [230, 50], [110, 186], [310, 186], [60, 280], [160, 280], [310, 280]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i < 2 ? 20 : 17} className={i === 5 ? "art-node ph" : "art-node"} />
          ))}
        </svg>
        <h1>Parivar Vriksh</h1>
        <p className="land-lead">Poore parivar ka vriksh, ek link par. Link WhatsApp par bhejiye. Har koi kisi bhi rishtedar se jud sakta hai, chahe beech ke log abhi tree mein na hon. Rishte Hindi mein dikhte hain: Chacha, Mausi, Bhabhi, Samdhi.</p>
        <button className="btn" onClick={() => onOpen("demo")}>Namoona parivar dekhiye</button>
      </section>

      <section className="land-forms">
        {needLogin ? (
          <div className="card-box">
            <h2>Apna parivar shuru kariye</h2>
            <AuthForm onDone={setUser} intro="Tree banane wala uska admin hota hai, isliye pehle login kariye. Aap jinhe link bhejenge, unhe login nahi karna padega: woh seedha jud sakte hain." />
          </div>
        ) : (
        <>
        {user && mode === "cloud" && (
          <div className="card-box">
            <div className="row between">
              <h2>Namaste, {user.name.split(" ")[0]}</h2>
              <button className="link-btn" onClick={() => { logout(); setUser(null); setMine([]); }}>Logout</button>
            </div>
            {mine.length ? (
              <>
                <h3>Aapke trees (aap admin hain)</h3>
                <ul className="recent">{mine.map((t) => <li key={t.id}><button className="link-btn" onClick={() => onOpen(t.id)}>{t.name}</button> <span className="small">({t.people} log)</span></li>)}</ul>
              </>
            ) : <p className="small">Abhi aapka koi tree nahi hai. Neeche naya banaiye.</p>}
          </div>
        )}
        <form className="card-box form" onSubmit={create}>
          <h2>Naya tree banaiye</h2>
          {err && <p className="err" role="alert">{err}</p>}
          <label className="field"><span>Aapka naam</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} placeholder="Arjun Sharma" /></label>
          <div className="seg" role="radiogroup" aria-label="Ling">
            {[["M", "Purush"], ["F", "Mahila"]].map(([v, l]) => <button type="button" key={v} className={form.gender === v ? "on" : ""} onClick={() => setForm({ ...form, gender: v })} role="radio" aria-checked={form.gender === v}>{l}</button>)}
          </div>
          <label className="field"><span>Parivar ka naam (zaroori nahi)</span><input value={form.tree} onChange={(e) => setForm({ ...form, tree: e.target.value })} maxLength={80} placeholder="Sharma Parivar" /></label>
          <button className="btn wide" disabled={busy}>{busy ? "Ban raha hai…" : "Tree banaiye"}</button>
        </form>
        </>
        )}

        <div className="card-box">
          <h2>Kisi ka bheja link kholiye</h2>
          <form className="row" onSubmit={openLink}>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link yahan paste kijiye" aria-label="Tree ka link" />
            <button className="btn">Kholiye</button>
          </form>
          {recent.length > 0 && (
            <>
              <h3>Pichhle khole hue</h3>
              <ul className="recent">
                {recent.map((r) => <li key={r.id}><button className="link-btn" onClick={() => onOpen(r.id)}>{r.name}</button></li>)}
              </ul>
            </>
          )}
        </div>
      </section>
      <p style={{ textAlign: "center", padding: "18px 0", fontSize: 14 }}><a href="https://ishantripathi.in" target="_blank" rel="noopener noreferrer" title="Ishan Tripathi" style={{ color: "inherit" }}><svg viewBox="8 0 32 47" width="11" height="16" fill="currentColor" aria-hidden="true"><rect x="17" y="2" width="12" height="12" rx="2" transform="rotate(14 23 8)"/><rect x="17" y="19" width="14" height="12" rx="2"/><rect x="10" y="34" width="28" height="12" rx="2"/></svg> An Ishan build</a></p>
    </main>
  );
}
