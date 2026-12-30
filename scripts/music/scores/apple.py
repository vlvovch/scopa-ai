"""
The small shy one: a music box (vibraphone without its motor, a breath of celesta on the long notes) and a high soft piano that answers it; the same
piano runs lightly underneath. A flat major, waltzes at about 107, some pages in four. Everything made up here. The notation: flow.py.

  A  may I?: a third up, a step back, and the third time it dares                  0 the question  1 the two ask each other, and the end  2 out of F minor
  B  hand in hand: two notes together                                             0 thirds, a waltz  1 sixths, box and piano, D flat  2 in four, one comes after the other
  C  hums to itself: a longer thread with a small turn in it                       0 the piano, in four  1 the box, coming down  2 F minor, says it and answers itself lower
  D  hides: two quick notes, one long, and away                                    0 over off-beats  1 the piano in the middle, the box high above
  E  skips: three short ones, one long                                             0 to and fro  1 down, in three  2 one bar each
"""
from flow import Flow, eighths

TOUCH = dict(A0=1.081, A1=1.039, A2=0.975, B0=0.91, B1=0.932, B2=0.939, C0=1.084, C1=0.949, C2=0.981, D0=1.052, D1=1.039, E0=0.937, E1=0.995, E2=1.004)      # so that all pages are about equally loud
BALANCE = dict(A0=0.935, A1=0.935, A2=1.034, B0=1.116, B1=1.11, B2=1.094, C0=0.933, C1=1.037, C2=1.096, D0=1.051, D1=0.871, E0=1.115, E1=1.008, E2=0.995)
B = Flow('terrazza', wet=2.8, seed=41, hand='feltpiano', star='celesta', touch=TOUCH, balance=BALANCE, rest=(4, 8), shine=2.4,
         voices=dict(b=['vibraphone'], p=['feltpiano'], h=['vibraphone', 'feltpiano']),
         mix=dict(feltpiano=dict(pan=-.10, db=1, bright=1.2), vibraphone=dict(pan=.16, db=0, motor=0, bright=1.1, wet=1.3), celesta=dict(pan=.24, db=0, wet=1.4)))
page = B.page


def lilt(t):
    """The second beat of the waltz a hair early, the eighth after a beat a hair late."""
    b = round(t % 3, 2)
    return t + (-.05 if b == 1 else .035 if b % 1 == .5 else .018 if b % 1 == .75 else 0)


# --- A: may I? -----------------------------------------------------------------------------------------------------------------------------

page('A', 0, 107, """
Ab3 - Eb4 C4 Eb4 -
Ab3 - Eb4 C4 - -
Ab3 - Eb4 - - C4
Ab3 - Eb4 C4 - -
Bb3 - F4 - - Db4
Eb3 - Db4 Bb3 Db4 -
Db3 Ab3 F4 - - Ab3
C3 Eb3 Ab3 - - Eb4
Bb2 F3 Ab3 Db4 - -
Eb3 - Db4 Bb3 - -
Ab3 - Eb4 - - C4
G3 - Eb4 Bb3 - -
F3 - C4 - - -
Db3 - - - F3 Ab3
Bb2 - - F3 Ab3 -
Eb3 - Db4 - - -
Ab2 Eb3 C4 - Eb4 -
""", """
.
2.5:Ab4:.25:.34:b 2.75:C5:.25:.40:b
0:Eb5:1.5:.50:b 1.5:Db5:.5:.41:b 2:Bb4:1:.42:b
0:C5:2:.45:b 2.5:C5:.5:.40:b
0:F5:1:.52:b 1:Eb5:.5:.44:b 1.5:C5:1.5:.43:b
0:Db5:2:.46:b 2.5:Eb5:.25:.42:b 2.75:F5:.25:.48:b
0:Ab5:1.5:.57:b 1.5:G5:.25:.45:b 1.75:F5:.25:.43:b 2:Eb5:1:.48:b
0:C5:1.5:.46:b 1.5:Eb5:.5:.42:b 2:Ab4:1:.42:b
0:Bb4:2.6:.44:b
2.5:Ab4:.25:.34:p 2.75:C5:.25:.40:p
0:Eb5:1.5:.50:p 1.5:Db5:.5:.42:p 2:Ab5:1:.55:p
0:G5:2:.50:p 2.5:Eb5:.5:.43:p
0:Ab5:1.5:.57:p 1.5:Bb5:.25:.48:p 1.75:Ab5:.25:.46:p 2:F5:1:.51:p
0:Eb5:1:.49:p 1:Db5:.5:.44:p 1.5:Ab4:1.4:.43:p
.5:Bb4:.5:.40:p 1:F5:.5:.47:p 1.5:Eb5:1.5:.52:p
0:Db5:1.5:.48:p 1.5:C5:.25:.40:p 1.75:Bb4:.25:.38:p 2:G4:1:.41:p
0:Ab4:2.5:.44:p
""", meter=3, lean=lilt, strength=.21, half=10, thin=False, opens=True)

