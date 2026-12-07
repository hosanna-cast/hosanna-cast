"use client";
import SpellArea from "@/lib/SpellArea";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

// Texte rapide : toujours en haut de la colonne centrale (Bible, Notes, Chants).
// Une ligne tapée = une ligne à l'écran. Le texte reste dans le champ après projection.
export default function QuickText({ onProject, onAdd, addLabel, onAddProject, addProjectLabel, disabled }) {
  const tr = useT();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const t = text.trim();
  const project = () => { if (t && !disabled) onProject(t); };

  return (
    <div className="rounded-xl bg-amber-400/5 border border-amber-400/30 p-2 sm:p-2.5"
      onFocus={() => setOpen(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <SpellArea value={text} onChange={(e) => setText(e.target.value)}
        rows={open || text.includes("\n") ? 3 : 1}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && t) { e.preventDefault(); project(); }
          else if (e.key === "Escape") e.target.blur();
        }}
        placeholder={tr("qt.placeholder")}
        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 ring-amber-400 resize-y" />
      {(open || text) && <div className="flex flex-wrap items-center gap-2 mt-1.5">
        <button disabled={!t || disabled} onClick={project}
          className="rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-medium px-3 py-1.5 text-sm transition duration-100 active:scale-95 disabled:opacity-70 disabled:pointer-events-none">
          {tr("qt.project")}
        </button>
        {onAddProject && (
          <button disabled={!t || disabled} onClick={() => { onAddProject(t); setText(""); }}
            className="px-3 py-1.5 rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-200 hover:bg-amber-400/30 text-sm transition duration-100 active:scale-95 disabled:opacity-40 disabled:pointer-events-none">
            {addProjectLabel}
          </button>
        )}
        {onAdd && (
          <button disabled={!t} onClick={() => { onAdd(t); setText(""); }}
            className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-sm transition duration-100 active:scale-95 disabled:opacity-40 disabled:pointer-events-none">
            {addLabel}
          </button>
        )}
        {text && (
          <button onClick={() => setText("")} className="ml-auto text-xs text-neutral-500 hover:text-white">{tr("qt.clear")}</button>
        )}
      </div>}
    </div>
  );
}
