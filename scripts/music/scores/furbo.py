"""
Furbo: two old friends in the corner of the osteria, mandolin and nylon guitar, and now and then a plucked bass. D minor and F major,
92 to 95 a minute, a light swing. Everything made up here.

One plays a tune in phrases, the other keeps running along softly underneath, one note at a time, mostly off the beat; where the tune runs, he waits.

The pages. Each begins as if nothing had been before and rings out by itself, so any may follow any.

  A  down the cellar stairs
     0 the bass goes down in half steps, the mandolin climbs against it to E5, then to F5
     1 the guitar has the tune, an octave lower, the bass takes the stairs, the mandolin runs along above
     2 the other way round: the guitar walks in alone, then its bass climbs the stairs and the mandolin comes tumbling down from F5
  B  and up again, F major
     0 the longest climb, soft on top (G#5)
     1 the guitar begins it low, the mandolin takes it out of his hands
     2 long notes of the mandolin that come early, wide broken chords below
  C  the guitar tells it himself, thumb, chords and tune
     0 G minor, E7, A7; the mandolin only asks once
     1 D minor, every start from the same low D, each time a step higher; the mandolin has the last word
     2 F major, the same short word on three steps
  D  behind the door
     0 on tiptoe in sixths, mandolin and guitar side by side, and a run for it (G5)
     1 the low strings of the guitar have the tune, the mandolin keeps watch above
     2 a wide question, and a turn that slips down by steps while the inner voice of the guitar does the same (D C# C B)
  E  who speaks first
     0 two bars each, and the last word together   1 one bar each, the guitar first   2 F major: the guitar repeats the end of every sentence
  F  loses the thread
     0 looks for it, and stops   1 the guitar begins another tune, gets stuck, and the mandolin shows him   2 B goes astray into D flat and finds the way home
"""
import instruments as I
from render import Score

MIX = dict(guitar=dict(pan=-0.28, db=-2.5), mandolin=dict(pan=0.3, db=0.7, wet=1.3, bright=0.82), bass=dict(pan=-0.05, db=-4.5))
TOUCH = dict(A0=1.001, A1=0.892, A2=0.907, B0=1.019, B1=0.899, B2=0.975, C0=0.893, C1=0.932, C2=0.905, D0=0.942, D1=0.811, D2=0.997, E0=0.864, E1=0.913, E2=0.963, F0=1.052, F1=0.889, F2=1.017)      # so that all pages are about equally loud

# One line is one bar: voices divided by |, in each 'beat:note[:length[:sign]]'. .3 and .6 are the second and third of a triplet, .5 swings.
#   m the tune on the mandolin    t the tune on the guitar    l the voice below the tune (guitar)
#   g the guitar runs along       h the same, but alone and a little stronger       n the mandolin runs along       b bass
# In a tune a note without a length lasts until the next one. In g, h and n it rings until the bar line, or until the / where the chord changes.
# Signs: ~ slides up from the half step below, ^ with a quick note before it.
TUNES = dict(m='mandolin', t='guitar', l='guitar')
PAGES = []


def page(name, form, pace, text, arcs, rest=(3.5, 7), dips=(), opens=False, weight=1.0, tempo=None, end=0.80, breaths=None):
    """arcs: the phrases of the tune: from, goal, to (beats), strength there. dips: beats before which time gives way a little."""
    bars = [{v.strip()[0]: v.strip()[1:].strip() for v in line.split('|') if v.strip()} for line in text.strip('\n').split('\n')]
    PAGES.append(dict(name=name, form=form, pace=pace, bars=bars, arcs=arcs, rest=list(rest), dips=dips, opens=opens, weight=weight, tempo=tempo, end=end, breaths=breaths))


# --- A: down the cellar stairs ----------------------------------------------------------------------------------------------

page('A', 0, 95, """
m .5:F4 1:A4 2.5:G4 3:A4                    | g 0:D3 / 2:C#3 3.5:E4
m 1:C5:1.1 2.5:B4 3:D5                      | g 0:C3:2 1.5:F4 2:B2
m 0:E5 1.5:D5 2:Bb4 3.5:G#4                 | g 0:Bb2 .5:G3:2.8 2.5:E4
m 0:A4:3.2                                  | g 0:A2 .5:G3 1.5:E4 2.5:G3 3.5:C#4
m .5:F4 1:A4 2:D5 2.5:E5 3:F5               | g 0:D3 2:F3 3.5:D4
m .5:E5 1:D5 2:C#5 2.5:D5 3:Bb4             | g 0:G2 1.5:Bb3 3.5:E4
m .5:G#4 1:Bb4:.85 2:A4 2.5:G4 3:E4 3.5:C#4 | g 0:Bb2 .5:D4:1.5 / 2:A2 3:G3
m 0:D4:2.6                                  | g .5:A3:2 1.5:F4 2.5:B3      | b 0:D2:2.2
m 1:E4 1.5:G4 2.5:Bb4 3:A4 3.5:E4           | g 0:G2 .5:Bb3 / 2:A2 2.5:G3
m 0:F4:3.4                                  | g .5:A3 1.5:D4 2.5:A3 3.5:D4 | b 0:D2:2.6
""", arcs=[(0, 8, 14, .42, .60, .42), (16, 19, 28, .44, .55, .38), (32, 34.5, 37, .38, .43, .38)], dips=[32], opens=True)

