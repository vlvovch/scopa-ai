"""
Esperto: "Lo studio di notte". Somebody at a felt piano in C minor whose left hand runs on by itself, with the step of a habanera in the plucked
bass; above it one tune, on the vibraphone, on the accordion in the next room, or in the piano itself. Everything made up here.

  A  Nocturne: up a fourth into a long note, and half a step back
     0 vibraphone     1 the piano has it, lower, by way of A flat and D flat     2 accordion over a C that stays in the bass
  B  The staircase
     0 the bass goes down F E Eb D Db C, the tune climbs: piano, then vibraphone     1 the bass climbs F to C by half steps, the vibraphone comes down
     2 down from C to F sharp, accordion
  C  The tail: a low tune
     0 the piano in the tenor, the other hand runs above it     1 the accordion low, down the scale     2 the bass begins, the vibraphone goes on
  D  The next room, E flat major
     0 accordion     1 accordion, then vibraphone, from A flat     2 F minor: the accordion asks, the vibraphone answers
  E  The night boat: six eighths
     0 vibraphone     1 the piano, E flat major     2 accordion, from F minor
"""
import instruments as I
from render import Score

WHO = dict(v='vibraphone', p='feltpiano', a='accordion', b='bass')
LOUD = dict(v=.87, p=.95, a=1.0, b=1.02)         # the same strength is not equally loud on each
TOUCH = dict(A0=0.991, A1=0.963, A2=1.125, B0=0.965, B1=0.974, B2=1.122, C0=0.98, C1=1.134, C2=1.0, D0=1.157, D1=1.016, D2=1.022, E0=0.901, E1=0.912, E2=1.152)      # so that all pages are about equally loud
PAGES = []


def page(name, form, pace, voice, text, rest=(3.5, 7), opens=False, meter=4):
    """
    One line is one bar:  left hand ; bass ; tune ; more
      left  one word an eighth. '-' = the hand waits, what was struck rings on; '|' = the harmony (and the pedal) changes
      bass  'C2 G2': root and fifth in the step of the habanera (every second bar without the short note); 'D2 | G2': half a bar each; or beat:note:length
      tune  beat:note[:length]; without a length until the next note. ! = where the phrase is going (!61 = so strong), a comma = it breathes here.
            a letter alone = from here on this one has the tune: v vibraphone, p piano, a accordion, b bass
      more  r notes:length:strength a rolled chord on the one; v beat:note:length:strength somebody else, softly
    meter 6: two beats of three eighths, positions in eighths.
    """
    bars = [([x.strip() for x in line.split(';')] + ['', '', ''])[:4] for line in text.strip('\n').split('\n')]
    PAGES.append(dict(name=name, form=form, pace=pace, voice=voice, bars=bars, rest=list(rest), opens=opens, meter=meter))


# --- A: nocturne --------------------------------------------------------------------------------------------------------------

page('A', 0, 74, 'v', """
C3 G3 Eb4 - - G3 Eb4 -    ; C2 G2      ; 1:G4 1.5:C5:1.9 3.5:B4
C3 Ab3 Eb4 - - Ab3 - -    ; C2 Ab2     ; 0:G4:2.4, 3:Ab4 3.5:Bb4
F3 Ab3 Eb4 - - Ab3 - -    ; F2 C3      ; 0:C5!53 1.5:Bb4 2:G4:1.4, 3.5:F4
G3 B3 F4 - - B3 - -       ; G2 D2      ; .5:G4 1:B4 1.5:D5:2.4!56
C3 G3 Eb4 - - G3 Eb4 -    ; C2 G2      ; 1:G4 1.5:Eb5:1.9!57 3.5:D5
Ab2 Eb3 C4 - - Eb3 - -    ; Ab1 Eb2    ; 0:G4 1:Bb4 1.5:Eb5 3:D5 3.5:C5,
F3 Ab3 C4 - | F3 B3 - -   ; D2 | G2    ; 0:F5!61 1.5:D5 2:B4 3:Ab4 3.5:F4
C3 A3 Eb4 - - A3 - -      ; C2 G2      ; 0:G4:2.9
                          ; 0:C2:3     ;            ; r C3+G3+Eb4:3.4:.30 v 1:D5:2.4:.28
""", opens=True)

