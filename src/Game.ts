import {
  decodeAudio,
  getNewBranches,
  narrate,
  prepNarration,
  prepNarrationCheap,
  ssmlFormat,
  generateImage,
} from "./GeminiHelper";
import type { Branch, InventoryItem, MusicTracks } from "./types";

const soundtracks: Record<MusicTracks, string> = {
  mystery:
    "https://firebasestorage.googleapis.com/v0/b/pf274-journal-dev.firebasestorage.app/o/cyoai%2Fmusic_mystery.mp3?alt=media&token=a6927812-8d7a-4c06-b8f6-c9e07f57a211",
  ethereal:
    "https://firebasestorage.googleapis.com/v0/b/pf274-journal-dev.firebasestorage.app/o/cyoai%2Fmusic_ethereal.mp3?alt=media&token=9d6a612b-68ba-435f-9eee-8fcc011add92",
  action:
    "https://firebasestorage.googleapis.com/v0/b/pf274-journal-dev.firebasestorage.app/o/cyoai%2Fmusic_action.mp3?alt=media&token=3fdb3707-00f5-4ffb-94c9-fdfedb030ed6",
};

type InitOptions = {
  startingBranches?: Branch[];
  optionsReadyCallback?: (newLoadValue: boolean) => void;
  audioReadyCallback?: (newLoadValue: boolean) => void;
  optionCallback?: (newOptions: Branch[]) => void;
  currentDialogueCallback?: (newDialogue: string) => void;
  currentImageCallback?: (newImage: string | null) => void;
  audioPlayingCallback?: (newPlaying: boolean) => void;
  historyCallback?: (newHistory: string[]) => void;
  inventoryCallback?: (newInventory: InventoryItem[]) => void;
  storyOverCallback?: (isOver: boolean) => void;
  storyOutcomeCallback?: (outcome: "win" | "lose" | "undecided") => void;
  alertCallback?: (message: string) => void;
  voiceQuality: "Good" | "Better" | "Best";
};

export class Game {
  // --- Class Constants ---
  private readonly TARGET_BRANCH_COUNT = 3;

  // --- Game State ---
  private initialized: boolean = false;
  private currentDialogue: string = "";
  private currentImage: string | null = null;
  private branches: Branch[] = [];
  private history: string[] = [];
  private loadResetter: number = 0;
  private inventory: InventoryItem[] = [];
  private storyOver: boolean = false;
  private storyOutcome: "win" | "lose" | "undecided" = "undecided";

  // --- Loading/Ready State ---
  private loadingFirstLayer: boolean = false;
  private loadingSecondLayer: boolean = false;
  private loadingNarration: boolean = false;
  private loadBothLayers: boolean = true;
  private audioPlaying: boolean = false;
  private audioReady: boolean = false;
  private optionsReady: boolean = false;

  // --- Voice Properties
  private proDepleted: boolean = false;
  private flashDepleted: boolean = false;

  // --- Story Options ---
  private audioSelected: MusicTracks = "mystery";
  private storyLength: number = 25;
  private voice: "Man" | "Woman" = "Man";

  // --- Callbacks ---
  private audioReadyCallback: (newLoadValue: boolean) => void = (_) => { };
  private optionsReadyCallback: (newLoadValue: boolean) => void = (_) => { };
  private optionCallback: (newOptions: Branch[]) => void = (_) => { };
  private currentDialogueCallback: (newDialogue: string) => void = (_) => { };
  private currentImageCallback: (newImage: string | null) => void = (_) => { };
  private audioPlayingCallback: (newPlaying: boolean) => void = (_) => { };
  private historyCallback: (newHistory: string[]) => void = (_) => { };
  private inventoryCallback: (newInventory: InventoryItem[]) => void = (
    _
  ) => { };
  private storyOverCallback: (isOver: boolean) => void = (_) => { };
  private storyOutcomeCallback: (
    outcome: "win" | "lose" | "undecided"
  ) => void = (_) => { };
  private alertCallback: (message: string) => void = (_) => { };

