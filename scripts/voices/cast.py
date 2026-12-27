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


# The sounds without words (noises.py): {the id in src/table3d/director/noises.ts: (what it is, spellings for the
# model, moods of the samples to try, what the VoiceDesign model is to do)}. The last is added to VOICES.
NOISES = {
    "furbo": {
        "heh": ("chuckle", ["Hehehehehe.", "Heh, heh, heh, heh."], ["warm", "glad"],
            "He chuckles to himself, low, sly and quiet, with his mouth nearly shut. Only laughter, no words."),
        "haha": ("laugh", ["Ha ha ha ha!", "Ha-haa! Ha ha!"], ["glad"],
            "He bursts out laughing, short, loud and triumphant. Only laughter, no words."),
        "argh": ("groan", ["Aaargh!", "Arrrgh!"], ["cross"],
            "He growls and groans in frustration, rough, from deep in the throat, falling in pitch."),
        "hmpf": ("snort", ["Hmpf!", "Hmpfff!"], ["cross", "sad"],
            "He snorts, offended, one short sound through the nose."),
        "phew": ("relief", ["Phew...", "Fiuuu..."], ["warm", "sad"],
            "He lets the air out through pursed lips, hugely relieved, nearly a whistle, falling in pitch."),
        "mhm": ("hum", ["Mm-hm.", "Mmm-hmm!"], ["warm", "glad"],
            "He hums contentedly with his mouth shut, sure of himself."),
        "hmm": ("hum", ["Hmmm...", "Hmm... mmm..."], ["hushed", "warm"],
            "He hums thoughtfully with his mouth shut, weighing something up."),
        "sigh": ("sigh", ["Haaah...", "Ahhh..."], ["sad", "hushed"],
            "He lets out a tired, breathy sigh, falling in pitch."),
        "oho": ("ooh", ["Oho!", "Oh-ho-ho!"], ["warm", "glad"],
            "He is impressed against his will, one amused exclamation."),
        "ow": ("yelp", ["Ow!", "Ahi!"], ["cross"],
            "Somebody pokes him, and he yelps, short and startled."),
    },
    "scimmietta": {
        "giggle": ("laugh", ["Hee hee hee hee!", "Hihihihi!"], ["glad", "warm"],
            "He giggles behind his hand, high, quick and cheeky. Only laughter, no words."),
        "cackle": ("laugh", ["Ha ha ha ha ha!", "Ah-ha-ha-ha!"], ["glad"],
            "He bursts out into a wild cackle. Only laughter, no words."),
        "oohah": ("laugh", ["Oo-oo-ah-ah!", "Uh-uh-ah-ah-ah!"], ["glad"],
            "He chatters and hoots like an excited monkey. Only monkey sounds, no words."),
        "eek": ("yelp", ["Eeek!", "Iiih!"], ["cross"],
            "He squeals, short, high and startled."),
        "aww": ("sigh", ["Awww...", "Ooooh..."], ["sad"],
            "He whines with disappointment, falling in pitch."),
        "hmpf": ("snort", ["Hmpf!", "Mpf!"], ["cross"],
            "He snorts, sulking, one short sound through the nose."),
        "graah": ("groan", ["Grrraaah!", "Aaarrgh!"], ["cross"],
            "He growls furiously like a very small beast, rough, from the throat."),
        "phew": ("relief", ["Phew!", "Fiuuu!"], ["warm", "sad"],
            "He lets the air out, hugely relieved, nearly a whistle, falling in pitch."),
        "uhoh": ("ooh", ["Uh-oh...", "Oh-oh..."], ["sad", "warm"],
            "He sees trouble coming: two small worried sounds, the second one lower."),
        "hum": ("hum", ["Mm-mm-mmm...", "Hmm-hm-hmmm..."], ["warm", "glad"],
            "He hums a silly little tune to himself with his mouth shut."),
        "ooh": ("ooh", ["Oooooh!", "Uuuuh!"], ["glad", "warm"],
            "He marvels at something shiny, one long sound, rising and falling."),
    },
    "esperto": {
        "heh": ("chuckle", ["Heh heh heh heh.", "Heh... heh... heh."], ["glad", "warm"],
            "He chuckles, dry, slow and quiet, deep in the throat. Only laughter, no words."),
        "hiss": ("hiss", ["Ssssss...", "Sssss!"], ["cross", "hushed"],
            "He hisses like a snake, one long sharp s. Only the hiss, no voice."),
        "hmm": ("hum", ["Hmmmm...", "Hmm... mmm."], ["hushed", "warm"],
            "He hums thoughtfully with his mouth shut, very low, weighing something up."),
        "ahh": ("sigh", ["Ahhh...", "Aaaah."], ["glad", "warm"],
            "He savours something exquisite: one long, pleased, breathy ah, falling in pitch."),
        "sigh": ("sigh", ["Haaah...", "Hhhaaah..."], ["sad"],
            "He lets out a tired, breathy old man's sigh, falling in pitch."),
        "oho": ("ooh", ["Oh-ho.", "Ohooo..."], ["warm", "glad"],
            "He is mildly impressed, one low, amused exclamation."),
        "argh": ("groan", ["Urrrgh...", "Aaargh..."], ["cross", "sad"],
            "He groans, annoyed, rough, deep in the throat, falling in pitch."),
    },
    "claude": {
        "haha": ("laugh", ["Ha ha ha!", "Hahaha!"], ["glad"],
            "They laugh, warm, short and heartfelt. Only laughter, no words."),
        "heh": ("chuckle", ["Heh heh heh.", "Hehehe."], ["warm", "glad"],
            "They chuckle softly and kindly. Only laughter, no words."),
        "oh": ("yelp", ["Oh!", "Ooh!"], ["cross", "glad"],
            "They are surprised, one short, light sound with an intake of breath."),
        "mhm": ("hum", ["Mm-hm!", "Mmm!"], ["warm", "glad"],
            "They hum contentedly with the mouth shut."),
        "sigh": ("sigh", ["Haaah...", "Ahhh..."], ["sad"],
            "They let out a soft, breathy sigh, falling in pitch."),
        "hmm": ("hum", ["Hmmm...", "Hmm... mmm..."], ["hushed", "warm"],
            "They hum thoughtfully with the mouth shut, turning something over in the mind."),
        "phew": ("relief", ["Phew...", "Pheeew!"], ["warm", "sad"],
            "They let the air out through pursed lips, relieved, falling in pitch."),
    },
    "gemini": {
        "giggle": ("laugh", ["Hihihihi!", "Hee hee hee!"], ["glad", "warm"],
            "She giggles, bright and airy. Only laughter, no words."),
        "haha": ("laugh", ["Ha ha ha ha!", "Hahaha!"], ["glad"],
            "She laughs, bright, light and delighted. Only laughter, no words."),
        "ooh": ("ooh", ["Ooooh!", "Oooh..."], ["glad", "warm"],
            "She marvels, one long sound full of wonder, rising and falling."),
        "oh": ("yelp", ["Oh!", "Ah!"], ["cross"],
            "She gasps, short, light and surprised."),
        "hum": ("hum", ["Mm-mm-mmm...", "Hmm-hm-hmmm..."], ["hushed", "warm"],
            "She hums a small dreamy melody with her mouth shut."),
        "sigh": ("sigh", ["Ohhh...", "Haaah..."], ["sad"],
            "She lets out a wistful, breathy sigh, falling in pitch."),
        "phew": ("relief", ["Phew!", "Pheeew..."], ["warm", "sad"],
            "She lets the air out through pursed lips, relieved, falling in pitch."),
    },
    "gpt": {
        "ahem": ("cough", ["Ahem.", "Ahem, ahem."], ["warm", "hushed"],
            "He clears his throat discreetly, once, very politely."),
        "mhm": ("hum", ["Mm-hm.", "Mmm-hm."], ["warm", "glad"],
            "He hums his approval with his mouth shut, brief and composed."),
        "ah": ("ooh", ["Ah.", "Aah."], ["warm", "glad"],
            "He acknowledges something, one brief, composed, pleased ah."),
        "hmm": ("hum", ["Hmmm.", "Hmm..."], ["hushed", "cross"],
            "He hums thoughtfully with his mouth shut, brief and even."),
        "haha": ("chuckle", ["Ha, ha, ha, ha!", "Hahahaha!"], ["glad", "warm"],
            "He allows himself a short, restrained, deep chuckle. Only laughter, no words."),
        "sigh": ("sigh", ["Haaah...", "Hhhaah."], ["sad"],
            "He lets out a short, controlled, breathy sigh, falling in pitch."),
    },
    "openrouter": {
        "cackle": ("laugh", ["Ha ha ha ha ha!", "Ah-ha-ha-ha-ha!"], ["glad"],
            "She cackles out loud, brassy and infectious. Only laughter, no words."),
        "ooh": ("ooh", ["Oooh!", "Ooh-ooh!"], ["glad", "warm"],
            "She hears a juicy piece of gossip, one long sound, rising and falling."),
        "argh": ("groan", ["Ugh!", "Aaargh!"], ["cross"],
            "She groans, exasperated, rough, falling in pitch."),
        "phew": ("relief", ["Phew!", "Pheeew!"], ["warm", "sad"],
            "She lets the air out through pursed lips, relieved, falling in pitch."),
        "mhm": ("hum", ["Mm-hm, mm-hm!", "Mm-hm!"], ["warm", "glad"],
            "She hums along with her mouth shut, busy and agreeing."),
        "hmpf": ("snort", ["Hmpf!", "Hmph!"], ["cross"],
            "She snorts, offended, one short sound through the nose."),
    },
    "apple": {
        "giggle": ("laugh", ["Hihihi!", "Hee hee hee."], ["glad", "warm"],
            "It giggles, tiny, soft and shy. Only laughter, no words."),
        "ooh": ("ooh", ["Ooooh...", "Oooh!"], ["glad", "warm"],
            "It marvels softly, one long gentle sound."),
        "mmm": ("hum", ["Mmmm...", "Hmmm..."], ["hushed", "warm"],
            "It hums softly with its mouth shut."),
        "sigh": ("sigh", ["Haaah...", "Ahhh..."], ["sad"],
            "It lets out a tiny, breathy sigh, falling in pitch."),
        "oh": ("yelp", ["Oh!", "Ooh!"], ["cross", "glad"],
            "It is startled, one tiny short sound."),
        "phew": ("relief", ["Phew...", "Pheeew..."], ["warm", "sad"],
            "It lets the air out through pursed lips, relieved, very softly."),
    },
}


def mood_of(persona: str, cue: str) -> str:
    return CUE_MOOD_OF.get(persona, {}).get(cue, CUE_MOOD[cue])
