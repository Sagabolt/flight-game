// Sky Courier hand-in: copy the static game and its screenshots to the
// grader output, then build dossier.json with the kit library.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(out, { recursive: true });
cpSync(join(root, "game"), join(out, "game"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  // Hand in at most three screenshots: stale shots left in the repo from an
  // earlier upload must not push the dossier past its four-image cap.
  const present = readdirSync(join(root, "screenshots")).filter((name) =>
    /\.(?:jpe?g|png)$/i.test(name),
  );
  const preferred = ["1-flight.jpg", "2-title.jpg", "3-pause.jpg"];
  const shots = preferred.filter((name) => present.includes(name));
  for (const name of present.sort()) {
    if (shots.length >= 3) break;
    if (!shots.includes(name)) shots.push(name);
  }
  mkdirSync(join(out, "screenshots"), { recursive: true });
  for (const name of shots) {
    cpSync(join(root, "screenshots", name), join(out, "screenshots", name));
  }
}
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
console.log("DOSSIER_OK");