  /**
   * Sets the audio playing state and notifies listener.
   * Using an arrow function to preserve 'this' context when passed as a callback.
   */
  public setAudioPlaying = (newValue: boolean) => {
    this.audioPlaying = newValue;
    this.audioPlayingCallback(newValue);
    if (!newValue) {
      // send back values after the dialogue has finished
      this.storyOutcomeCallback(this.storyOutcome);
      this.inventoryCallback(this.inventory);
      this.historyCallback(this.history);
    }
  };

  /**
   * Initializes the game, loads assets, and pre-loads initial branches.
   */
  public async initialize(
    startingDialogue: string,
    storyLength: number,
    audioSelected: MusicTracks,
    voice: "Man" | "Woman",
    initOptions?: InitOptions
  ) {
    if (this.initialized) {
      console.warn("Game is already initialized.");
      return;
    }
    this.storyLength = storyLength;
    this.audioSelected = audioSelected;
    this.initialized = true;
    this.currentDialogue = startingDialogue;
    this.voice = voice;
    this.history.push(`Start: ${startingDialogue}`);

    if (initOptions) {
      this.setupCallbacks(initOptions);
      if (initOptions.startingBranches) {
        this.branches = initOptions.startingBranches;
      }
      if (initOptions.voiceQuality) {
        if (localStorage.getItem("lastRefreshed")) {
          // refresh if possible
          const lastRefreshedTime = new Date(
            localStorage.getItem("lastRefreshed")!
          );
          const pacificTimeMidnightAfterLastRefreshed = new Date(
            lastRefreshedTime.getTime() + 8 * 60 * 60 * 1000
          );
          pacificTimeMidnightAfterLastRefreshed.setHours(0, 0, 0, 0);

          const currentTime = new Date();
          if (currentTime > pacificTimeMidnightAfterLastRefreshed) {
            localStorage.removeItem("proDepleted");
            localStorage.removeItem("flashDepleted");
            localStorage.removeItem("lastRefreshed");
          }
        }
        this.proDepleted =
          localStorage.getItem("proDepleted") === "true" ||
          initOptions.voiceQuality == "Better" ||
          initOptions.voiceQuality == "Good";
        this.flashDepleted =
          localStorage.getItem("flashDepleted") === "true" ||
          initOptions.voiceQuality == "Good";
      }
    }

    this.currentDialogueCallback(this.currentDialogue);

    // Load music and initial assets concurrently
    this.loadBackgroundMusic();
    this.loadInitialAssets(startingDialogue);

    // Pre-load assets for the starting branches
    if (this.branches.length > 0) {
      await this.preloadAssets(this.branches);
    }

    this.loadingFirstLayer = false;
    this.loadingSecondLayer = false;
    this.loadingNarration = false;
    this.optionsReady = false;
    this.optionsReadyCallback(false);

    // Start proactively loading 1st and 2nd layer branches
    this.proactivelyLoadBranches();
  }

