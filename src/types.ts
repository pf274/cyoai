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
  itemName?: string;
  itemDescription?: string;
};