page('A', 1, 107, """
Db3 - - Ab3 F4 -
Db3 - Bb3 G3 - -
C3 - - G3 Bb3 -
F3 - Eb4 A3 - -
Bb2 - - F3 Db4 -
Db3 - Bb3 - - E3
Eb3 Ab3 - - C4 -
Eb3 - - Bb3 - -
Ab3 - Eb4 - - C4
Ab3 - Eb4 C4 - -
Bb3 - F4 - - Db4
Eb3 - Db4 Bb3 - -
Db3 Ab3 F4 - - Ab3
Db3 E3 Bb3 - - E4
Eb3 Ab3 - - C4 -
Eb3 - - Bb3 - -
Ab2 Eb3 C4 - Eb4 -
Ab3 - - F4 Db4 -
.
""", """
.5:F5:.5:.42:b 1:Db5:.5:.40:b 1.5:Ab5:1.5:.53:b
0:G5:2.4:.47:b
.5:Eb5:.5:.41:p 1:C5:.5:.39:p 1.5:G5:1.5:.52:p
0:F5:2.4:.46:p
.5:Db5:.5:.41:b 1:Bb4:.5:.39:b 1.5:F5:1.5:.50:b
0:Ab5:1.5:.54:b 1.5:E5:.5:.44:b 2:Db5:1:.45:b
0:C5:1:.45:p 1:Eb5:.5:.45:p 1.5:Ab5:1.5:.56:p
0:G5:1:.51:p 1:F5:.5:.45:p 1.5:Db5:1:.44:p 2.5:C5:.5:.40:p
0:Eb5:1.5:.51:p 1.5:Db5:.5:.42:p 2:Bb4:1:.43:p
0:C5:2:.45:p <1.5:C6:1:.20> <2:Eb6:1:.21> <2.5:Db6:1.5:.22> 2.5:C5:.5:.41:p
0:F5:1:.52:p 1:Eb5:.5:.44:p 1.5:Ab5:1.5:.55:p
0:G5:2:.49:p 2.5:Eb5:.25:.43:p 2.75:G5:.25:.50:p
0:Bb5:1.5:.60:p 1.5:Ab5:.25:.49:p 1.75:F5:.25:.46:p 2:Eb5:1:.50:p
0:E5:1.5:.50:b 1.5:Db5:.5:.42:b 2:Bb4:1:.43:b
0:C5:1:.45:b 1:Eb5:.5:.45:b 1.5:Ab5:1.5:.54:b
0:F5:1:.48:b 1:Eb5:.5:.43:b 1.5:Bb4:.5:.39:b 2:C5:1:.42:b
0:Ab4:2.5:.42:b
.5:C5:.5:.33:b 1:Eb5:.5:.35:b 1.5:Db5:1.6:.36:b
~0:Ab2+Eb3+C4+Eb4:4:.26 0:C5:3.6:.36:b <1:Ab5:3:.20>
""", meter=3, lean=lilt, strength=.21, half=8, thin=False, end=.78)