  /**
   * Selects a branch, updates state, plays narration, and loads new branches.
   */
  public async selectBranch(index: number) {
    if (index < 0 || index >= this.branches.length) {
      console.error("Invalid branch index:", index);
      return;
    }
    if (this.loadingFirstLayer) {
      console.warn("Still loading choices, cannot select branch.");
      return;
    }

    // --- 1. Invalidate old loads and set loading state ---
    this.loadResetter++; // Critically, this invalidates any ongoing loads
    this.audioReady = false;
    this.audioReadyCallback(false);
    this.loadingNarration = true;
    this.optionsReady = false;
    this.optionsReadyCallback(false);

    const selectedBranch = this.branches[index];
    this.currentDialogue = selectedBranch.dialogue;
    this.currentDialogueCallback(this.currentDialogue);
    if (selectedBranch.shortDescription.startsWith("(WIN)")) {
      this.storyOver = true;
      this.storyOverCallback(true);
      this.storyOutcome = "win";
    } else if (selectedBranch.shortDescription.startsWith("(LOSE)")) {
      this.storyOver = true;
      this.storyOverCallback(true);
      this.storyOutcome = "lose";
    }
    this.history.push(
      `${selectedBranch.optionName}: ${selectedBranch.shortDescription}`
    );
    if (selectedBranch.itemName && selectedBranch.itemDescription) {
      this.inventory.push({
        name: selectedBranch.itemName,
        description: selectedBranch.itemDescription,
      });
      // setTimeout(() => {
      //   this.inventoryCallback(this.inventory);
      // }, 4000);
    }

    // --- 2. Load and play narration and show image ---
    // Use existing buffer if available, otherwise generate new one
    try {
      // Handle Image
      if (selectedBranch.image) {
        this.currentImage = selectedBranch.image;
        this.currentImageCallback(this.currentImage);
      } else {
        // Generate image on the fly if not preloaded (optional, might be slow)
        // For now, let's just try to generate it in background or show loading?
        // Let's generate it here to ensure we have an image
        const imagePrompt = `A scene depicting: ${selectedBranch.shortDescription}. The style should be atmospheric and detailed.`;
        generateImage(imagePrompt).then((img) => {
          if (img) {
            this.currentImage = img;
            this.currentImageCallback(img);
          }
        });
      }

      const narrationData = selectedBranch.narration
        ? { audioBuffer: selectedBranch.narration } // Already loaded, no credit cost
        : await this.callPrepNarration(this.currentDialogue);

      if (narrationData?.audioBuffer) {
        this.audioReady = true;
        this.audioReadyCallback(true);
        narrate(narrationData.audioBuffer, this.setAudioPlaying);
      }
    } catch (error) {
      console.error("Failed to prepare or play narration:", error);
    } finally {
      this.loadingNarration = false;
      // We can show options even if narration fails
      this.optionsReady = true;
      this.optionsReadyCallback(true);
    }

    // --- 3. Set new branches from the selected option ---
    this.branches = selectedBranch.branches;
    this.optionCallback(this.branches);

    // --- 4. Pre-load assets for the *new* set of branches ---
    await this.preloadAssets(this.branches);

    // --- 5. Proactively load the *next* layers ---
    this.proactivelyLoadBranches();
  }

  // --- Private Helper Methods ---

  /**
   * Assigns all user-provided callbacks from the InitOptions.
   */
  private setupCallbacks(initOptions: InitOptions) {
    if (initOptions.optionsReadyCallback) {
      this.optionsReadyCallback = initOptions.optionsReadyCallback;
    }
    if (initOptions.optionCallback) {
      this.optionCallback = initOptions.optionCallback;
    }
    if (initOptions.currentDialogueCallback) {
      this.currentDialogueCallback = initOptions.currentDialogueCallback;
    }
    if (initOptions.currentImageCallback) {
      this.currentImageCallback = initOptions.currentImageCallback;
    }
    if (initOptions.audioPlayingCallback) {
      this.audioPlayingCallback = initOptions.audioPlayingCallback;
    }
    if (initOptions.audioReadyCallback) {
      this.audioReadyCallback = initOptions.audioReadyCallback;
    }
    if (initOptions.historyCallback) {
      this.historyCallback = initOptions.historyCallback;
    }
    if (initOptions.inventoryCallback) {
      this.inventoryCallback = initOptions.inventoryCallback;
    }
    if (initOptions.storyOverCallback) {
      this.storyOverCallback = initOptions.storyOverCallback;
    }
    if (initOptions.storyOutcomeCallback) {
      this.storyOutcomeCallback = initOptions.storyOutcomeCallback;
    }
    if (initOptions.alertCallback) {
      this.alertCallback = initOptions.alertCallback;
    }
  }

  /**
   * Loads and plays background music on a loop.
   * Runs as a "fire-and-forget" async method.
   */
  private async loadBackgroundMusic() {
    try {
      const response = await fetch(soundtracks[this.audioSelected]);
      if (!response.ok) {
        throw new Error("Local background music not found.");
      }
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await decodeAudio(arrayBuffer);

      const audioContext = new AudioContext();
      const gainNode = audioContext.createGain();
      gainNode.gain.value = 0.2; // Lower volume
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(gainNode);
      gainNode.connect(audioContext.destination);
      source.loop = true;
      source.start(0, 2); // Start at 2 seconds in
    } catch (error: any) {
      console.log("Could not load background music:", error.message);
    }
  }

