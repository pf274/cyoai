import { GoogleGenAI } from "@google/genai";
import type { Branch, InventoryItem, MusicTracks } from "./types";

export class AIAgent {
  private static _apiKey: string | null = null;
  private static _agent?: GoogleGenAI = undefined;
  public static get apiKey(): string {
    if (!this._apiKey) {
      throw new Error("API Key not initialized");
    }
    return this._apiKey;
  }

  public static get agent(): GoogleGenAI {
    if (!this._agent) {
      throw new Error("Agent not initialized");
    }
    return this._agent;
  }
  public static set agent(newAgent: GoogleGenAI) {
    this._agent = newAgent;
  }
  public static set apiKey(newKey: string | null) {
    this._apiKey = newKey;
    if (!newKey) {
      this._agent = undefined;
    } else {
      this._agent = new GoogleGenAI({ apiKey: newKey });
    }
  }
}

export async function getNewBranches(
  history: string[],
  currentDialogue: string,
  existingBranches: Branch[],
  numLacking: number,
  inventory: InventoryItem[],
  turnsRemaining: number
) {
  const prompt = preparePrompt(
    history,
    currentDialogue,
    existingBranches,
    numLacking,
    inventory,
    turnsRemaining
  );
  const response = await AIAgent.agent.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
  });
  let responseText = response.text;
  if (!responseText) {
    return null;
  }
  const firstSquareBracketIndex = responseText.indexOf("[");
  if (firstSquareBracketIndex === -1) {
    return null;
  }
  const lastSquareBracketIndex = responseText.lastIndexOf("]");
  if (lastSquareBracketIndex === -1) {
    return null;
  }
  responseText = responseText.slice(
    firstSquareBracketIndex,
    lastSquareBracketIndex + 1
  );
  return responseText;
}

export async function ssmlFormat(dialogue: string) {
  const prompt = `Convert this piece of dialogue to ssml, with emphasis on important words or heated dialogue. Only change the pitch for female voices, and don't modify volume. Output ONLY the ssml content.\n\n${dialogue}`;
  const response = await AIAgent.agent.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
  });
  let responseText = response.text;
  if (!responseText) {
    return null;
  }
  const firstAngleBracketIndex = responseText.indexOf("<");
  if (firstAngleBracketIndex === -1) {
    return null;
  }
  const lastAngleBracketIndex = responseText.lastIndexOf(">");
  if (lastAngleBracketIndex === -1) {
    return null;
  }
  responseText = responseText.slice(
    firstAngleBracketIndex,
    lastAngleBracketIndex + 1
  );
  return responseText;
}

const ssmlRegex = /<[^>]*>/g;

/**
 * Prepares a concise prompt for the AI by using the starting point
 * and only the most recent history, anchored by the current dialogue.
 *
 * @param {string[]} history - The full history (will be truncated)
 * @param {string} currentDialogue - The immediate situation.
 * @param {Branch[]} existingBranches - Options to avoid duplicating.
 * @param {number} numLacking - How many new options to generate.
 * @returns {string} A concise, context-aware prompt.
 */
function preparePrompt(
  history: string[],
  currentDialogue: string,
  existingBranches: Branch[],
  numLacking: number,
  inventory: InventoryItem[],
  turnsRemaining: number
) {
  // --- Configuration ---
  // You can tune this. 3-5 is usually enough.
  const RECENT_HISTORY_COUNT = 7;

  // --- Prompt Building ---
  let prompt = `You are a storyteller, narrating an exciting adventure. Your job is to generate new paths for the user to choose from. `;

  // 1. Set the initial scene (long-term context)
  if (history.length > 0) {
    prompt += `The adventure began with: "${history[0]}". `;
  }

  // 2. Add the *most recent* steps (short-term context)
  if (history.length > 1) {
    // Get the last 3 items (or fewer if history is short)
    const recentEvents = history.slice(-RECENT_HISTORY_COUNT).join(". ");
    prompt += `The most recent events are: "${recentEvents}". `;
  }

  // 3. Anchor the AI in the *present* (the most important context)
  prompt += `This has led to the current situation: "${currentDialogue.replace(
    ssmlRegex,
    ""
  )}" `;

  if (inventory.length > 0) {
    prompt += `The user has the following items: `;
    prompt += inventory
      .map((item) => `${item.name}: ${item.description}`)
      .join(", ");
    prompt += `. `;
  }

  // 4. List options to avoid
  if (existingBranches.length > 0) {
    prompt += `The user already has these options: `;
    prompt += existingBranches.map((branch) => branch.optionName).join(", ");
    prompt += `. `;
  }

  // 5. The Task
  if (turnsRemaining < 4 && turnsRemaining > 0) {
    prompt += `The story is almost over! The dialogue should be intense and exciting, with dramatic reveals! `;
  } else if (turnsRemaining == 0) {
    prompt += `It is time for the story to end! `;
  }
  prompt += `Come up with ${numLacking} ${existingBranches.length > 0 ? "more " : " "
    }distinct options for the user to follow. Do not repeat the existing options. Each piece of dialogue should reveal a new, critical detail. `;
  prompt += `Present your results as a JSON array of objects, like so:`;
  if (turnsRemaining == 0) {
    prompt += `[{"optionName": "Open the door", "dialogue": "<speak>You open the door. Inside...", "shortDescription": "(WIN) Go inside, see three hallways"}, {...}] `;
    prompt += `the shortDescription property should start with '(WIN)' or '(LOSE)', depending on what happens. The dialogue for each branch should wrap up the story in a dramatic way. `;
  } else {
    prompt += `[{"optionName": "Open the door", "dialogue": "<speak>You open the door. Inside...", "shortDescription": "Go inside, see three hallways"}, {...}] `;
    prompt += `If the user gets (not just finds) a new item by choosing that option, include the properties "itemName" and "itemDescription" in the response. Only one option at most should give the user an item. `;
  }
  prompt += `The dialogue property should be formatted as ssml, with emphasis on important words or heated dialogue. Only change the pitch for female voices.`;

  return prompt;
}

