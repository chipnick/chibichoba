/// <reference lib="webworker" />
import wasmUrl from "manifold-3d/manifold.wasm?url";
import { preparePrint } from "../boolean";
import { parseConfig } from "../../types/config";
self.onmessage = async (event: MessageEvent) => {
  try {
    const result = await preparePrint(
      parseConfig(event.data),
      () => wasmUrl,
      (message) => self.postMessage({ type: "progress", message }),
    );
    self.postMessage({ type: "complete", ...result }, [result.stl]);
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
