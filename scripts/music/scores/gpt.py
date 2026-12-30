"""
GPT, the butler: a felt piano played by somebody who plays with ease, and now and then one bell as a full stop.

The left hand runs on by itself, softly, and waits where the tune moves; above it ONE tune: a quick word that leaps to a long note which comes
early, triplets as a run-up, falls that lean on the next beat. At the end of a phrase the tune breathes and the left hand goes on.
Everything made up here.

  A  the wide question: a step down over an octave, a fifth up, and the answer falls back
     0 B flat                                    1 the return with the run up to G5, the question once more, and the bell
     2 G minor, lower and darker; ends in major
  B  waves over the whole bar, the tune hangs above them
     0 an excursion to G flat                    1 E flat, long notes that come early, a dark bar of A flat minor        2 F major, a low tune over ninths
  C  a waltz with a bow
     0 B flat: lean, hop, settle                 1 E flat: the tune counts two while the hand counts three             2 G minor, sighs from above; ends in major
  D  a polite remark: three, three and two eighths
     0 B flat: stops on the wrong chord, clears his throat, goes on     1 C minor, the remark upside down, a glance at D flat     2 F major over a bass that walks down
  E  the tune in the middle of the piano, the accompaniment runs above it
     0 B flat, then the right hand asks the same above                  1 F major, the right hand takes it over half way        2 G minor, with triplets
  F  a boat: six eighths
     0 B flat, dotted                            1 G minor, two against three                                         2 F major, two voices side by side
"""
import instruments as I
from render import Score

LEAN = .055                             # how much later the off-beat eighth comes, in beats: a sway, not a swing
TOUCH = dict(A0=1.009, A1=0.986, A2=1.014, B0=1.054, B1=0.994, B2=1.052, C0=0.965, C1=1.047, C2=1.005, D0=1.009, D1=1.002, D2=1.072, E0=0.931, E1=0.962, E2=0.947, F0=1.019, F1=1.037, F2=0.964)      # so that all pages are about equally loud
PAGES = []


def page(name, form, pace, text, rest=(3.5, 7), opens=False, meter=4, weights=None):
    """
    One line is one bar:  left hand ; tune ; more.
      left   one word an eighth. '-' = the hand waits, what was struck rings on; '|' = the harmony (and the pedal) changes
      tune   eighth or beat:note[:length[:strength]]; without a length until the next note. ! = where the phrase is going (!61 = so strong), a comma = it breathes here
      more   (beat:note:length:strength) an inner voice; r beat:notes:length:strength a rolled chord; c beat:note:length:strength the bell
    meter 4 or 3: positions in beats. meter 6: two beats of three eighths, positions in eighths.
    """
    bars = [([x.strip() for x in line.split(';')] + ['', ''])[:3] for line in text.strip('\n').split('\n')]
    PAGES.append(dict(name=name, form=form, pace=pace, bars=bars, rest=list(rest), opens=opens, meter=meter, weights=weights))


# --- A: the wide question --------------------------------------------------------------------------------------------------------------------

page('A', 0, 90, """
Bb2 F3 D4 F3 | F2 - A3 -      ; 2.5:D5:.5:.48 3:G4:.5:.37 3.5:C5:1.5:.56
Bb2 D4 - - | B2 Ab3 - -       ; 1:Bb4:.5:.45 1.5:F4:1.4:.50 3:Ab4:.33:.42 3.33:B4:.33:.46 3.67:D5:.33:.50
C3 G3 - Eb4 | F2 Eb3 - -      ; 0:C5:2.4:.54 3:Bb4:.5:.43 3.5:D5:1.5:.57
D3 - - Bb3 | Db3 - G3 -       ; .67:C5:.33:.46 1:F5:1.9:.61 3:E5:.67:.50 3.67:Bb4:.33:.43
C3 - - Eb4 | F2 - - Eb3       ; 0:G4:.5:.42 .5:Bb4:.5:.46 1:D5:1.5:.54 2.5:C5:.5:.45 3:A4:.9:.39
F2 C3 - - | Bb2 Ab3 - -       ; 1:Ab4:.33:.42 1.33:C5:.33:.46 1.67:Eb5:.33:.50 2:D5:1.4:.55 3.5:F5:1.5:.60
Eb2 Bb2 G3 - | C3 - Bb3 -     ; 1:Eb5:.5:.52 1.5:G5:1.5:.63 3:Gb5:.67:.55 3.67:C5:.33:.45
D3 A3 F4 - | G2 F3 - -        ; 0:D5:1.4:.53 1.5:A4:.5:.42 2:C5:1:.51 3:B4:.9:.42
C3 - - Eb4 | F2 - - -         ; .33:G4:.33:.42 .67:Bb4:.33:.46 1:D5:1.4:.54 2.5:C5:.5:.45 3:Eb5:.67:.51 3.67:A4:.33:.43
Bb2 F3 D4 F3 | Eb2 - Gb3 -    ; 0:Bb4:2.4:.48 2.5:C5:.5:.42 3:Eb5:.5:.46 3.5:D5:3:.47
Bb2 F3 D4 - F4 - - -          ;
""", opens=True, weights=[.92, .95, .95, 1, .95, 1, 1.12, 1.05, .95, .9, .84])