page('A', 1, 94, """
t .5:F3 1:A3 2.5:G3 3:A3                     | n 1.5:F4:1.9 3.5:E4           | b 0:D2:1.8 2:C#2:1.8
t 1:C4 2.5:B3 3:D4:.96                       | n .5:A4 2:F4                  | b 0:C2:1.8 2:B1:1.8
t 0:E4 1.5:D4 2:Bb3 3:G3 3.5:G#3             | n .5:G4                       | b 0:Bb1:2.6
t 0:A3:3.2                                   | n .5:E4 1.5:G4 2.5:C#5 3.5:E4 | b 0:A1:2.4
t .5:F3 1:A3 2:D4 2.5:E4 3:F4                | n 3.5:A4                      | b 0:D2:1.8 2:F2:1.8
t .5:E4 1:D4 2:C#4 2.5:D4 3:Bb3              | n 1.5:G4:.7 3.5:E4            | b 0:G2:2.6
t 0:G#3 .5:Bb3 1:D4 2:C#4 2.5:A3 3:G3 3.5:E3 | b 0:Bb1:1.8 2:A1:1.8
t 0:F3 1:D3:2.8                              | n .5:F4 1.5:B4 2.5:A4 3.5:F4  | b 0:D2:2.6
m 1:D5 2.3:C#5 2.6:Bb4 3:A4:1                | g 0:G2 1.5:E4 / 2:A2
m 0:F4:3.4                                   | s 0:D3+A3+D4:3.6              | b 0:D2:2.6
""", arcs=[(0, 8, 16, .46, .60, .44), (16, 19, 30, .48, .59, .42), (32, 33, 37, .42, .46, .38)], dips=[32])

page('A', 2, 95, """
h 0:D3 .5:A3 1.5:F4 2.5:A3 3.5:D4            | b 0:D2:2.4
m 3:C#5 3.5:E5                               | h 0:G2 .5:Bb3 1.5:E4 / 2:A2 2.5:E3
m 0:F5 1.5:D5 2:A4 3:G#4 3.5:A4              | g 0:D3 .5:A3 / 2:F3 2.5:D4   | b 0:D2:1.6
m 0:C5 1.5:A4 2:Bb4 3:F#4 3.5:G4             | g 0:F#2 .5:D4 / 2:G2
m 0:D5 1.5:B4 2.3:C#5 2.6:E5 3:G5:.96        | g 0:G#2 .5:E4 / 2:A2
m 0:F5 .5:E5 1:D5:2.6                        | g 0:D3 1.5:F4 2.5:A3 3.5:D4  | b 0:D2:2.4
m .5:D5 1:Bb4 1.5:G4 2.5:A4 3:Bb4            | g 0:G2 / 2:F2
m 0:B4 1.5:G#4 2.3:F4 2.6:E4 3:D4:.8         | g 0:E2 .5:G#3 3.5:B3
m .3:D4 .6:F4 1:G#4 2:G4 2.5:E4 3:C#4 3.5:E4 | g 0:Bb2 1.5:D4 / 2:A2
m 0:D4:2.9                                   | g .5:A3 1.5:F4 2.5:B3 3.5:A3 | b 0:D2:1.7 2.5:A1:.42 3:D2:1
""", arcs=[(7, 8, 15.9, .46, .57, .46), (16, 19, 23, .51, .60, .48), (24, 28, 37, .47, .55, .41)], dips=[24], opens=True)

# --- B: and up again -----------------------------------------------------------------------------------------------------------

page('B', 0, 95, """
m 3:A4 3.5:B4                                  | g 0:C3 .5:G3 1.5:E4 2.5:G3   | b 0:C2:2
m 0:C5 1.5:A4 2.5:G4 3:A4                      | g .5:A3 2:C4                 | b 0:F2:2.4
m 0:C5 1.5:Bb4 2:A4                            | g .5:C4:3 2.5:A3 3.5:D4      | b 0:F#2:2.4
m 0:G4 .5:Bb4 1:A4 1.5:D5 3.5:C5               | g .5:D4 2.5:Bb3              | b 0:G2:2.4
m 0:Bb4 1:G4:2.8                               | g .5:Bb3 2:C3 2.5:E4 3.5:Bb3 | b 0:C2:1.8
m .5:A4 1:C5 1.5:F5 3:E5 3.5:Eb5               | g .5:F3 2.5:C4               | b 0:A1:2.4
m 0:D5 1.5:F5 2:G#5::~                         | g .5:D4 / 2.5:F4 3.5:D4      | b 0:Bb1:1.8 2:B1:1.8
m 0:G5 1.5:E5 2:C#5 2.3:Bb4 2.6:A4 3:G4 3.5:E4 | g .5:Bb3 / 2:G3              | b 0:C#2:1.8 2:A1:1.8
m 0:F4 1:D4:2.8                                | g .5:A3 1.5:F4 2.5:B3 3.5:F4 | b 0:D2:2.4
m 1:G4 1.5:E4 2.3:G4 2.6:Bb4 3:D5:.96          | g 0:Bb2 .5:F3 / 2:C3 3.5:E4
m 0:C5:3.4                                     | g .5:A3 1.5:D4 2.5:A3 3.5:C4 | b 0:F2:2.6
""", arcs=[(2.5, 4, 10, .40, .47, .42), (12, 13.5, 19.5, .44, .57, .36), (20, 24, 26, .43, .51, .42), (27, 28, 34, .44, .46, .36), (37, 39, 41, .38, .45, .40)], dips=[36], opens=True)

