import { useMemo, useState } from "react";
import { RELATIONS, RELATION_GROUPS, RELATION_BY_KEY, resolveJoin } from "../model/relations.js";
import { displayName, firstName, childrenOf, parentsOf } from "../model/graph.js";
import { photoToDataUrl } from "../store.js";
import { Avatar, Modal, PersonPicker, MoreFields, TitleAndDeath } from "./ui.jsx";

/**
 * mode "self":  a visitor adds themselves ("Main bhi judun")
 * mode "other": add a relative of `anchorId`
 */
export default function JoinWizard({ tree, anchorId: initialAnchor = null, mode = "self", onClose, onSave, onSameAs }) {
  const [anchor, setAnchor] = useState(initialAnchor);
  const [relKey, setRelKey] = useState(null);
  const [choices, setChoices] = useState({});
  const [stage, setStage] = useState(initialAnchor ? "relation" : "anchor");
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState({ title: "", died: "", bio: "", name: "", born: "", place: "", photo: "", gender: "", nickname: "", occupation: "", education: "", native: "", married: "" });
  const [useExisting, setUseExisting] = useState(false);
  const [existingId, setExistingId] = useState(null);
  const [shareChildren, setShareChildren] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sameAs, setSameAs] = useState(null);

  const anchorP = anchor ? tree.people[anchor] : null;
  const rel = relKey ? RELATION_BY_KEY[relKey] : null;
  const self = mode === "self";

  // keep asking "which one?" until the path is clear
  const probe = useMemo(() => {
    if (!anchor || !relKey) return null;
    return resolveJoin(tree, anchor, relKey, { choices, person: { name: "x" }, shareChildren, self: mode === "self" });
  }, [tree, anchor, relKey, choices, shareChildren, mode]);

  const finalRes = useMemo(() => {
    if (stage !== "preview") return null;
    return resolveJoin(tree, anchor, relKey, {
      choices, shareChildren, self,
      existingId: useExisting ? existingId : null,
      person: { ...form, gender: form.gender || rel.steps[rel.steps.length - 1].g || "" },
    });
  }, [stage, tree, anchor, relKey, choices, form, useExisting, existingId, shareChildren, rel, self]);

  const pickRelation = (key) => {
    setRelKey(key); setChoices({}); setErr("");
    const r = resolveJoin(tree, anchor, key, { person: { name: "x" }, self: mode === "self" });
    if (r.error) { setErr(r.error); return; }
    setStage(r.question ? "question" : "details");
  };

  const answer = (step, value) => {
    const next = { ...choices, [step]: value };
    setChoices(next);
    const r = resolveJoin(tree, anchor, relKey, { choices: next, person: { name: "x" }, self: mode === "self" });
    if (r.error) { setErr(r.error); return; }
    setErr("");
    if (r.sameAs) { setSameAs(r.sameAs); setStage("same"); return; }
    if (r.filled) {
      // filling an empty card: start the form with what we know
      const ph = tree.people[r.filled];
      setForm((f) => ({ ...f, gender: f.gender || ph.gender || "" }));
    }
    if (!r.question) setStage("details");
  };

  const onPhoto = async (file) => {
    try { setForm((f) => ({ ...f, photo: "" })); const url = await photoToDataUrl(file); setForm((f) => ({ ...f, photo: url })); }
    catch (e) { setErr(e.message); }
  };

  const save = async () => {
    if (!finalRes?.plan) return;
    setBusy(true); setErr("");
    try {
      await onSave({ type: "batch", ...finalRes.plan }, finalRes.newId, self);
    } catch (e) { setErr(e.message); setBusy(false); }
  };

  const groups = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return RELATION_GROUPS.map((g) => ({
      g, items: RELATIONS.filter((r) => r.group === g && (!f || `${r.hi} ${r.en}`.toLowerCase().includes(f))),
    })).filter((x) => x.items.length);
  }, [filter]);

  const lastStep = rel?.steps[rel.steps.length - 1];
  const kidsSharing = rel && lastStep.s === "S" && rel.steps.length === 1
    ? childrenOf(tree, anchor).filter((c) => parentsOf(tree, c).length === 1) : [];

  const title = self ? "Parivar mein judiye" : `${firstName(anchorP) || "Kisi"} ka rishtedar jodiye`;

  return (
    <Modal title={title} onClose={onClose} wide>
      {err && <p className="err" role="alert">{err}</p>}

      {stage === "anchor" && (
        <section>
          <p className="lead">{self ? "Tree mein aap kisko jaante hain? Kisi bhi rishtedar ko chuniye: Dada, Mama, Bhabhi, koi bhi." : "Kiske rishtedar ko jodna hai?"}</p>
          <PersonPicker tree={tree} autoFocus onPick={(id) => { setAnchor(id); setStage("relation"); }} />
        </section>
      )}

      {stage === "relation" && anchorP && (
        <section>
          <div className="anchor-line">
            <Avatar person={anchorP} size={44} />
            <p className="lead">{self ? <>Aap <b>{displayName(anchorP)}</b> ke kya lagte hain?</> : <>Naya vyakti <b>{displayName(anchorP)}</b> ka kya lagta hai?</>}</p>
            {!initialAnchor && <button className="link-btn" onClick={() => setStage("anchor")}>Badlein</button>}
          </div>
          <input type="search" className="rel-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Rishta dhoondhiye: mama, bhabhi, cousin…" aria-label="Rishta dhoondhiye" />
          {groups.map(({ g, items }) => (
            <div key={g} className="rel-group">
              <h3>{g}</h3>
              <div className="chips">
                {items.map((r) => (
                  <button key={r.key} type="button" className="chip" onClick={() => pickRelation(r.key)} title={r.en}>
                    <span>{r.hi}</span><small>{r.en}</small>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {stage === "question" && probe?.question && (
        <section>
          <p className="lead">{probe.question.prompt}</p>
          <div className="options">
            {probe.question.options.map((o) => (
              <button key={o.id} type="button" className="opt" onClick={() => answer(probe.question.step, o.id)}>
                <Avatar person={tree.people[o.id]} size={40} />
                <span>{o.placeholder ? (tree.people[o.id].hint || "Naam pata nahi") : o.name}</span>
              </button>
            ))}
            <button type="button" className="opt new" onClick={() => answer(probe.question.step, "new")}>
              <span className="avatar ph" style={{ width: 40, height: 40 }}>+</span>
              <span>{probe.question.newLabel}</span>
            </button>
          </div>
          <button className="link-btn" onClick={() => { setStage("relation"); setChoices({}); }}>Rishta badlein</button>
        </section>
      )}

      {stage === "same" && sameAs && (
        <section>
          <div className="anchor-line">
                        <p className="lead"><b>{displayName(tree.people[sameAs])}</b> pehle se tree mein hain, dobara jodne ki zaroorat nahi.</p>
          </div>
          <div className="actions">
            <button className="btn ghost" onClick={() => { setStage("question"); setChoices((c) => { const n = { ...c }; delete n[rel.steps.length - 1]; return n; }); }}>Peeche</button>
            {self
              ? <button className="btn" onClick={() => onSameAs(sameAs, true)}>Haan, yeh main hoon</button>
              : <button className="btn" onClick={() => onSameAs(sameAs, false)}>Unka card dikhaiye</button>}
          </div>
        </section>
      )}

      {stage === "details" && rel && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); if (!useExisting && !form.name.trim()) { setErr("Naam likhna zaroori hai."); return; } if (useExisting && !existingId) { setErr("Tree mein se vyakti chuniye."); return; } setErr(""); setStage("preview"); }}>
          <p className="lead">{self ? <>Aap <b>{displayName(anchorP)}</b> ke <b>{rel.hi}</b>. Ab apne baare mein bataiye.</> : <><b>{displayName(anchorP)}</b> ke <b>{rel.hi}</b> ke baare mein bataiye.</>}</p>

          {!self && (
            <label className="check">
              <input type="checkbox" checked={useExisting} onChange={(e) => setUseExisting(e.target.checked)} />
              Yeh vyakti pehle se tree mein hain (do hisson ko jodna hai)
            </label>
          )}

          {useExisting ? (
            <PersonPicker tree={tree} exclude={[anchor]} selected={existingId} onPick={setExistingId} />
          ) : (
            <>
              <div className="photo-row">
                <label className="photo-pick">
                  <Avatar person={{ ...form, name: form.name || "?" }} size={84} />
                  <span>{form.photo ? "Photo badlein" : "Photo lagaiye"}</span>
                  <input type="file" accept="image/*" onChange={(e) => e.target.files[0] && onPhoto(e.target.files[0])} hidden />
                </label>
                <div className="grow">
                  <label className="field"><span>Poora naam</span>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} autoFocus required />
                  </label>
                  {!lastStep.g && (
                    <div className="seg" role="radiogroup" aria-label="Ling">
                      {[["M", "Purush"], ["F", "Mahila"]].map(([v, l]) => (
                        <button type="button" key={v} className={form.gender === v ? "on" : ""} onClick={() => setForm({ ...form, gender: v })} role="radio" aria-checked={form.gender === v}>{l}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <TitleAndDeath form={{ ...form, gender: form.gender || lastStep.g || "" }} setForm={(f) => setForm({ ...f, gender: form.gender })} />
              <div className="two">
                <label className="field"><span>Janm tithi (ya saal)</span>
                  <input value={form.born} onChange={(e) => setForm({ ...form, born: e.target.value })} placeholder="1998-05-21 ya 1998" maxLength={10} inputMode="numeric" />
                </label>
                <label className="field"><span>Abhi kahan rehte hain</span>
                  <input value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} placeholder="Varanasi" maxLength={80} />
                </label>
              </div>
              <MoreFields form={form} setForm={setForm} />
            </>
          )}

          {kidsSharing.length > 0 && (
            <label className="check">
              <input type="checkbox" checked={shareChildren} onChange={(e) => setShareChildren(e.target.checked)} />
              {kidsSharing.map((c) => firstName(tree.people[c])).join(", ")} ke {lastStep.g === "F" ? "Mata" : "Pita"} bhi yahi hain
            </label>
          )}

          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => setStage("relation")}>Peeche</button>
            <button type="submit" className="btn">Aage</button>
          </div>
        </form>
      )}

      {stage === "preview" && finalRes && (
        <section>
          {finalRes.error ? <p className="err">{finalRes.error}</p> : (
            <>
              <p className="lead">Aise judenge:</p>
              <ol className="path">
                {finalRes.path.map((id, i) => {
                  const filled = finalRes.filled === id;
                  const p = filled ? { ...tree.people[id], ...form, placeholder: false } : finalRes.plan.people.find((x) => x.id === id) || tree.people[id];
                  const isNew = filled || (finalRes.plan.people.some((x) => x.id === id) && !p.placeholder);
                  return (
                    <li key={id} className={p.placeholder ? "ph" : isNew ? "new" : ""}>
                      <Avatar person={p} size={46} />
                      <span>
                        <b>{p.placeholder ? p.hint : displayName(p)}</b>
                        <small>{i === 0 ? "Pehle se tree mein" : p.placeholder ? "Naam baad mein koi bhi bhar sakta hai" : filled ? "Khaali card mein jaankari bhari jayegi" : isNew ? (self ? "Aap" : "Naya vyakti") : "Pehle se tree mein"}</small>
                      </span>
                    </li>
                  );
                })}
              </ol>
              {finalRes.placeholders.length > 0 && (
                <p className="note">Beech ke {finalRes.placeholders.length} log abhi tree mein nahi the, isliye unki jagah khaali dabba bana diya hai. Jo unhe jaanta ho, baad mein naam aur photo bhar sakta hai.</p>
              )}
              <div className="actions">
                <button className="btn ghost" onClick={() => setStage("details")}>Peeche</button>
                <button className="btn" disabled={busy} onClick={save}>{busy ? "Jod rahe hain…" : self ? "Mujhe jodiye" : "Jodiye"}</button>
              </div>
            </>
          )}
        </section>
      )}
    </Modal>
  );
}
