import { defaults, CharacterConfig } from "../types/config";
export const presets: {
  name: string;
  subtitle: string;
  color: string;
  config: CharacterConfig;
}[] = [
  {
    name: "Sunday",
    subtitle: "The cozy original",
    color: "#648b78",
    config: structuredClone(defaults),
  },
  {
    name: "Peach",
    subtitle: "A little sunshine",
    color: "#cb8268",
    config: {
      ...structuredClone(defaults),
      hair: { ...defaults.hair, style: "curly", color: "#825038" },
      clothing: {
        ...defaults.clothing,
        style: "t-shirt",
        primaryColor: "#cb8268",
      },
    },
  },
  {
    name: "Indigo",
    subtitle: "Quietly curious",
    color: "#7c85a8",
    config: {
      ...structuredClone(defaults),
      hair: { ...defaults.hair, style: "long straight", color: "#2e2938" },
      clothing: {
        ...defaults.clothing,
        style: "jacket",
        primaryColor: "#7c85a8",
      },
      accessories: { glasses: true, style: "round glasses", extra: "none" },
    },
  },
];