page('A', 1, 90, """
F2 C3 Eb3 A3 - - - -          ; 2.5:D5:.5:.49 3:G4:.5:.37 3.5:C5:1.5:.57
Bb2 - D4 - | B2 Ab3 - -       ; 1:Bb4:.5:.46 1.5:F4:1.4:.51 3:Ab4:.33:.43 3.33:B4:.33:.47 3.67:D5:.33:.51
C3 - - G3 | F2 A3 - -         ; 0:C5:.67:.54 .67:Bb4:.33:.45 1:Eb5:1.9:.59 3:D5:.5:.50 3.5:C5:1:.52
F2 C3 - - | Bb2 - Ab3 -       ; .5:Ab4:.25:.42 .75:Bb4:.25:.45 1:C5:.25:.49 1.25:Eb5:.25:.54 1.5:G5:1:.62 2.5:F5:.5:.57 3:D5:.5:.51 3.5:F5:1.5:.61
Eb2 G3 - - | C3 - Eb4 -       ; 1:Eb5:.5:.53 1.5:D5:.5:.51 2:C5:1:.54 3:Bb4:.9:.42 ; (2:Gb4:1:.35)
F2 - - D4 | G2 - F3 -         ; 0:F4:.5:.41 .5:Bb4:.5:.46 .9:Db5:.1:.3 1:D5:1.5:.56 2.5:B4:1.4:.45
C3 G3 - - | F2 - Eb3 -        ; 0:Eb5:1:.52 1:D5:.67:.46 1.67:G4:.33:.40 2:Bb4:1:.46 3:A4:.5:.41 3.5:C5:.5:.44
Bb2 F3 D4 - | F2 - A3 -       ; 0:Bb4:2.4:.47 2.5:D5:.5:.42 3:G4:.5:.33 3.5:C5:1.5:.46
                              ; 1:Bb4:3.5:.40 ; r 0:Bb2+F3+D4+G4:4.6:.34 c 2:Bb5:2.6:.28
""", opens=True, rest=(3, 5), weights=[.95, .98, 1, 1.12, 1.1, 1, .95, .88, 1])

page('A', 2, 88, """
G2 D3 Bb3 D3 | F#2 - C4 -     ; 2.5:Bb4 3:D4 3.5:A4!55
G2 Bb3 - - | B2 F3 - -        ; 1:G4 1.5:D4:1.4, 3:F4 3.33:Ab4 3.67:B4
C3 G3 - Eb4 | F2 Eb3 - -      ; 0:C5:1.4 1.5:D5 2:Eb5:1.4!58 3.5:D5
Bb2 F3 - - | A2 - F#3 -       ; 1:Bb4 1.5:F5!61 3:Eb5 3.5:C5
G2 D3 - - | C3 - - Bb3        ; .5:A4 1:Bb4 1.5:D5!55 3:Bb4 3.33:G4 3.67:E4
F2 C3 A3 - | F#2 - - C4       ; 0:F4 1:C5 1.5:A4 2:Eb5 3:D5 3.5:Bb4:1.4,
G2 D3 - - | F2 - D3 -         ; 1:G4 1.33:Bb4 1.67:D5 2:G5!62 3.5:F5
Eb2 Bb2 G3 - | D3 - C4 -      ; 1:Eb5 1.5:Bb4 2:A4 2.5:C5 3:F#4 3.5:G4:1.9,
G2 D3 Bb3 - | C3 - Eb3 -      ; 2:Eb5!50 2.67:D5 3.33:C5
D3 A3 C4 - F#3 - - -          ; 0:Bb4 1:A4:1.1, 2.5:B4 3:D4 3.5:A4!44
                              ; 1:G4:3.4:.39 ; r 0:G2+D3+B3:4.4:.33 c 2:B5:2.4:.26
""")

# --- B: waves -------------------------------------------------------------------------------------------------------------------------------

