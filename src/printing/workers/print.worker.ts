/// <reference lib="webworker" />
import wasmUrl from "manifold-3d/manifold.wasm?url";
import { preparePrint } from "../boolean";
import { preparePartsExport } from "../exporters/parts";
import { parseConfig } from "../../types/config";
self.onmessage = async (event: MessageEvent) => {
  try {
    const progress = (message: string) =>
      self.postMessage({ type: "progress", message });
    // { mode: "parts", config } splits by color; a bare config is the single STL.
    if (event.data?.mode === "parts") {
      const result = await preparePartsExport(
        parseConfig(event.data.config),
        () => wasmUrl,
        progress,
        Number(event.data.gap) || 0,
      );
      const transfer: Transferable[] = result.parts.flatMap((p) => [
        p.stl,
        p.positions.buffer,
        p.indices.buffer,
      ]);
      self.postMessage({ type: "complete-parts", result }, transfer);
      return;
    }
    const result = await preparePrint(parseConfig(event.data), () => wasmUrl, progress);
    self.postMessage({ type: "complete", ...result }, [result.stl]);
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