page('B', 1, 95, """
t 0:C4 1.5:A3 2.5:G3 3:A3                     | n .5:F4 3.5:F4               | b 0:F2:2.4
t 0:C4 1.3:Bb3 1.6:C4 2:A3 3:Eb4 3.5:D4       | n 2.5:F#4                    | b 0:F#2:2.4
t 0:F4 1:D4 1.5:Bb3 2.5:A3 3:Bb3              | n 3.5:G4                     | b 0:G2:2.4
t 0:E4 .5:Bb3 1:G3:2.2                        | n 2:Bb4:.96                  | m 3:E4 3.3:G4 3.6:Bb4 | b 0:C2:2.4
m 0:C5 1:A4 1.5:C5 2.5:E5 3:F5:1.96           | g .5:F3 2:C4 3.5:A3          | b 0:A1:2.4
m 1:D5 1.5:Bb4 2:C#5 3.5:Bb4                  | g 0:Bb2 .5:D4 / 2:G2 2.5:Bb3
m 0:C5 1.5:A4 2:F#4 2.5:A4 3:Eb5 3.5:D5       | g .5:F3 / 2:D3               | b 0:C2:1.8 2:D2:1.8
m 0:Bb4 1:D5 1.5:C5 2.3:A4 2.6:G4 3:E4 3.5:D4 | g 0:G2 / 2:C3
m 0:F4:3                                      | g .5:C4 1.5:A3 2.5:D4 3.5:C4 | b 0:F2:2.6
t .5:D4 1:C4 1.5:A3:2.4                       | g 0:F2 2.5:F4
""", arcs=[(0, 8, 14, .47, .58, .44), (15, 19, 24, .42, .55, .44), (24, 27, 33, .45, .53, .38), (36, 37, 39, .42, .44, .40)], dips=[16, 36])

page('B', 2, 94, """
m 3:A4 3.3:C5 3.6:F5                             | h .5:A3 1.5:C4 2.5:A3             | b 0:F2:2.4
m 0:D5 1.5:C5 2.3:D5 2.6:Bb4 3:A4:.96            | g .5:F3 3.5:D4                    | b 0:Bb1:2.4
m 0:Bb4 1.5:G4 2.5:E4 3:G4 3.5:E5:1.46           | g .5:Bb3                          | b 0:C2:2.4
m 1:C5 1.5:A4 2:F#4 3:A4 3.5:D5:1.9              | g 0:A2 .5:G3 / 2:D3
m 1.5:Bb4:1.9                                    | g .5:Bb3 2:D4 2.5:F4 3:D4 3.5:Bb3 | b 0:G2:2.4
m .5:D5 1:E5 1.5:G5 2.5:E5 3:C#5 3.5:Bb4         | g 0:E2 / 2:A2
m 0:A4 1.5:D4 2.3:F4 2.6:A4 3:C5:.96             | g 0:D3 .5:A3 / 2:C3 3.5:A3
m 0:D5 1:Bb4 1.5:G4 2:E4 2.5:G4 3:Bb4 3.5:A4:3.3 | g 0:G2 / 2:C3
g .5:C4 1.5:D4 2.5:F4 3.5:C4                     | b 0:F2:2.6
m 1:D5 1.5:C5 2.5:F4:1.4                         | g 0:F2 .5:A3 2:C4 3.5:D4
""", arcs=[(3, 4, 11, .42, .53, .40), (11.5, 15.5, 18, .46, .56, .42), (20, 21.5, 28, .44, .56, .42), (28, 28, 32, .47, .47, .42), (36, 37.5, 39, .36, .40, .35)], dips=[20])

# --- C: the guitar tells it himself ----------------------------------------------------------------------------------------------