page('A', 1, 74, 'p', """
C3 G3 Bb3 - - G3 - -      ; C2 G2      ; .5:G4 1:Eb4 1.5:F4 3:Bb4 3.5:C5
Bb2 G3 Eb4 - - G3 - -     ; Bb1 G2     ; 0:D5:1.9!56 2:C5 2.5:G4 3:Bb4 3.5:F4
Ab2 Eb3 C4 - - Eb3 C4 -   ; Ab1 Eb2    ; 0:G4:2.4, 3:Ab4 3.5:C5
G2 F3 C4 - | G2 F3 B3 -   ; G2 | G2    ; 0:D5!55 1.5:C5 2:Ab4 3:G4 3.5:F4:.9,
F2 Eb3 Ab3 - - Eb3 - -    ; F2 C3      ; .5:Ab4 1:C5 1.5:Eb5:1.9 3.5:C5
Db3 Ab3 C4 - - Ab3 - -    ; Db2 Ab2    ; 0:F5!60 1.5:Eb5 2:C5 3:Ab4 3.5:F4,
Ab2 F3 C4 - | G2 F3 B3 -  ; Ab1 | G2   ; 0:Ab4 1:C5 1.5:D5!52 2.5:B4 3:G4 3.5:D4
C3 G3 C4 - - G3 - -       ; C2 G2      ; 0:Eb4:2.9 ; v 1.5:D5:2.3:.30
                          ; 0:C2:3     ;            ; r C3+G3+Eb4:3.4:.29
""")

page('A', 2, 73, 'a', """
C3 A3 Eb4 - - A3 - -      ; C2 G2      ; 1:A4 1.5:C5 3:D5 3.5:Eb5
C3 Ab3 F4 - - Ab3 - -     ; C2 Ab2     ; 0:Db5!53 1.5:C5 2:Ab4:1.4, 3.5:F4
C3 A3 Eb4 - - A3 - -      ; C2 G2      ; .5:G4 1:A4 1.5:Eb5:1.9!56 3.5:D5
C3 Ab3 F4 - - Ab3 - -     ; C2 Ab2     ; 0:C5 1.5:Db5 2:F5:1.4!59 3.5:Eb5
Ab2 Eb3 C4 - - Eb3 C4 -   ; Ab1 Eb2    ; 0:C5:2.4, 3:G4 3.5:Bb4
F3 Ab3 D4 - - Ab3 - -     ; F2 C3      ; 0:Ab4 1:C5 1.5:F5!60 3:D5 3.5:C5
G2 F3 B3 - - F3 B3 -      ; G2 D2      ; 0:B4 1.5:Ab4 2:G4 3:F4 3.5:D4
C3 G3 Eb4 - - G3 Eb4 -    ; C2 G2      ; 0:G4:3.4
C3 G3 - Eb4 - - - -       ; 0:C2:3
""")

# --- B: the staircase ----------------------------------------------------------------------------------------------------------

page('B', 0, 74, 'p', """
F3 Ab3 Eb4 - - Ab3 - -    ; F2 C3      ; 0:C5 1.5:Ab4 2:G4 3.5:Ab4
E3 Bb3 Db4 - - Bb3 - -    ; E2 C3      ; 0:Db5!53 1.5:Bb4 2:G4 3.5:Bb4
Eb3 Ab3 C4 - - Ab3 - -    ; Eb2 Bb2    ; 0:Eb5:1.9!58 2:C5 2.5:Bb4 3:G4:.9,
D3 Ab3 C4 - - Ab3 - -     ; D2 Ab2     ; .5:F4 1:Ab4 1.5:C5:1.4, v 3:Ab4 3.5:C5
Db3 Ab3 F4 - - Ab3 - -    ; Db2 Ab2    ; 0:Eb5:1.9!57 2:F5 2.5:Eb5 3:C5:.9,
C3 Bb3 Eb4 - - Bb3 - -    ; C2 G2      ; 0:D5!54 1.5:Bb4 2:G4:1.4, 3.5:F4
Ab2 F3 D4 - - F3 - -      ; Ab1 F2     ; 0:Ab4 .67:C5 1.33:D5 2:F5!60 3.5:D5
G2 F3 B3 - - F3 B3 -      ; G2 D2      ; 0:B4 1.5:D5 2:G4 3.5:F4
C3 G3 Eb4 - - A3 - -      ; C2 G2      ; 0:G4:3.4
""", opens=True)

