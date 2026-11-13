import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CharacterConfig, defaults, parseConfig } from "../types/config";
import { randomCuratedConfig } from "../presets/catalog";
type State = {
  config: CharacterConfig;
  past: CharacterConfig[];
  future: CharacterConfig[];
  set: (c: CharacterConfig) => void;
  patch: <K extends keyof CharacterConfig>(
    group: K,
    key: keyof CharacterConfig[K],
    value: unknown,
  ) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  randomize: () => void;
};
export const useCharacter = create<State>()(
  persist(
    (set, get) => ({
      config: structuredClone(defaults),
      past: [],
      future: [],
      set: (c) => {
        const valid = parseConfig(c);
        set((s) => ({
          config: valid,
          past: [...s.past, s.config].slice(-60),
          future: [],
        }));
      },
      patch: (group, key, value) => {
        const c = get().config;
        get().set({ ...c, [group]: { ...(c[group] as object), [key]: value } });
      },
      undo: () =>
        set((s) =>
          s.past.length
            ? {
                config: s.past.at(-1)!,
                past: s.past.slice(0, -1),
                future: [s.config, ...s.future],
              }
            : s,
        ),
      redo: () =>
        set((s) =>
          s.future.length
            ? {
                config: s.future[0],
                past: [...s.past, s.config],
                future: s.future.slice(1),
              }
            : s,
        ),
      reset: () => get().set(structuredClone(defaults)),
      randomize: () => get().set(randomCuratedConfig()),
    }),
    {
      name: "chibi-studio-v1",
      partialize: (s) => ({ config: s.config }),
      merge: (saved, current) => {
        const result = (() => {
          try {
            return parseConfig((saved as { config: unknown }).config);
          } catch {
            return defaults;
          }
        })();
        return { ...current, config: result };
      },
    },
  ),
);