page('C', 0, 93, """
t 0:G4 1.5:F#4 2:G4 2.5:D4 3:E4:.96           | g 0:G2 .5:Bb3 3.5:Bb3
t 0:F4 1.5:E4 2:C4 3:A3:.96                   | g 0:F2 .5:A3:2.4 2.5:F3 3.5:F3
t .5:B3 1:D4 1.5:E4 2:G#4 3:F4 3.5:E4         | g 0:E2 2.5:B3
t 0:C#4 .5:E4:2.6                             | g 0:A2 1.5:G3 3.5:G3         | m 2.5:E5 3:C#5 3.5:A4:.5
t 0:Bb4 1.5:A4 2:Bb4 2.5:E4 3:G4:.96          | g 0:G2 .5:D4 3.5:Bb3
t 0:F4 .5:A4 1:E4 1.5:F4 2:D4:1.9             | g 2.5:A3 3.5:F3              | b 0:D2:2.2
t .5:D4 1:G4 2:E4 2.5:C#4 3:Bb3 3.5:A3        | g 0:E2 1.5:Bb3 / 2:A2
t 0:D4:2.6                                    | g .5:A3 1.5:F3 2.5:A3 3.5:B3 | b 0:D2:2.2
t 0:F4 1:D4 1.5:Bb3 2:C#4 2.5:G3 3:Bb3 3.5:E3 | g 0:Bb2:1.9 2:A2
t 0:D3:3.4                                    | g .5:A3 1.5:D4 2.5:F4        | b 0:D2:2.4
""", arcs=[(0, 10, 14, .49, .60, .46), (14.4, 15, 15.6, .34, .37, .34), (16, 16, 24, .60, .60, .46), (24, 25, 30, .48, .54, .44), (32, 32, 37, .49, .49, .44)], dips=[16, 32])

page('C', 1, 93, """
t .5:D4 1:A4 1.5:F4 2.5:E4 3:G4:.96             | g 0:D3 2:A3
t .5:D4 1:Bb4 1.5:G4 2.5:F#4 3:A4:.96           | g 0:G2 2:Bb3 3.5:G3
t .5:E4 1:G4 1.5:C#5 3:Bb4 3.5:G4               | g 0:A2 2.5:G3
t 0:F4:2.9                                      | g .5:A3 1.5:D4 2.5:A3 3.5:C4 | b 0:D2:2.4
t .5:F#4 1:A4 1.5:C5 2.5:Bb4 3:A4:.96           | g 0:D3 2:C4
t 0:Bb4 1:G4 1.5:D4:2.4                         | g 0:G2 .5:Bb3 2.5:G3 3.5:Bb3
t .5:B3 1:E4 1.5:G#4 2.3:A4 2.6:G4 3:E4 3.5:C#4 | g 0:E2 / 2:A2
t 0:D4:2.6                                      | g .5:A3 1.5:F3 2.5:A3 3.5:D4 | b 0:D2:2.4
m .5:D5 1:G4 1.5:Bb4 2.5:C#5 3:A4 3.5:E4        | g 0:G2 / 2:A2
m 0:D4:3.3                                      | g .5:A3 1:D4 1.5:F4 2.5:A4   | b 0:D2:2.6
""", arcs=[(0, 9.5, 15, .48, .59, .46), (16, 17.5, 23, .50, .60, .45), (24, 25.5, 30, .47, .54, .43), (32, 33.5, 37, .38, .44, .37)], dips=[16, 32], opens=True)

page('C', 2, 94, """
t .5:D4 1:F4 1.5:Bb4 3:A4 3.5:G4          | g 0:G2 2.5:D4
t 0:E4 1:G4 1.5:D4:2.3                    | g 0:C3 .5:Bb3 2.5:G3 3.5:Bb3
t .5:C4 1:E4 1.5:A4 3:G4 3.5:F4           | g 0:F2 2.5:C4
t 0:F#4 1:A4 1.5:C4:2.3                   | g 0:D3 .5:A3 2.5:F#3 3.5:A3
t .5:D4 1:Bb4 1.5:D5 3:C5 3.5:A4          | g 0:Bb2 2.5:F4
t 0:Bb4 1:C#5 1.5:G4:2.3                  | g 0:Bb2 .5:F4 2.5:C#4 3.5:Bb3
t 0:A4 1:G4 1.5:F4 2:F#4 3:A4 3.5:C5      | g 0:C3 .5:C4 / 2:D3 2.5:C4
t 0:Bb4 1.5:G4 2:E4 2.5:D4 3:C4 3.5:E4    | g 0:G2 .5:D4 1:F4 / 2:C3
t 0:F4:2.9                                | g .5:C4 1.5:A3 2.5:C4 3.5:D4 | b 0:F2:2.4
m .5:D5 1:F5 1.5:C5 2.3:D5 2.6:Bb4 3:G4:1 | g 0:Bb2 / 2:C3 3.5:E4
m 0:A4:3.4                                | s 0:F2+C3+A3+D4:3.6
""", arcs=[(0, 1.5, 7.5, .46, .55, .43), (8, 9.5, 15.5, .46, .55, .43), (16, 17.5, 24, .48, .60, .46), (24, 27.5, 33, .50, .55, .44), (36, 37, 41, .37, .43, .36)], dips=[16, 36])

# --- D: behind the door -------------------------------------------------------------------------------------------------------------

