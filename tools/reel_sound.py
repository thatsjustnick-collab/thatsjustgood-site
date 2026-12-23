"""Writes an original soundtrack for a reel: music plus a whoosh and a pop on every scene change.
Everything is made here from math, so there's no license to buy and no app will mute it.
Each post gets its own key, chords and tune, picked from its slug. Moods: "bright" and "warm" (softer, for serious topics)."""
import hashlib, subprocess, numpy as np
SR, FPS = 44100, 30
BEAT = {"bright": 15, "warm": 18}                      # frames in a beat, so cuts land exactly on the music


def snap(frames, mood):
    """Rounds a scene up to a whole number of beats."""
    b = BEAT[mood]; return int(np.ceil(frames / b)) * b


def make(scene_frames, out, slug, mood="bright", pops=None):
    """scene_frames: frames in each scene. pops: scenes where a drawing pops in. Writes out (a .wav)."""
    rng = np.random.default_rng(int(hashlib.md5(slug.encode()).hexdigest()[:8], 16))
    beat, warm = BEAT[mood] / FPS, mood == "warm"
    total = sum(scene_frames) / FPS; N = int(total * SR)
    dry, wet = np.zeros((N + SR * 2, 2)), np.zeros((N + SR * 2, 2))
    T = lambda d: np.arange(int(d * SR)) / SR
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)

    def put(sig, at, gain, pan=0.0, room=.2):
        i = int(at * SR)
        if i < 0: sig, i = sig[-i:], 0
        sig = sig[:max(0, len(dry) - i)]
        s = np.stack([sig * np.sqrt((1 - pan) / 2), sig * np.sqrt((1 + pan) / 2)], 1) * gain
        dry[i:i + len(s)] += s; wet[i:i + len(s)] += s * room

    def band(sig, lo, hi):
        F = np.fft.rfft(sig); f = np.fft.rfftfreq(len(sig), 1 / SR)
        return np.fft.irfft(F / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4), len(sig))

    def pluck(m, d=1.1):                               # small guitar
        t, f = T(d), hz(m)
        s = sum(np.sin(2 * np.pi * f * k * (1 + .0003 * k * k) * t + k) * np.exp(-t * (2.6 + 1.5 * k)) * abs(np.sin(np.pi * k * .22)) / k for k in range(1, 11))
        return s * np.minimum(1, t / .002)

    def mallet(m):                                     # marimba
        t, f = T(.7), hz(m)
        return (np.sin(2 * np.pi * f * t) * np.exp(-t * 7) + .28 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 26)) * np.minimum(1, t / .002)

    def bell(m):
        t, f = T(2.2), hz(m)
        return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in ((1, 1, 2), (2.0, .5, 3), (3.01, .25, 5), (5.4, .12, 9)))

    def bass(m, d):
        t, f = T(d), hz(m)
        return np.tanh(1.4 * (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) + .12 * np.sin(6 * np.pi * f * t))) * np.exp(-t * 2.2) * np.minimum(1, t / .006) * np.minimum(1, (d - t) / .02)

    def pad(m, d):
        t = T(d)
        s = sum(np.sin(2 * np.pi * hz(m + c) * k * t + k) / k ** 1.8 for c in (-.06, .06) for k in (1, 2, 3, 4))
        return s * np.minimum(1, t / .25) * np.minimum(1, (d - t) / .3)

    t = T(.28); kick = np.sin(2 * np.pi * (48 * t + 90 / 32 * (1 - np.exp(-32 * t)))) * np.exp(-t * 13)
    t = T(.2); noise = rng.standard_normal(len(t))
    clap = band(noise, 900, 5200) * (np.exp(-t * 26) + .8 * np.exp(-np.maximum(0, t - .012) * 60) * (t > .012) + .6 * np.exp(-np.maximum(0, t - .024) * 60) * (t > .024))
    t = T(.07); shaker = band(rng.standard_normal(len(t)), 6000, 13000) * np.sin(np.pi * np.minimum(1, t / .07)) ** 2
    t = T(.42); n = rng.standard_normal(len(t)); u = t / t[-1]     # rises into the cut
    whoosh = (band(n, 300, 1100) * (1 - u) + band(n, 1200, 5500) * u) * u ** 2 * np.minimum(1, (1 - u) / .12)
    t = T(.11); pop = np.sin(2 * np.pi * (320 * t + 3600 * t ** 2)) * np.exp(-t * 26) * np.minimum(1, t / .002)

    root = 60 + int(rng.integers(-3, 5))
    major = [0, 2, 4, 5, 7, 9, 11]
    deg = lambda d: root + 12 * (d // 7) + major[d % 7]
    progs = ([0, 3, 4, 3], [0, 4, 5, 3], [0, 5, 3, 4], [3, 0, 4, 0]) if not warm else ([0, 5, 3, 0], [3, 0, 5, 4], [0, 2, 3, 3])
    prog = progs[int(rng.integers(len(progs)))]
    scale5 = [0, 1, 2, 4, 5, 7, 8, 9]
    strum = [[1, 0, 0, 1, 0, 1, 1, 0], [1, 0, 1, 1, 0, 1, 0, 1], [1, 0, 1, 0, 1, 1, 0, 1]][int(rng.integers(3))]
    beats = int(round(total / beat)); outro = beats - int(round(scene_frames[-1] / FPS / beat))
    motif = [(int(p), int(rng.choice(scale5))) for p in sorted(rng.choice(16, 6 if warm else 8, replace=False))]
    for b in range(beats):
        at, bar = b * beat, b // 4
        ch = prog[bar % 4]; notes = [deg(ch), deg(ch + 2), deg(ch + 4), deg(ch + 7)]
        last = b >= beats - 3
        if b == beats - 3:                              # everything lands together at the end
            home = [deg(0), deg(2), deg(4), deg(7), deg(9)]
            for i, m in enumerate(home): put(pluck(m, 2.4), at + i * .018, .32, (i - 2) * .2, .35)
            for i, m in enumerate((home[3] + 12, home[4] + 12)): put(bell(m), at + i * beat / 2, .11, .3 - .6 * i, .6)
            put(bass(root - 24, 1.4), at, .5); put(kick, at, .8, 0, .03)
        if last: continue
        if b % 4 == 0:
            for i, m in enumerate(notes[:3]): put(pad(m, min(4 * beat + .25, total - at)), at, .05 if warm else .028, (i - 1) * .6, .4)
        for h in range(2):                              # eighth notes, with a little swing
            when, k = at + h * beat / 2 + (h * .012), (b % 4) * 2 + h
            if warm:
                put(pluck(notes[[0, 2, 1, 3, 2, 1, 3, 2][k]], 1.5), when, .36, [-.35, .35][h], .35)
            elif strum[k]:
                for i, m in enumerate(notes if h == 0 else notes[::-1]): put(pluck(m, .8), when + i * .011, .15 * rng.uniform(.85, 1.1), (i - 1.5) * .22, .2)
            if b >= 4 or not warm: put(shaker, when, (.05 if warm else .1) * (1.3 if h else .8), .4, .1)
        for p, d in motif:                              # the tune answers itself every two bars
            if p // 4 == b % 4 and (bar % 2 == 0 or p < 10) and b >= (4 if warm else 0):
                put(mallet(deg(d) + 12), at + (p % 4) * beat / 4, .2 if warm else .32, -.25, .35)
        put(bass(deg(ch) - 24, beat * .9), at, .25 if b % 2 == 0 else .16, 0, .03)
        if not warm: put(kick, at, .46 if b % 2 == 0 else .26, 0, .03)
        elif b % 4 == 0: put(kick, at, .45, 0, .05)
        if not warm and b % 2 == 1: put(clap, at, .34, .05, .3)
        elif warm and b % 4 == 2 and b >= 4: put(clap, at, .09, .05, .5)
    cut = 0
    for i, n in enumerate(scene_frames[:-1]):
        cut += n / FPS
        put(whoosh, cut - .30, .34 if warm else .5, .3 * (-1) ** i, .25)
        if pops is None or pops[i + 1]: put(pop, cut + .2, .3, 0, .15)
    t = T(1.1); ir = np.stack([band(rng.standard_normal(len(t)), 250, 6500) * np.exp(-t * 5.5) for _ in (0, 1)], 1); ir /= np.sqrt((ir ** 2).sum(0))
    size = len(wet) + len(ir)
    room = np.fft.irfft(np.fft.rfft(wet, size, axis=0) * np.fft.rfft(ir, size, axis=0), size, axis=0)[:len(wet)]
    mix = (dry + room * .9)[:N]
    f = int(.35 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
    mix = np.tanh(mix / np.percentile(abs(mix), 99.9) * 1.1)
    pcm = (mix / abs(mix).max() * .9 * 32767).astype("<i2")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-", "-af", "loudnorm=I=-14:TP=-2:LRA=9", "-ar", str(SR), str(out)], input=pcm.tobytes())
    raw.check_returncode()
