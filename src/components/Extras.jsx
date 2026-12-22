import { useMemo, useState } from "react";
import { relationBetween } from "../model/relations.js";
import { displayName, firstName } from "../model/graph.js";
import { importRows } from "../model/importOld.js";
import { upcomingEvents } from "../model/events.js";
import { Avatar, Modal, PersonPicker, AuthForm } from "./ui.jsx";
import { addAdmin, getAuth, logout } from "../store.js";

const OLD_SHEET_URL = "https://script.google.com/macros/s/AKfycbxTtxgCaAkLskkjY9_J7j3L62TYOPqgRhhHNMgM_NMfbTvRbGe6BqJAhqG8EzDmNVpw/exec";

export function RelationFinder({ tree, initialA, initialB, onClose, onShowPath }) {
  const [a, setA] = useState(initialA || null);
  const [b, setB] = useState(initialB || null);
  const res = a && b ? relationBetween(tree, a, b) : null;
  return (
    <Modal title="Rishta samjhiye" onClose={onClose} wide>
      <div className="finder">
        <div>
          <h3>Pehla vyakti</h3>
          {a ? <Picked p={tree.people[a]} onClear={() => setA(null)} /> : <PersonPicker tree={tree} onPick={setA} />}
        </div>
        <div>
          <h3>Doosra vyakti</h3>
          {b ? <Picked p={tree.people[b]} onClear={() => setB(null)} /> : <PersonPicker tree={tree} onPick={setB} exclude={a ? [a] : []} />}
        </div>
      </div>
      {a && b && (
        res ? (
          <div className="answer">
            <p className="big"><b>{displayName(tree.people[b])}</b>, {firstName(tree.people[a])} ke <span className="word">{res.word}</span> hain</p>
            <ol className="path inline">
              {res.short.map((id) => <li key={id}><Avatar person={tree.people[id]} size={34} /><span>{tree.people[id].placeholder ? tree.people[id].hint : firstName(tree.people[id])}</span></li>)}
            </ol>
            <button className="btn ghost" onClick={() => onShowPath(res.path)}>Tree par dikhaiye</button>
          </div>
        ) : <p className="note">Yeh dono abhi tree mein jude nahi hain. Menu mein "Do logon ko jodiye" se jod sakte hain.</p>
      )}
    </Modal>
  );
}

function Picked({ p, onClear }) {
  return (
    <div className="picked">
      <Avatar person={p} size={44} /><b>{p.placeholder ? p.hint : displayName(p)}</b>
      <button className="link-btn" onClick={onClear}>Badlein</button>
    </div>
  );
}

const EV_WORD = {
  birthday: (n, y) => `${n} ka janmdin${y ? `, ${y} saal` : ""}`,
  anniversary: (n, y) => `${n} ki shaadi ki saalgirah${y ? `, ${y} saal` : ""}`,
  punyatithi: (n, y) => `${n} ki punyatithi${y ? `, ${y} saal` : ""}`,
};
const EV_ICON = { birthday: "🎂", anniversary: "💐", punyatithi: "🪔" };
export function eventText(tree, e) {
  const names = e.ids.map((id) => firstName(tree.people[id])).join(" aur ");
  return EV_WORD[e.type](names + (e.type === "punyatithi" ? "" : " ji"), e.years);
}
export const eventIcon = (e) => EV_ICON[e.type];
const whenText = (e) => (e.days === 0 ? "Aaj" : e.days === 1 ? "Kal" : `${e.days} din baad`);

