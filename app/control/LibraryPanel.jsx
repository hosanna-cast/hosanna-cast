"use client";
import SpellArea from "@/lib/SpellArea";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { splitSlides } from "@/lib/library";
import { findRefs, hasRef } from "@/lib/refs";
import { readTextFile, readNoteFile } from "@/lib/readFile";
import { fold } from "@/lib/textUtil";
import { parseRef } from "@/lib/parseRef";
import ChantPlaylists from "./ChantPlaylists";
import Cutter, { linesFromSlides, slidesFromLines } from "./Cutter";
import { intlLocale } from "@/lib/i18n";
import { useT, useLocale } from "@/lib/i18n/client";

const COPY = {
  notes: ["list", "search", "empty", "person", "add", "paste"].map((k) => [k, `lib.notes.${k}`]),
  chants: ["list", "search", "empty", "person", "add", "paste"].map((k) => [k, `lib.chants.${k}`]),
};
const Pencil = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="M13.5 6.5l3 3" /></svg>
);
const Trash = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12" /><path d="M9 7V4h6v3" /></svg>
);
const field = "w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 ring-amber-400";

export default function LibraryPanel({ kind, items, ready, onAdd, onRemove, onUpdate, onPick, selectedId, bible, refOf, textOf, isLiveVerse, liveSlide, pausedSlide, onSlide, onVerse, playlists, onKeyPhrase, onOpen, canAnalyze, stage = null, plOpenId, onPlOpenId }) {
  const tr = useT();
  const locale = useLocale();
  const t = Object.fromEntries(COPY[kind].map(([k, key]) => [k, tr(key)]));
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [f, setF] = useState({ title: "", person: "", session: "", text: "", manual: false, keys: [], fromFile: false });
  const autoRef = useRef(null);                    // note qui vient d'être importée sans gras : on lance l'analyse tout de suite
  const [showText, setShowText] = useState(false);   // notes : le texte complet est caché, on ne montre que versets et points clés
  const openIdRef = useRef(null);
  const [ana, setAna] = useState(null);                // analyse IA : { status, msg, points, sel }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [cutLines, setCutLines] = useState(null);         // découpage des paroles à l'ajout (chants)
  const [vq, setVq] = useState("");                       // « aller au verset » (chants)

  const open = items.find((x) => x.id === openId) || null;
  useEffect(() => { openIdRef.current = openId; setShowText(false); setAna(null); }, [openId]);
  // la page sait quelle note est ouverte (le champ « Texte rapide » peut y garder des phrases clés)
  useEffect(() => { onOpen?.(openId); return () => onOpen?.(null); }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps
  const slides = useMemo(() => (open ? splitSlides(open.text) : []), [open]);
  const verses = useMemo(() => (open ? findRefs(open.text, bible) : []), [open, bible]);

  const vResults = useMemo(() => {
    const ref = bible && vq.trim() ? parseRef(vq) : null;
    if (!ref) return [];
    return ref.books.slice(0, 3).map((b) => {
      const c = ref.chapter ? ref.chapter - 1 : 0;
      const v = ref.verse ? ref.verse - 1 : 0;
      if (bible[b]?.[c]?.[v] === undefined) return null;
      return { b, c, v, vEnd: ref.verseEnd ? ref.verseEnd - 1 : null };
    }).filter(Boolean);
  }, [vq, bible]);

  const filtered = useMemo(() => {
    const n = fold(q.trim());
    return n ? items.filter((x) => fold([x.title, x.person, x.session].join(" ")).includes(n)) : items;
  }, [items, q]);

  const groups = useMemo(() => {
    if (kind !== "notes") return [["", [...filtered].sort((a, b) => a.title.localeCompare(b.title, intlLocale(locale)))]];
    const m = new Map();
    for (const x of filtered) {
      const k = x.session || tr("lib.noSession");
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    }
    return [...m.entries()];
  }, [filtered, kind, locale]);

  // la diapositive projetée reste visible dans la liste
  useEffect(() => {
    if (liveSlide && open && liveSlide.id === open.id)
      document.getElementById(`s-${open.id}-${liveSlide.i}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [liveSlide]); // eslint-disable-line react-hooks/exhaustive-deps

  const startAdd = () => {
    setF({ title: "", person: "", session: kind === "notes" ? items[0]?.session || tr("lib.defaultSession", { date: new Date().toLocaleDateString(intlLocale(locale)) }) : "", text: "", manual: false, keys: [], fromFile: false });
    setCutLines(null);
    setError("");
    setAdding(true);
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const { text, keys } = kind === "notes" ? await readNoteFile(file) : { text: await readTextFile(file, kind), keys: [] };
      setF((cur) => ({ ...cur, text, keys, fromFile: kind === "notes", title: cur.title || file.name.replace(/\.[^.]+$/, "") }));
      setError("");
    } catch (err) {
      setError(err.message ? tr(err.message, err.vars) : tr("lib.readFail"));
    } finally { setBusy(false); }
  };

  const submit = () => {
    const text = f.text.trim();
    if (!text) { setError(tr("lib.needText")); return; }
    const title = f.title.trim() || text.split("\n")[0].slice(0, 60);
    const id = onAdd({ title, person: f.person.trim(), session: kind === "notes" ? f.session.trim() : "", text, ...(kind === "notes" && f.keys?.length ? { keys: f.keys } : {}), ...(kind === "chants" ? { slides: splitSlides(text, f.manual ? Infinity : undefined) } : {}) });
    setAdding(false);
    if (kind === "chants") onPick?.(id);
    else {
      setOpenId(id);
      if (canAnalyze && !f.keys?.length && text.length >= 40) autoRef.current = id;   // pas de gras : on propose des points clés
    }
  };

  // analyse IA d'une note : propose des points clés, l'équipe coche ceux à garder
  const analyze = async () => {
    if (!open) return;
    const id = open.id;
    if ((open.text || "").trim().length < 40) { setAna({ status: "error", msg: tr("lib.tooShort"), points: [], sel: [] }); return; }
    setAna({ status: "loading", points: [], sel: [] });
    try {
      const r = await fetch("/api/analyze-note", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: open.text, lang: locale }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || tr("lib.analyzeFail"));
      const have = new Set((open.keys || []).map((k) => k.trim()));
      const points = d.points.filter((p) => !have.has(p) && !hasRef(p));   // un verset n'est pas une phrase clé
      setAna((cur) => (cur && openIdRef.current === id ? { status: "ready", points, sel: points.map((_, i) => i) } : cur));
    } catch (e) {
      setAna((cur) => (cur && openIdRef.current === id ? { status: "error", msg: e.message || tr("lib.analyzeFail"), points: [], sel: [] } : cur));
    }
  };
  const keepAnalysis = () => {
    if (!open || !ana?.points) return;
    onUpdate(open.id, { keys: [...(open.keys || []), ...ana.sel.slice().sort((a, b) => a - b).map((i) => ana.points[i])] });
    setAna(null);
  };

  useEffect(() => { if (open && autoRef.current === open.id) { autoRef.current = null; analyze(); } }, [open?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // crayon / poubelle dans la liste des notes
  const editItem = (x) => { setF({ title: x.title, person: x.person || "", session: x.session || "", text: x.text || "", manual: false, keys: [], fromFile: false }); setError(""); setOpenId(x.id); setEditing(true); };
  const deleteItem = (x) => { if (window.confirm(tr("lib.confirmDelete", { title: x.title }))) { onRemove(x.id); if (openId === x.id) setOpenId(null); } };

  /* ───── formulaire d'ajout ───── */
  if (adding && cutLines) {
    return (
      <div>
        <div className="text-sm font-medium text-amber-400 mb-1">{tr("cs.cutTitle")}</div>
        <p className="text-xs text-neutral-500 mb-3">{tr("lib.cutHint")}</p>
        <Cutter lines={cutLines} onToggle={(i) => setCutLines((cur) => cur.map((l, k) => (k === i ? { ...l, cut: !l.cut } : l)))} />
        <div className="grid grid-cols-2 gap-2 pt-3">
          <button onClick={() => setCutLines(null)} className="rounded-lg bg-neutral-800 hover:bg-neutral-700 py-2 text-sm transition duration-100 active:scale-95">{tr("lib.back")}</button>
          <button onClick={() => { setF((cur) => ({ ...cur, text: slidesFromLines(cutLines).join("\n\n"), manual: true })); setCutLines(null); }}
            className="rounded-lg bg-amber-400 text-black font-medium py-2 text-sm transition duration-100 active:scale-95">{tr("kp.validate")}</button>
        </div>
      </div>
    );
  }
  if (adding) {
    return (
      <div className="space-y-2">
        <div className="text-sm font-medium mb-1">{t.add}</div>
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={tr("cs.titlePh")} className={field} />
        <input value={f.person} onChange={(e) => setF({ ...f, person: e.target.value })} placeholder={t.person} className={field} />
        {kind === "notes" && (
          <>
            <input list="sessions" value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })} placeholder={tr("lib.sessionPh")} className={field} />
            <datalist id="sessions">{[...new Set(items.map((x) => x.session).filter(Boolean))].map((s) => <option key={s} value={s} />)}</datalist>
          </>
        )}
        <label className="block border border-dashed border-neutral-600 rounded-lg px-3 py-3 text-center text-sm text-neutral-400 hover:bg-neutral-700/40 cursor-pointer transition duration-100 active:scale-[0.98]">
          {busy ? tr("lib.readingFile") : tr("lib.chooseFile")}
          <input type="file" accept=".txt,.md,.docx" onChange={onFile} className="hidden" />
        </label>
        {kind === "notes" && f.fromFile && !f.keys?.length && f.text.trim() && <p className="text-xs text-amber-300">{tr("lib.noBold")}{canAnalyze ? tr("lib.noBoldAnalyze") : ""}</p>}
        {kind === "notes" && f.keys?.length > 0 && <p className="text-xs text-sky-300">{tr(f.keys.length > 1 ? "lib.keysFound.many" : "lib.keysFound.one", { n: f.keys.length })}</p>}
        <SpellArea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} rows={7} placeholder={t.paste} className={`${field} resize-y`} />
        {kind === "chants" && (
          <button disabled={!f.text.trim()} onClick={() => setCutLines(linesFromSlides(splitSlides(f.text, Infinity)))}
            className="w-full rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-400 py-2 text-sm transition duration-100 active:scale-95 disabled:opacity-40 disabled:pointer-events-none">
            {tr("lib.splitLyrics")}
          </button>
        )}
        {error && <p className="text-xs text-red-400">{error}</p>}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button onClick={() => setAdding(false)} className="rounded-lg bg-neutral-800 hover:bg-neutral-700 py-2 text-sm transition duration-100 active:scale-95">{tr("common.cancel")}</button>
          <button onClick={submit} className="rounded-lg bg-amber-400 text-black font-medium py-2 text-sm transition duration-100 active:scale-95">{tr("common.add")}</button>
        </div>
      </div>
    );
  }

  /* ───── modification ───── */
  if (open && editing) {
    const save = () => {
      const text = f.text.trim();
      if (!text && !(open.keys || []).length) { setError(tr("lib.textEmpty")); return; }
      onUpdate(open.id, { title: f.title.trim() || text.split("\n")[0].slice(0, 60) || open.title, person: f.person.trim(), session: kind === "notes" ? f.session.trim() : "", text });
      setEditing(false);
    };
    return (
      <div className="space-y-2">
        <div className="text-sm font-medium mb-1">{tr("lib.editTitle")}</div>
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={tr("cs.titlePh")} className={field} />
        <input value={f.person} onChange={(e) => setF({ ...f, person: e.target.value })} placeholder={t.person} className={field} />
        {kind === "notes" && <input value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })} placeholder={tr("lib.sessionShort")} className={field} />}
        <SpellArea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} rows={14} className={`${field} resize-y leading-relaxed`} />
        <p className="text-[11px] text-neutral-500">{tr("lib.emptyLineHint", { dashes: "\u0001" }).split("\u0001").flatMap((p, i) => i ? [<span key={i} className="text-neutral-300">---</span>, p] : [p])}</p>
        {error && <p className="text-xs text-red-400">{error}</p>}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button onClick={() => { setEditing(false); setError(""); }} className="rounded-lg bg-neutral-800 hover:bg-neutral-700 py-2 text-sm transition duration-100 active:scale-95">{tr("common.cancel")}</button>
          <button onClick={save} className="rounded-lg bg-amber-400 text-black font-medium py-2 text-sm transition duration-100 active:scale-95">{tr("common.save")}</button>
        </div>
      </div>
    );
  }

  /* ───── élément ouvert ───── */
  if (open) {
    const isChant = kind === "chants";
    const startEdit = () => { setF({ title: open.title, person: open.person || "", session: open.session || "", text: open.text }); setError(""); setEditing(true); };
    const big = kind === "notes" && !!stage;          // note ouverte dans la colonne centrale : texte plus grand, phrases clés sur 2 colonnes
    const view = (
      <div>
        <div className="flex items-center justify-between mb-2 text-sm">
          <button onClick={() => { setOpenId(null); setVq(""); }} className="text-amber-400 hover:underline">{big ? tr("lib.closeNote") : `‹ ${t.list}`}</button>
          <span className="flex gap-3">
            <button onClick={startEdit} className="text-xs text-neutral-400 hover:text-amber-400">{tr("common.edit")}</button>
          <button onClick={() => { if (window.confirm(tr("lib.confirmDelete", { title: open.title }))) { onRemove(open.id); setOpenId(null); } }} className="text-xs text-neutral-500 hover:text-red-400">{tr("common.delete")}</button>
          </span>
        </div>
        <div className="font-medium leading-snug">{open.title}</div>
        <div className="text-xs text-neutral-500 mb-3">
          {[open.person, open.session].filter(Boolean).join(" · ") || "\u00a0"}
          {" · "}{isChant ? tr(slides.length > 1 ? "cb.slides.many" : "cb.slides.one", { n: slides.length }) : tr((open.keys || []).length > 1 ? "lib.keyPhrases.many" : "lib.keyPhrases.one", { n: (open.keys || []).length })}
        </div>

        {!isChant && (
        <div className="mb-3">
          <div className="text-xs text-neutral-500 mb-1.5">{tr("lib.noteVerses")}</div>
          {!bible ? (
            !isChant && <p className="text-xs text-neutral-500">{tr("ov.loadingBible")}</p>
          ) : verses.length ? (
            <div className="flex flex-wrap gap-1.5">
              {verses.map((r, i) => (
                <button key={i} onClick={() => onVerse(r)}
                  className={`px-2.5 py-0.5 rounded-full text-xs border transition duration-100 active:scale-90 ${isLiveVerse(r) ? "bg-green-600 border-green-600 text-white" : "border-blue-400/60 text-blue-300 hover:bg-blue-400/10"}`}>
                  {refOf(r)}
                </button>
              ))}
            </div>
          ) : !isChant ? (
            <p className="text-xs text-neutral-500">{tr("lib.noVerse")}</p>
          ) : null}
        </div>
        )}

        {kind === "notes" && (() => {
          const keys = open.keys || [];
          const verseKeys = keys.filter((x) => hasRef(x)).length;
          return (
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1.5">
                <div className="text-xs text-neutral-500">{tr("lib.noteKeys")}{keys.length ? ` · ${keys.length}` : ""}</div>
                {canAnalyze && verseKeys > 0 && (
                  <button onClick={() => onUpdate(open.id, { keys: keys.filter((x) => !hasRef(x)) })}
                    className="text-[11px] text-sky-300 hover:underline">{tr("lib.removeVerses", { n: verseKeys })}</button>
                )}
              </div>
              {!keys.length ? (
                <p className="text-xs text-neutral-500">{tr("lib.noKeys")}</p>
              ) : (
                <ul className={big ? "grid gap-1.5 2xl:grid-cols-2" : "space-y-1"}>
                  {keys.map((s, k) => {
                    const live = liveSlide && liveSlide.id === open.id && liveSlide.key === k;
                    return (
                      <li key={k} onClick={() => onKeyPhrase(open, k)}
                        className={`flex items-start gap-2 px-2.5 ${big ? "py-2.5 text-base" : "py-2 text-sm"} rounded-lg cursor-pointer select-none leading-snug border transition duration-100 active:scale-[0.98] ${live ? "bg-green-600 border-green-600 text-white" : "border-amber-400/30 bg-amber-400/5 text-neutral-200 hover:bg-amber-400/10"}`}>
                        <span className="flex-1 whitespace-pre-line">{s}</span>
                        {canAnalyze && (
                          <button aria-label={tr("lib.removePhrase")} title={tr("lib.remove")}
                            onClick={(e) => { e.stopPropagation(); onUpdate(open.id, { keys: keys.filter((_, j) => j !== k) }); }}
                            className={`px-1 text-base leading-none ${live ? "text-green-100 hover:text-white" : "text-neutral-500 hover:text-red-400"}`}>×</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })()}

        {kind === "notes" && canAnalyze && (
          <div className="mb-3">
            {!ana && !(open.text || "").trim() ? (
              <p className="text-xs text-neutral-500">{tr("lib.noTextToAnalyze")}</p>
            ) : !ana ? (
              <button onClick={analyze}
                className="w-full rounded-lg bg-neutral-800 hover:bg-neutral-700 text-sky-300 py-2 text-sm transition duration-100 active:scale-95">
                {tr("lib.analyze")}
              </button>
            ) : ana.status === "loading" ? (
              <p className="text-xs text-neutral-400">{tr("lib.analyzing")}</p>
            ) : ana.status === "error" ? (
              <div className="text-xs">
                <p className="text-red-400 mb-1.5">{ana.msg}</p>
                <button onClick={analyze} className="text-sky-300 hover:underline mr-3">{tr("lib.retry")}</button>
                <button onClick={() => setAna(null)} className="text-neutral-500 hover:text-white">{tr("common.close")}</button>
              </div>
            ) : (
              <div className="rounded-lg border border-sky-400/30 bg-sky-400/5 p-2">
                <div className="text-xs text-neutral-400 mb-1.5">{tr("lib.proposed")}</div>
                {!ana.points.length ? <p className="text-xs text-neutral-500">{tr("lib.allKept")}</p> : (
                  <ul className="space-y-1">
                    {ana.points.map((pt, i) => (
                      <li key={i}>
                        <label className="flex items-start gap-2 px-1.5 py-1 rounded-md hover:bg-neutral-800 cursor-pointer text-sm leading-snug">
                          <input type="checkbox" checked={ana.sel.includes(i)} className="mt-1"
                            onChange={() => setAna((a) => ({ ...a, sel: a.sel.includes(i) ? a.sel.filter((x) => x !== i) : [...a.sel, i] }))} />
                          <span className="flex-1 whitespace-pre-line">{pt}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center gap-2 mt-2">
                  <button disabled={!ana.sel.length} onClick={keepAnalysis}
                    className="px-3 py-1.5 rounded-lg text-sm bg-sky-400 hover:bg-sky-300 text-black font-medium transition duration-100 active:scale-95 disabled:opacity-40 disabled:pointer-events-none">
                    {tr("lib.keepSelection", { n: ana.sel.length })}
                  </button>
                  <button onClick={() => setAna(null)} className="text-xs text-neutral-500 hover:text-white">{tr("common.close")}</button>
                </div>
              </div>
            )}
          </div>
        )}

        {kind === "notes" && (
          <button onClick={() => setShowText((v) => !v)} className="mb-2 text-xs text-neutral-400 hover:text-amber-400">
            {showText ? tr("lib.hideText") : tr("lib.showText")}
          </button>
        )}
        {(isChant || showText) && (<>
        <div className="text-xs text-neutral-500 mb-1.5">{kind === "notes" ? tr("lib.noteText") : tr("lib.versesChoruses")}</div>
        <ul className="space-y-1">
          {slides.map((s, i) => {
            const live = liveSlide && liveSlide.id === open.id && liveSlide.i === i;
            return (
              <li key={i} id={`s-${open.id}-${i}`} onClick={() => onSlide(open, i, slides)} title={s}
                className={`flex gap-2 px-2.5 py-2 rounded-lg cursor-pointer select-none text-sm leading-snug transition duration-100 active:scale-[0.98] ${isChant ? "border " + (live ? "border-green-600 " : "border-neutral-700 ") : ""}${live ? "bg-green-600 text-white" : "text-neutral-300 hover:bg-neutral-700"}`}>
                <b className={`font-medium min-w-4 ${live ? "text-green-100" : "text-neutral-500"}`}>{i + 1}</b>
                <span className={isChant ? "whitespace-pre-line text-center flex-1 font-medium" : "line-clamp-2 whitespace-pre-line flex-1"}>{s}</span>
                {kind === "notes" && canAnalyze && (
                  <button title={tr("lib.keepAsKey")}
                    onClick={(e) => { e.stopPropagation(); if (!(open.keys || []).includes(s)) onUpdate(open.id, { keys: [...(open.keys || []), s] }); }}
                    className={`shrink-0 self-start text-[11px] px-1.5 py-0.5 rounded border ${live ? "border-green-200 text-green-100" : "border-sky-400/50 text-sky-300 hover:bg-sky-400/10"}`}>
                    {(open.keys || []).includes(s) ? tr("lib.keyDone") : tr("lib.keyAdd")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        </>)}
      </div>
    );
    if (big) return (<>{renderList()}{createPortal(<div className="rounded-xl border border-neutral-700 bg-neutral-950/30 p-3">{view}</div>, stage)}</>);
    return view;
  }

  /* ───── liste ───── */
  return renderList();

  function renderList() {
  return (
    <div>
      {kind === "chants" && playlists && (
        <ChantPlaylists playlists={playlists} chants={items} selectedId={selectedId} onPick={onPick} openId={plOpenId} onOpenId={onPlOpenId} />
      )}
      <div className={kind === "chants" ? "rounded-lg border border-neutral-700 bg-neutral-900/40 p-2.5" : ""}>
      {kind === "chants" && <div className="text-sm font-medium mb-1.5">{t.list}</div>}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} className={`${field} mb-2`} />
      <button onClick={startAdd}
        className="w-full mb-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-400 py-2 text-sm font-medium transition duration-100 active:scale-95">+ {t.add}</button>
      {!ready ? null : !items.length ? (
        <p className="text-sm text-neutral-500 mt-3">{t.empty} {tr("lib.useButton")}</p>
      ) : !filtered.length ? (
        <p className="text-sm text-neutral-500 mt-3">{tr("pl.noResult")}</p>
      ) : (
        groups.map(([g, list]) => (
          <div key={g || "all"}>
            {g && <div className="text-[11px] text-neutral-500 mt-3 mb-1.5">{g}</div>}
            {list.map((x) => kind === "notes" ? (
              <div key={x.id} className="flex items-stretch gap-1 mb-1">
                <button onClick={() => setOpenId(x.id)}
                  className={`flex-1 min-w-0 text-left px-3 py-2 rounded-lg transition duration-100 active:scale-[0.98] ${openId === x.id ? "bg-amber-400/15 ring-1 ring-amber-400" : "bg-neutral-800 hover:bg-neutral-700"}`}>
                  <span className="block text-sm font-medium truncate">{x.title}</span>
                  {x.person && <span className="block text-xs truncate text-neutral-500">{x.person}</span>}
                </button>
                <button aria-label={tr("lib.editNote")} title={tr("common.edit")} onClick={() => editItem(x)}
                  className="px-2 rounded-lg bg-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-700 transition duration-100 active:scale-90"><Pencil /></button>
                <button aria-label={tr("lib.deleteNote")} title={tr("common.delete")} onClick={() => deleteItem(x)}
                  className="px-2 rounded-lg bg-neutral-800 text-neutral-400 hover:text-red-400 hover:bg-neutral-700 transition duration-100 active:scale-90"><Trash /></button>
              </div>
            ) : (
              <button key={x.id} onClick={() => onPick?.(x.id)}
                className={`block w-full text-left px-3 py-2 rounded-lg mb-1 transition duration-100 active:scale-[0.98] ${selectedId === x.id ? "bg-amber-400 text-black" : "bg-neutral-800 hover:bg-neutral-700"}`}>
                <span className="block text-sm font-medium truncate">{x.title}</span>
                {x.person && <span className={`block text-xs truncate ${selectedId === x.id ? "text-black/60" : "text-neutral-500"}`}>{x.person}</span>}
              </button>
            ))}
          </div>
        ))
      )}
      </div>
    </div>
  );
  }
}