page('B', 1, 74, 'v', """
F3 Ab3 Eb4 - - Ab3 - -    ; F2 C3      ; .5:Ab4 1:Eb5 1.5:G5!60 3:F5 3.5:Eb5
F#3 A3 Eb4 - - A3 - -     ; F#2 C3     ; 0:C5 1.5:Eb5 2:A4:1.4, 3.5:C5
G3 C4 Eb4 - - C4 - -      ; G2 C3      ; .5:D5 1:Eb5 1.5:C5!55 3:Bb4 3.5:G4
Ab3 C4 Eb4 - - C4 - -     ; Ab2 Eb2    ; 0:C5 1:Bb4 1.5:G4:1.9, 3.5:Bb4
A2 Eb3 C4 - - Eb3 - -     ; A1 Eb2     ; 0:Eb5!58 1.5:D5 2:C5 3:A4 3.5:G4
Bb2 F3 Ab3 - - F3 Ab3 -   ; Bb1 F2     ; 0:F4 1.5:Ab4 2:D5:1.4, 3.5:C5
B2 F3 Ab3 - - F3 - -      ; B1 F2      ; 0:B4 .67:D5 1.33:F5!59 2:D5 3:B4 3.5:Ab4
C3 G3 Eb4 - - G3 Eb4 -    ; C2 G2      ; 0:G4:2.9
                          ; 0:C2:3     ;            ; r C3+A3+Eb4:3.4:.29
""")

page('B', 2, 74, 'a', """
C3 G3 Eb4 - - G3 - -      ; C2 G2      ; .5:D5 1:Eb5 1.5:G4 3:C5 3.5:D5
B2 G3 D4 - - G3 D4 -      ; B1 G2      ; 0:B4!52 1.5:D5 2:G4:1.4, 3.5:F4
Bb2 G3 Eb4 - - G3 - -     ; Bb1 G2     ; .5:G4 1:Bb4 1.5:Eb5!57 3:F5 3.5:D5
A2 F3 C4 - - F3 - -       ; A1 F2      ; 0:C5:1.9 2:A4:1.4, 3.5:G4
Ab2 F3 C4 - - F3 - -      ; Ab1 F2     ; 0:F4 .67:Ab4 1.33:C5 2:F5!60 3.5:Eb5
G2 Eb3 C4 - - Eb3 - -     ; G2 C2      ; 0:C5 1.5:Bb4 2:G4:1.4, 3.5:Eb4
F#2 C4 - - | F3 B3 - -    ; F#2 | G2   ; 0:A4 1:C5 1.5:Eb5!57 2.5:D5 3:B4 3.5:F4
C3 G3 Eb4 - - G3 - -      ; C2 G2      ; 0:G4:3.2
                          ; 0:C2:3     ;            ; r C3+G3+Eb4:3.4:.28 v 1.5:C5:2:.28
""")

# --- C: the tail ---------------------------------------------------------------------------------------------------------------

page('C', 0, 74, 'p', """
- G4 D5 - - G4 D5 -       ; C2 G2      ; 0:G3 1.5:C4 2:F4!52 3.5:Eb4
- F4 C5 - F4 C5 - -       ; Db2 Ab2    ; 0:Db4:2.4, 3:C4 3.5:Ab3
- B4 Eb5 - - B4 - -       ; C2 G2      ; 0:G3 1.5:C4 2:F4 3:F#4
- B4 D5 - - B4 - -        ; G2 D2      ; 0:G4!58 1.5:F4 2:D4:1.4, 3.5:B3
- Ab4 Eb5 - - Ab4 - -     ; F2 C3      ; 0:C4 1.5:Ab3 2:C4 2.67:Eb4 3.33:F4
- Ab4 B4 - - Ab4 - -      ; Db2 Ab2    ; 0:F4!56 1.5:Db4 2:B3 3:Ab3:.9,
- B4 F5 - - - - -         ; G2 D2      ; 0:G3 1:Ab3 1.5:B3 2.5:D4 3:F4!54 3.5:Eb4
- G4 D5 - - G4 D5 -       ; C2 G2      ; 0:C4:3.4
                          ; 0:C2:3     ;            ; r C3+G3+Eb4+A4:3.4:.29
""", opens=True)