page('B', 0, 90, """
C3 - - Eb4 | F2 - - -         ; .33:G4:.33:.42 .67:Bb4:.33:.46 1:D5:1.4:.54 2.5:C5:.5:.45 3:Eb5:.67:.51 3.67:A4:.33:.43
Gb2 Db3 Ab3 - Db4 - - -       ; 0:Bb4:2.5:.50 2.5:Ab4:.5:.38 3:Bb4:.5:.42 3.5:Db5:1.5:.52
Eb2 Bb2 Gb3 - Db4 Bb3 - -     ; 1:Bb4:1:.44 2:F4:1.4:.47 3.5:Gb4:.5:.40
B2 - Gb3 - Eb4 Bb3 - -        ; 0:Bb4:.67:.46 .67:Db5:.67:.5 1.33:F5:.67:.56 2:Eb5:1.5:.58 3.5:Db5:1:.5
Db3 - Gb3 - | Db3 Ab3 F4 B3   ; .5:B4:.5:.44 1:Ab4:1:.41 2:Bb4:1.8:.48
C3 Gb3 - - Bb3 - - -          ; .5:Gb4:.5:.42 1:Bb4:.5:.47 1.5:Eb5:1.5:.58 3:D5:.67:.50 3.67:C5:.33:.43
F2 C3 Eb3 A3 - - - -          ; 0:Bb4:1:.48 1:A4:1.4:.42 2.5:D5:.5:.49 3:G4:.5:.37 3.5:C5:1.5:.57
Bb2 F3 D4 - | Gb2 Db3 Bb3 -   ; 1:Bb4:.5:.45 1.5:F4:1:.44 2.5:Ab4:.5:.41 3:Db5:.5:.46 3.5:C5:1.5:.48
Bb2 F3 - D4 - - - -           ; 1:Bb4:3:.42
""", weights=[.95, .86, .86, .95, .9, .95, .95, .95, .84])

page('B', 1, 90, """
Eb2 Bb2 G3 - Bb3 - G3 -       ; 2.5:Bb4 3:D5 3.5:F5!56
C3 G3 Eb4 - Bb3 - G3 -        ; 1:Eb5 1.5:Bb4:1.9, 3.5:C5
Ab2 Eb3 C4 - G3 - Eb3 -       ; 1:G4 1.5:Eb5!57 3:D5 3.5:C5
Bb2 F3 Ab3 - D4 - F3 -        ; .5:Bb4 1:F4:1.9, 3:G4 3.33:B4 3.67:D5
B2 F3 Ab3 - B3 - F3 -         ; 0:F5!61 2:Eb5 2.5:D5 3:B4 3.5:Eb5
C3 G3 - - | F2 C3 A3 -        ; 1:C5 1.5:G4 2:A4:.9, 3:C5 3.5:F5!58
Ab2 Eb3 B3 - - Eb3 B3 -       ; 1:Eb5 1.5:B4 3:Bb4 3.5:G4:1.4,
Bb2 G3 - - | Bb2 Ab3 - F4     ; 1:Bb4 1.33:Eb5 1.67:G5!62 2.5:F5 3:D5 3.5:Eb5:2.2,
Eb2 Bb2 G3 - Bb3 - G3 -       ; 2.5:C5 3:Bb4 3.5:F5:1.5!45
                              ; 1:Eb5:3.2:.40 ; r 0:Eb2+Bb2+G3+Bb3:4.4:.33
""")

page('B', 2, 88, """
F2 C3 A3 - C3 - - A3          ; 2.5:A4 3:G4 3.5:C5:2.4!53
D3 A3 C4 - - A3 - -           ; 2:A4 2.5:E4 3:F4 3.5:A4:1.9
Bb2 F3 D4 - - F3 A3 -         ; 1.5:F4 2:Bb4 2.5:A4 3:F4 3.5:G4:1.5,
C3 G3 Bb3 - - G3 - -          ; 1:E4 1.5:C5!54 3:Bb4 3.33:A4 3.67:G4
C#3 G3 Bb3 - E4 - G3 -        ; 0:A4 1:C#5 1.5:E5!61 3:D5 3.5:A4:1.4,
D3 A3 C4 - - A3 - -           ; 1:F4 1.5:D5!57 3:C5 3.5:B4
G2 D3 F3 - B3 - D3 -          ; 1:G4 1.5:A4 2:D5!56 3:B4 3.5:Bb4
Bb2 F3 Db4 - - F3 - -         ; 1:G4 1.5:Db5!55 3:C5 3.5:A4:1.4,
C3 F3 - - | C3 Bb3 - -        ; 1:G4 1.33:Bb4 1.67:D5 2:C5:.9 3:E4 3.5:G4:1.5!46
F2 C3 A3 - - C3 - -           ; 1:F4:1.4, 2.5:A4 3:G4 3.5:C5:4!44
                              ;  ; r 0:F2+C3+A3:4.4:.31
""")

# --- C: a waltz with a bow ----------------------------------------------------------------------------------------------------------------------

