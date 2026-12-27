"""Who speaks how: the casting of the opponents' voices (render.py records them).

Every voice is invented. The speech model makes it from the description in
VOICES; nobody's recording is used and no known voice is imitated.
"""

# How an opponent sounds, whatever it says. The model reads this.
VOICES = {
    "scimmietta": "A cheeky little monkey, the comic sidekick of an old cartoon, played by a grown man. A high, scratchy, raspy character voice, chattering and impish, quick, with a cackling laugh. Clearly an adult, not a child.",
    "furbo": "A sly fox, the charming trickster of the tavern. A middle-aged man with a slightly raspy, nasal tenor, a smirk in the voice, theatrical and drawling, with big ups and downs, very sure of himself.",
    "esperto": "A very old, learned gentleman, a snake. A deep, dry, breathy, gravelly male voice, slow and unhurried, courteous with a hint of menace, with soft long s sounds.",
    "claude": "A kind and thoughtful friend. A warm, soft, slightly husky, androgynous voice in the middle register, neither clearly a man's nor a woman's, calm and clear, with an audible smile, natural and unhurried.",
    "gemini": "A dreamy young stargazer. A light, airy, bright young woman's voice, lilting and melodic, full of wonder, with soft breath.",
    "gpt": "An impeccable butler. A deep, polished, smooth, resonant male baritone, low in pitch, precise articulation, even, composed and restrained, formal and polite.",
    "openrouter": "A telephone switchboard operator from a nineteen-fifties comedy. A brassy, nasal, fast-talking woman of about fifty, chatty, colourful and lively.",
    "apple": "A small, shy, friendly being. A soft, high, delicate, very gentle voice, close to a whisper, slow and sparing, pure and clear.",
}

# Where its voice lies, in Hz, before it gets its colour: samples outside of that are less likely to be chosen.
PITCH = {
    "scimmietta": (250, 430), "furbo": (140, 250), "esperto": (70, 130), "claude": (140, 220),
    "gemini": (280, 460), "gpt": (85, 160), "openrouter": (220, 370), "apple": (260, 430),
}

# How it feels while it says it.
MOODS = {
    "warm": "Friendly and relaxed, welcoming.",
    "glad": "Delighted and triumphant, laughing with joy, energetic.",
    "cross": "Startled and indignant, protesting loudly, comically outraged.",
    "sad": "Disappointed and sorry for itself, sighing, falling melody.",
    "hushed": "Thinking aloud, muttering quietly to itself, hesitant.",
}

# What each voice says for its sample in a mood; the lines are recorded from these samples.
SAMPLES = {
    "it": {
        "warm": "Buonasera, benvenuto al mio tavolo! Siediti pure, le carte sono pronte.",
        "glad": "Ah, che meraviglia! Guarda che bella presa, queste carte sono tutte per me!",
        "cross": "Ma come, ancora? Ehi, quella carta era mia, l'avevo appena messa sul tavolo!",
        "sad": "Oh no, che peccato. Ci tenevo davvero a quella carta, e adesso non c'è più.",
        "hushed": "Vediamo un po'... se gioco questa, allora... hmm, devo pensarci bene.",
    },
    "en": {
        "warm": "Good evening, and welcome to my table! Do sit down, the cards are ready.",
        "glad": "Oh, how wonderful! Look at that lovely catch, these cards are all for me!",
        "cross": "What, again? Hey, that card was mine, I had only just put it on the table!",
        "sad": "Oh no, what a pity. I was really fond of that card, and now it is gone.",
        "hushed": "Let me see... if I play this one, then... hmm, I have to think about it.",
    },
}

CUE_MOOD = {
    "greet": "warm", "thinking": "hushed", "capture": "glad", "bigCapture": "glad", "scopa": "glad",
    "setteBello": "glad", "noCapture": "warm", "oppCapture": "warm", "oppBigCapture": "cross", "oppScopa": "cross",
    "oppSetteBello": "sad", "robbed": "cross", "robbedAgain": "cross", "robbedDespair": "cross", "resigned": "sad",
    "snatched": "glad", "nervous": "hushed", "relieved": "warm", "gloat": "glad", "respect": "warm",
    "byAHair": "sad", "impatient": "warm", "stillWaiting": "warm", "poked": "cross", "winRound": "glad", "loseRound": "sad",
    "tieRound": "warm", "winMatch": "glad", "loseMatch": "sad",
}

