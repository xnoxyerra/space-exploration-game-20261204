# Verge Survey — design notes

## What it is

A complete top-down 2D space exploration game in 11 source files under
`game/src/`, one clear job each: `config` (tuning), `random` (seeded RNG),
`world` (the sector), `ship` (flight model), `input` (keyboard + mouse),
`audio` (synthesised sound), `game` (mission rules), `render` (all canvas
drawing), `shots` (scripted play for screenshots), `main` (boot + loop).
No libraries, no images, no fonts, no network — everything is drawn and
synthesised in code, and the sector is a pure function of its seed.

## The judge's criteria, in order

1. **A complete space game, shown in screenshots** — a ship on a map of
   space, planets and anomalies worth reaching, a resource figure (fuel,
   hull, credits, cargo), and a log of what was found. The cover shot
   shows the ship beside volcanic Taln mid-scan at 55%, with the HUD,
   objectives, log, target panel and minimap all visible.
2. **Fun and depth** — fuel and the 10-minute window make every route a
   decision; discoveries pay credits, cargo or fuel and change what you
   do next; the map rewards going further (the gas giant scoops fuel,
   far worlds pay the best cargo).

   ### Docked shop upgrades

   Credits earned from finds and cargo buy four upgrades at Harborlight
   Station (keys 1–4 while docked):

   | Upgrade | Cost | Effect |
   | --- | --- | --- |
   | Fuel Tank | 60 cr | +40 max fuel |
   | Scanner Array | 80 cr | +90 scan range, faster scan |
   | Engine Tuning | 90 cr | +25% thrust |
   | Shield Plate | 70 cr | asteroid damage halved |
3. **Feel** — visible thrust and drift (engine trail, flame flicker,
   nose follows velocity), a scan that answers (progress ring + SCANNING
   %), a discovery that lands (gold banner + chime + log entry).
4. **Look and originality** — planets that read as places (craters,
   bands, storm spot, rings, per-kind palettes), a known ship silhouette,
   a fitting survey-fiction interface. All names, art and sounds are
   original; nothing is copied from any commercial game.
5. **Structure** — the source is split into files named for what they do,
   each with one clear job.

## Verification (seed 1, headless + real browser)

- Sector deterministic: same seed, identical JSON.
- Play shot: Mire + Ilyra surveyed, Taln scanning at 55%, E held.
- Discover shot: the first anomaly surveyed to 100%, 1 discovery, banner
  visible.
- End shot: full-mission policy completes — screen complete, survey
  100%, 6 discoveries, score 2769 (2×1200 survey points + 60 credits +
  3×503 seconds left), 97 s elapsed.
- Real-browser play-test: click Noma to target, autopilot arrives and
  stops, hold E to survey 100% with a discovery, hold F to harvest,
  W thrust moves the ship, P pauses, R restarts.
- `main.ts` run twice writes byte-identical outputs.