page('D', 0, 92, """
m .5:A4:.35 1:F4:.35 1.5:G4:1.4 3:E4:.35 3.5:F4:.4    | l .5:C4:.35 1:A3:.35 1.5:Bb3:1.4 3:G3:.35 3.5:A3:.4  | g 0:D3 2.5:D4
m .5:Bb4:.35 1:G4:.35 1.5:D5:1.4 3:C5:.35 3.5:Bb4:.4  | l .5:D4:.35 1:Bb3:.35 1.5:F4:1.4 3:E4:.35 3.5:D4:.4  | g 0:G2 2.5:Bb3
m .5:C#5:.35 1:A4:.35 1.5:E5:1.4 3:C#5:.35 3.5:Bb4:.4 | l .5:E4:.35 1:C#4:.35 1.5:G4:1.4 3:E4:.35 3.5:C#4:.4 | g 0:A2 2.5:E3
m 0:A4:2.9                                            | l 0:F4:2.9                                           | g .5:A3 1.5:D4 2.5:A3 3.5:C4 | b 0:D2:2.4
m .5:A4:.35 1:F#4:.35 1.5:C5:1.4 3:Bb4:.35 3.5:A4:.4  | l .5:C4:.35 1:A3:.35 1.5:Eb4:1.4 3:D4:.35 3.5:C4:.4  | g 0:F#2 2.5:A3
m 0:Bb4 1.5:F#4 2:G4 2.5:D5 3:G5:.96                  | l 0:D4:1.4                                           | g 0:G2 .5:Bb3 3.5:Bb3
m 0:E5 1:D5 1.5:B4 2.3:C#5 2.6:Bb4 3:G4 3.5:E4        | g 0:E2 .5:G#3 / 2:A2
m 0:F4:2.9                                            | g .5:A3 1.5:D4 2.5:B3 3.5:A3                         | b 0:D2:2.4
m .5:G#4:.35 1:F4:.35 1.5:D4:.5 2:E4 3:C#4:.96        | g 0:Bb2 / 2:A2 2.5:G3 3.5:E3
m 0:D4:1.9                                            | s 2.5:D3+F3+B3:1.4                                   | b 0:D2:1.6
""", arcs=[(0, 9.5, 14, .42, .53, .43), (16, 23, 30, .43, .55, .38), (32, 32.5, 37, .40, .40, .36)], dips=[16, 32])

page('D', 1, 94, """
t 0:D3 1.5:A3 2:G#3 2.5:A3 3:F3 3.5:D3       | n .5:A4:1.4                  | b 0:D2:1.4
t 0:E3 1.5:Bb3 2:A3 2.5:Bb3 3:G3 3.5:E3      | n .5:G4                      | b 0:G2:1.4
t 0:C#3 1:E3 1.5:G3 2.3:A3 2.6:Bb3 3:C#4:.96 | n 3.5:G4                     | b 0:A1:1.4
t 0:D4 .5:A3:2.9                             | n 1.5:F4 2.5:D5 3.5:A4       | b 0:D2:2.4
t 0:D4 1.5:Bb3 2:F3 3:G#3 3.5:Bb3            | n .5:F4                      | b 0:Bb1:2.4
t 0:A3 1.5:E3 2.3:G3 2.6:A3 3:C#4 3.5:E4     | n .5:G4                      | b 0:A1:2.4
t 0:F4 1:D4 1.5:A3 2:B3 2.5:G#3 3:E3:.96     | n .5:A4:1.4 3.5:D5           | b 0:D2:1.8 2:E2:1.8
t 0:G3 .5:A3 1:C#4 2:Bb3 2.5:G3 3:E3 3.5:C#3 | b 0:A1:2.4
t 0:D3:3.2                                   | n .5:F4 1.5:A4 2.5:B4 3.5:F4 | b 0:D2:2.4
m 1:G#4:.4 1.5:A4:.5 2.5:D5:1.4              | g 0:D3 .5:A3 2:F3 3:B3       | b 0:D2:1.6
""", arcs=[(0, 11, 13, .48, .58, .46), (16, 24, 33, .48, .60, .45), (36, 38.5, 39, .33, .42, .42)], dips=[16])

page('D', 2, 92, """
m 1:F4 1.5:A4 2:E5:1.9                   | g 0:D3 2.5:D4 3.5:A3
m 0:D5 .3:E5 .6:D5 1:C#5 2.5:A4 3:F4:.96 | g 0:D3 2:C#4
m 1:F4 1.5:A4 2:D5:1.9                   | g 0:D3 .5:A3 2.5:C4 3.5:A3
m 0:C5 .3:D5 .6:C5 1:B4 2.5:G#4 3:F4:.96 | g 0:D3 2:B3
m 1:G4 1.5:Bb4 2:F5 3.5:E5               | g 0:Bb2 .5:G3 2.5:D4 3:Bb3
m 0:D5 .5:C#5 2:A4 2.5:Bb4 3:G4 3.5:E4   | g 0:A2 1:E3 1.5:G3
m 0:F4 1:D5 1.5:A4 2:G#4 3:F4 3.5:D4     | g 0:D3 / 2:Bb2 2.5:F3
m 0:E4 .5:G4 1:C#5 2.5:Bb4 3:A4 3.5:E4   | g 0:A2 1.5:G3
m 0:F4:3                                 | g .5:A3 1.5:D4 2.5:B3 3.5:A3 | b 0:D2:2.4
g 0:D3 .5:A3 1.5:F4                      | b 2:A1:.45 2.5:C#2:.45 3:D2:1
""", arcs=[(0, 2, 7.5, .42, .52, .40), (8, 10, 15.5, .41, .50, .39), (16, 18, 24, .43, .56, .41), (24, 29, 33, .42, .52, .38)], dips=[16])

