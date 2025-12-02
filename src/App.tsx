import { useEffect, useState } from "react";
import { Game } from "./Game.ts";
import {
  type InventoryItem,
  type Branch,
  musicTracks,
  type MusicTracks,
} from "./types.ts";
import { storyPrompts } from "./storyPrompts.ts";

// Material-UI Components
import {
  Button,
  CircularProgress,
  Typography,
  ThemeProvider,
  createTheme,
  CssBaseline,
  Container,
  Box,
  Grid,
  Paper,
  Stack,
  List,
  ListItem,
  ListItemText,
  Divider,
  TextField,
  Select,
  MenuItem,
  Slider,
  Snackbar,
  ButtonGroup,
} from "@mui/material";
import { authenticate } from "./authentication.ts";
import { AIAgent } from "./GeminiHelper.ts";

// --- Create a Dark Theme ---
const darkTheme = createTheme({
  palette: {
    mode: "dark",
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h3: {
      fontFamily: '"Merriweather", "serif"',
      fontWeight: 700,
    },
    body1: {
      fontSize: "1.1rem",
      lineHeight: 1.7,
    },
  },
});

const ssmlRegex = /<[^>]*>/g;

// --- Main App Component ---
function App() {
  const [gameInstance] = useState(() => new Game());
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [optionsReady, setOptionsReady] = useState(false);
  const [options, setOptions] = useState<Branch[]>([]);
  const [currentDialogue, setCurrentDialogue] = useState("");
  const [currentImage, setCurrentImage] = useState<string | null>(null);
  const [audioReady, setAudioReady] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [begun, setBegun] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [storyOver, setStoryOver] = useState<boolean>(false);
  const [storyOutcome, setStoryOutcome] = useState<
    "win" | "lose" | "undecided"
  >("undecided");
  const [prompt, setPrompt] = useState<string>(storyPrompts.inheritance);
  const [music, setMusic] = useState<MusicTracks>("mystery");
  const [voice, setVoice] = useState<"Man" | "Woman">("Man");
  const [voiceQuality, setVoiceQuality] = useState<"Good" | "Better" | "Best">(
    "Better"
  );
  const [storyLength, setStoryLength] = useState<number>(20);
  const [snackbarOpen, setSnackbarOpen] = useState<boolean>(false);
  const [snackMessage, setSnackMessage] = useState<string>("");

  function handleSelectOption(index: number) {
    gameInstance.selectBranch(index);
  }

  function handleCloseSnackbar() {
    setSnackbarOpen(false);
  }

  async function begin() {
    setBegun(true);
    setAudioReady(false); // Show loader immediately
    gameInstance.initialize(prompt, storyLength, music, voice, {
      optionsReadyCallback: (newLoadValue) => setOptionsReady(newLoadValue),
      optionCallback: (newChoices) => setOptions(newChoices),
      currentDialogueCallback: (newDialogue) => setCurrentDialogue(newDialogue),
      currentImageCallback: (newImage) => setCurrentImage(newImage),
      audioPlayingCallback: (newAudioPlaying) =>
        setAudioPlaying(newAudioPlaying),
      audioReadyCallback: (newAudioReady) => setAudioReady(newAudioReady),
      historyCallback: (newHistory) => setHistory([...newHistory]),
      inventoryCallback: (newInventory) => setInventory([...newInventory]),
      storyOverCallback: (newStoryOver) => setStoryOver(newStoryOver),
      storyOutcomeCallback: (newStoryOutcome) =>
        setStoryOutcome(newStoryOutcome),
      alertCallback: (message) => {
        setSnackMessage(message);
        setSnackbarOpen(true);
      },
      voiceQuality,
    });
  }

  return (
    <ThemeProvider theme={darkTheme}>
      <CssBaseline />
      <Container maxWidth={false} sx={{ py: { xs: 2, md: 4 }, width: "100%" }}>
        <Typography
          variant="h3"
          component="h1"
          gutterBottom
          align="center"
          sx={{ mb: 4 }}
        >
          Choose Your Own Adventure
        </Typography>

        {!begun ? (
          <StartScreen
            onBegin={begin}
            prompt={prompt}
            setPrompt={setPrompt}
            music={music}
            setMusic={setMusic}
            voice={voice}
            setVoice={setVoice}
            voiceQuality={voiceQuality}
            setVoiceQuality={setVoiceQuality}
            storyLength={storyLength}
            setStoryLength={setStoryLength}
            apiKey={apiKey}
            setApiKey={setApiKey}
          />
        ) : (
          <Grid container spacing={3} sx={{ width: "100%" }}>
            {/* --- Main Game Column --- */}
            <Grid size={{ xs: 12, md: 6 }}>
              <GameInterface
                dialogue={currentDialogue}
                options={options}
                onSelect={handleSelectOption}
                audioReady={audioReady}
                optionsReady={optionsReady}
                audioPlaying={audioPlaying}
                storyOver={storyOver}
                storyOutcome={storyOutcome}
                currentImage={currentImage}
              />
            </Grid>
            {/* --- Sidebar Columns --- */}
            <Grid size={{ xs: 12, md: 3 }}>
              <Inventory inventory={inventory} />
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <HistoryLog history={history} storyLength={storyLength} />
            </Grid>
          </Grid>
        )}
        <Snackbar
          open={snackbarOpen}
          autoHideDuration={6000}
          onClose={handleCloseSnackbar}
          message={snackMessage}
        />
      </Container>
    </ThemeProvider>
  );
}