page('A', 2, 107, """
F3 - Ab3 C4 - -
C3 - Ab3 - - -
Bb2 F3 Db4 - - -
G3 - - - Db4 -
C3 - Eb4 - - -
F3 - Eb4 Ab3 - -
Bb2 - Db4 - - -
Eb3 - - - Db4 -
Ab2 Eb3 - C4 - -
F3 - - - C4 -
Db3 Ab3 - - F4 -
D3 - Ab3 - - F4
Eb3 - - - C4 -
F3 C4 - - Eb4 -
Bb2 - Ab3 - - -
Eb3 - - - Db4 -
Ab2 Eb3 C4 Eb4 - -
""", """
b> 2.5:C5:.25 2.75:Eb5:.25
0:F5:1.5 1.5:Eb5:.5 2:C5:1
0:Db5:2 2.5:Db5:.5
0:Eb5:1 1:Db5:.5 1.5:Bb4:1.4
0:C5:1.5 1.5:Bb4:.5 2:G4:1
0:Ab4:2.4 2.5:Db5:.25 2.75:F5:.25
0:Ab5:1.5 1.5:G5:.25 1.75:F5:.25 2:Db5:1
0:Eb5:1 1:Db5:.5 1.5:G4:1.4
0:C5:2.2 p> 2.5:Eb5:.5
.5:Ab5:.5 1:G5:.5 1.5:Eb5:1.4
0:F5:1 1:Eb5:.5 1.5:Ab5:1.4
0:F5:1.5 1.5:D5:.5 2:Ab4:1
0:C5:1 1:Eb5:.5 1.5:Ab5:1.4
0:F5:1 1:Eb5:.5 1.5:C5:1.4
b> 0:Db5:1.5 1.5:F5:.25 1.75:Eb5:.25 2:Db5:1
0:G4:1 1:Bb4:.5 1.5:Eb5:1.4
0:C5:2.6
""", meter=3, lean=lilt, strength=.21, half=8)

# --- B: hand in hand -----------------------------------------------------------------------------------------------------------------------

page('B', 0, 100, """
Ab2 Eb3 C4 - - -
F3 - - - C4 -
Db3 - - Ab3 F4 -
Eb3 - - Bb3 - Db4
Ab2 Eb3 - - - C4
C3 - - - Bb3 -
Db3 - - Ab3 - -
Eb3 - - - G3 -
F3 - - Ab3 C4 -
Bb2 - F3 - - Ab3
Eb3 - - Bb3 Db4 -
C3 - G3 - - Eb4
Db3 - - F3 - Ab3
Db3 - Ab3 - - -
Eb3 - - - C4 -
Eb3 - - - Db4 -
Ab2 Eb3 C4 Eb4 - -
""", """
b> 1.5:C5:.5 2:C5+Eb5:1
0:C5+Eb5:1 1:Db5:.5 1.5:Ab4+C5:1.4
.5:C5:.5 1:Db5+F5:1.5 2.5:Eb5:.5
0:Bb4+Db5:1 1:G4+Bb4:1.9
1:C5:.5 1.5:Eb5:.5 2:Eb5+G5:1
0:Eb5+G5:1 1:Eb5:.5 1.5:G4+Bb4:1.4
.5:Db5:.5 1:Db5+F5:1 2:F5+Ab5:1
0:Eb5+G5:1 1:F5:.5 1.5:Bb4+Db5:1.4
p> .5:C5:.5 1:Ab5:1.5 2.5:F5:.5
0:Bb4:1.5 1.5:Db5:.5 2:F5:1
.5:Db5:.5 1:G5:1.5 2.5:Eb5:.5
0:Bb4:1.5 1.5:C5:.5 2:Eb5:1
b> .5:C5:.5 1:Db5+F5:1 2:Ab4+Db5:.9
0:Ab4+E5:1.5 1.5:Ab4+Db5:1.4
0:Ab4+C5:1 1:Eb5:.5 1.5:Eb5+Ab5:1.4
0:Db5+F5:1 1:Db5:.5 1.5:G4+Bb4:1.4
0:Ab4+C5:2.7
""", meter=3, lean=lilt, strength=.21, half=8, opens=True)