page('C', 0, 96, """
Bb2 F3 D4 F3 - -              ; 2:F4 2.5:A4
Bb2 F3 D4 - - F3              ; 0:G4 1.5:Bb4 2:D5
B2 F3 D4 - - -                ; 0:F5!59 1.5:D5 2:B4
C3 G3 Eb4 - G3 -              ; 0:C5:2.2, 2.5:G4
A2 Eb3 C4 - - Eb3             ; 0:C5 1.5:Bb4 2:Eb5
F2 C3 A3 - - -                ; 0:G5!62 1.5:Eb5 2:C5
Bb2 F3 D4 - F3 -              ; 0:D5:2.2, 2.5:F5
F#2 - - C4 - -                ; 0:Eb5!55 .5:D5 1:C5 1.5:A4 2:F#4 2.5:A4
G2 D3 Bb3 - - -               ; 0:Bb4:1.9, 2:G4 2.5:A4
E2 Bb2 G3 - - -               ; 0:D5!56 1.5:C5 2:Bb4 2.5:G4
F2 C3 Eb3 A3 - -              ; 0:A4:1.6, 2:F4 2.5:G4
D3 F3 Bb3 - - F3              ; 0:A4 1.5:Bb4 2:D5
Db3 G3 Bb3 - - -              ; 0:G5!61 1.5:E5 2:Db5
C3 - - Eb4 - -                ; 0:Eb5 .5:D5 1:Bb4 1.5:G4 2:Bb4 2.5:D5
F2 C3 - A3 - Eb3              ; 0:Eb5!54 1:C5 2:A4:.9
Bb2 F3 D4 F3 - -              ; 0:Bb4:1.9, 2:D5 2.5:F5:.5!42
                              ; ; r 0:Bb2+F3+D4:3.4:.33 c 1:Bb5:2.2:.27
""", meter=3, opens=True)

page('C', 1, 94, """
Eb2 Bb2 G3 - Bb3 G3           ;
Eb2 - - - Bb2 G3              ; .5:G4 1:D5 1.5:C5!54
C3 G3 - - Eb4 -               ; 0:Bb4 1:C5 1.5:G4:1.4,
F2 - - - C3 A3                ; .5:A4 1:C5 1.5:F5!59
Bb2 F3 - - Ab3 F3             ; 0:Eb5 1:D5 1.5:Ab4:1.4,
Bb2 - - - D4 -                ; .5:F4 1:Ab4 1.5:C5!53 2.5:Bb4
Eb2 Bb2 G3 - Bb3 -            ; 0:G4:2.4,
B2 - - - F3 D4                ; .5:G4 1:B4 1.5:F5!60
C3 G3 - - Eb4 Bb3             ; 0:Eb5 1:D5 1.5:G4:1.4,
Bb2 - - - G3 -                ; 0:F5!55 .67:Eb5 1.33:C5 2:Bb4 2.5:G4
Ab2 Eb3 C4 Eb3 - -            ; 0:Ab4 1.5:C5 2:Bb4 2.5:Eb5
Ab2 Eb3 B3 - - -              ; 0:F5!61 1.5:Eb5 2:B4 2.5:Ab4
Bb2 G3 - - Eb4 -              ; 0:Bb4 1:G4 1.5:Eb5!54
Bb2 - - D4 - -                ; 0:D5 .5:F5 1:D5 1.5:Ab4 2:F4 2.5:Ab4
Eb2 Bb2 G3 - Bb3 -            ; 0:G4:2.4,
Eb2 - - - Bb2 G3              ; .5:G4 1:D5 1.5:C5!46
Eb2 Bb2 G3 - Bb3 -            ; .5:Bb4:2.8
""", meter=3)

page('C', 2, 92, """
G2 D3 Bb3 D3 - -              ; 2:D5 2.5:Eb5
G2 D3 Bb3 - - -               ; 0:D5!56 1.5:Bb4 2:G4
F#2 D3 A3 D3 - -              ; 0:A4:1.8, 2:D5 2.5:Eb5
F2 D3 Bb3 - - -               ; 0:C5!54 1.5:Bb4 2:F4
E2 Bb2 G3 Bb2 - -             ; 0:G4:1.8, 2:E4 2.5:G4
Eb2 Bb2 - - - -               ; 0:Bb4 1:G4 1.5:Bb4 2:D5 2.5:F5
C3 G3 Eb4 - - -               ; 0:G5!62 1.5:Eb5 2:C5
D3 F#3 - C4 F#3 -             ; 0:Bb4 1:A4:1.4, 2.5:D5
Bb2 F3 D4 - - -               ; 0:F5!57 2:D5 2.5:Bb4
A2 F3 - - C4 F3               ; 0:C5 1:A4 1.5:F4:1.4,
G2 Eb3 Bb3 - - -              ; 0:Eb5!55 1.5:D5 2:C5 2.5:G4
F#2 - - - - C4                ; 0:A4 .5:Bb4 1:C5 1.5:Eb5 2:F#5
G2 D3 Bb3 - - -               ; 0:G5!62 1.5:D5 2:Bb4
C3 - - A3 - -                 ; 0:Eb5 .5:C5 1:A4 1.5:C5 2:G4 2.5:F#4
G2 D3 B3 - D3 -               ; 0:G4:2.4,
                              ; 0:D5:3:.38 ; r 0:G2+D3+B3:3.3:.32
""", meter=3)

# --- D: a polite remark ----------------------------------------------------------------------------------------------------------------------------