// --- Sub-Components ---

function StartScreen({
  onBegin,
  prompt,
  setPrompt,
  music,
  setMusic,
  voice,
  setVoice,
  voiceQuality,
  setVoiceQuality,
  storyLength,
  setStoryLength,
  apiKey,
  setApiKey,
}: {
  onBegin: () => void;
  prompt: string;
  setPrompt: (prompt: string) => void;
  music: MusicTracks;
  setMusic: (music: MusicTracks) => void;
  voice: "Man" | "Woman";
  setVoice: (voice: "Man" | "Woman") => void;
  voiceQuality: "Good" | "Better" | "Best";
  setVoiceQuality: (voiceQuality: "Good" | "Better" | "Best") => void;
  storyLength: number;
  setStoryLength: (storyLength: number) => void;
  apiKey: string | null;
  setApiKey: (newApiKey: string | null) => void;
}) {
  const [password, setPassword] = useState<string>("");

  function handlePreset(
    preset: "sci-fi" | "wonderland" | "mystery" | "forest"
  ) {
    switch (preset) {
      case "sci-fi":
        setPrompt(storyPrompts.cyberpunk);
        setMusic("action");
        setVoice("Man");
        break;
      case "wonderland":
        setPrompt(storyPrompts.wonderland);
        setMusic("ethereal");
        setVoice("Woman");
        break;
      case "mystery":
        setPrompt(storyPrompts.inheritance);
        setMusic("mystery");
        setVoice("Man");
        break;
      case "forest":
        setPrompt(storyPrompts.forest);
        setMusic("mystery");
        setVoice("Woman");
        break;
      default:
        break;
    }
  }

  useEffect(() => {
    const decryptedKey = authenticate(password);
    if (decryptedKey) {
      setApiKey(decryptedKey);
      AIAgent.apiKey = decryptedKey;
    } else {
      setApiKey(null);
      AIAgent.apiKey = null;
    }
  }, [password]);

  return (
    <Box
      sx={{
        textAlign: "center",
        mt: 8,
        display: "flex",
        flexDirection: "column",
        gap: "1em",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <ButtonGroup variant="outlined" size="large" sx={{ display: "flex" }}>
          <Button sx={{ flex: 1 }} onClick={() => handlePreset("sci-fi")}>
            Sci-Fi
          </Button>
          <Button sx={{ flex: 1 }} onClick={() => handlePreset("wonderland")}>
            Wonderland
          </Button>
          <Button sx={{ flex: 1 }} onClick={() => handlePreset("mystery")}>
            Murder Mystery
          </Button>
          <Button sx={{ flex: 1 }} onClick={() => handlePreset("forest")}>
            Forest
          </Button>
        </ButtonGroup>
        <TextField
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Prompt"
          multiline={true}
        />
      </div>
      <Typography>Music:</Typography>
      <Select
        value={music}
        onChange={(e) => setMusic(e.target.value as MusicTracks)}
      >
        {musicTracks.map((track) => (
          <MenuItem key={track} value={track}>
            {track.slice(0, 1).toUpperCase() + track.slice(1)}
          </MenuItem>
        ))}
      </Select>
      <Typography>Narrator:</Typography>
      <Select
        value={voice}
        onChange={(e) => setVoice(e.target.value as "Man" | "Woman")}
      >
        <MenuItem key="man" value={"Man"}>
          Man
        </MenuItem>
        <MenuItem key="woman" value={"Woman"}>
          Woman
        </MenuItem>
      </Select>
      <Typography>Narrator Voice Quality:</Typography>
      <Select
        value={voiceQuality}
        onChange={(e) =>
          setVoiceQuality(e.target.value as "Good" | "Better" | "Best")
        }
      >
        <MenuItem key="good" value={"Good"}>
          Good
        </MenuItem>
        <MenuItem key="better" value={"Better"}>
          Better
        </MenuItem>
        <MenuItem key="best" value={"Best"}>
          Best
        </MenuItem>
      </Select>
      <Typography>Story Length:</Typography>
      <Slider
        value={storyLength}
        onChange={(_, newValue) => setStoryLength(newValue)}
        valueLabelDisplay="auto"
        min={5}
        max={30}
        step={1}
        marks={true}
      />
      <Typography>Password:</Typography>
      <TextField
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
      />
      <Button
        onClick={onBegin}
        variant="contained"
        size="large"
        disabled={prompt.length < 100 || !apiKey}
      >
        {prompt.length < 100
          ? "Prompt too short"
          : !apiKey
            ? "Invalid password"
            : "Begin Your Adventure"}
      </Button>
    </Box>
  );
}

function GameInterface({
  dialogue,
  options,
  onSelect,
  audioReady,
  optionsReady,
  audioPlaying,
  storyOver,
  storyOutcome,
  currentImage,
}: {
  dialogue: string;
  options: Branch[];
  onSelect: (index: number) => void;
  audioReady: boolean;
  optionsReady: boolean;
  audioPlaying: boolean;
  storyOver: boolean;
  storyOutcome: "win" | "lose" | "undecided";
  currentImage: string | null;
}) {
  return (
    <Paper elevation={3} sx={{ p: { xs: 2, md: 4 }, minHeight: 250 }}>
      {!audioReady ? (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            minHeight: 200,
          }}
        >
          <CircularProgress />
        </Box>
      ) : (
        <Stack spacing={4}>
          {currentImage && (
            <Box
              component="img"
              src={currentImage}
              alt="Scene illustration"
              sx={{
                width: "100%",
                maxHeight: 400,
                objectFit: "cover",
                borderRadius: 2,
                boxShadow: 3,
              }}
            />
          )}
          <Typography
            variant="body1"
            sx={{ fontStyle: "italic", fontSize: "1.2rem" }}
          >
            {dialogue.replace(ssmlRegex, "")}
          </Typography>

          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            sx={{
              justifyContent: "center",
              flexWrap: "wrap",
              gap: 2,
              filter: audioPlaying ? "blur(2px)" : "none",
              transition: "filter 0.3s",
            }}
          >
            {!storyOver &&
              options.map((option, index) => (
                <Button
                  key={`${option.optionName}-${index}`}
                  onClick={() => onSelect(index)}
                  variant="contained"
                  disabled={!optionsReady || audioPlaying}
                  size="large"
                  sx={{ minWidth: 180 }}
                >
                  {!optionsReady ? (
                    <CircularProgress size={24} color="inherit" />
                  ) : (
                    option.optionName
                  )}
                </Button>
              ))}
            {storyOver && storyOutcome != "undecided" && (
              <Typography>{`You ${storyOutcome}!`}</Typography>
            )}
          </Stack>
        </Stack>
      )}
    </Paper>
  );
}