page('B', 1, 104, """
Db3 Ab3 F4 - - -
Bb2 - - - Db4 -
Gb2 - - - Bb3 -
Ab2 Eb3 - Gb3 - C4
Db3 - Ab3 - - -
F3 - - - C4 -
Bb2 - - F3 - Db4
Eb3 - Bb3 - - -
Ab2 Gb3 - C4 - -
A2 - - - E3 C#4
D3 - A3 - - -
Ab2 - - - Gb3 C4
Db3 - - - Ab3 -
Gb2 - Db3 - - Bb3
Gb2 - - - A3 -
Ab2 - - - Gb3 -
Db3 Ab3 F4 - - -
""", """
h> 1.5:Db5:.5 2:Ab4+F5:1
0:Gb4+Eb5:1 1:Bb4:.5 1.5:F4+Db5:1.4
.5:Gb5:.5 1:F5:.5 1.5:F4+Db5:1.4
0:Eb4+C5:2
1.5:Eb5:.5 2:C5+Ab5:1
0:Bb4+G5:1 1:Eb5:.5 1.5:Ab4+F5:1.4
.5:Db5:.5 1:Ab4+F5:1 2:F4+Db5:1
0:Gb4+Eb5:1.5 1.5:Db5:.5 2:Db4+Bb4:1
0:Eb4+C5:2.4
b> .5:E5:.5 1:C#5:.5 1.5:G#5:1.4
0:F#5:1 1:E5:.33 1.33:D5:.33 1.67:C#5:.33 2:A4:1
.5:Bb4:.5 1:C5:.5 1.5:Eb5:1.4
h> .5:F5:.5 1:Db5:.5 1.5:C5+Ab5:1.4
0:Db5+Bb5:1.5 1.5:Ab5:.5 2:Ab4+F5:1
0:A4+F#5:1 1:E5:.5 1.5:E4+C#5:1.4
0:Eb4+C5:1 1:Db5:.5 1.5:Gb4+Eb5:1.4
0:F4+Db5:2.7
""", meter=3, lean=lilt, strength=.20, half=9)

page('B', 2, 92, """
Ab2 Eb3 C4 - G3 - - -
F3 - Ab3 - - C4 - -
Db3 - - - Ab3 C4 - -
Bb2 F3 - - | Eb3 - Db4 -
C3 G3 Eb4 - - - - -
F3 C4 - Eb4 - - - Ab3
Bb2 - - - Db4 F3 - -
Eb3 Bb3 - Db4 - - - -
Db3 Ab3 F4 - | D3 Ab3 - -
Eb3 Ab3 - - | Eb3 - - -
Ab2 Eb3 C4 Eb4 - - - -
""", """
b> 2.5:Eb5:.5 3:F5:.5 3.5:C5:2 (3.5:Ab4:1.8)
1.5:F5:.5 2:Eb5:1 (2:Ab4:1.8) 3:C5:.9
.5:Ab4:.5 1:C5:.5 1.5:F5:1.5 (1.5:Ab4:1.4) 3:Eb5:.5 3.5:C5:.5
0:Db5:1.4 1.5:F5:.25 1.75:Eb5:.25 2:Bb4:1.5 (2:G4:1.4) 3.5:C5:.5
0:G5:1.5 (0:Eb5:1.4) 1.5:Eb5:.5 2:Bb4:1 3:Eb5:.33 3.33:C5:.33 3.67:G5:.33
0:Ab5:1.9 (0:C5:1.8) 2:G5:.5 2.5:Eb5:.5 3:C5:.9
.5:Db5:.5 1:F5:.5 1.5:C5:1.4 (1.5:Ab4:1.3) 3:Db5:.5 3.5:Eb5:.5
0:Bb4:1.9 (0:G4:1.8) 2.5:Eb5:.5 3:G5:.5 3.5:Bb5:.5
0:Ab5:1.5 (0:F5:1.4) 1.5:F5:.5 2:D5:1 3:F5:.5 3.5:Ab4:.5
0:C5:1 1:Eb5:.5 1.5:Ab5:1 2.5:F5:.5 3:Db5:.5 3.5:Bb4:.5
0:C5:3.4 (0:Ab4:3.2)
""", lean=eighths(.05), strength=.21, half=5)

# --- C: hums to itself ---------------------------------------------------------------------------------------------------------------------

