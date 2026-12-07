"use client";
import { forwardRef } from "react";
import { useLocale } from "@/lib/i18n/client";

// <textarea> avec correcteur orthographique : souligne les fautes (clic droit = suggestions),
// dans la langue de l'interface (fr / en), avec majuscule automatique en début de phrase.
// S'utilise exactement comme un <textarea>.
const SpellArea = forwardRef(function SpellArea(props, ref) {
  const locale = useLocale();
  return <textarea ref={ref} spellCheck lang={locale} autoCorrect="on" autoCapitalize="sentences" {...props} />;
});
export default SpellArea;
