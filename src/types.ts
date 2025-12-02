export type InventoryItem = {
  name: string;
  description: string;
};

export type Branch = {
  optionName: string;
  dialogue: string;
  shortDescription: string;
  branches: Branch[];
  narration?: AudioBuffer;
  image?: string;
  itemName?: string;
  itemDescription?: string;
};

export type MusicTracks = "mystery" | "ethereal" | "action";

export const musicTracks = ["mystery", "ethereal", "action"];