export function Events({ tree, onClose, onSelect }) {
  const list = useMemo(() => upcomingEvents(tree, { withinDays: 60 }), [tree]);
  return (
    <Modal title="Aane wale din" onClose={onClose}>
      {!list.length && <p className="note">Agle 2 mahine mein koi janmdin, saalgirah ya punyatithi nahi mili. Poori tareekh (jaise 1998-05-21) bharne par yahan dikhegi.</p>}
      <ul className="bdays">
        {list.map((e, i) => (
          <li key={i}>
            <button className="pick-row" onClick={() => { onSelect(e.ids[0]); onClose(); }}>
              <span className="ev-icon" aria-hidden="true">{eventIcon(e)}</span>
              <span className="pick-text">
                <span className="pick-name">{eventText(tree, e)}</span>
                <span className="pick-sub">{whenText(e)}, {e.date.toLocaleDateString("hi-IN", { day: "numeric", month: "long" })}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Link two people who are already in the tree (joins two separate branches). */
export function LinkPeople({ tree, onClose, onSend, toast }) {
  const [a, setA] = useState(null);
  const [t, setT] = useState(null);
  const [b, setB] = useState(null);
  const [busy, setBusy] = useState(false);
  const opts = [["parent", "ke Pita / Mata hain"], ["child", "ki Santaan hain"], ["spouse", "ke Pati / Patni hain"]];
  const go = async () => {
    setBusy(true);
    const op = t === "parent" ? { type: "addRel", a: b, b: a, t: "parent" } : t === "child" ? { type: "addRel", a, b, t: "parent" } : { type: "addRel", a, b, t: "spouse" };
    try { await onSend(op); toast("Jod diya."); onClose(); } catch (e) { toast(e.message, "bad"); setBusy(false); }
  };
  return (
    <Modal title="Do logon ko jodiye" onClose={onClose} wide>
      <p className="lead">Jab do log tree mein alag-alag hon aur unka rishta jodna ho.</p>
      <div className="finder">
        <div><h3>Yeh vyakti</h3>{b ? <Picked p={tree.people[b]} onClear={() => setB(null)} /> : <PersonPicker tree={tree} onPick={setB} />}</div>
        <div><h3>Kiske</h3>{a ? <Picked p={tree.people[a]} onClear={() => setA(null)} /> : <PersonPicker tree={tree} onPick={setA} exclude={b ? [b] : []} />}</div>
      </div>
      {a && b && (
        <div className="seg wide" role="radiogroup" aria-label="Rishta">
          {opts.map(([v, l]) => <button key={v} className={t === v ? "on" : ""} onClick={() => setT(v)} role="radio" aria-checked={t === v}>{firstName(tree.people[b])} {firstName(tree.people[a])} {l}</button>)}
        </div>
      )}
      <div className="actions"><button className="btn" disabled={!a || !b || !t || busy} onClick={go}>Jodiye</button></div>
    </Modal>
  );
}

export function Menu({ tree, isAdmin, mode, onClose, onSend, onReplaceTree, toast, onOpen, onLoggedIn }) {
  const [name, setName] = useState(tree.name);
  const [adminEmail, setAdminEmail] = useState("");
  const user = getAuth()?.user;
  const [url, setUrl] = useState(OLD_SHEET_URL);
  const [mergeA, setMergeA] = useState(null);
  const [mergeB, setMergeB] = useState(null);
  const [busy, setBusy] = useState(false);
  const link = `${location.origin}${location.pathname}?t=${tree.id}`;

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(tree, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${tree.name.replace(/[^\w]+/g, "-")}.json`; a.click();
  };

  const runImport = async () => {
    setBusy(true);
    try {
      const r = await fetch(url.trim());
      const j = await r.json();
      const rows = Array.isArray(j) ? j : j.rows || [];
      const { tree: next, added, skipped } = importRows(tree, rows);
      const newPeople = Object.values(next.people).filter((p) => !tree.people[p.id]);
      const newRels = next.rels.filter((x) => !tree.rels.some((y) => y.a === x.a && y.b === x.b && y.t === x.t));
      // send in chunks the server accepts (20 people / 40 links per request)
      let cur = tree;
      let pendingRels = [...newRels];
      for (let i = 0; i < newPeople.length; i += 20) {
        const chunk = newPeople.slice(i, i + 20);
        const known = new Set([...Object.keys(cur.people), ...chunk.map((p) => p.id)]);
        const ready = pendingRels.filter((x) => known.has(x.a) && known.has(x.b)).slice(0, 40);
        pendingRels = pendingRels.filter((x) => !ready.includes(x));
        cur = await onSend({ type: "batch", people: chunk, rels: ready });
      }
      while (pendingRels.length) cur = await onSend({ type: "batch", people: [], rels: pendingRels.splice(0, 40) });
      toast(`${added} log jode gaye${skipped.length ? `, ${skipped.length} chhoot gaye` : ""}.`);
      if (skipped.length) alert("Yeh log nahi jud paaye (khud jod dijiye):\n\n" + skipped.map((s) => `• ${s.name}: ${s.reason}`).join("\n"));
    } catch (e) { toast("Import nahi hua: " + e.message, "bad"); }
    setBusy(false);
  };

  return (
    <Modal title="Menu" onClose={onClose} wide>
      <section className="menu-sec">
        <h3>Link share kijiye</h3>
        <p className="small">Is link se parivar ka koi bhi vyakti tree dekh sakta hai aur khud jud sakta hai.</p>
        <div className="row">
          <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Tree ka link" />
          <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); toast("Link copy ho gaya."); }}>Copy</button>
        </div>
      </section>

      <section className="menu-sec">
        <h3>Is tree ke admin</h3>
        <p className="small">{(tree.admins || []).map((a) => a.name + (a.owner ? " (banane wale)" : "")).join(", ") || "Koi nahi"}. Admin kisi ki bhi jaankari badal sakte hain, galat entry hata sakte hain aur do entry ek kar sakte hain. Baaki sab log jud sakte hain aur jaankari bhar sakte hain.</p>
      </section>

      <section className="menu-sec">
        <h3>Doosra tree kholiye</h3>
        <button className="btn ghost" onClick={() => onOpen(null)}>Shuruaati page</button>
      </section>

      {mode === "local" && <p className="note">Abhi yeh tree sirf is device par save ho raha hai (server par database nahi juda). Doosron ke saath share karne ke liye site par MONGODB_URI lagaiye.</p>}

      {isAdmin ? (
        <>
          <section className="menu-sec">
            <h3>Tree ka naam</h3>
            <div className="row">
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Tree ka naam" />
              <button className="btn" onClick={async () => { try { onReplaceTree(await onSend({ type: "rename", name })); toast("Naam badal gaya."); } catch (e) { toast(e.message, "bad"); } }}>Save</button>
            </div>
          </section>

          <section className="menu-sec">
            <h3>Do entry ek hi vyakti ki hain</h3>
            <p className="small">Pehle woh chuniye jo <b>rakhni</b> hai, phir woh jo hatani hai. Rishte jud jayenge.</p>
            <div className="finder">
              <div>{mergeA ? <Picked p={tree.people[mergeA]} onClear={() => setMergeA(null)} /> : <PersonPicker tree={tree} onPick={setMergeA} placeholderText="Rakhni hai…" />}</div>
              <div>{mergeB ? <Picked p={tree.people[mergeB]} onClear={() => setMergeB(null)} /> : <PersonPicker tree={tree} onPick={setMergeB} exclude={mergeA ? [mergeA] : []} placeholderText="Hatani hai…" />}</div>
            </div>
            <button className="btn" disabled={!mergeA || !mergeB} onClick={async () => {
              try { await onSend({ type: "mergeAny", keep: mergeA, drop: mergeB }); toast("Ek kar diya."); setMergeA(null); setMergeB(null); } catch (e) { toast(e.message, "bad"); }
            }}>Ek kariye</button>
          </section>

          <section className="menu-sec">
            <h3>Purani Google Sheet se laaiye</h3>
            <p className="small">Pehle wale Parivar Vriksh ka data (Apps Script link). Jo pehle se hain, dobara nahi judenge.</p>
            <div className="row">
              <input value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Apps Script link" />
              <button className="btn" disabled={busy} onClick={runImport}>{busy ? "Laa rahe hain…" : "Import"}</button>
            </div>
          </section>

          {mode === "cloud" && (
            <section className="menu-sec">
              <h3>Ek aur admin jodiye</h3>
              <p className="small">Jinka site par account ho, unka email likhiye. Yeh sirf tree banane wale kar sakte hain.</p>
              <div className="row">
                <input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="email@example.com" aria-label="Naye admin ka email" />
                <button className="btn" onClick={async () => { try { onReplaceTree(await addAdmin(tree.id, adminEmail)); setAdminEmail(""); toast("Admin jud gaye."); } catch (e) { toast(e.message, "bad"); } }}>Jodiye</button>
              </div>
            </section>
          )}

          <section className="menu-sec">
            <h3>Backup</h3>
            <button className="btn ghost" onClick={exportJson}>Poora tree download (JSON)</button>
          </section>
        </>
      ) : (
        mode === "cloud" && (
          <section className="menu-sec">
            <h3>Aap admin hain?</h3>
            {user
              ? <p className="small">Aap {user.name} ke naam se login hain, par is tree ke admin nahi. Admin se kahiye ki Menu mein aapka email admin ke roop mein jod dein. <button className="link-btn" onClick={() => { logout(); location.reload(); }}>Logout</button></p>
              : <AuthForm onDone={onLoggedIn} intro="Tree ke admin yahan login karke admin tools khol sakte hain." />}
          </section>
        )
      )}
    </Modal>
  );
}
