import { useEffect, useMemo, useRef, useState } from "react";
import { makeQuiz, quizVerdict } from "../model/quiz.js";
import { familyStats } from "../model/stats.js";
import { displayName, firstName } from "../model/graph.js";
import { drawPoster } from "../poster.js";
import { Avatar, Modal } from "./ui.jsx";

const saveFile = (blob, name) => { const a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
export { saveFile };

/** Rishte ka khel: 8 questions from this family. */
export function Quiz({ tree, treeId, onClose, onShowPath }) {
  const [round, setRound] = useState(0);
  const qs = useMemo(() => makeQuiz(tree), [round]); // eslint-disable-line react-hooks/exhaustive-deps -- the same game stays while others edit the tree
  const people = useRef(tree.people); useEffect(() => { people.current = tree.people; }, [tree]);
  const [i, setI] = useState(0), [pick, setPick] = useState(null), [right, setRight] = useState(0);
  const next = useRef(null);
  useEffect(() => { if (pick) next.current?.focus(); }, [pick]);
  const again = () => { setRound((r) => r + 1); setI(0); setPick(null); setRight(0); };
  if (qs.length < 3) return <Modal title="Rishte ka khel" onClose={onClose}><p className="note">Khel ke liye tree mein thode aur log chahiye: Chacha, Mama, Bua jaise rishte. Kuch log jodkar phir aaiye.</p></Modal>;
  if (i >= qs.length) {
    const text = `Maine "${tree.name}" ke Rishte ka khel mein ${qs.length} mein se ${right} sahi bataye. Aap kitne bata sakte hain?\n${location.origin}/?t=${treeId}&khel=1`;
    return (
      <Modal title="Rishte ka khel" onClose={onClose}>
        <div className="quiz-end"><p className="quiz-score">{right}<span>/{qs.length}</span></p><p className="quiz-word">{quizVerdict(right, qs.length)}</p>
          <div className="row center"><a className="btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">WhatsApp par challenge bhejiye</a><button className="btn ghost" onClick={again}>Phir kheliye</button></div></div>
      </Modal>
    );
  }
  const q = qs[i], a = people.current[q.from] || tree.people[q.from], b = people.current[q.to] || tree.people[q.to];
  if (!a || !b) return <Modal title="Rishte ka khel" onClose={onClose}><p className="note">Is sawal ke ek vyakti abhi tree se hat gaye.</p><button className="btn" onClick={again}>Naya khel</button></Modal>;
  return (
    <Modal title="Rishte ka khel" onClose={onClose}>
      <p className="small">Sawal {i + 1} / {qs.length}</p>
      <div className="quiz-pair"><span><Avatar person={b} size={84} /><b>{firstName(b)}</b></span><span className="quiz-q">{firstName(a)} {a.gender === "F" ? "ki" : "ke"} kya lagte hain?</span><span><Avatar person={a} size={84} /><b>{firstName(a)}</b></span></div>
      <div className="quiz-opts">
        {q.options.map((o) => <button key={o} disabled={!!pick} className={pick ? (o === q.word ? "right" : o === pick ? "wrong" : "") : ""} onClick={() => { setPick(o); if (o === q.word) setRight((n) => n + 1); }}>{o}</button>)}
      </div>
      {pick && <div className="quiz-why" role="status">
        <p><b>{pick === q.word ? "Sahi." : `Sahi jawab: ${q.word}.`}</b> {q.short.map((id) => firstName(people.current[id] || {})).join(" → ")}</p>
        <div className="row"><button className="btn" ref={next} onClick={() => { setPick(null); setI(i + 1); }}>{i + 1 < qs.length ? "Agla sawal" : "Nateeja"}</button><button className="btn ghost" onClick={() => onShowPath(q.path)}>Tree par dekhiye</button></div>
      </div>}
    </Modal>
  );
}

export function Poster({ tree, onClose, toast }) {
  const [look, setLook] = useState("raat"), [url, setUrl] = useState(""), [err, setErr] = useState(""), blob = useRef(null);
  useEffect(() => {
    let on = true, u = ""; setUrl(""); setErr("");
    drawPoster(tree, look).then((b) => { if (!on) return; blob.current = b; u = URL.createObjectURL(b); setUrl(u); }).catch((e) => on && setErr(e.message));
    return () => { on = false; if (u) URL.revokeObjectURL(u); };
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps -- made once per look
  const name = `${tree.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "parivar"}-poster.png`;
  const share = async () => { const f = new File([blob.current], name, { type: "image/png" }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: tree.name }); } catch { /* cancelled */ } } else { saveFile(blob.current, name); toast("Poster download ho gaya. WhatsApp par photo ki tarah bhejiye."); } };
  return (
    <Modal title="Diwar ke liye poster" onClose={onClose} wide>
      <div className="seg" role="radiogroup" aria-label="Rang">{[["raat", "Neela"], ["kaagaz", "Safed, print ke liye"]].map(([k, l]) => <button key={k} role="radio" aria-checked={look === k} className={look === k ? "on" : ""} onClick={() => setLook(k)}>{l}</button>)}</div>
      <div className="poster-box">{err ? <p className="err" role="alert">{err}</p> : url ? <img src={url} alt={`${tree.name} ka poster`} /> : <div className="spinner" aria-label="Poster ban raha hai" />}</div>
      <div className="actions"><button className="btn ghost" disabled={!url} onClick={share}>Share</button><button className="btn" disabled={!url} onClick={() => saveFile(blob.current, name)}>Download</button></div>
    </Modal>
  );
}