page('C', 0, 82, """
Ab2 - Eb3 C4 Eb4 - - - - - G3 - - - - -
F3 - C4 Eb4 - - - - - - Ab3 - C4 - - -
Db3 - Ab3 - F4 - - - - - Db4 - Ab3 - - -
Bb2 - F3 Db4 - - - - | Eb3 - - - - - Db4 -
C3 - G3 Eb4 - - - - | F3 - - - C4 - - -
Db3 - Ab3 - - - - - | D3 - Ab3 F4 - - - -
Eb3 - Ab3 C4 - - - - | F3 - - - C4 - Eb4 -
Bb2 - F3 - - - - - | Eb3 - - - - - - -
E3 - B3 - G#3 - - - - - B3 - E4 - - -
Db3 - Ab3 F4 - - - - | Eb3 - Bb3 - - - - -
Ab2 - Eb3 C4 Eb4 - - - - - - - - - - -
""", """
p> 1.5:Ab4:.5 2:C5:1.25 3.25:Db5:.25 3.5:C5:.25 3.75:Ab4:.25
0:Bb4:1.5 1.5:Db5:.25 1.75:Bb4:.25 2:Ab4:1.5 3.5:C5:.5
0:F5:1.25 1.25:G5:.25 1.5:F5:.25 1.75:C5:.25 2:Eb5:1.5 3.5:Db5:.5
0:C5:1 1:Db5:.5 1.5:F5:1 2.5:Eb5:.5 3:Bb4:.9
0:G5:1.25 1.25:Ab5:.25 1.5:G5:.25 1.75:Eb5:.25 2:C5:1.5 3.5:Eb5:.5
0:F5:1 1:Ab5:.5 1.5:F5:1.5 3:D5:.67 3.67:F5:.33
0:Eb5:1.5 1.5:C5:.25 1.75:Db5:.25 2:Eb5:.5 2.5:Ab4:1.4
0:Db5:1 1:F5:.5 1.5:Bb4:1 2.5:C5:.5 3:Db5:.33 3.33:Eb5:.33 3.67:G5:.33
0:G#5:1.5 1.5:E5:.25 1.75:F#5:.25 2:B4:1.5 3.5:Eb5:.5
0:F5:1 1:Db5:.5 1.5:C5:.5 2:Bb4:1 3:G4:.5 3.5:Bb4:.5
0:Ab4:3.4 *1.5:G5,Eb5,C5:.2
""", step=.25, strength=.215, half=5, opens=True)

page('C', 1, 104, """
Db3 - - - F4 -
Db3 Ab3 - - F4 -
C3 - - - Eb4 Bb3
F3 - - - C4 -
Bb2 - - - Db4 -
Bb2 F3 - - Ab3 -
Eb3 - - - Db4 -
Ab2 Eb3 C4 - Eb4 -
Db3 - - Ab3 F4 -
D3 - - - Ab3 -
Eb3 - - - C4 -
F3 - - Ab3 - C4
Gb2 - - - Bb3 Db4
Gb2 Db3 - - - Bb3
Bb2 F3 Db4 - - -
Eb3 - - - Bb3 -
Ab2 Eb3 C4 Eb4 - -
""", """
b> .5:Ab5:.5 1:F5:.25 1.25:G5:.25 1.5:Eb5:1.4
0:F5:1 1:C5:.5 1.5:Db5:1.4
.5:G5:.5 1:Eb5:.25 1.25:F5:.25 1.5:Bb4:1.4
0:C5:1 1:G4:.5 1.5:Ab4:1.4
.5:F5:.5 1:Db5:.25 1.25:Eb5:.25 1.5:C5:1.4
0:Db5:1 1:Ab4:.5 1.5:F4:1.4
0:G4:1 1:Bb4:.5 1.5:Eb5:1.4
0:C5:2.2
p> .5:Eb5:.5 1:Ab5:1.5 2.5:G5:.5
0:F5:1 1:D5:.5 1.5:B4:1.4
0:C5:1 1:Eb5:.5 1.5:Ab5:1.4
0:G5:.5 .5:Ab5:.25 .75:G5:.25 1:Eb5:1 2:C5:1
b> 0:Db5:1 1:F5:.5 1.5:Bb5:1.4
0:Ab5:1 1:F5:.33 1.33:Eb5:.33 1.67:Db5:.33 2:Bb4:1
0:C5:1.5 1.5:Db5:.25 1.75:C5:.25 2:Ab4:1
0:G4:1 1:Bb4:.5 1.5:Db5:1.4
0:C5:2.7
""", meter=3, lean=lilt, strength=.21, half=8)