function Inventory({ inventory }: { inventory: InventoryItem[] }) {
  return (
    <Paper elevation={2} sx={{ p: 2, backgroundColor: "grey.900" }}>
      <Typography variant="h6" component="h2" gutterBottom>
        Inventory
      </Typography>
      <List dense>
        {inventory.map((item, index) => (
          <ListItem key={`${item.name}-${index}`}>
            <ListItemText primary={item.name} secondary={item.description} />
          </ListItem>
        ))}
      </List>
    </Paper>
  );
}

function HistoryLog({
  history,
  storyLength,
}: {
  history: string[];
  storyLength: number;
}) {
  // Show all but the very first "Start: ..." message
  const displayHistory = ["The story begins...", ...history.slice(1)];
  return (
    <Paper elevation={2} sx={{ p: 2, backgroundColor: "grey.900" }}>
      <Typography variant="h6" component="h2" gutterBottom>
        {`Story So Far: ${history.length} / ${storyLength}`}
      </Typography>
      <Stack spacing={2}>
        {displayHistory.map((action, index) => (
          <Box key={`action-${index}`}>
            <Typography
              variant="body2"
              sx={{
                color: "text.secondary",
                fontStyle: "italic",
                "&:not(:last-child)": {
                  mb: 2,
                },
              }}
            >
              {action}
            </Typography>
            {index < displayHistory.length - 1 && <Divider />}
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}

export default App;
