import { useEffect, useRef, useState } from "react";
import { CharacterConfig } from "../types/config";
import type { PartsExport } from "./exporters/parts";
/** Splits the design into one closed body per color, in a worker. */
export function usePartsExport(config: CharacterConfig, gap = 0) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [result, setResult] = useState<PartsExport | null>(null);
  const worker = useRef<Worker | null>(null);
  useEffect(() => {
    worker.current?.terminate();
    worker.current = null;
    setBusy(false);
    setMessage("");
    setResult(null);
  }, [config, gap]);
  useEffect(() => () => worker.current?.terminate(), []);
  const run = () => {
    worker.current?.terminate();
    setBusy(true);
    setResult(null);
    setMessage("Splitting by color…");
    const w = new Worker(new URL("./workers/print.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    const done = (text: string) => {
      setMessage(text);
      setBusy(false);
      w.terminate();
    };
    w.onmessage = (e) => {
      if (worker.current !== w) return;
      const d = e.data;
      if (d.type === "progress") setMessage(d.message);
      if (d.type === "complete-parts") {
        setResult(d.result);
        done("");
      }
      if (d.type === "error") done(d.message);
    };
    w.onerror = (e) => done(e.message || "Could not split this design.");
    w.postMessage({ mode: "parts", config, gap });
  };
  return { busy, message, result, run };
}
