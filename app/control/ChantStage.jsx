"use client";
import SpellArea from "@/lib/SpellArea";
import { useEffect, useMemo, useState } from "react";
import { splitSlides, slidesOf } from "@/lib/library";
import { findRefs } from "@/lib/refs";
import { parseRef } from "@/lib/parseRef";
import Cutter, { linesFromSlides, slidesFromLines } from "./Cutter";
import { useT } from "@/lib/i18n/client";

const field = "w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 ring-amber-400";
const ghost = "px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-sm transition duration-100 active:scale-95";

// Écran dédié aux chants : le chant ouvert occupe toute la colonne centrale.
export default function ChantStage({ item, bible, refOf, textOf, isLiveVerse, liveSlide, pausedSlide, onSlide, onVerse, onUpdate, onRemove }) {
  const tr = useT();
  const [mode, setMode] = useState("view");               // "view" | "all" (tout le texte) | "cut" (choisir les coupures)
  const [f, setF] = useState({ title: "", person: "", text: "" });
  const [error, setError] = useState("");
  const [vq, setVq] = useState("");
  const [titleEdit, setTitleEdit] = useState(null);    // null = titre affiché, sinon texte en cours de saisie
  const [edit, setEdit] = useState(null);                 // { i, isNew } : un seul couplet en cours de modification
  const [draft, setDraft] = useState("");
  const [lines, setLines] = useState([]);                 // mode "cut" : [{ t, cut }]  (cut = coupure après cette ligne)

  const slides = useMemo(() => (item ? slidesOf(item) : []), [item]);
  const detected = useMemo(() => (item ? findRefs(item.text, bible) : []), [item, bible]);

  const vResults = useMemo(() => {
    const ref = bible && vq.trim() ? parseRef(vq) : null;
    if (!ref) return [];
    return ref.books.slice(0, 4).map((b) => {
      const c = ref.chapter ? ref.chapter - 1 : 0;
      const v = ref.verse ? ref.verse - 1 : 0;
      if (bible[b]?.[c]?.[v] === undefined) return null;
      return { b, c, v, vEnd: ref.verseEnd ? ref.verseEnd - 1 : null };
    }).filter(Boolean);
  }, [vq, bible]);

  useEffect(() => { setMode("view"); setEdit(null); setTitleEdit(null); setVq(""); setError(""); }, [item?.id]);

  useEffect(() => {
    if (liveSlide && item && liveSlide.id === item.id)
      document.getElementById(`c-${item.id}-${liveSlide.i}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [liveSlide]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-700 p-10 text-center text-neutral-500">
        <div className="text-3xl mb-2">♪</div>
        {tr("cs.empty", { plus: "\u0001" }).split("\u0001").flatMap((p, i) => i ? [<span key={i} className="text-amber-400">+</span>, p] : [p])}
      </div>
    );
  }

  // enregistre la liste de diapositives ; si la diapositive à l'écran a changé, l'écran est mis à jour
  const commit = (next, refreshIdx) => {
    onUpdate(item.id, { slides: next, text: next.join("\n\n") });
    if (refreshIdx != null && liveSlide && liveSlide.id === item.id && liveSlide.i === refreshIdx && next[refreshIdx]) onSlide(item, refreshIdx, next);
  };

  /* ───── tout le texte ───── */
  const startAll = () => { setF({ title: item.title, person: item.person || "", text: slides.join("\n\n") }); setError(""); setMode("all"); };
  const saveAll = () => {
    const text = f.text.trim();
    if (!text) { setError(tr("cs.lyricsEmpty")); return; }
    const next = splitSlides(text, Infinity);              // on respecte exactement les lignes vides
    onUpdate(item.id, { title: f.title.trim() || text.split("\n")[0].slice(0, 60), person: f.person.trim(), slides: next, text: next.join("\n\n") });
    setMode("view");
  };

  /* ───── choisir où couper ───── */
  const startCut = () => { setLines(linesFromSlides(slides)); setMode("cut"); };
  const toggleCut = (i) => setLines((cur) => cur.map((l, k) => (k === i ? { ...l, cut: !l.cut } : l)));
  const saveCut = () => { commit(slidesFromLines(lines)); setMode("view"); };

  /* ───── un seul couplet ───── */
  const saveEdit = () => {
    const t = draft.trim();
    if (!t) return;
    const next = [...slides];
    if (edit.isNew) next.splice(edit.i, 0, t); else next[edit.i] = t;
    commit(next, edit.isNew ? null : edit.i);
    setEdit(null);
  };
  const removeSlide = (i) => {
    if (!window.confirm(tr("cs.confirmSlide", { n: i + 1 }))) return;
    commit(slides.filter((_, k) => k !== i));
  };
  const paused = pausedSlide && pausedSlide.id === item.id ? pausedSlide : null;

  if (mode === "all") {
    return (
      <div className="rounded-xl bg-neutral-800/60 border border-neutral-700 p-4 space-y-2">
        <div className="text-sm font-medium text-amber-400">{tr("cs.editAll")}</div>
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={tr("cs.titlePh")} className={field} />
        <input value={f.person} onChange={(e) => setF({ ...f, person: e.target.value })} placeholder={tr("cs.authorPh")} className={field} />
        <SpellArea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} rows={18} className={`${field} resize-y leading-relaxed text-base`} />
        <p className="text-xs text-neutral-500">{tr("cs.allHint", { dashes: "\u0001" }).split("\u0001").flatMap((p, i) => i ? [<span key={i} className="text-neutral-300">---</span>, p] : [p])}</p>
        {error && <p className="text-xs text-red-400">{error}</p>}
        <div className="grid grid-cols-2 gap-2 pt-1 max-w-sm">
          <button onClick={() => setMode("view")} className={ghost}>{tr("common.cancel")}</button>
          <button onClick={saveAll} className="rounded-lg bg-amber-400 text-black font-medium py-2 text-sm transition duration-100 active:scale-95">{tr("common.save")}</button>
        </div>
      </div>
    );
  }

  if (mode === "cut") {
    return (
      <div className="rounded-xl bg-neutral-800/60 border border-neutral-700 p-4">
        <div className="flex items-center justify-between gap-3 mb-1">
          <div className="text-sm font-medium text-amber-400">{tr("cs.cutTitle")}</div>
          <div className="flex gap-2">
            <button onClick={() => setMode("view")} className={ghost}>{tr("common.cancel")}</button>
            <button onClick={saveCut} className="rounded-lg bg-amber-400 text-black font-medium px-4 py-1.5 text-sm transition duration-100 active:scale-95">{tr("common.save")}</button>
          </div>
        </div>
        <p className="text-xs text-neutral-500 mb-3">{tr("cs.cutHint")}</p>
        <Cutter lines={lines} onToggle={toggleCut} />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          {titleEdit !== null ? (
            <div className="flex items-center gap-2">
              <input autoFocus value={titleEdit} onChange={(e) => setTitleEdit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { if (titleEdit.trim()) onUpdate(item.id, { title: titleEdit.trim() }); setTitleEdit(null); }
                  if (e.key === "Escape") setTitleEdit(null);
                }}
                className="min-w-0 flex-1 bg-neutral-900 border border-amber-400 rounded-lg px-3 py-1 text-lg font-semibold outline-none" />
              <button onClick={() => { if (titleEdit.trim()) onUpdate(item.id, { title: titleEdit.trim() }); setTitleEdit(null); }}
                className="rounded-lg bg-amber-400 text-black font-medium px-3 py-1.5 text-sm transition duration-100 active:scale-95">OK</button>
              <button onClick={() => setTitleEdit(null)} className={ghost}>{tr("common.cancel")}</button>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-xl font-semibold leading-tight truncate">{item.title}</h2>
              <button onClick={() => setTitleEdit(item.title)} title={tr("cs.editTitle")}
                className="shrink-0 w-7 h-7 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-amber-400 text-sm transition duration-100 active:scale-90">✎</button>
            </div>
          )}
          <div className="text-xs text-neutral-500 mt-0.5">
            {[item.person, tr(slides.length > 1 ? "cb.slides.many" : "cb.slides.one", { n: slides.length })].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 shrink-0">
          <button onClick={startCut} className={`${ghost} text-amber-400`}>{tr("cs.split")}</button>
          <button onClick={startAll} className={ghost}>{tr("cs.allText")}</button>
          <button onClick={() => { if (window.confirm(tr("cs.confirmSong", { title: item.title }))) onRemove(item.id); }} className={`${ghost} text-neutral-400 hover:text-red-400`}>{tr("common.delete")}</button>
        </div>
      </div>

      {/* couplets et refrains */}
      <div className="grid gap-2 grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {slides.map((s, i) => {
          const live = liveSlide && liveSlide.id === item.id && liveSlide.i === i;
          if (edit && !edit.isNew && edit.i === i) {
            return (
              <div key={i} className="rounded-xl border border-amber-400 bg-neutral-800 p-2 space-y-2">
                <SpellArea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={Math.max(4, draft.split("\n").length + 1)} className={`${field} text-center font-semibold`} />
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setEdit(null)} className={ghost}>{tr("common.cancel")}</button>
                  <button onClick={saveEdit} className="rounded-lg bg-amber-400 text-black font-medium py-1.5 text-sm transition duration-100 active:scale-95">OK</button>
                </div>
              </div>
            );
          }
          return (
            <div key={i} id={`c-${item.id}-${i}`} role="button" tabIndex={0} onClick={() => onSlide(item, i, slides)}
              onKeyDown={(e) => { if (e.key === "Enter") onSlide(item, i, slides); }}
              className={`group relative text-center rounded-xl border px-3 py-3 pt-6 whitespace-pre-line leading-snug font-semibold text-sm cursor-pointer select-none transition duration-100 active:scale-[0.98] ${live ? "bg-green-600 border-green-500 text-white" : "bg-neutral-800 border-neutral-700 text-neutral-100 hover:border-amber-400/60 hover:bg-neutral-700/70"}`}>
              <span className={`absolute top-1.5 left-2.5 text-xs font-medium ${live ? "text-green-100" : "text-neutral-500"}`}>{i + 1}</span>
              <span className="absolute top-1 right-1.5 flex gap-1 opacity-60 group-hover:opacity-100">
                <button title={tr("cs.editSlide")} onClick={(e) => { e.stopPropagation(); setEdit({ i, isNew: false }); setDraft(s); }}
                  className="w-6 h-6 rounded-md bg-black/30 hover:bg-black/60 text-xs">✎</button>
                <button title={tr("cs.deleteSlide")} onClick={(e) => { e.stopPropagation(); removeSlide(i); }}
                  className="w-6 h-6 rounded-md bg-black/30 hover:bg-red-600 text-xs">✕</button>
              </span>
              {s}
            </div>
          );
        })}

        {edit?.isNew ? (
          <div className="rounded-xl border border-amber-400 bg-neutral-800 p-2 space-y-2">
            <SpellArea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} placeholder={tr("cs.newSlide")} className={`${field} text-center font-semibold`} />
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setEdit(null)} className={ghost}>{tr("common.cancel")}</button>
              <button onClick={saveEdit} className="rounded-lg bg-amber-400 text-black font-medium py-1.5 text-sm transition duration-100 active:scale-95">{tr("common.add")}</button>
            </div>
          </div>
        ) : (
          <button onClick={() => { setEdit({ i: slides.length, isNew: true }); setDraft(""); }}
            className="rounded-xl border border-dashed border-neutral-600 py-3 text-sm text-neutral-400 hover:text-amber-400 hover:border-amber-400/60 transition duration-100 active:scale-[0.98]">
            {tr("cs.addSlide")}
          </button>
        )}
      </div>
    </div>
  );
}