# --- E: who speaks first --------------------------------------------------------------------------------------------------------------

page('E', 0, 95, """
m .5:D5 1:C#5 1.5:D5 2.5:A4 3:F4:.96         | g 0:D3 3.5:D4
m 0:E4 .5:G4 1:Bb4 1.5:A4:2.3                | g 0:A2 2.5:G3 3:C#4
t .5:Bb3 1:A3 1.5:Bb3 2.5:G3 3:E3:.96        | n 3.5:Bb4                                    | b 0:G2:2.4
t 0:F3 .5:A3 1:E4 1.5:D4:2.4                 | n 2.5:A4 3.5:F4                              | b 0:D2:2.4
m .5:C5 1:B4 1.5:C5 2.5:F#4 3:A4:.96         | g 0:F#2 3.5:D4
m 0:G4 .5:Bb4 1:E5 1.5:D5:2.3                | g 0:G2 2.5:D4 3.5:Bb3
t .5:D4 1:C#4 1.5:D4 2.5:B3 3:G#3:.96        | n 3.5:E4                                     | b 0:E2:2.4
t 0:A3 .5:C#4 1:G4 1.5:E4:2.4                | n 2:C#5:.5 2.5:G4                            | m 3:A4 3.5:C#5 | b 0:A1:2.4
m 0:D5 1:F5 1.5:D5 2:C#5 2.5:Bb4 3:G4 3.5:E4 | l 0:F4 1:A4 1.5:F4 2:E4 2.5:C#4 3:Bb3 3.5:G3 | g .5:D4:.5 | b 0:Bb1:1.8 2:A1:1.8
m 0:F4:3.3                                   | l 0:A3:3.3                                   | g .5:D4 1.5:F3 2.5:B3 3.5:D4 | b 0:D2:2.6
""", arcs=[(0, 5, 7, .44, .53, .44), (8, 13, 15, .47, .59, .48), (16, 21, 23, .45, .56, .45), (24, 29, 30.5, .47, .59, .48), (30.9, 33, 37, .42, .56, .38)], dips=[32], opens=True)

page('E', 1, 95, """
t .3:D4 .6:E4 1:G4 2.5:F#4 3:G4:.96        | g 0:G2 2:Bb3
m .3:Bb4 .6:D5 1:E5 2.5:D5 3:Bb4:.96       | g 0:Bb2 2:G3
t .3:F3 .6:A3 1:D4 2.5:C#4 3:D4:.96        | n 2:F4 3.5:A4                      | b 0:D2:2.4
m .5:A4 1:F5 1.5:E5 2.3:D5 2.6:C5 3:B4:.96 | g 0:D3 2:A3
t .3:B3 .6:D4 1:G#4 2.5:F4 3:E4:.96        | n 2:B4                             | g 0:E2
m .3:E4 .6:A4 1:C#5 1.5:E5 2.5:G5 3:E5:.96 | g 0:A2 2:C#4 3.5:G3
m 0:F5 1:E5 1.5:D5 2.5:A4 3:F4:.96         | l 0:A4 1:G4 1.5:F4 2.5:C4 3:A3:.96 | g 0:D3 .5:D4:.5 2:A3:.5 3.5:D4
m .5:G#4 1:D5 2:C#5 2.5:A4 3:Bb4 3.5:E4    | g 0:Bb2 / 2:A2
m 0:D4:2.9                                 | g .5:A3 1.5:F4 2.5:B3 3.5:A3       | b 0:D2:2.4
t .3:F3 .6:A3 1:D4:2.8                     | g 0:D3 2.5:F4                      | b 0:D2:1.8
""", arcs=[(0, 1, 3.9, .46, .55, .46), (4, 5, 7.9, .42, .51, .42), (8, 9, 11.9, .46, .55, .46), (12, 13, 15.9, .42, .52, .42), (16, 17, 19.9, .48, .59, .48),
           (20, 22.5, 28, .43, .56, .43), (28, 29, 33, .44, .50, .38), (36, 37, 38, .42, .47, .42)], dips=[28])

page('E', 2, 94, """
m .5:C5 1:D5 1.5:A4:2.4                        | t 2.5:C4 3:D4 3.5:A3:.8      | b 0:F2:2.4
m .5:C5 1:Eb5 1.5:A4:2.4                       | t 2.5:C4 3:Eb4 3.5:A3:.5     | b 0:F#2:2.4
m .5:D5 1:F5 1.5:Bb4 2.5:D5 3:C5 3.5:A4        | g 0:G2 2:D4
m 0:Bb4 .5:G4 1:E4:2.4                         | t 2:Bb3 2.5:G3 3:E3:.96      | g 0:C3 3.5:C4
m .5:E5 1:C#5 1.5:G4:2.4                       | t 2.5:E4 3:C#4 3.5:G3:.5     | b 0:C#2:2.4
m .5:F5 1:E5 1.5:A4:2.4                        | g 2.5:F4 3.5:A3              | b 0:D2:2.4
m 0:Bb4 1:D5 1.5:G4 2.3:Bb4 2.6:A4 3:G4 3.5:E4 | g 0:G2 .5:F3 / 2:C3
m 0:F4:2.9                                     | g .5:C4 1.5:A3 2.5:C4 3.5:D4 | b 0:F2:2.4
m .5:C5 1:D5 1.5:A4:2.4                        | t .5:E4 1:F4 1.5:C4:2.4      | g 0:F2 2.5:D4 3:F3
""", arcs=[(0, 1, 4, .43, .50, .40), (4, 5, 8, .43, .53, .41), (8, 9, 15, .44, .55, .40), (16, 16.5, 20, .47, .55, .41), (20, 20.5, 24, .46, .56, .41), (24, 25, 29, .45, .50, .38), (32, 33, 36, .38, .42, .38)], dips=[16, 32])