# Some take it differently from the rest.
CUE_MOOD_OF = {
    "claude": {"oppBigCapture": "glad", "oppScopa": "glad", "robbed": "sad", "robbedAgain": "sad", "robbedDespair": "sad", "poked": "warm", "loseRound": "glad", "loseMatch": "glad"},
    "gemini": {"loseMatch": "glad", "poked": "warm", "robbed": "sad"},
    "gpt": {"oppBigCapture": "warm", "oppScopa": "warm", "robbed": "warm", "robbedAgain": "warm", "poked": "warm", "loseRound": "warm", "loseMatch": "warm"},
    "esperto": {"oppBigCapture": "warm", "oppScopa": "warm", "robbed": "sad", "robbedAgain": "warm", "robbedDespair": "sad", "poked": "warm", "loseMatch": "warm", "loseRound": "warm"},
    "apple": {"oppBigCapture": "warm", "oppScopa": "glad", "robbed": "sad", "robbedAgain": "sad", "robbedDespair": "sad", "poked": "glad", "loseRound": "warm", "loseMatch": "glad"},
}

# No sample in that mood came out like the others: {(persona, language, mood): the mood to use instead}.
SAMPLE_INSTEAD = {("furbo", "en", "hushed"): "warm", ("scimmietta", "en", "hushed"): "warm", ("scimmietta", "it", "hushed"): "warm"}

# What the model is given to say where the written line would trip it up: {"furbo.it": {line: spoken}}.
SPOKEN = {}

# A take that is better than the one the script would choose: {"furbo.it": {line: number}}.
TAKE = {}

# How fast they speak, to tell a rushed or a dragging take.
LETTERS_PER_SECOND = {
    "scimmietta": 13, "furbo": 13, "esperto": 9, "claude": 13, "gemini": 12, "gpt": 12, "openrouter": 15, "apple": 10,
}

# dB above or below the others.
LOUDER = {"glad": 1.5, "cross": 1.5, "hushed": -2.5, "sad": -1}

# What makes a throat of fur, scales or brass: ffmpeg filters. For the androids a thin sheen
# of the machine, no more: they have to be understood, and liked.
COLOUR = {
    # A little smaller than a human being, no more: higher still, and it is a child
    "scimmietta": "asetrate=24000*1.05,aresample=24000",
    "esperto": "asetrate=24000*0.95,aresample=24000,atempo=1.03,equalizer=f=6500:t=q:w=1:g=4",
    "claude": "chorus=0.9:0.9:17|23:0.16|0.12:0.25|0.35:0.5|0.7,equalizer=f=220:t=q:w=1:g=1.5",
    "gemini": "[0]asplit=3[a][b][c];[b]asetrate=24000*2,aresample=24000,atempo=0.5,volume=0.10[u];"
              "[c]adelay=22,volume=0.16[d];[a][u][d]amix=inputs=3:normalize=0,highshelf=f=5000:g=2",
    "gpt": "aecho=1:0.8:5|9:0.28|0.14,equalizer=f=140:t=q:w=1:g=2,acompressor=threshold=0.1:ratio=3:attack=4:release=60",
    "openrouter": "highpass=f=320,lowpass=f=4600,equalizer=f=1700:t=q:w=0.9:g=5,acrusher=bits=9:mode=log:mix=0.3,acompressor=threshold=0.08:ratio=4:attack=3:release=50",
    "apple": "aecho=0.95:0.7:11|27:0.2|0.12,highshelf=f=4500:g=2.5",
}


def mood_of(persona: str, cue: str) -> str:
    return CUE_MOOD_OF.get(persona, {}).get(cue, CUE_MOOD[cue])
