import { CharacterConfig, defaults } from "../types/config";
/**
 * The four catalog face shapes (engine 8). Shared by the catalog (cards) and
 * the component registry, which selects the Blender-built head for a face
 * shape. Kept out of catalog.ts so the registry can use it without an import
 * cycle (catalog -> registry).
 */
export type FaceShapeId = "soft-round" | "classic-chibi" | "heart-shaped" | "gentle-oval";
export const faceShapes: {
  id: FaceShapeId;
  name: string;
  description: string;
  /** Patch applied by the card; Classic Chibi resets the whole head. */
  head: Partial<CharacterConfig["head"]>;
}[] = [
  {
    id: "soft-round",
    name: "Soft Round",
    description: "Full cheeks & a gentle chin",
    head: { width: 46, height: 44, jawWidth: 0.94, cheekFullness: 0.8, chinRoundness: 0.8 },
  },
  {
    id: "classic-chibi",
    name: "Classic Chibi",
    description: "Our signature little face",
    head: { ...defaults.head },
  },
  {
    id: "heart-shaped",
    name: "Heart-Shaped",
    description: "A sweet tapered silhouette",
    head: { width: 44, height: 46, jawWidth: 0.67, cheekFullness: 0.35, chinRoundness: 0.4 },
  },
  {
    id: "gentle-oval",
    name: "Gentle Oval",
    description: "Soft, slightly longer lines",
    head: { width: 39.5, height: 45, jawWidth: 0.9, cheekFullness: 0.3, chinRoundness: 0.7 },
  },
];
/** The full head a face-shape card produces from the default head. */
export const faceShapeHead = (id: FaceShapeId): CharacterConfig["head"] => ({
  ...defaults.head,
  ...faceShapes.find((s) => s.id === id)!.head,
});
/** The catalog face shape of a head, or undefined for any other (non-catalog) head. */
export function faceShapeOf(h: CharacterConfig["head"]): FaceShapeId | undefined {
  return faceShapes.find((s) => {
    const ref = faceShapeHead(s.id);
    return (Object.keys(ref) as (keyof typeof ref)[]).every((k) => ref[k] === h[k]);
  })?.id;
}