export function Numbers({ tree, onClose, onSelect }) {
  const s = useMemo(() => familyStats(tree), [tree]);
  const who = (x) => <button className="link-btn" onClick={() => { onClose(); onSelect(x.p.id); }}>{displayName(x.p)}, {x.age} saal</button>;
  const list = (l) => l.map((x) => `${x.name} (${x.n})`).join(", ");
  const rows = [["Log", s.people], ["Pidhiyan", s.generations], ["Jode", s.couples], ["Sabse bade", s.eldest && who(s.eldest)], ["Sabse chhote", s.youngest && who(s.youngest)], ["Kahan rehte hain", list(s.places)], ["Paitrik gaon", list(s.villages)], ["Kaam", list(s.jobs)], ["Yaadein", s.stories || null], ["Jinke naam baaki hain", s.missing || null]].filter(([, v]) => v);
  return <Modal title="Parivar ke number" onClose={onClose}><dl className="facts big">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Modal>;
}

/** Yaadein: short memories that anyone in the family can write about a person. */
export function Stories({ person, meName, isAdmin, onSend, toast }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(""), [by, setBy] = useState(meName || ""), [busy, setBusy] = useState(false);
  const list = [...(person.stories || [])].reverse();
  const add = async (e) => { e.preventDefault(); setBusy(true); try { await onSend({ type: "addStory", id: person.id, text, by }); setText(""); setOpen(false); toast("Yaad likh di gayi.", "good"); } catch (er) { toast(er.message, "bad"); } setBusy(false); };
  return (
    <div className="stories">
      <h3>Yaadein</h3>
      {list.map((s) => <figure key={s.id}><blockquote>{s.text}</blockquote><figcaption>{s.by || "Parivar se"}{isAdmin && <button className="link-btn danger" onClick={async () => { if (!confirm("Yeh yaad hatani hai?")) return; try { await onSend({ type: "removeStory", id: person.id, story: s.id }); } catch (er) { toast(er.message, "bad"); } }}>Hatayein</button>}</figcaption></figure>)}
      {open ? (
        <form className="form" onSubmit={add}>
          <label className="field"><span>{firstName(person)} ki koi baat jo parivar ko yaad rahe</span><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} required autoFocus placeholder="Garmi ki chhutti mein sabko chhat par kahaniyan sunate the…" /></label>
          <label className="field"><span>Likhne wale</span><input value={by} onChange={(e) => setBy(e.target.value)} maxLength={80} /></label>
          <div className="actions"><button type="button" className="btn ghost" onClick={() => setOpen(false)}>Radd karein</button><button className="btn" disabled={busy || !text.trim()}>Likhiye</button></div>
        </form>
      ) : <button className="btn ghost" onClick={() => setOpen(true)}>{list.length ? "Ek aur yaad likhiye" : "Pehli yaad likhiye"}</button>}
    </div>
  );
}