page('D', 0, 95, """
Bb2 F3 D4 - F3 D4 - F3        ; 3:F4 3.5:A4
Bb2 F3 D4 - F3 D4 - -         ; 0:C5!52 1.5:Bb4 3:F4 3.5:G4
G2 D3 Bb3 - - D3 - -          ; 0:A4 1.5:G4:1.4, 3:D5 3.5:Eb5
C3 G3 Eb4 - G3 - - -          ; 0:F5!59 1.5:Eb5 2.5:C5 3:G4 3.5:A4
F2 C3 A3 - Eb3 - A3 -         ; 0:Bb4 1.5:A4:1.7,
D3 A3 - - | G2 - F3 -         ; .5:A4 1:D5 1.5:C5 2.5:B4 3:D5 3.5:F5
C3 G3 Eb4 - | Eb2 - - C4      ; 0:Eb5 1.5:C5 2:Bb4 2.5:Gb5:1.4!61,
- - - - | F2 C3 - A3          ; 2:F5!52 2.5:Eb5 3:C5 3.5:A4
Bb2 F3 D4 - F3 D4 - -         ; 0:C5 1.5:Bb4:1.2, 3:F5 3.5:A4
                              ; .5:Bb4:2.8:.40 ; r 0:Bb2+D3+F3:3.4:.30 c 1.5:F5:2.2:.27
""", opens=True)

page('D', 1, 94, """
C3 G3 Eb4 - G3 Eb4 - G3       ; 3:G4 3.5:B4
C3 G3 C4 - - Eb4 - -          ; 0:D5!53 1.5:Eb5 3:F4 3.5:Ab4
F2 C3 Ab3 - C3 Ab3 - -        ; 0:B4 1.5:C5:1.3, 3:Ab4 3.5:Bb4
Bb2 F3 Ab3 - D4 - - -         ; 0:Eb5 1.5:D5 3:F5 3.5:G5!59
Eb2 Bb2 G3 - Bb2 G3 - Bb3     ; 0:D5 1.5:Bb4:1.8,
Ab2 - - - | A2 Eb3 - -        ; .5:Bb4 1:C5 1.5:Eb5 3:C5 3.5:F#5
G2 - Eb3 C4 | G2 - F3 -       ; .5:G5!62 2:F5 2.5:D5 3:B4 3.5:Ab4
Ab2 Eb3 - - | Db3 Ab3 - -     ; 0:G4 1:C5 1.5:Eb5!54 3:F5 3.5:Db5
G2 - - - F3 B3 - -            ; .5:C5 1:B4 1.5:G4 2:D5:.9, 3:G4 3.5:B4
C3 G3 E4 - G3 E4 - G3         ; 0:D5!44 1.5:C5:2.4
                              ;  ; r 0:C3+G3+E4:3.6:.30
""")

page('D', 2, 92, """
F2 C3 A3 - C3 A3 - -          ; 3.5:C5
F2 C3 - G3 C3 - - -           ; 1:G4 1.5:E5!55 3:D5 3.5:Bb4
E2 C3 - G3 Bb3 - - -          ; 1:G4 1.5:C5 3:D5 3.5:A4:1.4,
D3 A3 - C4 A3 - - -           ; 1:F4 1.5:A4 2:E5 3:D5 3.5:F5!57
C3 F3 - A3 F3 - - -           ; 1:C5 1.5:A4 2.5:C5 3:Eb5 3.5:D5:1.4,
Bb2 F3 - D4 F3 - - -          ; 1:Bb4 1.5:G5!62 3:F5 3.5:D5
Bb2 F3 - - Db4 - F3 -         ; 1:Bb4 1.5:F5 2.5:E5 3:Db5 3.5:C5:1.4,
C3 F3 - - | D3 - F#3 -        ; 1:A4 1.5:C5 2:Eb5!56 3:D5 3.5:Bb4
G2 D3 - - | C3 Bb3 - -        ; 1:G4 1.33:Bb4 1.67:D5 2:E5!58 3:D5 3.5:G4
F2 C3 A3 - C3 - A3 -          ; 0:A4 1.5:F4:1.7, 3.5:C5
F2 C3 - A3 C3 - - -           ; 1:G4 1.5:E5!45 3:D5 3.5:F5:1.4
                              ; ; r 0:F2+C3+A3:3.4:.30
""")

# --- E: the tune in the middle ------------------------------------------------------------------------------------------------------------------------

