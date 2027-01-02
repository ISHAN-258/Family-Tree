import { useEffect, useState } from "react";
import { parentsOf, childrenOf, spousesOf, siblingsOf, displayName, firstName } from "../model/graph.js";
import { relationBetween } from "../model/relations.js";
import { canEdit, photoToDataUrl } from "../store.js";
import { Avatar, PersonPicker, yearsText, MoreFields, TitleAndDeath, titledName } from "./ui.jsx";
import { Stories } from "./Family.jsx";
import { ageOf, isLate, yearsSince } from "../model/events.js";

export default function PersonSheet({ tree, id, meId, isAdmin, onClose, onSelect, onAddRelative, onSetMe, onSend, onFind, toast }) {
  const p = tree.people[id];
  const [editing, setEditing] = useState(false);
  const [merging, setMerging] = useState(false);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setEditing(false); setMerging(false); setForm(null); }, [id]);
  if (!p) return null;

  const rel = meId && meId !== id ? relationBetween(tree, meId, id) : null;
  const startEdit = () => {
    setForm({ title: p.title || "", name: p.name, gender: p.gender, born: p.born, died: p.died, place: p.place, bio: p.bio, photo: p.photo,
      nickname: p.nickname || "", occupation: p.occupation || "", education: p.education || "", native: p.native || "", married: p.married || "" });
    setEditing(true);
  };
  const age = ageOf(p);
  const late = isLate(p);
  const ago = late ? yearsSince(p.died) : null;
  const umar = age == null ? null : late ? `${age} saal${ago != null ? `, ${ago ? `${ago} saal pehle` : "is saal"} swargvaas` : ""}` : `${age} saal`;
  const facts = [["Umar", umar], ["Ghar ka naam", p.nickname], ["Kaam", p.occupation], ["Padhai", p.education], ["Paitrik gaon", p.native], ["Shaadi", p.married]].filter(([, v]) => v);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await onSend({ type: "update", id, patch: form }); setEditing(false); toast("Badlaav save ho gaye."); }
    catch (er) { toast(er.message, "bad"); }
    setBusy(false);
  };

  const merge = async (keep) => {
    setBusy(true);
    try { await onSend({ type: "merge", keep, drop: id }); toast("Jod diya. Ab dono ek hi vyakti hain."); onSelect(keep); }
    catch (er) { toast(er.message, "bad"); }
    setBusy(false);
  };

  const remove = async () => {
    if (!confirm(`${displayName(p)} ko tree se hatana hai? Unke rishte bhi hat jayenge.`)) return;
    try { await onSend({ type: "delete", id }); toast("Hata diya."); onClose(); } catch (er) { toast(er.message, "bad"); }
  };

  const fam = [
    ["Mata-Pita", parentsOf(tree, id)],
    ["Jeevan-saathi", spousesOf(tree, id)],
    ["Bhai-Behen", siblingsOf(tree, id)],
    ["Santaan", childrenOf(tree, id)],
  ].filter(([, l]) => l.length);

  return (
    <aside className="sheet" aria-label={`${displayName(p)} ki jaankari`}>
      <button className="icon-btn sheet-x" onClick={onClose} aria-label="Band karein">✕</button>

      {!editing && (
        <>
          <div className="sheet-head">
            <Avatar person={p} size={112} />
            <h2>{p.placeholder ? (p.hint || "Naam pata nahi") : titledName(p)}</h2>
            {rel && <p className="rel-to-me">Aapke <b>{rel.word}</b></p>}
            {meId === id && <p className="rel-to-me">Yeh aap hain</p>}
            <p className="meta">{[yearsText(p), p.place].filter(Boolean).join(", ")}</p>
          </div>

          {p.placeholder && (
            <div className="ph-box">
              <p>Inka naam abhi kisi ne nahi joda. Aap jaante hain to bhar dijiye.</p>
              <div className="row">
                <button className="btn" onClick={startEdit}>Naam aur photo bhariye</button>
                <button className="btn ghost" onClick={() => setMerging((m) => !m)}>Yeh pehle se tree mein hain</button>
              </div>
              {merging && (
                <div className="merge-pick">
                  <p className="small">Tree mein yeh kaun hain? Chunte hi dono ek ho jayenge.</p>
                  <PersonPicker tree={tree} exclude={[id]} onPick={merge} />
                </div>
              )}
            </div>
          )}

          {facts.length > 0 && (
            <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          )}
          {p.bio && <p className="bio">{p.bio}</p>}

          <div className="sheet-actions">
            <button className="btn" onClick={() => onAddRelative(id)}>Rishtedar jodiye</button>
            {!p.placeholder && canEdit(tree.id, id, isAdmin) && <button className="btn ghost" onClick={startEdit}>Badlein</button>}
            {meId !== id && !p.placeholder && <button className="btn ghost" onClick={() => onSetMe(id)}>Yeh main hoon</button>}
            {meId && meId !== id && <button className="btn ghost" onClick={() => onFind(meId, id)}>Rishta samjhiye</button>}
          </div>

          {fam.map(([label, list]) => (
            <div key={label} className="fam">
              <h3>{label}</h3>
              <div className="fam-list">
                {list.map((x) => (
                  <button key={x.toString()} className="fam-chip" onClick={() => onSelect(x)}>
                    <Avatar person={tree.people[x]} size={34} />
                    <span>{tree.people[x].placeholder ? tree.people[x].hint || "?" : firstName(tree.people[x])}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}

          {!p.placeholder && <Stories key={id} person={p} meName={meId ? tree.people[meId]?.name : ""} isAdmin={isAdmin} onSend={onSend} toast={toast} />}

          {isAdmin && (
            <div className="admin-zone">
              <button className="link-btn danger" onClick={remove}>Tree se hatayein</button>
            </div>
          )}
        </>
      )}

      {editing && form && (
        <form className="form" onSubmit={save}>
          <h2 className="sheet-title">{p.placeholder ? "Jaankari bhariye" : "Jaankari badlein"}</h2>
          <div className="photo-row">
            <label className="photo-pick">
              <Avatar person={{ ...p, ...form, placeholder: !form.name }} size={92} />
              <span>{form.photo ? "Photo badlein" : "Photo lagaiye"}</span>
              <input type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files[0]; if (!f) return;
                try { setForm({ ...form, photo: await photoToDataUrl(f) }); } catch (er) { toast(er.message, "bad"); }
              }} />
            </label>
            {form.photo && <button type="button" className="link-btn" onClick={() => setForm({ ...form, photo: "" })}>Photo hatayein</button>}
          </div>
          <label className="field"><span>Poora naam</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} placeholder={p.hint || ""} autoFocus /></label>
          <div className="seg" role="radiogroup" aria-label="Ling">
            {[["M", "Purush"], ["F", "Mahila"]].map(([v, l]) => (
              <button type="button" key={v} className={form.gender === v ? "on" : ""} onClick={() => setForm({ ...form, gender: v })} role="radio" aria-checked={form.gender === v}>{l}</button>
            ))}
          </div>
          <TitleAndDeath form={form} setForm={setForm} />
          <label className="field"><span>Janm tithi (ya saal)</span><input value={form.born} onChange={(e) => setForm({ ...form, born: e.target.value })} placeholder="1970-08-15" maxLength={10} /></label>
          <label className="field"><span>Abhi kahan rehte hain</span><input value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} maxLength={80} /></label>
          <MoreFields form={form} setForm={setForm} open={!!(form.nickname || form.occupation || form.education || form.native || form.married || form.bio)} />
          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>Radd karein</button>
            <button className="btn" disabled={busy}>{busy ? "Save ho raha hai…" : "Save karein"}</button>
          </div>
        </form>
      )}
    </aside>
  );
}