page('C', 1, 73, 'a', """
Ab2 Eb3 G3 - - Eb3 - -    ; Ab1 Eb2    ; 1:Eb4 1.5:G4 3:F4 3.5:C4
G2 F3 Bb3 - - F3 - -      ; G2 D2      ; 0:D4 1.5:F4 2:Bb4:1.4!54 3.5:A4
F2 Eb3 Ab3 - - Eb3 - -    ; F2 C3      ; 0:Ab4 1:G4 1.5:Eb4:1.9, 3.5:F4
Eb3 Bb3 D4 - - Bb3 - -    ; Eb2 Bb2    ; 0:G4 .67:Bb4 1.33:D5!58 2:C5 3:Bb4 3.5:G4
D3 Ab3 C4 - - Ab3 - -     ; D2 Ab2     ; 0:Ab4 1.5:F4 2:D4:1.4, 3.5:Eb4
G2 F3 B3 - - F3 - -       ; G2 D2      ; .5:D4 1:F4 1.5:B4!57 3:Ab4 3.5:F4
C3 G3 Bb3 - - G3 - -      ; C2 G2      ; 0:G4 1.5:Eb4 2:D4 3:Bb3 3.5:D4
C3 G3 C4 - - A3 - -       ; C2 G2      ; 0:Eb4:3.4
C3 G3 - Eb4 - - - -       ; 0:C2:3
""")

page('C', 2, 75, 'b', """
- G4 D5 - - G4 D5 -       ;            ; 0:C3 1.5:Eb3 2:D3 3:Bb2 3.5:G2
- G4 C5 - - G4 Eb5 -      ;            ; 0:Ab2:1.9!54 2:C3 2.5:Eb3 3:G3
- Ab4 C5 - - Ab4 - Eb5    ;            ; 0:F3!56 1.5:Eb3 2:C3 3:Ab2 3.5:Bb2
- F4 B4 - - F4 - -        ;            ; 0:B2 1.5:D3 2:G2:1.9, v 3.5:G4
F3 Ab3 Eb4 - - Ab3 - -    ; F2 C3      ; .5:Ab4 1:C5 1.5:Eb5!56 3:D5 3.5:C5
Bb2 Ab3 D4 - - Ab3 D4 -   ; Bb1 F2     ; 0:G4:1.9 2:Bb4 2.5:D5 3:C5:.9,
Eb3 Bb3 D4 - | Ab2 Eb3 C4 - ; Eb2 | Ab1 ; 0:Bb4 1.5:G4 2:C5 3:Eb5 3.5:G5
D3 Ab3 C4 - | G2 F3 B3 -  ; D2 | G2    ; 0:F5!61 1.5:D5 2:B4 2.67:Ab4 3.33:F4
C3 G3 Eb4 - - G3 Eb4 -    ; C2 G2      ; 0:G4:3.4
""")

# --- D: the next room --------------------------------------------------------------------------------------------------------------