page('E', 0, 88, """
Bb2 F4 D5 F4 - D5 - F4        ; 2.5:Bb3 3:A3 3.5:D4!52
Bb2 F4 D5 - | G2 F4 - D5      ; 1.5:C4 2:Bb3 2.5:F3 3:G3 3.5:B3
C3 G4 Bb4 - - G4 - Bb4        ; 0:C4 1.5:Eb4!56 3:D4 3.5:C4
F2 Eb4 A4 - - Eb4 - -         ; .5:A3 1:C4 1.5:F3:1.4, 3:A3 3.33:C4 3.67:Eb4
D3 A4 C5 - | G2 G4 - -        ; 0:F4!62 2:Eb4 2.5:D4 3:B3 3.5:D4
C3 G4 Bb4 - | Eb2 - Gb4 -     ; 0:C4 1:G3 1.5:Eb4!58 3:C4 3.5:Bb3
F2 Bb4 D5 - | F2 Eb4 A4 -     ; .5:D4 1:F4 1.5:D4 2:C4 3:A3 3.5:Bb3:2.4,
Bb2 F3 D4 - F3 - - D4         ; 2.5:Bb4 3:A4 3.5:D5!50
G2 D3 - - | C3 Bb3 - -        ; 1.5:C5 2:Bb4 2.5:F4 3:G4 3.5:B4
C3 G3 - Eb4 | F2 A3 - -       ; 0:C5 1:Eb5!54 2:D5 3:G4 3.5:C5
                              ; 1:Bb4:3.2:.40 ; r 0:Bb2+F3+D4:4.4:.32
""")

page('E', 1, 90, """
F2 A4 C5 A4 - C5 - A4         ; 2.5:A3 3:Bb3 3.5:E4!54
D3 - A4 F4 - A4 - F4          ; 1:D4 1.5:A3:1.4, 3:G3 3.5:C#4
G2 Bb4 D5 - - Bb4 - -         ; 1:D4 1.5:Bb3 2.5:D4 3:F4 3.5:E4!58
C3 G4 Bb4 - - G4 - -          ; 1:D4 1.5:Bb3 2:G3:.9, 3:Bb4 3.33:C5 3.67:E5
F2 C3 A3 - - C4 - A3          ; 0:F5!62 2:E5 2.5:C5 3:A4 3.5:Eb5
F#2 D3 C4 - - D3 - -          ; 1:D5 1.5:A4:1.4, 3:F#4 3.5:Bb4
G2 D3 Bb3 - | Bb2 - Db4 -     ; 1:D5 1.5:G5!62 3:F5 3.5:Db5
C3 A3 - - | C3 Bb3 - -        ; .5:C5 1:A4 1.5:F5!56 2.5:D5 3:Bb4 3.5:G4
F2 C3 A3 - C3 - - -           ; 0:A4:2.2, 2.5:A3:.5:.42 3:Bb3:.5:.42 3.5:E4:1.5:.46
                              ; 1:F4:3.2:.40 ; r 0:F2+C3+A3:4.4:.32 c 2:A5:2.4:.26
""")

page('E', 2, 87, """
G2 D4 Bb4 D4 - Bb4 D4 -       ; 3:Bb3 3.33:G3 3.67:A3
G2 Bb4 D5 - - Bb4 | D3 -      ; 0:D4!55 2:C4 2.5:Bb3 3:F#3 3.5:A3
F#2 A4 C5 - - A4 - -          ; 1:Eb4 1.5:C4:1.4, 3:A3 3.33:Bb3 3.67:C4
F2 Bb4 D5 - - Bb4 - D5        ; 0:D4 1.5:G4!60 3:F4 3.5:D4
E2 Bb4 C5 - - Bb4 - -         ; .5:C4 1:Bb3 1.5:E4!56 3:D4 3.5:C4
Eb2 G4 Bb4 - | D3 - A4 -      ; 0:Bb3 1:G3 1.5:C4!53 2.5:D4 3:C4 3.5:A3
G2 D4 Bb4 - - D4 - -          ; 0:Bb3 1.5:G3:1.4, 3:D5 3.5:F5
C3 G3 Eb4 - | F2 - A3 -       ; 0:Eb5!57 1.5:C5 2:A4 2.5:C5 3:F4 3.5:D5
Bb2 F3 - - | Eb2 Bb2 G3 -     ; 1:Bb4 1.5:F4 2:G4 3:Bb4 3.5:A4:1.4,
D3 C4 - - D4 - - -            ; 1:D4 1.33:F#4 1.67:A4 2:C5!52 3:Bb4 3.5:G4:3.4
G2 D3 B3 - D4 - - -           ;
""")

# --- F: a boat ---------------------------------------------------------------------------------------------------------------------------------------------

page('F', 0, 57, """
Bb2 F3 D4 - F3 D4             ; 5:Bb4
Bb2 F3 - - D4 -               ; 0:D5!53 1.5:C5 2:A4 3:Bb4 5:G4
Eb2 Bb2 - - G3 -              ; 0:Eb5!56 1.5:D5 2:Bb4 3:G4 5:C5
A2 C3 - Eb3 - -               ; 0:F5!60 2:Eb5 3:C5 4:A4 5:Eb5
Bb2 F3 D4 - F3 D4             ; 0:D5:4, 5:Bb4
B2 F3 - - D4 -                ; 0:D5!55 1.5:Eb5 2:D5 3:Ab4 5:B4
C3 G3 - - Eb4 -               ; 0:C5 1.5:D5 2:C5 3:G4:1.8, 5:Bb4
Eb2 - - Bb2 Gb3 -             ; 0:Bb4 1:C5 2:Eb5 3:Gb5!61 5:Eb5
F2 D3 - - Bb3 -               ; 0:F5 1.5:Eb5 2:D5 3:Bb4:1.8, 5:G4
F2 C3 - Eb3 - -               ; 0:A4 1.5:C5 2:Eb5 3:D5!53 4:C5 5:A4
Bb2 F3 D4 - F3 D4             ; 0:Bb4:4, 5:Bb4
Bb2 F3 - - D4 -               ; 0:D5!46 1.5:C5 2:A4 3:Bb4:3
                              ; ; r 0:Bb2+F3+D4:7:.31 c 1.5:F5:4:.26
""", meter=6, opens=True)