function createWavFile(pcmData: Uint8Array): Blob {
  const sampleRate = 24000; // Gemini TTS sample rate
  const numChannels = 1;
  const bitsPerSample = 16;

  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcmData.length;

  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  // RIFF header
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");

  // fmt sub-chunk
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  return new Blob([view, pcmData as any], { type: "audio/wav" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function prepNarration(
  dialogue: string,
  model: "pro" | "flash",
  voice: "Man" | "Woman",
  musicType: MusicTracks
): Promise<{ audioBuffer: AudioBuffer; blob: Blob } | null> {
  let voiceStyle = "";
  if (voice == "Man") {
    if (musicType == "mystery") {
      voiceStyle = "In a low and intense British voice";
    } else if (musicType == "ethereal") {
      voiceStyle = "In a thoughtful, playful British voice";
    } else if (musicType == "action") {
      voiceStyle = "In a low and intense British voice";
    }
  } else {
    if (musicType == "mystery") {
      voiceStyle = "In an intense, secretive voice";
    } else if (musicType == "ethereal") {
      voiceStyle = "In a witty voice";
    } else if (musicType == "action") {
      voiceStyle = "In an intense, dramatic voice";
    }
  }
  const response = await AIAgent.agent.models.generateContent({
    model: `gemini-2.5-${model}-preview-tts`,
    contents: [
      {
        parts: [
          {
            text: `${voiceStyle}: ${dialogue}`,
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: voice == "Man" ? "Algenib" : "Leda",
          },
        },
      },
    },
  });

  const data = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!data) {
    throw new Error("No data in response");
  }
  const bytes = Buffer.from(data, "base64");

  const wavBlob = createWavFile(bytes);
  const arrayBuffer = await wavBlob.arrayBuffer();
  const audioContext = new AudioContext();
  const decodedAudio = await audioContext.decodeAudioData(arrayBuffer);
  return { audioBuffer: decodedAudio, blob: wavBlob };
}

/**
 * Generates narration using the Google Cloud Text-to-Speech API
 * and returns an AudioBuffer and Blob.
 */
export async function prepNarrationCheap(
  dialogue: string,
  voice: "Man" | "Woman"
) {
  const API_URL = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${AIAgent.apiKey}`;

  const bannedCharacters = "*";
  const cleanedDialogue = dialogue
    .split("")
    .filter((character) => !bannedCharacters.includes(character))
    .join("");
  const ssmlText = cleanedDialogue
    .replaceAll("<emphasis>", '<emphasis level="strong">')
    .replaceAll("<speak>", '<speak><prosody pitch="-3st" rate="85%">')
    .replaceAll("</speak>", "</prosody></speak>");

  try {
    const requestBody = {
      input: { ssml: ssmlText },
      voice: {
        languageCode: "en-GB",
        name: voice == "Man" ? "en-GB-WaveNet-O" : "en-US-WaveNet-F", // Select a high-quality WaveNet voice.
      },
      // Note: We request 'LINEAR16' and get 'AUDIO_ENCODING_UNSPECIFIED'
      // in the response, but the data is base64-encoded LINEAR16.
      audioConfig: { audioEncoding: "LINEAR16" },
    };

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(
        `API Error ${response.status}: ${errorData.error.message}`
      );
    }

    const data = await response.json();

    if (!data.audioContent) {
      throw new Error("No audio content in API response.");
    }

    // 1. Decode the Base64 string
    // The 'atob' function decodes a base64 string into a binary string
    const binaryString = window.atob(data.audioContent);
    // Convert the binary string into a byte array (Uint8Array)
    const len = binaryString.length;
    const audioBytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      audioBytes[i] = binaryString.charCodeAt(i);
    }

    // 2. Create the Blob (for potential download)
    const blob = new Blob([audioBytes], { type: "audio/wav" });

    // 3. Create the ArrayBuffer for the Web Audio API
    // Must use .slice(0) to create a copy for decodeAudio
    const arrayBuffer = audioBytes.buffer.slice(0);

    // 4. Decode the raw WAV data into an AudioBuffer
    const audioBuffer = await decodeAudio(arrayBuffer);

    return { blob, audioBuffer };
  } catch (err: any) {
    console.error(`ERROR in Google Cloud TTS (prepNarration): ${err.message}`);
    return null;
  }
}

export async function narrate(
  dialogue: AudioBuffer,
  setAudioPlaying: (newValue: boolean) => void
) {
  const audioContext = new AudioContext();
  const source = audioContext.createBufferSource();
  source.buffer = dialogue;
  source.playbackRate.value = 1;
  source.connect(audioContext.destination);
  setAudioPlaying(true);
  source.start();
  source.onended = () => {
    setAudioPlaying(false);
  };
}

export async function decodeAudio(
  arrayBuffer: ArrayBuffer
): Promise<AudioBuffer> {
  const audioContext = new AudioContext();
  return await audioContext.decodeAudioData(arrayBuffer);
}

export async function generateImage(prompt: string): Promise<string | null> {
  try {
    const response = await AIAgent.agent.models.generateContent({
      model: "imagen-3.0-generate-001",
      contents: [
        {
          parts: [
            {
              text: prompt,
            },
          ],
        },
      ],
    });

    const data = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!data) {
      console.error("No image data in response");
      return null;
    }
    // The data is already base64 encoded, so we can just return it with the data URI prefix
    return `data:image/png;base64,${data}`;
  } catch (error) {
    console.error("Failed to generate image:", error);
    return null;
  }
}