page('D', 0, 73, 'a', """
Eb3 Bb3 D4 - - D4 - -     ; Eb2 Bb2    ; 0:G4 1.5:Bb4 2:C5:2.4!52
C3 Bb3 Eb4 - - Eb4 - -    ; C2 G2      ; .5:F4 1:Bb4:1.9, 3:G4 3.5:F4
C3 Eb4 - - - Eb4 - -      ; Ab1 Eb2    ; 0:Ab4 1.5:C5 2:Eb5:2.4!56
Ab3 Eb4 - - - | D4 - -    ; Bb1 F2     ; .5:F5 1:Bb4:1.9, 3:Ab4 3.5:A4 ; v 1.5:F4:1.9:.28 v 2.5:Ab4:.9:.28
G3 Bb3 F4 - - F4 - -      ; G2 D2      ; 0:D5!56 1.5:Bb4 2:A4 3.5:Bb4
Bb3 Db4 - - - Db4 - -     ; C2 G2      ; 0:Db5 1:Bb4 1.5:G4 2:E4:1.9,
Ab3 Eb4 - - - Eb4 - -     ; F2 C2      ; 0:G4 1.5:Ab4 2:C5 2.67:Eb5 3.33:F5!61
G3 B3 F4 - - B3 F4 -      ; G2 D2      ; 0:D5:2.4 2.5:B4 3:Ab4 3.5:D5
C3 G3 Eb4 - - G3 - -      ; C2 G2      ; 0:C5:3.4
""", opens=True)

page('D', 1, 75, 'a', """
Ab2 Eb3 C4 - - Eb3 - -    ; Ab1 Eb2    ; 1:C5 1.5:G4 3:Bb4 3.5:C5
Ab2 F3 D4 - - F3 - -      ; Ab1 F2     ; 0:D5!54 1.5:Bb4 2:F4:1.4, 3.5:G4
G2 F3 Bb3 - - F3 - -      ; G2 D2      ; 0:Bb4 1:D5 1.5:F5!59 3:Eb5 3.5:D5
C3 G3 Eb4 - - G3 Eb4 -    ; C2 G2      ; 0:Bb4 1.5:C5 2:G4:1.4,
F3 Ab3 Eb4 - - Ab3 - -    ; F2 C3      ; v .5:Ab4 1:C5 1.5:G5!60 3:F5 3.5:Eb5
Bb2 Ab3 D4 - - Ab3 - -    ; Bb1 F2     ; 0:C5 1.5:D5 2:G4 3.5:Ab4
Eb3 Bb3 D4 - - Bb3 - -    ; Eb2 Bb2    ; 0:Bb4 .67:Eb5 1.33:D5 2:Bb4 3:F4 3.5:G4,
Eb3 Ab3 C4 - - Ab3 C4 -   ; Eb2 Bb2    ; 0:C5:1.9!46 2.5:Ab4 3:F4 3.5:Ab4
                          ; 0:Eb2:3    ; 0:G4:3     ; r Eb3+Bb3+F4:3.4:.29
""")

page('D', 2, 74, 'a', """
F3 Ab3 Eb4 - - Ab3 - -    ; F2 C3      ; .5:C5 1:Ab4 1.5:G4 3:Bb4 3.5:G4
Bb2 Ab3 Db4 - - Ab3 Db4 - ; Bb1 F2     ; 0:Ab4 1:C5 1.5:Db5:1.9!55,
Eb3 Bb3 Db4 - - Bb3 - -   ; Eb2 Bb2    ; v 0:G4:1.9 2:Bb4 2.5:Db5 3:F5
Ab2 Eb3 C4 - - Eb3 C4 -   ; Ab1 Eb2    ; 0:Eb5:1.9!57 2:C5 2.5:G4:1.2,
Db3 Ab3 C4 - - Ab3 - -    ; Db2 Ab2    ; a .5:F4 1:Ab4 1.5:C5 3:Eb5 3.5:F5
G2 F3 Bb3 - | C3 Bb3 E4 - ; G2 | C2    ; 0:Db5!59 1.5:Bb4 2:G4 3:E4 3.5:G4,
F3 Ab3 D4 - - Ab3 - -     ; F2 C3      ; v 0:C5 1.5:Ab4 2:F4 3.5:Ab4
F3 Ab3 Eb4 - - Ab3 Eb4 -  ; F2 C3      ; 0:G4:2.9!48
                          ; 0:F2:3     ;            ; r C3+Ab3+D4:3.4:.29
""")

# --- E: the night boat ---------------------------------------------------------------------------------------------------------------