page('F', 1, 56, """
G2 D3 Bb3 - D3 Bb3            ; 4:Bb4 5:C5
G2 D3 Bb3 - D3 -              ; 0:A4 3:Bb4 4.5:G4
F#2 D3 A3 - D3 C4             ; 0:D5:4!55, 5:Eb5
F2 D3 Bb3 - D3 -              ; 0:D5 1.5:Bb4 3:F4 5:G4
E2 C3 G3 - Bb3 -              ; 0:G4:2.6, 3:C5 4:D5 5:E5
Eb2 Bb2 G3 - Bb2 -            ; 0:F5!59 1.5:Eb5 3:D5 4.5:Bb4
D3 F3 Bb3 - F3 Bb3            ; 0:F4:3.6, 4:Bb4 5:D5
C3 G3 Eb4 | D3 - C4           ; 0:Eb5!55 1:C5 2:G4 3:F#4 4:A4 5:C5
G2 D3 Bb3 - D3 -              ; 0:Bb4 2:G4 3:D5 5:F5
C3 G3 Eb4 - G3 -              ; 0:G5!62 2.5:F5 3:Eb5 4.5:C5
D3 A3 C4 - F#3 -              ; 0:Bb4 1.5:D5 3:A4 4.5:F#4
G2 D3 Bb3 - D3 Bb3            ; 0:G4:4,
G2 D3 Bb3 - - -               ; 2:D5:6:.38
""", meter=6)

page('F', 2, 56, """
F2 C3 A3 - C3 A3              ; 5:G4
F2 C3 - - A3 -                ; 0:A4 1.5:Bb4 2:C5 3:E5!56 5:D5 ; (0:F4:2.8:.33) (3:G4:1.9:.36)
G2 D3 Bb3 - F3 -              ; 0:Bb4 3:A4 4:Bb4 5:D5 ; (0:F4:2.8:.33)
C3 G3 - - Bb3 -               ; 0:E5!60 2.5:D5 3:C5 5:G4 ; (0:G4:2.4:.36)
F2 C3 - | F#2 C3 A3           ; 0:A4:2.4, 3:C5 4:Eb5 5:D5
G2 D3 - | Bb2 Db4 -           ; 0:D5 1:Bb4 2:G4 3:F5!60 5:Db5 ; (3:G4:2.6:.36)
C3 F3 A3 - F3 -               ; 0:C5 2:A4 3:G4 4.5:F4
B2 F3 - - D4 -                ; 0:A4 1.5:B4 2:D5 3:F5!61 5:E5 ; (3:Ab4:2.6:.36)
C3 G3 Bb3 - G3 -              ; 0:D5 3:Bb4 4:G4 5:E4 ; (0:F4:2.6:.35)
F2 C3 A3 - C3 A3              ; 0:F4:4, 5:G4
F2 C3 - - A3 -                ; 0:A4 1.5:Bb4 2:C5 3:E5:2.8!47 ; (0:F4:2.8:.31) (3:G4:2.6:.32)
                              ; 0:D5:2:.38 2:C5:5:.36 ; r 0:F2+C3+A3:7:.31
""", meter=6)


# --- From the pages to scores ----------------------------------------------------------------------------------------------------------------------------------

def lean(t):
    """Eighths and sixteenths lean towards the next beat, triplets are even already."""
    f = round(t % 1, 2)
    return t + {.5: LEAN, .25: LEAN / 2, .75: LEAN / 2}.get(f, 0)