  /**
   * Loads initial narration and image from cache or generates it.
   * Runs as a "fire-and-forget" async method.
   */
  private async loadInitialAssets(startingDialogue: string) {
    this.audioReady = false;
    this.audioReadyCallback(false);

    // Load Image
    const imagePrompt = `A scene depicting: ${startingDialogue}. The style should be atmospheric and detailed.`;
    generateImage(imagePrompt).then((img) => {
      if (img) {
        this.currentImage = img;
        this.currentImageCallback(img);
      }
    });

    const narrationData = await this.callPrepNarration(startingDialogue);
    if (narrationData) {
      narrate(narrationData.audioBuffer, this.setAudioPlaying);
      this.audioReady = true;
      this.audioReadyCallback(true);
    }
  }

  /**
   * Proactively generates and caches narration and images for a list of branches.
   */
  private async preloadAssets(branches: Branch[]): Promise<void> {
    const assetPromises = branches.map(async (branch) => {
      // Load Narration
      if (!branch.narration) {
        try {
          const narrationData = await this.callPrepNarration(branch.dialogue);
          if (narrationData) {
            branch.narration = narrationData.audioBuffer;
          }
        } catch (error) {
          console.error("Failed to preload narration:", error);
        }
      }

      // Load Image
      if (!branch.image) {
        try {
          // Use short description for image prompt as it's more descriptive of the scene
          const imagePrompt = `A scene depicting: ${branch.shortDescription}. The style should be atmospheric and detailed.`;
          const imageData = await generateImage(imagePrompt);
          if (imageData) {
            branch.image = imageData;
          }
        } catch (error) {
          console.error("Failed to preload image:", error);
        }
      }
    });
    await Promise.all(assetPromises);
  }

  /**
   * Wraps the call to prepNarration to increment the credit counter.
   */
  private async callPrepNarration(
    dialogue: string
  ): Promise<{ audioBuffer: AudioBuffer; blob: Blob } | null> {
    if (!this.proDepleted) {
      try {
        const response = await prepNarration(
          dialogue,
          "pro",
          this.voice,
          this.audioSelected
        );
        return response;
      } catch (error) {
        this.proDepleted = true;
        localStorage.setItem("proDepleted", "true");
        localStorage.setItem("lastRefreshed", new Date().toISOString());
        this.alertCallback(
          "Ran out of pro credits for today. Falling back to flash..."
        );
      }
    }
    if (!this.flashDepleted) {
      try {
        const response = await prepNarration(
          dialogue,
          "flash",
          this.voice,
          this.audioSelected
        );
        return response;
      } catch (error) {
        this.flashDepleted = true;
        localStorage.setItem("flashDepleted", "true");
        localStorage.setItem("lastRefreshed", new Date().toISOString());
        this.alertCallback(
          "Ran out of flash credits for today. Falling back to tts..."
        );
      }
    }
    // const formatted = await ssmlFormat(dialogue);
    // return prepNarrationCheap(formatted || dialogue, this.voice);
    return prepNarrationCheap(dialogue, this.voice);
  }

  private lackingFirstBranches(): boolean {
    return this.branches.length < this.TARGET_BRANCH_COUNT;
  }

  private lackingSecondBranches(): boolean {
    return this.branches.some(
      (branch) => branch.branches.length < this.TARGET_BRANCH_COUNT
    );
  }