page('C', 2, 88, """
F3 C4 Ab3 - Eb4 - C4 -
Db3 Ab3 F4 - C4 - Ab3 -
Bb2 F3 - Db4 - Ab3 - -
C3 G3 - E4 - Bb3 - -
F3 C4 Ab3 - Eb4 - C4 -
Db3 Ab3 F4 - C4 - Ab3 -
Eb3 Bb3 - G3 - Db4 - -
Ab2 Eb3 - C4 - G3 - -
Db3 Ab3 F4 - | C3 Bb3 E4 -
F3 C4 - Ab3 | Bb2 F3 - Db4
Eb3 Bb3 Db4 - - G3 - -
Ab2 Eb3 C4 Eb4 - - - -
""", """
b> .5:C5:.5 1:G5:.75 1.75:F5:.25 2:Eb5:.5 2.5:C5:1.4
.5:Db5:.5 1:Ab5:.75 1.75:G5:.25 2:F5:.5 2.5:Eb5:1.4
p> .5:F4:.5 1:C5:.75 1.75:Bb4:.25 2:Ab4:.5 2.5:F4:1.4
0:G4:1 1:Bb4:.5 1.5:E5:1 2.5:Db5:.5 3:C5:.9
b> .5:Ab4:.5 1:Eb5:.75 1.75:F5:.25 2:C5:.5 2.5:Ab5:1.4
0:G5:.75 .75:F5:.25 1:C5:1 2:Db5:.33 2.33:F5:.33 2.67:Ab5:.33 3:Eb5:1
p> .5:Bb4:.5 1:F5:.75 1.75:Eb5:.25 2:Db5:.5 2.5:Bb4:1.4
0:C5:1 1:Eb5:.5 1.5:G4:1 2.5:Eb5:.25 2.75:C5:.25 3:G5:.9
b> 0:F5:1 1:Ab5:1 2:G5:.67 2.67:E5:.33 3:C5:1
0:Ab4:1 1:C5:.5 1.5:F5:1.5 3:Db5:.5 3.5:F5:.5
0:Eb5:1.5 1.5:Db5:.25 1.75:C5:.25 2:Bb4:1 3:G4:.5 3.5:Bb4:.5
0:C5:3.4
""", lean=eighths(.05), strength=.21, half=6)

# --- D: hides ------------------------------------------------------------------------------------------------------------------------------

page('D', 0, 92, """
Ab2 C4+Eb4 - Eb3 - - - -
G2 Bb3+Eb4 - - - Eb3 - Bb3
F2 Ab3+Eb4 - - - C3 Ab3 -
Db3 Ab3+F4 - Ab3 - - - -
Bb2 Ab3+Db4 - - - F3 Db4 -
Eb3 G3+Db4 - - Bb3 - - -
C3 Bb3+Eb4 - - | F3 Ab3+Eb4 - -
Bb2 Ab3+D4 - - | Eb3 Ab3+Db4 - -
Ab2 - - - | Db3 Ab3+F4 - -
Db3 Ab3+E4 - - | Eb3 - - -
Ab2 Eb3 C4 Eb4 - - - -
""", """
b> 2.5:G5:.25 2.75:Ab5:.25 3:Eb5:1.4
1.5:Eb5:.25 1.75:F5:.25 2:Bb4:1.9
1:Ab4:.5 1.5:C5:.25 1.75:Db5:.25 2:G5:1.5 3.5:Eb5:.5
0:F5:1.9 p> 2.5:F5:.25 2.75:G5:.25 3:C5:1.4
b> 1:Db5:.5 1.5:F5:.25 1.75:G5:.25 2:Ab5:1.5 3.5:F5:.5
0:Eb5:1 1:Bb4:.5 1.5:Db5:1.4 p> 3:Db5:.33 3.33:Eb5:.33 3.67:G5:.33
0:Bb5:1.5 1.5:G5:.5 2:Ab5:1 3:Eb5:.5 3.5:C5:.5
0:D5:1 1:F5:.5 1.5:Ab4:1.4 3:Bb4:.5 3.5:Db5:.5
b> .5:C5:.5 1:Eb5:.25 1.25:Gb5:.25 1.5:F5:1.4 3:Db5:.5 3.5:F5:.5
0:E5:1 1:Db5:.5 1.5:Eb5:1 2.5:Bb4:.5 3:Db5:.9
0:C5:2 2.5:G5:.25:-9 2.75:Ab5:.25:-9 3:Eb5:.9:-9
""", lean=eighths(.05), strength=.185, half=6, opens=True)