def tune(p):
    """[(beats, note, length or None, strength or None)] of the page and its phrases as (from, goal, to, strength there)."""
    six = p['meter'] == 6
    unit, bar = (1 / 3, 2) if six else (1, p['meter'])
    out, arcs, first, goal = [], [], 0, None
    for b, (_, text, _) in enumerate(p['bars']):
        for w in text.split():
            comma, w = w.endswith(','), w.rstrip(',')
            w, _, top = w.partition('!')
            q = w.split(':')
            if '!' in text and _:
                goal = goal or (len(out), int(top or 58) / 100)
            out.append([b * bar + float(q[0]) * unit, I.midi(q[1]), float(q[2]) * unit if len(q) > 2 else None, float(q[3]) if len(q) > 3 else None])
            if comma:
                arcs.append((first, goal, len(out) - 1))
                first, goal = len(out), None
    if first < len(out):
        arcs.append((first, goal, len(out) - 1))
    for k, q in enumerate(out):
        if q[2] is None:
            q[2] = out[k + 1][0] - q[0]
    for a, g, z in arcs:
        if g is None:
            g = max(range(a, z + 1), key=lambda k: (min(out[k][2], 1.5), out[k][1])), .52
        g, top = g
        mean = sum(q[1] for q in out[a:z + 1]) / (z + 1 - a)
        for k in range(a, z + 1):
            t, n, d, v = out[k]
            if v is None:
                lo, hi = top - .13, top - .15
                v = lo + (top - lo) * ((t - out[a][0]) / max(.01, out[g][0] - out[a][0])) ** 1.3 if k <= g else top + (hi - top) * (t - out[g][0]) / max(.01, out[z][0] - out[g][0])
                if k != g:
                    v += max(-.035, min(.035, .006 * (n - mean))) + (.015 if d >= 1 else -.015 if d < .4 else 0)
                out[k][3] = max(.31, min(.62, v))
    return out


def write(s, p):
    six = p['meter'] == 6
    unit, bar = (1 / 3, 2) if six else (1, p['meter'])
    step, sway = (1 / 3, lambda t: t) if six else (.5, lean)
    touch, n = TOUCH.get(f"{p['name']}{p['form']}", 1.0), len(p['bars'])

    def play(name, t, note, d, v, **how):
        s.play(name, sway(t), note, d, round(v * touch, 3), **how)
    line = tune(p)
    for b, (left, _, more) in enumerate(p['bars']):
        t0, at = bar * b, 0
        top = max([q[3] for q in line if t0 <= q[0] < t0 + bar], default=.42)
        w = p['weights'][b] if p['weights'] else max(.86, min(1.12, .96 + 1.6 * (top - .55))) * (.92 if b == n - 1 else 1)
        for half in left.split('|'):
            notes = half.split()
            end = at + len(notes) * step
            for k, x in enumerate(notes):
                if x == '-':
                    continue
                t = at + k * step
                v = (.265 if k == 0 else .235 if I.midi(x) == max(I.midi(y) for y in notes if y != '-') else .205) * w
                again = next((at + j * step for j in range(k + 1, len(notes)) if notes[j] == x), end)     # a key struck again ends its note
                play('feltpiano', t0 + t, x, again - t + (.12 if again == end else 0), v, hand='l')
            at = end
        words = more.split()
        for k, x in enumerate(words):
            if x in 'rc':
                continue
            q = x.strip('()').split(':')
            t, d, v = t0 + float(q[0]) * unit, float(q[2]) * unit, float(q[3])
            if x[0] == '(':
                play('feltpiano', t, q[1], d + .1, v, late=-.004, hand='i')
            elif words[k - 1] == 'c':
                play('celesta', t, q[1], d, v, hand='c')
            else:                                                       # rolled, the last note on the beat
                s.strum('feltpiano', t, q[1].split('+'), d, round(v * touch, 3), spread=.2, hand='l')
    for k, (t, note, d, v) in enumerate(line):
        after = line[k + 1][1] if k + 1 < len(line) else 0
        tie = -.02 if abs(after - note) == 1 else .1 if d >= .5 else .22     # a half step is not smeared, everything else overlaps
        play('feltpiano', t, note, d + tie, v, late=.012, hand='r')
    played = s.d['events']
    for e in played:                                                    # one key, two hands: whoever comes later takes it over
        for f in played:
            if f is not e and f['i'] == e['i'] and I.midi(f['n']) == I.midi(e['n']) and e['t'] < f['t'] < e['t'] + e['d'] - .15:
                e['d'] = round(f['t'] - e['t'] - .02, 4)
    last, pace = bar * (n - 1), p['pace']
    if (p['name'], p['form']) != ('A', 1):                               # there the bell ends the page
        stop = last + (bar if bar == 4 else 2 * bar) - .03               # the last chord rings to a bar line, or the page would grow by an empty bar
        for e in played:
            if e['t'] >= last - .01 and e['t'] + e['d'] > last + bar - .3:
                e['d'] = round(stop - e['t'], 4)
    s.tempo(*[(t, round(f, 2)) for t, f in ((0, pace * .98), (bar, pace), (last * .45, pace * 1.01), (last * .55, pace), (last - 2 * bar, pace * 1.01), (last - bar, pace * .97),
                                            (last, pace * .84), (last + bar, pace * .8))])       # hardly any slowing down before the last bar


def book():
    out = []
    for k, p in enumerate(PAGES):
        s = Score(bpm=90, venue='terrazza', seed=1200 + k, wet=2.6, human=.8, meter=2 if p['meter'] == 6 else p['meter'])
        s.mix('feltpiano', pan=-.05, bright=1.1).mix('celesta', pan=.25, wet=1.4)
        write(s, p)
        out.append(dict(name=p['name'], form=p['form'], score=s.d, rest=p['rest'], needs=0, weight=1.0, opens=p['opens']))
    return out