page('E', 0, 49, 'v', """
C3 G3 Eb4 - G3 Eb4        ; C2 G2      ; 3:G4 4:Ab4 5:C5
Ab2 Eb3 C4 - Eb3 -        ; Ab1 Eb2    ; 0:Eb5!54 2.5:C5 3:D5 5:G4
F3 Ab3 Eb4 - Ab3 -        ; F2 C3      ; 0:Ab4:2.6, 3:C5 4:Eb5 5:F5
Bb2 F3 D4 - Ab3 -         ; Bb1 F2     ; 0:D5!56 1.5:C5 2:Ab4 3:F4:1.9, 5:G4
Eb3 Bb3 D4 - Bb3 -        ; Eb2 Bb2    ; 0:Bb4 1:D5 2:G5!61 3:F5 4.5:D5
A2 Eb3 C4 - Eb3 -         ; A1 Eb2     ; 0:Eb5 1.5:C5 2:A4 3:G4:1.9, 5:F4
D3 Ab3 C4 | G2 F3 B3      ; D2 | G2    ; 0:Ab4 1:C5 2:F5!58 3:D5 4:B4 5:F4
C3 G3 Eb4 - G3 -          ; C2 G2      ; 0:G4:2.6, 3:G4 4:Bb4 5:C5
Ab2 Eb3 C4 - Eb3 -        ; Ab1 Eb2    ; 0:Eb5!56 2:D5 3:C5 4.5:G4
F3 Ab3 D4 - Ab3 -         ; F2 C3      ; 0:Ab4 1.5:C5 3:F5!59 5:D5
G2 F3 B3 - F3 -           ; G2 D2      ; 0:B4 1.5:D5 2:Ab4 3:G4 5:F4
C3 G3 Eb4 - G3 Eb4        ; C2 G2      ; 0:G4:5
C3 G3 - Eb4 - -           ; 0:C2:5
""", meter=6, opens=True)

page('E', 1, 50, 'p', """
Eb3 Bb3 D4 - Bb3 -        ; Eb2 Bb2    ; 3:G4 4:Bb4 5:Eb5
D3 Bb3 D4 - Bb3 -       ; D2 Bb2     ; 0:D5 1.5:Bb4 3:F4:2.6,
C3 G3 Eb4 - G3 -          ; C2 G2      ; 1:G4 2:Bb4 3:Eb5!55 5:D5
Bb2 F3 D4 - F3 D4         ; Bb1 G2     ; 0:Bb4 1.5:C5 3:G4:1.9, 5:Ab4
Ab2 Eb3 C4 - Eb3 -        ; Ab1 Eb2    ; 0:C5 1:F5 2:G5!61 3:Eb5 4.5:C5
G2 F3 Bb3 | C3 Bb3 E4     ; G2 | C2    ; 0:D5 1.5:Bb4 3:Db5 4.5:G4
F3 Ab3 Eb4 - Ab3 -        ; F2 C3      ; 0:Ab4 1.5:C5 3:Eb5 5:C5
Bb2 Ab3 D4 - Ab3 -        ; Bb1 F2     ; 0:D5!57 1:F5 2:D5 3:Bb4 5:Ab4
Eb3 Bb3 D4 - Bb3 -        ; Eb2 Bb2    ; 0:G4:2.6, 3:Bb4 5:Eb5
Ab2 Eb3 B3 - Eb3 -        ; Ab1 Eb2    ; 0:F5!59 1.5:Eb5 3:B4 4.5:Ab4
Bb2 G3 Eb4 | Bb2 Ab3 -    ; Bb1 | Bb1  ; 0:G4 1.5:Bb4 3:F4 4.5:Ab4
Eb3 Bb3 D4 - Bb3 -        ; Eb2 Bb2    ; 0:G4:5
                          ; 0:Eb2:5    ;            ; r Eb3+Bb3+F4:6:.28 v 1.5:Bb4:4:.28
""", meter=6)

