"use client";
// /display?k=…&camera=1 : la caméra de cet ordinateur en fond, le bandeau des versets / chants par-dessus
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

const KEY = "hc-camera";

export default function CameraBg({ hideControls, onStop }) {
  const t = useT();
  const video = useRef(null);
  const [list, setList] = useState([]);
  const [id, setId] = useState(null);            // null = pas encore lu
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [help, setHelp] = useState(false);       // petit tuto : ouvert la première fois, puis via ❓
  useEffect(() => { try { setHelp(!localStorage.getItem(KEY + "-help")); } catch { setHelp(true); } }, []);
  const closeHelp = () => { setHelp(false); try { localStorage.setItem(KEY + "-help", "1"); } catch {} };

  useEffect(() => { try { setId(localStorage.getItem(KEY) || ""); } catch { setId(""); } }, []);

  useEffect(() => {
    if (id === null) return;
    let stream, off = false;
    const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    (async () => {
      try {
        // le son n'est pas capté ici : il est choisi dans YouTube / Zoom / Meet
        stream = await navigator.mediaDevices.getUserMedia({ video: id ? { ...size, deviceId: { ideal: id } } : size });
        if (off) return stream.getTracks().forEach((x) => x.stop());
        video.current.srcObject = stream;
        setFailed(false);
        stream.getVideoTracks()[0].onended = () => setFailed(true);   // câble débranché
        const all = await navigator.mediaDevices.enumerateDevices();
        if (!off) setList(all.filter((d) => d.kind === "videoinput"));
      } catch { if (!off) setFailed(true); }
    })();
    return () => { off = true; stream?.getTracks().forEach((x) => x.stop()); };
  }, [id, retry]);

  const pick = (v) => { setId(v); try { localStorage.setItem(KEY, v); } catch {} };

  return (
    <>
      <video ref={video} autoPlay muted playsInline className="absolute inset-0 h-full w-full object-cover bg-black" />
      {failed && (
        <button type="button" onClick={() => setRetry((n) => n + 1)} className="absolute top-3 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-black/80 text-amber-300 text-sm px-4 py-2">
          📷 {t("dp.camError")}
        </button>
      )}
      {/* boutons : ils disparaissent quand la souris ne bouge plus, pour ne pas rester dans le direct */}
      <div className={`absolute top-3 right-3 z-50 flex gap-2 text-sm text-white transition-opacity focus-within:opacity-100 ${hideControls && !help ? "opacity-0" : ""}`}>
        {list.length > 1 && (
          <select value={id || ""} onChange={(e) => { pick(e.target.value); e.target.blur(); }} className="max-w-[40vw] rounded-lg bg-black/80 px-2 py-1">
            <option value="">📷 {t("dp.camDefault")}</option>
            {list.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
          </select>
        )}
        <button type="button" onClick={() => setHelp((x) => !x)} className="rounded-lg bg-black/80 px-3 py-1">❓ {t("dp.camHelp")}</button>
        <button type="button" onClick={onStop} className="rounded-lg bg-red-600 hover:bg-red-500 px-3 py-1">✖ {t("common.close")}</button>
      </div>
      {help && (
        <div className="absolute top-14 right-3 z-50 w-[min(24rem,90vw)] max-h-[80vh] overflow-auto rounded-xl bg-black/90 text-white text-sm p-4">
          <p className="font-semibold mb-2">🎥 {t("dp.camTitle")}</p>
          <ol className="list-decimal pl-5 space-y-1.5">
            {[1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`dp.camStep${n}`)}</li>)}
          </ol>
          <button type="button" onClick={closeHelp} className="mt-3 w-full rounded-lg bg-amber-400 text-black font-medium py-1.5">👍 {t("dp.camOk")}</button>
        </div>
      )}
    </>
  );
}