# --- F: loses the thread -------------------------------------------------------------------------------------------------------------------

page('F', 0, 95, """
h .5:A3 1.5:F4:2 2:D3 2.5:A3 3.5:E4 | b 0:D2:2.6
h 0:Bb2 .5:G3 1.5:E4 / 2:A2 2.5:G3:.55 3:A3 3.5:C#4
m .5:F4 1:A4 2.5:G4 3:A4            | g 0:D3 / 2:C#3 3.5:E4
m 1:C5:1.1 2.5:B4 3:D5              | g 0:C3:2 1.5:F4 2:B2
m 0:E5 1.5:D5 2:Bb4 3:G#4:.9        | g 0:Bb2:5.4 .5:D4:4.9 2.5:E4:2.9
m 1.5:G#4:.4 2:A4 3:C#5             | g 2:A2 2.5:G3
m 0:D5:3.4:^                        | s 0:D3+A3+B3+F4:2.45 | f 2.5:A2:.45 3:D3:2.6 | b 2.5:A1:.45 3:D2:2.8
""", arcs=[(8, 16, 20, .39, .53, .38), (21, 24, 28, .34, .44, .4)], rest=(5, 8), weight=0.8,
     tempo=[(0, 1), (16, 1), (19, .97), (21, .95), (22, .92), (23.5, .74), (24, .85), (27, .78)], breaths=[(0, 8), (8, 21)])

page('F', 1, 94, """
t 1:D4 1.5:A3 2.5:Bb3 3:D4 3.5:F4              | n .5:F4:1.4 2:A4:1.4  | b 0:D2:2.4
t 0:E4 1:D4 1.5:Bb3 3:G3:.96                   | n .5:G4 2:D4 3.5:Bb4  | b 0:G2:2.4
t .5:D4 1:C4 1.5:D4 2:Bb3 3.5:G#3              | n .5:F4 2.5:E4        | b 0:Bb1:2.6
t 0:Bb3 1.5:G#3 2:Bb3 3.5:G#3:.45              | n .5:F4 2.5:D4 3:F4   | b 0:Bb1:2.6
m 0:A4 .5:C#5 1:E5 1.5:G5 2.5:E5 3:C#5 3.5:Bb4 | g 0:A2 2:G3
m 0:A4 1.5:F4 2:D4:1.9                         | g 0:D3 .5:A3 2.5:F3 3.5:D4
t .5:Bb3 1:D4 2:C#4 2.5:A3 3:G3 3.5:E3         | b 0:G2:1.8 2:A1:1.8
t 0:F3 1:D3:2.9                                | m 2:C#5:.5 2.5:D5:1.4 | g .5:A3 3.5:B3 | b 0:D2:2.6
""", arcs=[(0, 4, 16, .46, .58, .44), (16, 17.5, 23, .46, .56, .42), (24, 25, 32, .48, .54, .43)], dips=[16], rest=(5, 8), weight=0.8)

page('F', 2, 94, """
m 0:C5 1.5:A4 2.5:G4 3:A4                     | g .5:A3 2:C4                   | b 0:F2:2.4
m 0:C5 1.5:Bb4 2:A4                           | g .5:C4:3 2.5:A3 3.5:D4        | b 0:F#2:2.4
m 0:G4 .5:Bb4 1:A4 1.5:D5 3.5:C#5:1.4         | g .5:D4 2.5:Bb3                | b 0:G2:2.4
m 1:G#4:2.7                                   | g .5:F3 1.5:C#4 2.5:G#3 3.5:F4 | b 0:C#2:2.4
m .5:F4 1:G#4 1.5:C#5:1.4 3:B4 3.5:G#4        | g 0:C#3 2.5:F3
m 0:C5 .5:Bb4 1:G4 1.5:E4 3:G4 3.3:Bb4 3.6:D5 | g 0:C3 2:G3 2.5:Bb3
m 0:C5 1.5:A4 2:F#4 2.5:A4 3:D5:.96           | g .5:F3 / 2:D3 3.5:C4          | b 0:A1:1.8
m 0:Bb4 1:G4 1.5:D5 2.5:C5 3:G4 3.5:E4        | g 0:G2 .5:F3 / 2:C3
m 0:F4:3.4                                    | g .5:A3 1.5:D4:.9              | t 2.5:C#4 3:C4:1 | b 0:F2:2.6
""", arcs=[(0, 0, 7, .47, .47, .41), (8, 9.5, 16, .42, .56, .38), (16, 17.5, 20, .37, .45, .42), (20, 24, 28, .44, .51, .42), (28, 29.5, 33, .45, .51, .38), (34, 34, 36, .40, .40, .38)], dips=[20], rest=(5, 8), weight=0.8)


