import { useEffect, useRef, useState } from "react";
import { CharacterConfig } from "../types/config";
import { MeshCheck } from "./validation";
export function usePrintPreparation(config: CharacterConfig) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [report, setReport] = useState<MeshCheck | null>(null),
    [stl, setStl] = useState<ArrayBuffer | null>(null);
  const worker = useRef<Worker | null>(null);
  useEffect(() => {
    worker.current?.terminate();
    worker.current = null;
    setBusy(false);
    setMessage("");
    setReport(null);
    setStl(null);
  }, [config]);
  useEffect(() => () => worker.current?.terminate(), []);
  const prepare = () => {
    worker.current?.terminate();
    setBusy(true);
    setReport(null);
    setStl(null);
    setMessage("Preparing your design…");
    const w = new Worker(
      new URL("./workers/print.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.current = w;
    w.onmessage = (e) => {
      if (worker.current !== w) return;
      const data = e.data;
      if (data.type === "progress") setMessage(data.message);
      if (data.type === "complete") {
        setReport(data.report);
        setStl(data.stl);
        setMessage("Your design passed the digital production check.");
        setBusy(false);
        w.terminate();
      }
      if (data.type === "error") {
        setMessage(data.message);
        setBusy(false);
        w.terminate();
      }
    };
    w.onerror = (e) => {
      setMessage(
        e.message || "Could not prepare this design. Please try again.",
      );
      setBusy(false);
      w.terminate();
    };
    w.postMessage(config);
  };
  return { busy, message, report, stl, prepare };
}