page('E', 2, 49, 'a', """
F3 Ab3 Eb4 - Ab3 Eb4      ; F2 C3      ; 3:C5 4.5:Ab4
Eb3 G3 C4 - G3 -          ; Eb2 C3     ; 0:G4:2.6, 3:D5 4:C5 5:Eb5
D3 Ab3 C4 - Ab3 -         ; D2 Ab2     ; 0:F5!57 2:Eb5 3:C5 4.5:Ab4
G2 F3 B3 - F3 -           ; G2 D2      ; 0:D5 1.5:B4 3:G4:1.9, 5:F4
C3 G3 Eb4 - G3 -          ; C2 G2      ; 0:G4 1:Bb4 2:Eb5 3:D5!56 5:C5
Bb2 G3 D4 - G3 -          ; Bb1 G2     ; 0:Bb4 1.5:D5 3:Eb5 4.5:Bb4
Ab2 Eb3 C4 - Eb3 -        ; Ab1 Eb2    ; 0:C5:2.6, 3:Bb4 4:G4 5:Eb4
Db3 Ab3 C4 - Ab3 -        ; Db2 Ab2    ; 0:F4 1:Ab4 2:C5 3:F5!60 5:Eb5
Ab2 F3 C4 - F3 -          ; Ab1 F2     ; 0:C5 2:Ab4 3:F4:1.9, 5:G4
G2 F3 B3 - F3 -           ; G2 D2      ; 0:Ab4 1.5:B4 2:D5!54 3:B4 4.5:F4
C3 G3 Eb4 - A3 Eb4        ; C2 G2      ; 0:G4:5
C3 G3 Eb4 - - -           ; 0:C2:5     ; 1.5:D5:4!36
""", meter=6)


# --- From the pages to scores ----------------------------------------------------------------------------------------------------

def tune(p):
    """[[beats, note, length, strength, who]] of the page. The strength grows up to the goal of a phrase and falls after it."""
    six = p['meter'] == 6
    unit, bar, who = (1 / 3, 2, p['voice']) if six else (1, 4, p['voice'])
    out, arcs, first, goal = [], [], 0, None
    for b, (_, _, text, _) in enumerate(p['bars']):
        for w in text.split():
            if w in WHO:
                who = w
                continue
            comma, w = w.endswith(','), w.rstrip(',')
            w, mark, top = w.partition('!')
            q = w.split(':')
            if mark and goal is None:
                goal = (len(out), int(top) / 100)
            out.append([b * bar + float(q[0]) * unit, I.midi(q[1]), float(q[2]) * unit if len(q) > 2 else None, None, who])
            if comma:
                arcs.append((first, goal, len(out) - 1))
                first, goal = len(out), None
    if first < len(out):
        arcs.append((first, goal, len(out) - 1))
    for k, q in enumerate(out):
        if q[2] is None:
            q[2] = out[k + 1][0] - q[0]
    for a, g, z in arcs:
        g, top = g or (max(range(a, z + 1), key=lambda k: (min(out[k][2], 1.5), out[k][1])), .51)
        mean = sum(q[1] for q in out[a:z + 1]) / (z + 1 - a)
        for k in range(a, z + 1):
            t, n, d, _, _ = out[k]
            v = top if k == g else top - .12 + .12 * ((t - out[a][0]) / max(.01, out[g][0] - out[a][0])) ** 1.3 if k < g else top - .14 * (t - out[g][0]) / max(.01, out[z][0] - out[g][0])
            if k != g:
                v += max(-.03, min(.03, .005 * (n - mean))) + (.015 if d >= 1 else -.015 if d < .55 else 0)
            out[k][3] = max(.32, min(.62, v))
    return out