# --- From the pages to scores ---------------------------------------------------------------------------------------------------------------

def third(x):
    """.3 and .6 of a beat are the second and third of three; the swing of the score (0.6) would shift them, so go against it."""
    w, p = divmod(x, 1)
    return w + {.3: .2778, .6: .5833}.get(round(p, 2), p)


def words(text):
    out = []
    for w in text.split():
        p = w.split(':')
        out.append((third(float(p[0])), p[1], float(p[2]) if len(p) > 2 and p[2] else None, p[3] if len(p) > 3 else ''))
    return out


def strength(p, t, d):
    arc = next((q for q in p['arcs'] if q[0] <= t <= q[2]), None)
    assert arc, f"{p['name']}{p['form']}: no phrase at beat {t}"
    a, g, z, va, vg, vz = arc
    v = va + (vg - va) * ((t - a) / max(g - a, .01)) ** 1.5 if t <= g else vg + (vz - vg) * (t - g) / (z - g)
    return v + (0.02 if d > 1.2 else -0.035 if d < .6 and t % 1 else -0.015)        # quick notes lean on the next long one


def write(s, p):
    n, pace, touch = 4 * len(p['bars']), p['pace'], TOUCH.get(f"{p['name']}{p['form']}", 1.0)

    def play(name, t, note, d, v, **how):
        s.play(name, t, note, d, round(v * touch, 3), **how)
    for voice, name in TUNES.items():
        line = [(4 * b + t, k, d, sign) for b, bar in enumerate(p['bars']) for t, k, d, sign in words(bar.get(voice, ''))]
        for j, (t, k, d, sign) in enumerate(line):
            d = d or line[j + 1][0] - t + 0.04
            how = dict(late=0.012 if name == 'mandolin' else 0.008, hand='r')
            if '~' in sign:
                how['bend'] = [(0, -1), (0.08, -1), (0.2, 0)]
            play(name, t, k, d, strength(p, t, d) * (0.72 if voice == 'l' else 1), **how)
            if '^' in sign:                                                          # a quick note before it
                play(name, t, I.midi(k) - 1, 0.1, 0.27, late=-0.07)
    for b, bar in enumerate(p['bars']):
        for voice in 'ghn':
            halves = [words(h) for h in bar.get(voice, '').split('/')]
            for h, part in enumerate(halves):
                end = (halves[1][0][0] // 2 * 2) if len(halves) == 2 and h == 0 else 4
                for t, k, d, _ in part:
                    low = I.midi(k) < 54 and t % 2 == 0
                    v = 0.23 if voice == 'n' else (0.35 if low else 0.29 if t % 2 == 1.5 else 0.27) + (0.05 if voice == 'h' else 0)
                    again = [x for x, m, _, _ in part if m == k and x > t]
                    play('mandolin' if voice == 'n' else 'guitar', 4 * b + t, k, d or (again[0] if again else end) - t, v)
        for t, k, d, _ in words(bar.get('b', '')):
            last = b == len(p['bars']) - 1 and t >= 2
            play('bass', 4 * b + t, k, d, (0.5 if t == 3 else 0.42) if last else 0.40, **(dict(late=0.02) if last and t == 3 else {}))
        for t, ks, d, _ in words(bar.get('s', '')):                                  # a chord, string after string
            s.strum('guitar', 4 * b + t, ks.split('+'), d, round(0.31 * touch, 3), spread=0.12)
        for t, k, d, _ in words(bar.get('f', '')):                                   # the last word of the thumb
            play('guitar', 4 * b + t, k, d, 0.38 if t == 3 else 0.34)
    for a, z in p['breaths'] or [(a, min(a + 16, n)) for a in range(0, n, 16)]:
        s.phrase('guitar', a, z, lift=1.2, wait=0)
    if p['tempo']:
        s.tempo(*[(t, pace * f) for t, f in p['tempo']])
    else:
        curve = [(0, pace - 1), (6, pace + 1)]
        for t in p['dips']:
            curve += [(t - 2, pace), (t - .5, pace * .95), (t + .2, pace)]
        curve += [(n - 7, pace + .5), (n - 5, pace * .97), (n - 4.4, pace * .92), (n - 4, pace * .92), (n - 1, pace * p['end'])]
        curve = [c for c in curve if c[0] <= n - 7 or c in curve[-5:]]
        s.tempo(*[(t, round(f, 2)) for t, f in sorted(curve)])


def book():
    out = []
    for k, p in enumerate(PAGES):
        s = Score(bpm=95, venue='osteria', swing=0.6, seed=3 + k, wet=2.0, human=1.0)
        for name, how in MIX.items():
            s.mix(name, **how)
        write(s, p)
        out.append(dict(name=p['name'], form=p['form'], score=s.d, rest=p['rest'], needs=0, weight=p['weight'], opens=p['opens']))
    return out
