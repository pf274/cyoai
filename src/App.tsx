import { useState } from "react";
import { Game } from "./Game.ts";
import {
  type InventoryItem,
  type Branch,
  musicTracks,
  type MusicTracks,
} from "./types.ts";
import { storyPrompts } from "./storyPrompts.ts";

const ssmlRegex = /<[^>]*>/g;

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
} from "@mui/material";
import { ssmlFormat } from "./GeminiHelper.ts";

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

const STORY_LENGTH = 10;

// --- Main App Component ---
function App() {
  const [gameInstance] = useState(() => new Game());
  const [optionsReady, setOptionsReady] = useState(false);
  const [options, setOptions] = useState<Branch[]>([]);
  const [currentDialogue, setCurrentDialogue] = useState("");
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

  function handleSelectOption(index: number) {
    gameInstance.selectBranch(index);
  }

  async function begin() {
    setBegun(true);
    setAudioReady(false); // Show loader immediately
    const formattedPrompt = await ssmlFormat(prompt);
    gameInstance.initialize(formattedPrompt || prompt, STORY_LENGTH, music, {
      optionsReadyCallback: (newLoadValue) => setOptionsReady(newLoadValue),
      optionCallback: (newChoices) => setOptions(newChoices),
      currentDialogueCallback: (newDialogue) => setCurrentDialogue(newDialogue),
      audioPlayingCallback: (newAudioPlaying) =>
        setAudioPlaying(newAudioPlaying),
      audioReadyCallback: (newAudioReady) => setAudioReady(newAudioReady),
      historyCallback: (newHistory) => setHistory([...newHistory]),
      inventoryCallback: (newInventory) => setInventory([...newInventory]),
      storyOverCallback: (newStoryOver) => setStoryOver(newStoryOver),
      storyOutcomeCallback: (newStoryOutcome) =>
        setStoryOutcome(newStoryOutcome),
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
              />
            </Grid>
            {/* --- Sidebar Columns --- */}
            <Grid size={{ xs: 12, md: 3 }}>
              <Inventory inventory={inventory} />
            </Grid>
            <Grid size={{ xs: 12, md: 3 }}>
              <HistoryLog history={history} storyLength={STORY_LENGTH} />
            </Grid>
          </Grid>
        )}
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
}: {
  onBegin: () => void;
  prompt: string;
  setPrompt: (prompt: string) => void;
  music: MusicTracks;
  setMusic: (music: MusicTracks) => void;
}) {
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
      <Typography>Prompt:</Typography>
      <TextField
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Prompt"
        multiline={true}
      />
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
      <Button
        onClick={onBegin}
        variant="contained"
        size="large"
        disabled={prompt.length < 100}
      >
        {prompt.length < 100 ? "Prompt too short" : "Begin Your Adventure"}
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
}: {
  dialogue: string;
  options: Branch[];
  onSelect: (index: number) => void;
  audioReady: boolean;
  optionsReady: boolean;
  audioPlaying: boolean;
  storyOver: boolean;
  storyOutcome: "win" | "lose" | "undecided";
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
  const displayHistory = history.slice(1);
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