page('D', 1, 88, [('feltpiano', """
Db3 Ab3 - - F3 - - -
Bb2 F3 - - Ab3 - - -
Gb2 Db3 - - Bb3 - - -
Ab2 Eb3 - - Gb3 - - -
F2 C3 - - Ab3 - - -
Bb2 F3 - Ab3 - - - -
Eb3 Bb3 - - | Ab2 Gb3 - -
Db3 Ab3 - - F3 - - -
Gb2 Db3 - - A3 - - -
Db3 Ab3 - - | Ab2 Eb3 - Gb3
Db3 Ab3 F4 - - - - -
""", .235), ('vibraphone', """
.
- - - - - - F5 -
.
- - - - - - Gb5 -
- - - - - Eb5 - -
.
- - - - - Gb5 - -
- - - - - Ab5 - -
.
.
- - - - F5 - - -
""", .15)], """
p> .5:Ab4:.5 1:Bb4:.5 1.5:F5:1.5 3:Eb5:.5 3.5:Bb4:.5
0:Db5:1.5 1.5:C5:.25 1.75:Ab4:.25 2:F4:1.9
.5:Bb4:.5 1:C5:.5 1.5:F5:1.5 3:Eb5:.5 3.5:Bb4:.5
0:C5:1.5 1.5:Bb4:.25 1.75:Gb4:.25 2:Ab4:1.9
.5:Eb5:.5 1:C5:.5 1.5:Ab5:1.5 3:G5:.5 3.5:C5:.5
0:F5:1 1:Db5:.5 1.5:Ab4:1 2.5:C5:.5 3:Bb4:.5 3.5:Db5:.5
0:Gb5:1.5 1.5:F5:.25 1.75:Db5:.25 2:Eb5:1 3:C5:.5 3.5:Bb4:.5
0:Ab4:1 1:C5:.5 1.5:F5:1.4 3:Db5:.5 3.5:Ab4:.5
0:Bb4:1.5 1.5:Db5:.5 2:A4:1 3:E5:.67 3.67:Db5:.33
0:Ab4:.5 .5:Db5:.5 1:F5:1 2:Eb5:.67 2.67:C5:.33 3:Bb4:1
0:Db5:3.2
""", lean=eighths(.05), half=5)

# --- E: skips ------------------------------------------------------------------------------------------------------------------------------

page('E', 0, 110, """
Ab2 - Eb3 - C4 - - Eb4
F3 - - - C4 Ab3 - Eb4
Db3 - Ab3 - F4 - - C4
Eb3 - - - Bb3 Db4 - G3
C3 - G3 - Eb4 - - Bb3
F3 - - - Ab3 Eb4 - C4
Bb2 - F3 - Db4 - Ab3 -
Eb3 - - Bb3 - Db4 - -
Db3 - - - Ab3 F4 - Ab3
C3 - - - G3 Eb4 - Bb3
Bb2 Ab3 - - F3 Db4 - Ab3
Eb3 - Bb3 - Db4 - G3 -
Ab2 Eb3 - C4 - Eb4 - -
""", """
b> 2.5:C5:.4 3:Eb5:.4 3.5:Ab4:.4
0:F5:1.5 1.5:Eb5:.5 2:C5:.5 2.5:Db5:.4 3:F5:.4 3.5:Bb4:.4
0:Ab5:1.5 1.5:F5:.5 2:C5:1 3:Db5:.5 3.5:F5:.5
0:Eb5:1 1:Bb4:.5 1.5:Db5:1.4 p> 3:G5:.33 3.33:F5:.33 3.67:Db5:.33
0:Eb5:1.5 1.5:G5:.5 2:Bb4:.5 b> 2.5:Eb5:.4 3:G5:.4 3.5:C5:.4
0:Ab5:1.5 1.5:G5:.25 1.75:Eb5:.25 2:C5:1.4 3.5:Eb5:.5
0:F5:1 1:Db5:.5 1.5:Ab4:1 2.5:C5:.5 3:Db5:.5 3.5:F5:.5
0:Bb4:1.9 p> 2.5:Ab4:.4 3:Db5:.4 3.5:G4:.4
0:F5:1.5 1.5:Eb5:.25 1.75:Db5:.25 2:Ab4:.5 b> 2.5:G4:.4 3:C5:.4 3.5:Ab4:.4
0:Eb5:1.5 1.5:C5:.25 1.75:Db5:.25 2:Bb4:.9 p> 3:C5:.33 3.33:Db5:.33 3.67:F5:.33
0:Ab5:1 1:F5:.5 1.5:Db5:1 2.5:C5:.5 3:Db5:.9
b> .5:Eb5:.4 1:G5:.4 1.5:Bb4:.4 2:Db5:1.4 3.5:Bb4:.5
0:C5:2 2.5:Eb5:.4:-8 3:Ab5:.9:-10
""", lean=eighths(.08), strength=.215, half=7, opens=True)

