[![made for make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Sagabolt/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Sagabolt/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

# ✈️ Langit Nusantara — Sky Courier

Pilot a little red mail plane across a volcanic Indonesian archipelago.
Thread golden rings for score and coins, scoop cargo crates off island
strips, and land gently on the glowing destination to get paid — while
fuel burns, the wind shifts, and dawn turns to dusk to a moonlit night.

## How to play

- **W / S** — throttle up / down. Full throttle lifts you off the strip.
- **↑ / ↓** — pitch. Too slow and you stall; dive to regain speed.
- **SPACE** — air brake, for short strips and gentle landings.
- **Rings** — fly through gold rings: +50 score, +12 coins.
- **Cargo** — fly low over a crate to load it (max 3), deliver to the
  island marked ▼ DELIVER for coins scaled by distance.
- **Landing** — slow and level on any strip refuels and repairs free.
  Sea and steep hillsides end the flight.
- **B** (while landed) — hangar shop: engine, fuel tank and wing upgrades.
- **P** pause/resume · **M** sound on/off · **H** help. Deliver 12 crates to win the season.
  Coins, upgrades and best score persist between flights.

## Tech

One static `game/index.html`, canvas 2D, synthesized WebAudio (engine,
rings, deliveries), zero network requests, no build step. Serve with
`node serve.ts`, open http://localhost:8080. `main.ts` hands `game/` and
`screenshots/` to the make.fun grader and writes `dossier.json`.
