import { clipReady, clipSet, clipSource } from "./render/clip-store";
import { clipIndex } from "./render/trainer-clips";

/** Prüfseite fürs Handy: Spielt das Gerät die Trainer-Clips als Video ab? (videotest.html) */
const CLIPS: Record<string, string> = { Kniebeuge: "squat-video", Crunch: "crunch", Liegestütz: "pushup", Hampelmann: "jumping-jack" };
const byId = (id: string) => document.getElementById(id)!;
const canvas = byId("stage") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
let clip = "squat-video";
let since = performance.now();
let took = 0;

for (const [name, id] of Object.entries(CLIPS)) {
  const button = document.createElement("button");
  button.textContent = name;
  button.onclick = () => {
    clip = id;
    since = performance.now();
    took = 0;
  };
  byId("choice").append(button);
}

function draw(now: number): void {
  const set = clipSet(`${import.meta.env.BASE_URL}arena/renders/lukas/${clip}/`, clip);
  const result = byId("result");
  if (clipReady(set)) {
    took ||= now - since;
    const [w, h] = set.meta.size;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(set.images[clipIndex(set.meta, now)]!, 0, 0, w, h);
    const video = clipSource() === "Video";
    result.textContent = video ? "✓ Video funktioniert" : "Dieses Gerät nutzt die Einzelbilder";
    result.className = video ? "ok" : "bad";
    byId("details").textContent = `${set.images.length} Bilder, bereit nach ${(took / 1000).toFixed(1)} s`;
  } else {
    result.textContent = set.failed ? "Clip nicht ladbar" : "Lädt …";
    result.className = set.failed ? "bad" : "";
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