page('E', 1, 108, """
Eb3 - Db4 - G3 Bb3
Eb3 - - Db4 - Bb3
Ab2 - Eb3 - C4 Eb4
Ab2 Eb3 C4 Eb3 - G3
Db3 - Ab3 - F4 C4
Bb2 - - Ab3 - Db4
Eb3 - Bb3 - Db4 G3
Ab2 - - Eb3 C4 -
F3 - C4 - Ab3 Eb4
C3 - - G3 Eb4 -
Db3 - Ab3 - F4 Ab3
Ab2 - - Eb3 C4 -
Bb2 - F3 - Ab3 D4
Eb3 - - Bb3 Db4 -
Db3 - Ab3 - E4 -
Eb3 - Bb3 - Db4 -
Ab2 Eb3 C4 - Eb4 -
""", """
p> 0:F5:.5 .5:Db5:.5 1:Bb4:.5 1.5:Eb5:1.4
1.5:Db5:.5 2:F5:.5 2.5:G5:.5
0:Eb5:.5 .5:C5:.5 1:Ab4:.5 1.5:G4:1.4
1.5:Bb4:.5 2:C5:.5 2.5:G5:.5
0:Ab5:.5 .5:F5:.5 1:C5:.5 1.5:Eb5:1.4
0:Db5:1 1:F5:.5 1.5:Ab4:1.4
0:Bb4:.5 .5:Db5:.5 1:G5:.5 1.5:F5:1.4
0:Eb5:1 1:C5:1.9
b> 0:C5:.5 .5:Ab4:.5 1:C5:.5 1.5:G5:1.4
0:Eb5:1.5 1.5:Bb4:.5 2:G4:1
0:F5:.5 .5:Db5:.5 1:F5:.5 1.5:Ab5:1.4
0:G5:1 1:Eb5:.5 1.5:C5:1.4
p> 0:D5:.5 .5:F5:.5 1:Ab5:.5 1.5:Bb5:1.4
0:Ab5:.5 .5:G5:.5 1:F5:.5 1.5:Db5:1.4
b> .5:E5:.5 1:Db5:.5 1.5:Ab4:1.4
.5:Db5:.5 1:Bb4:.5 1.5:G4:1.4
0:Ab4:2.7
""", meter=3, lean=lilt, strength=.215, half=8)

page('E', 2, 100, """
Gb2 Db3 - - - Bb3 - Db4
Ab2 Eb3 - - - C4 - -
F3 C4 - - - Eb4 - Ab3
Bb2 F3 - - - Ab3 - -
Eb3 - - - Bb3 Db4 - -
Ab2 Gb3 - - - C4 - -
Db3 Ab3 - - - F4 - -
B2 F#3 D#4 - - A#3 - -
Bb2 F3 - - | Eb3 - - -
Db3 Ab3 - - | Eb3 - - Db4
Ab2 Eb3 - C4 - Eb4 - -
""", """
b> 1:Db5:.25 1.25:Eb5:.25 1.5:F5:.5 2:Bb4:1.9
p> 1:C5:.25 1.25:Db5:.25 1.5:Eb5:.5 2:Gb5:1 3:Eb5:.9
b> 1:Eb5:.25 1.25:F5:.25 1.5:G5:.5 2:C5:1.9
p> 1:Db5:.25 1.25:Eb5:.25 1.5:F5:.5 2:Ab5:1 3:C5:.9
b> .5:Gb5:.5 1:F5:.25 1.25:Eb5:.25 1.5:Db5:1.4 3:Ab4:.5 3.5:Db5:.5
p> 0:C5:1 1:Eb5:.5 1.5:Ab5:1.4 3:Gb5:.5 3.5:Eb5:.5
b> 0:F5:1.5 1.5:Ab5:.25 1.75:F5:.25 2:C5:1 3:Db5:.33 3.33:Eb5:.33 3.67:F5:.33
0:F#5:1.5 1.5:C#5:.5 2:A#4:1 3:D#5:.5 3.5:F#5:.5
p> 0:Db5:1 1:F5:.5 1.5:Ab4:1 2.5:Bb4:.5 3:Db5:.5 3.5:G5:.5
0:F5:1 1:Ab4:.5 1.5:Db5:1 2.5:Eb5:.5 3:Bb4:.9
b> 0:C5:3.4
""", lean=eighths(.06), strength=.21, half=6)


def book():
    return B.book()
