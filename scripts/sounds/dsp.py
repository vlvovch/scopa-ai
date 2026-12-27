"""Small tools for making and measuring short sounds: numpy arrays, mono, 44.1 kHz."""

import zlib

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 44100


def rng(*what):
    """The same dice for the same sound every time: a kit made again is the same kit."""
    return np.random.default_rng(zlib.crc32('/'.join(map(str, what)).encode()))


def n(seconds):
    return max(1, int(round(seconds * RATE)))


def time(seconds):
    return np.arange(n(seconds)) / RATE


def db(x):
    return 10 ** (np.asarray(x) / 20)


def swell(seconds, rise, fall, wait=0.0):
    """Begins at 0, is at its loudest after a few `rise`, dies away with the time constant `fall`."""
    t = time(seconds) - wait
    t = np.where(t < 0, 0, t)
    e = (1 - np.exp(-t / rise)) * np.exp(-t / fall)
    return e / max(e.max(), 1e-9)


def curve(seconds, points):
    """Straight lines through (second, value)."""
    x, y = zip(*points)
    return np.interp(time(seconds), x, y)


def pulse(width):
    """The push of a contact: the shorter, the brighter."""
    m = max(3, n(width))
    return np.hanning(m + 2)[1:-1] / (m / 2)


def modes(partials, seconds):
    """What rings when it is struck: (Hz, time constant, loudness), each begins as a sine at 0."""
    t = time(seconds)
    out = np.zeros(len(t))
    for hz, fall, loud in partials:
        if hz < RATE * 0.45:
            out += loud * np.exp(-t / fall) * np.sin(2 * np.pi * hz * t)
    return out


def convolve(x, response, length=None):
    y = fftconvolve(x, response)
    return y if length is None else fit(y, length)


def fit(x, length):
    return x[:length] if len(x) >= length else np.pad(x, (0, length - len(x)))


def add(into, x, at, gain=1.0):
    """Lays x into the other, `at` seconds; whatever hangs over is cut off."""
    i = n(at) if at > 0 else 0
    m = min(len(x), len(into) - i)
    if m > 0:
        into[i:i + m] += gain * x[:m]
    return into


def _curve_db(points, size):
    f = np.maximum(np.fft.rfftfreq(size, 1 / RATE), 1)
    hz, level = zip(*points)
    return np.interp(np.log(f), np.log(hz), level)


def colour(x, points):
    """Equaliser through (Hz, dB), minimum phase: nothing is heard before the blow."""
    size = 8192
    log_gain = _curve_db(points, size) * np.log(10) / 20
    cepstrum = np.fft.irfft(log_gain, size)
    fold = np.zeros(size)
    fold[0] = fold[size // 2] = 1
    fold[1:size // 2] = 2
    impulse = np.fft.irfft(np.exp(np.fft.rfft(cepstrum * fold, size)), size)[:2048]
    impulse[-512:] *= np.hanning(1024)[512:]
    return fftconvolve(x, impulse)[:len(x)]


def colour_loop(x, points):
    """The same for a loop: its end runs into its beginning."""
    return np.fft.irfft(np.fft.rfft(x) * db(_curve_db(points, len(x))), len(x))


def highpass(x, hz, order=2):
    return sosfilt(butter(order, hz, 'high', fs=RATE, output='sos'), x)


def moving_band(x, hz, q):
    """Band pass whose middle moves: `hz` for every sample (state variable filter)."""
    g = np.tan(np.pi * np.clip(hz, 20, RATE * 0.45) / RATE)
    k = 1 / q
    a = 1 / (1 + g * (g + k))
    out = np.empty(len(x))
    low = band = 0.0
    for i, v in enumerate(x):
        b = a[i] * (band + g[i] * (v - low))
        l = low + g[i] * b
        band, low = 2 * b - band, 2 * l - low
        out[i] = k * b
    return out


def resample(x, factor):
    """Faster and higher (factor > 1) or slower and lower, like a tape."""
    at = np.arange(0, len(x) - 1, factor)
    i = at.astype(int)
    f = at - i
    y = np.pad(x, (1, 3))
    a, b, c, d = y[i], y[i + 1], y[i + 2], y[i + 3]
    # Cubic through four samples
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def rough(random, seconds, per_second, heavy=1.0):
    """
    Paper fibres catching on something: single tiny pushes at odd times, a few
    of them strong. Steady noise (hiss) is what one gets with too many of them.
    """
    m = n(seconds)
    out = np.zeros(m)
    count = random.poisson(seconds * per_second)
    out_at = random.integers(0, m, count)
    np.add.at(out, out_at, random.choice([-1.0, 1.0], count) * random.lognormal(0, heavy, count))
    return out / np.sqrt(per_second / RATE * np.exp(2 * heavy ** 2))


# --- Measuring ----------------------------------------------------------------

def _k_weighting():
    """How loud the ear finds what: the two filters of ITU-R BS.1770, for 44.1 kHz."""
    def section(b, a):
        return [*np.array(b) / a[0], *np.array(a) / a[0]]
    # High shelf
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = np.tan(np.pi * f0 / RATE)
    vh, vb = 10 ** (g / 20), 10 ** (g / 20 * 0.4996667741545416)
    shelf = section([vh + vb * k / q + k * k, 2 * (k * k - vh), vh - vb * k / q + k * k], [1 + k / q + k * k, 2 * (k * k - 1), 1 - k / q + k * k])
    f0, q = 38.13547087602444, 0.5003270373238773
    k = np.tan(np.pi * f0 / RATE)
    high = section([1, -2, 1], [1 + k / q + k * k, 2 * (k * k - 1), 1 - k / q + k * k])
    high[:3] = [1, -2, 1]
    return np.array([shelf, high])


_K = _k_weighting()


def loudness(x, window=0.125):
    """dB of the loudest eighth of a second: about as long as the ear adds up a short sound."""
    y = sosfilt(_K, np.pad(x, (0, n(window)))) ** 2
    total = np.concatenate(([0], np.cumsum(y)))
    w = n(window)
    return 10 * np.log10(np.max(total[w:] - total[:-w]) / w + 1e-12) - 0.691


def finish(x, seconds, fade_in=0.0004, fade_out=None):
    """Cut to length, no DC, a start and an end at zero."""
    x = highpass(x, 35, 1)
    x = fit(x, n(seconds)).copy()
    fade_out = seconds * 0.35 if fade_out is None else fade_out
    i, o = n(fade_in), n(fade_out)
    x[:i] *= np.arange(i) / i
    x[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    # What the fades have left of DC goes with a hump that is zero at both ends
    hump = np.hanning(len(x))
    return x - hump * x.sum() / hump.sum()


def tame(x, most):
    """Rounds off peaks that stick out more than `most` times the loudness of the sound, so that its variants can be equally loud."""
    level = db(loudness(x)) * most
    peak = np.abs(x)
    over = peak > level
    y = x.copy()
    y[over] = np.sign(x[over]) * level * (1 + 0.5 * np.tanh((peak[over] / level - 1) / 0.5))
    return y


# Every sound of a kit is as loud as this, whatever its name: so the levels in the engine say how loud each one is heard,
# and the two kits can be compared. As loud as it can be if the sharpest clicks are to stay below full scale
LOUD = -23.0


def matched(x):
    return x * db(LOUD - loudness(x))
