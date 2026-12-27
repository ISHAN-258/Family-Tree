import { useCallback, useEffect, useRef, useState } from "react";
import TreeCanvas from "./TreeCanvas.jsx";
import PersonSheet from "./PersonSheet.jsx";
import JoinWizard from "./JoinWizard.jsx";
import { RelationFinder, Events, LinkPeople, Menu, eventText, eventIcon } from "./Extras.jsx";
import { Quiz, Poster, Numbers } from "./Family.jsx";
import { upcomingEvents } from "../model/events.js";
import { PersonPicker, useToasts } from "./ui.jsx";
import { loadTree, sendOp, meFor, setMe as saveMe, isAdmin as checkAdmin, getMode } from "../store.js";
import { components, displayName } from "../model/graph.js";

export default function TreeView({ treeId, onExit }) {
  const [tree, setTree] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [me, setMeState] = useState(() => meFor(treeId));
  const [admin, setAdmin] = useState(false);
  const [mode, setMode] = useState("cloud");
  const [modal, setModal] = useState(() => (/[?&]khel=1/.test(location.search) ? { type: "quiz" } : null)); // {type, ...}
  const [highlight, setHighlight] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const canvas = useRef(null);
  const [toast, toastView] = useToasts();

  const refresh = useCallback(async (quiet = false) => {
    try { const t = await loadTree(treeId); setTree(t); setError(""); setAdmin(await checkAdmin(treeId)); }
    catch (e) { if (!quiet) setError(e.message); }
  }, [treeId]);

  useEffect(() => {
    refresh();
    getMode().then(setMode);
    // pick up other people's additions
    const iv = setInterval(() => { if (document.visibilityState === "visible" && !document.querySelector(".modal, .sheet form")) refresh(true); }, 20000);
    return () => clearInterval(iv);
  }, [treeId, refresh]);

  useEffect(() => { if (tree) document.title = `${tree.name} — Parivar Vriksh`; }, [tree]);

  const send = async (op) => {
    const t = await sendOp(treeId, op);
    setTree(t);
    setAdmin(await checkAdmin(treeId));
    return t;
  };

  const select = (id) => { setSelected(id); setHighlight([]); if (id) requestAnimationFrame(() => canvas.current?.focus(id)); };
  const setMe = (id, quiet = false) => { saveMe(treeId, id); setMeState(id); if (!quiet) toast("Theek hai, ab rishte aapke hisaab se dikhenge."); };

  const share = async () => {
    const url = `${location.origin}${location.pathname}?t=${treeId}`;
    const text = `${tree.name}: hamare parivar ke vriksh mein judiye, apna naam aur photo jodiye.`;
    if (navigator.share) { try { await navigator.share({ title: tree.name, text, url }); return; } catch { /* cancelled */ } }
    open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener");
  };

  if (error) return (
    <div className="center-msg">
      <h1>Tree nahi khula</h1><p>{error}</p>
      <div className="row"><button className="btn" onClick={() => refresh()}>Phir try kariye</button><button className="btn ghost" onClick={onExit}>Shuruaati page</button></div>
    </div>
  );
  if (!tree) return <div className="center-msg"><div className="spinner" aria-label="Load ho raha hai" /></div>;

  const count = Object.keys(tree.people).length;
  const empty = count === 0;
  const parts = components(tree).length;
  const placeholders = Object.values(tree.people).filter((p) => p.placeholder).length;
  const adminNames = (tree.admins || []).map((a) => a.name).join(", ");
  const todays = upcomingEvents(tree, { withinDays: 0 });

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={onExit} aria-label="Shuruaati page">
          <img src="/favicon.svg" alt="" width="30" height="30" />
        </button>
        <div className="title">
          <h1>{tree.name}</h1>
          <p>{count} log{placeholders ? `, ${placeholders} ke naam baaki` : ""}{adminNames ? <> · <span className="admin-name">Admin: {adminNames}</span></> : null}</p>
        </div>
        <nav className="top-actions">
          <button className="icon-btn" onClick={() => setSearchOpen((s) => !s)} aria-label="Dhoondhiye" title="Dhoondhiye">⌕</button>
          <button className="pill hide-sm" onClick={() => setModal({ type: "finder" })}>Rishta samjhiye</button>
          <button className="pill hide-sm" onClick={() => setModal({ type: "bdays" })}>Aane wale din</button>
          <button className="pill hide-sm" onClick={() => setModal({ type: "quiz" })}>Khel</button>
          <button className="pill hide-sm" onClick={() => setModal({ type: "poster" })}>Poster</button>
          <button className="pill" onClick={share}>Share</button>
          <button className="icon-btn" onClick={() => setModal({ type: "menu" })} aria-label="Menu" title="Menu">☰</button>
        </nav>
      </header>

      {todays.length > 0 && !searchOpen && (
        <div className="today" role="status">
          <span className="today-label">Aaj</span>
          {todays.map((e, i) => (
            <button key={i} className="today-item" onClick={() => select(e.ids[0])}>{eventIcon(e)} {eventText(tree, e)}</button>
          ))}
        </div>
      )}

      {searchOpen && (
        <div className="search-pop">
          <PersonPicker tree={tree} autoFocus onPick={(id) => { setSearchOpen(false); select(id); }} />
        </div>
      )}

      {empty ? (
        <div className="center-msg">
          <h2>Tree khaali hai</h2>
          <p>Pehle vyakti ko jodiye. Baaki sab unse judte jayenge.</p>
          <button className="btn" onClick={() => setModal({ type: "first" })}>Pehla vyakti jodiye</button>
        </div>
      ) : (
        <TreeCanvas
          ref={canvas} tree={tree} selectedId={selected} meId={me} highlight={highlight}
          onSelect={select}
          onQuickAdd={(id) => setModal({ type: "join", anchor: id, mode: "other" })}
        />
      )}

      {!empty && (
        <div className="dock">
          <div className="zoom">
            <button onClick={() => canvas.current?.zoomBy(1 / 1.25)} aria-label="Chhota kariye">−</button>
            <button onClick={() => canvas.current?.fit()} aria-label="Poora tree dikhaiye">Poora</button>
            <button onClick={() => canvas.current?.zoomBy(1.25)} aria-label="Bada kariye">+</button>
          </div>
          {me && tree.people[me]
            ? <button className="btn dock-main" onClick={() => select(me)}>Mujhe dikhaiye</button>
            : <button className="btn dock-main" onClick={() => setModal({ type: "join", mode: "self" })}>Main bhi judun</button>}
          <button className="pill show-sm" onClick={() => setModal({ type: "finder" })}>Rishta</button>
          <button className="pill show-sm" onClick={() => setModal({ type: "quiz" })}>Khel</button>
        </div>
      )}

      {selected && tree.people[selected] && (
        <PersonSheet
          tree={tree} id={selected} meId={me} isAdmin={admin} toast={toast}
          onClose={() => setSelected(null)} onSelect={select} onSend={send}
          onAddRelative={(id) => setModal({ type: "join", anchor: id, mode: "other" })}
          onSetMe={setMe}
          onFind={(a, b) => setModal({ type: "finder", a, b })}
        />
      )}

      {modal?.type === "join" && (
        <JoinWizard
          tree={tree} anchorId={modal.anchor || null} mode={modal.mode}
          onClose={() => setModal(null)}
          onSameAs={(id, self) => { setModal(null); if (self) setMe(id); select(id); }}
          onSave={async (op, newId, self) => {
            const t = await send(op);
            setModal(null);
            if (self) setMe(newId, true);
            toast(self ? "Aap tree mein jud gaye." : `${displayName(t.people[newId])} jud gaye.`, "good");
            select(newId);
          }}
        />
      )}
      {modal?.type === "first" && <FirstPerson onClose={() => setModal(null)} onSave={async (p) => { const t = await send({ type: "batch", people: [p], rels: [] }); setModal(null); setMe(p.id, true); select(p.id); return t; }} />}
      {modal?.type === "finder" && <RelationFinder tree={tree} initialA={modal.a || me} initialB={modal.b} onClose={() => setModal(null)} onShowPath={(path) => { setModal(null); setSelected(null); setHighlight(path); canvas.current?.fit(); }} />}
      {modal?.type === "bdays" && <Events tree={tree} onClose={() => setModal(null)} onSelect={select} />}
      {modal?.type === "quiz" && <Quiz tree={tree} treeId={treeId} onClose={() => setModal(null)} onShowPath={(path) => { setModal(null); setSelected(null); setHighlight(path); canvas.current?.fit(); }} />}
      {modal?.type === "poster" && !empty && <Poster tree={tree} toast={toast} onClose={() => setModal(null)} />}
      {modal?.type === "numbers" && <Numbers tree={tree} onClose={() => setModal(null)} onSelect={select} />}
      {modal?.type === "link" && <LinkPeople tree={tree} onClose={() => setModal(null)} onSend={send} toast={toast} />}
      {modal?.type === "menu" && (
        <Menu go={(type) => setModal({ type })} tree={tree} isAdmin={admin} mode={mode} toast={toast} onClose={() => setModal(null)} onSend={send}
              onReplaceTree={setTree} onOpen={() => onExit()} onLoggedIn={() => { setModal(null); refresh(); toast("Login ho gaya."); }} />
      )}

      {count > 0 && count <= 2 && !modal && !selected && (
        <div className="start-hint">Ab apne Mata-Pita, Pati/Patni ya bachchon ko jodiye: kisi card par tap karke "Rishtedar jodiye" dabaiye. Phir link WhatsApp par bhejiye, baaki parivar khud judega.</div>
      )}
      {highlight.length > 0 && <button className="hl-clear pill" onClick={() => setHighlight([])}>Rasta chhupaiye</button>}
      {parts > 1 && !modal && !selected && <button className="parts-hint pill" onClick={() => setModal({ type: "link" })}>Tree ke {parts} hisse alag hain. Jodiye</button>}
      {mode === "local" && <div className="local-note">Demo mode: data sirf is device par</div>}
      {toastView}
    </div>
  );
}

function FirstPerson({ onClose, onSave }) {
  const [name, setName] = useState("");
  const [gender, setGender] = useState("");
  return (
    <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label="Pehla vyakti">
      <header className="modal-head"><h2>Pehla vyakti</h2><button className="icon-btn" onClick={onClose} aria-label="Band karein">✕</button></header>
      <form className="modal-body form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave({ id: `p_${Date.now().toString(36)}`, name, gender }); }}>
        <label className="field"><span>Naam</span><input value={name} onChange={(e) => setName(e.target.value)} autoFocus required maxLength={80} /></label>
        <div className="seg">{[["M", "Purush"], ["F", "Mahila"]].map(([v, l]) => <button type="button" key={v} className={gender === v ? "on" : ""} onClick={() => setGender(v)}>{l}</button>)}</div>
        <div className="actions"><button className="btn">Jodiye</button></div>
      </form>
    </div></div>
  );
}