  /**
   * Kicks off the asynchronous loading of 1st and 2nd layer branches.
   */
  private async proactivelyLoadBranches() {
    if (this.loadingFirstLayer) {
      return; // Already loading
    }
    const loadValue = ++this.loadResetter;

    // --- Load First Layer ---
    if (this.lackingFirstBranches()) {
      this.loadingFirstLayer = true;
      this.optionsReady = false;
      this.optionsReadyCallback(false);

      try {
        while (this.branches.length < this.TARGET_BRANCH_COUNT) {
          // Check if a new selection has cancelled this load
          if (loadValue !== this.loadResetter) return;

          const branchesNeeded =
            this.TARGET_BRANCH_COUNT - this.branches.length;
          const newBranches = await this.fetchAndParseBranches(
            this.history.slice(0, -1),
            this.currentDialogue,
            this.branches,
            branchesNeeded,
            loadValue,
            this.inventory,
            this.storyLength - this.history.length - 1
          );

          // If API returns no branches, break to avoid infinite loop
          if (newBranches.length === 0) {
            console.warn("API returned 0 branches, stopping load.");
            break;
          }

          this.branches.push(...newBranches);
          if (this.branches.length > this.TARGET_BRANCH_COUNT) {
            this.branches = this.branches.slice(0, this.TARGET_BRANCH_COUNT);
          }
        }
      } catch (error) {
        console.error("Failed to load first layer branches:", error);
      } finally {
        // Only update UI if this load operation wasn't cancelled
        if (loadValue === this.loadResetter) {
          if (this.branches.length > 0) {
            await this.preloadAssets(this.branches);
          }
          this.loadingFirstLayer = false;
          this.optionCallback(this.branches);
          this.optionsReady = true;
          this.optionsReadyCallback(true);
        }
      }
    }

    // --- Load Second Layer ---
    if (
      this.lackingSecondBranches() &&
      this.loadBothLayers &&
      loadValue === this.loadResetter // Don't start if already cancelled
    ) {
      this.loadingSecondLayer = true;

      try {
        // This can run in parallel for all missing branches
        const secondLayerPromises = this.branches
          .filter((branch) => branch.branches.length < this.TARGET_BRANCH_COUNT)
          .map(async (firstLayerBranch) => {
            const branchesNeeded =
              this.TARGET_BRANCH_COUNT - firstLayerBranch.branches.length;
            const newHistory = [
              ...this.history,
              // `${firstLayerBranch.optionName}: ${firstLayerBranch.shortDescription}`,
            ];

            const newBranches = await this.fetchAndParseBranches(
              newHistory,
              firstLayerBranch.dialogue, // Note: This is an intentional choice from original code
              firstLayerBranch.branches,
              branchesNeeded,
              loadValue,
              this.inventory,
              this.storyLength - this.history.length - 2
            );

            if (loadValue !== this.loadResetter) return; // Check for cancellation

            firstLayerBranch.branches.push(...newBranches);
            if (firstLayerBranch.branches.length > this.TARGET_BRANCH_COUNT) {
              firstLayerBranch.branches = firstLayerBranch.branches.slice(
                0,
                this.TARGET_BRANCH_COUNT
              );
            }
          });

        await Promise.all(secondLayerPromises);
      } catch (error) {
        console.error("Failed to load second layer branches:", error);
      } finally {
        if (loadValue === this.loadResetter) {
          this.loadingSecondLayer = false;
        }
      }
    }
  }

  /**
   * Helper function to fetch, parse, and validate new branches from the API.
   */
  private async fetchAndParseBranches(
    history: string[],
    currentDialogue: string,
    existingBranches: Branch[],
    count: number,
    loadValue: number, // For cancellation check,
    inventory: InventoryItem[],
    turnsRemaining: number
  ): Promise<Branch[]> {
    const response = await getNewBranches(
      history,
      currentDialogue,
      existingBranches,
      count,
      inventory,
      turnsRemaining
    );

    // Check for cancellation *after* await
    if (loadValue !== this.loadResetter || !response) {
      return [];
    }

    try {
      const parsedResponse = JSON.parse(response);
      if (!Array.isArray(parsedResponse)) {
        throw new Error("Response is not an array");
      }

      const newBranches: Branch[] = [];
      for (let i = 0; i < Math.min(parsedResponse.length, count); i++) {
        const branch = parsedResponse[i];
        // Basic validation
        if (
          typeof branch.optionName !== "string" ||
          typeof branch.dialogue !== "string" ||
          typeof branch.shortDescription !== "string"
        ) {
          throw new Error(
            `Invalid branch object received: ${JSON.stringify(branch)}`
          );
        }
        if (branch.itemName && typeof branch.itemName !== "string") {
          throw new Error(`Invalid branch item name`);
        }
        if (
          branch.itemDescription &&
          typeof branch.itemDescription !== "string"
        ) {
          throw new Error(`Invalid branch item description`);
        }
        branch.branches = []; // Ensure branches array exists
        newBranches.push(branch);
      }
      console.log(JSON.stringify(newBranches, null, 2));
      return newBranches;
    } catch (err: any) {
      console.error(`Failed to parse gemini response: ${err.message}`);
      return []; // Return empty array on parse failure
    }
  }
}
