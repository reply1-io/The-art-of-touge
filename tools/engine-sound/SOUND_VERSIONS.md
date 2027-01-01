# Engine sound versions

Each engine sound has numbered versions. "Go back to <sound> vN" means: put that engine's profile
(its `ENGINES.<key>` entry in `src/audio/m20-dsp.js`) back exactly as it was at vN's commit.

To restore one sound without touching the others, copy its entry from the commit below:

    git show <commit>:src/audio/m20-dsp.js

## v1 — 2026-12-25

Commit `10aa7f9` on the dev branch (`claude/quirky-dirac-9php5r`); the same sounds as game-branch
commit `23d6cb7`. Every sound below is at v1:

| Key | Sound |
| --- | --- |
| m20 | BMW M20B25 2.5 straight-six |
| jz2 | Toyota 2JZ-GTE 3.0 straight-six (N/A) |
| jz1 | Toyota 1JZ-GTE 2.5 straight-six |
| k24 | Honda K24A2 2.4 inline-four (i-VTEC) |
| k24a | K24 A: your car (matched to your recording) |
| k24b | K24 B: your car with more edge |
| k24c | K24 C: stock RSX exhaust (matched to the RSX clip) |
| k24d | K24 D: header + straight pipe |
| k24e | K24 E: driver's seat (intake forward) |
| k20 | Honda K20A 2.0 inline-four (Type R i-VTEC) |
| sr20 | Nissan SR20DET 2.0 inline-four turbo |
| d16 | Honda D16A6 1.6 inline-four (SOHC, no VTEC) |
| s50 | BMW S50 straight-six (E36 M3) |
| m52 | BMW M52B28 2.8 straight-six (E36 328i) |
| s54 | BMW S54B32 3.2 straight-six (E46 M3): tin-can rasp, pitch 0.95 |
| s14 | BMW S14B23 2.3 inline-four (E30 M3) |
| b16 | Honda B16A 1.6 inline-four (DOHC VTEC) |
| rotary13b | Mazda 13B two-rotor Wankel |
| f129 | Ferrari F129 3.5 V8 (F355, flat-plane) |
| itb4 | Inline-four on ITBs |

The overlays (ITBs, turbo spool and the recorded flutter) are at v1 too.

## K20 v2 — 2026-12-25

`k20` only: rebuilt from the K24 C voice and matched to Soundza recordings of a high-revving
16-valve four (Mercedes 190E-16V: "Mercedes Engine Start and Rev" and "Mercedes Engine Idle at
Distance"; Soundza has no K20). True to the revs (v1 was pitched 2.52x higher). The D16 and B16
were built on K20 v1 and stay on it (`K20_V1` in `m20-dsp.js`). Every other sound is still v1.

## K24 B v2 (dev)

- Pitched up 50% (`pitch: 1.5`, a fifth): the whole note moves, the revs stay the same.
- `exhaustLoud: true`: street and race keep the stock voicing (no extra rasp, lope, idle hit,
  crackle or pops) and take only the louder level, applied after the output stage.
- `post: 0.5`: output trim so the race exhaust's +3.5 dB has headroom. Before, race pinned it
  against the limiter, and that squashing was most of its aggression.
- "Go back to K24 B v1" restores its profile from v1 (commit 10aa7f9).

## K24 B v3 (dev)

- Street and race now also open the muffler (less muffled), still with no extra rasp, lope or bite.
- Muffler and pipe resonances pitched up 1.5x with the note (muff, body, drone, mid).
- Its own coast-down: 2x leads the whole way onto the idle note (no octave jump at ~2,000 rpm,
  which the K24 base does), firing note, 3x and 4x held under it; idle peaks moved with the pitch.
- Coast level up 7.5 dB (`coastDb: 5`): a lift drops ~13 dB, as before, not ~20.
- v2 = commit 5eb9f12.

## K24 B v4 (dev)

- ITBs: the full trumpet voice (the K24 base keeps only a trace of it: note at 4%, roar at 18%),
  as loud against the exhaust as the S50's. No octave-down note, lighter ducking (2), the 520/850 Hz
  drone left alone so its bark stays under it, low cut 40 Hz.
- Output trim 0.5 -> 0.44 so race + ITBs stays clear of the limiter.
- v3 = commit 625152b.

## M20 ITB sound on the K24 B, K20 and D16 (dev)

- K24 B v5: `itb: ENGINES.m20.itb`, the M20's ITB sound as it is (replaces v4's lighter ITB voice).
- K20 v3: the same M20 ITB sound (it inherited the K24's trace of one).
- D16 v2: the M20 ITB sound at half its trumpet level (`level: 0.2, roar: 0.6`), and
  `itbFollowRpm: true`: the trumpets follow the D16's climb with the revs (from its loudest point
  down), since the D16 is quiet low down and they drowned it there.
- Before these: K24 B v4 = 220f5b8; K20 v2 and D16 v1 = 061c802.

## ITBs kept on the limiter: K24 B v6, K20 v4, D16 v3 (dev)

- `itbOnLimiter: true`: the ITB layer keeps going on the rev limiter (other engines still drop
  it there, so their limiter sounds the same with or without ITBs). Before: e9570dc.

## B16 v2 (dev)

- The K24 B's sound (voice, race exhaust that only turns up and opens the muffler, smooth
  coast-down, M20 ITBs kept on the limiter), pitched a further 25% (1.875x true-to-rpm), on the
  B16's own revs (idle 750, redline 8,000) and VTEC at 5,500. Muffler, pipe and idle peaks moved
  up 25% with it. B16 v1 (built on K20 v1) = 16be6fd.
- Added a B16 button to the sound page.