def write(s, p):
    six, m = p['meter'] == 6, 2 if p['meter'] == 6 else 4
    unit, touch, n, line = (1 / 3) if six else 1, TOUCH.get(f"{p['name']}{p['form']}", 1.0), len(p['bars']), tune(p)

    def play(who, t, note, d, v, hand, **how):
        s.play(who, t, note, d, round(v * touch, 3), hand=hand, **how)
    for b, (left, bass, _, more) in enumerate(p['bars']):
        t0, at, step = b * m, 0, 1 / 3 if six else .5
        top = max([q[3] for q in line if t0 <= q[0] < t0 + m], default=.42)
        w = max(.86, min(1.1, .96 + 1.4 * (top - .54))) * (.92 if b == n - 1 else 1)
        halves = left.split('|')
        for half in halves:                                                     # the left hand
            notes = half.split()
            end = at + len(notes) * step
            for k, x in enumerate(notes):
                if x == '-':
                    continue
                v = (.285 if at + k * step == at else .255 if I.midi(x) == max(I.midi(y) for y in notes if y != '-') else .235) * w
                again = next((at + j * step for j in range(k + 1, len(notes)) if notes[j] == x), end)
                play('feltpiano', t0 + at + k * step, x, again - at - k * step + (0 if again != end else -.03 if b == n - 1 else .08), v, 'l')
            at = end
        parts = [x.split() for x in bass.split('|')]                            # the bass
        if ':' in bass:
            for x in bass.split():
                q = x.split(':')
                play('bass', t0 + float(q[0]) * unit, q[1], float(q[2]) * unit, .40 * w, 'l')
        elif len(parts) == 2:
            for k, x in enumerate(parts):
                play('bass', t0 + k * m / 2, x[0], .8 * m / 2, .42 * w, 'l')
        elif parts[0]:
            low, fifth = parts[0]
            if six:
                play('bass', t0, low, 1.2, .42 * w, 'l')
                if b % 2 == 0:
                    play('bass', t0 + 5 / 3, fifth, .3, .33 * w, 'l')
            else:
                play('bass', t0, low, 1.4, .43 * w, 'l')
                if b % 2 == 0:
                    play('bass', t0 + 1.5, fifth, .42, .33 * w, 'l')
                play('bass', t0 + 3, fifth, .85, .37 * w, 'l')
        words = more.split()
        for k in range(0, len(words), 2):
            q = words[k + 1].split(':')
            if words[k] == 'r':
                s.strum('feltpiano', t0, q[0].split('+'), float(q[1]) * unit, round(float(q[2]) * touch, 3), spread=.18, hand='l')
            else:
                play('vibraphone', t0 + float(q[0]) * unit, q[1], float(q[2]) * unit, float(q[3]), 'i', late=.015)
    for k, (t, note, d, v, who) in enumerate(line):
        after = line[k + 1] if k + 1 < len(line) else (999, 0)
        near = abs(after[1] - note) <= 2 and after[0] <= t + d + .1             # the next note is a neighbour: this one is stopped
        how = dict(late=.012)
        if who == 'a':
            how.update(attack=.05, release=.09, swell=[(0, -4), (.45, 0), (1, -5)] if d >= 1.3 else [(0, -1.5), (1, -1.5)])
            d *= 1.02
        elif who == 'v':
            how.update({'release': .11} if near else {})
            d = d * .98 if near else d + .15
        elif who == 'p':
            d += -.02 if abs(after[1] - note) == 1 else .1 if d >= .5 else .2
        elif d < 3:
            d *= .95
        play(WHO[who], t, note, d, v * LOUD[who], 'r', **how)
    seen = [e for e in s.d['events'] if e['i'] == 'feltpiano']
    for e in seen:                                                              # one key, two hands: whoever comes later takes it over
        for f in seen:
            if f is not e and I.midi(f['n']) == I.midi(e['n']) and e['t'] < f['t'] < e['t'] + e['d'] - .1:
                e['d'] = round(f['t'] - e['t'] - .02, 4)
    last, pace = m * (n - 1), p['pace']
    s.tempo(*[(t, round(f, 2)) for t, f in ((0, pace * .98), (m, pace), (last * .45, pace * 1.01), (last * .55, pace), (last - 2 * m, pace * 1.01), (last - m, pace * .97),
                                            (last, pace * .87), (last + m, pace * .82))])


def book():
    out = []
    for k, p in enumerate(PAGES):
        s = Score(bpm=74, venue='studio', seed=2700 + k, wet=2.2, human=1.1, meter=2 if p['meter'] == 6 else 4)
        s.mix('vibraphone', pan=.22, motor=[2.7, .25], bright=1.15, wet=1.3).mix('feltpiano', pan=-.2, db=.5)
        s.mix('bass', pan=.02, db=-1.5, bright=1.15).mix('accordion', pan=.55, db=-1.5, bright=.62, wet=3.5)
        write(s, p)
        out.append(dict(name=p['name'], form=p['form'], score=s.d, rest=p['rest'], needs=0, weight=1.0, opens=p['opens']))
    return out
