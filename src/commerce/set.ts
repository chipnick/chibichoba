import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CharacterConfig, defaults, parseConfig } from "../types/config";
import { FigureKind, pricing } from "./pricing";
import { petPreset, toddlerPreset } from "./presets";
export type SetFigure = { id: string; kind: FigureKind; config: CharacterConfig };
type SetState = {
  figures: SetFigure[];
  active: number;
  /** Set when an unfinished multi-figure set was found at start. */
  resumeOffer: boolean;
  /** Keep the active figure's config in step with the editor. */
  sync: (c: CharacterConfig) => void;
  select: (i: number) => CharacterConfig;
  add: (kind: FigureKind, pet?: "cat" | "puppy" | "bunny" | "teddy") => CharacterConfig | undefined;
  copy: (i: number) => CharacterConfig | undefined;
  remove: (i: number) => CharacterConfig;
  fresh: () => void;
  dismissResume: () => void;
};
const uid = () => Math.random().toString(36).slice(2, 9);
const blank = (): SetFigure => ({ id: uid(), kind: "human", config: structuredClone(defaults) });
export const useSet = create<SetState>()(
  persist(
    (set, get) => ({
      figures: [blank()],
      active: 0,
      resumeOffer: false,
      sync: (c) =>
        set((s) => ({ figures: s.figures.map((f, i) => (i === s.active ? { ...f, config: c } : f)) })),
      select: (i) => {
        set({ active: i });
        return get().figures[i].config;
      },
      add: (kind, pet) => {
        if (get().figures.length >= pricing.maxFigures) return undefined;
        const config =
          kind === "toddler" ? toddlerPreset() : kind === "pet" ? petPreset(pet ?? "cat") : structuredClone(defaults);
        set((s) => ({ figures: [...s.figures, { id: uid(), kind, config }], active: s.figures.length }));
        return config;
      },
      copy: (i) => {
        if (get().figures.length >= pricing.maxFigures) return undefined;
        const src = get().figures[i];
        const config = structuredClone(src.config);
        set((s) => {
          const figures = [...s.figures];
          figures.splice(i + 1, 0, { id: uid(), kind: src.kind, config });
          return { figures, active: i + 1 };
        });
        return config;
      },
      remove: (i) => {
        set((s) => {
          const figures = s.figures.filter((_, k) => k !== i);
          if (!figures.length) figures.push(blank());
          return { figures, active: Math.min(s.active > i ? s.active - 1 : s.active, figures.length - 1) };
        });
        return get().figures[get().active].config;
      },
      fresh: () => set({ figures: [blank()], active: 0, resumeOffer: false }),
      dismissResume: () => set({ resumeOffer: false }),
    }),
    {
      name: "chibi-set-v1",
      partialize: (s) => ({ figures: s.figures, active: s.active }),
      merge: (saved, current) => {
        try {
          const raw = saved as { figures?: SetFigure[]; active?: number };
          const figures = (raw.figures ?? []).slice(0, pricing.maxFigures).map((f) => ({
            id: String(f.id),
            kind: (["human", "pet", "toddler"].includes(f.kind) ? f.kind : "human") as FigureKind,
            config: parseConfig(f.config),
          }));
          if (!figures.length) return current;
          return { ...current, figures, active: Math.min(raw.active ?? 0, figures.length - 1), resumeOffer: figures.length > 1 };
        } catch {
          return current;
        }
      },
    },
  ),
);
