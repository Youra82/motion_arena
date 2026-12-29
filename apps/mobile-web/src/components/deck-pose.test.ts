import { expect, it } from "vitest";
import { STEP, cardPose, snapTo, spring } from "./deck-pose";

it("in Ruhe liegt die gewählte Karte vorn, die anderen gestaffelt dahinter", () => {
  expect(cardPose(0, 3, 0)).toMatchObject({ y: 0, scale: 1, tilt: 0, front: 1 });
  expect(cardPose(1, 3, 0)).toMatchObject({ y: STEP, tilt: 0, front: 0 });
  expect(cardPose(0, 3, 1).y).toBeCloseTo(2 * STEP);
  expect(cardPose(2, 3, 2).front).toBe(1);
});

it("keine Karte springt: jede Zwischenstellung schließt an die vorige an – auch rückwärts und über das Ende hinaus", () => {
  for (const n of [2, 3, 4])
    for (let i = 0; i < n; i++)
      for (let s = -n * 100; s < n * 100; s++) {
        const a = cardPose(i, n, s / 100);
        const b = cardPose(i, n, (s + 1) / 100);
        expect(Math.abs(a.y - b.y)).toBeLessThan(6);
        expect(Math.abs(a.tilt - b.tilt)).toBeLessThan(2);
        expect(Math.abs(a.front - b.front)).toBeLessThan(0.02);
        expect(Math.abs(a.scale - b.scale)).toBeLessThan(0.01);
      }
});

it("wechselt erst dann nach hinten, wenn sie über der nächsten Karte steht", () => {
  for (const n of [2, 3, 4]) {
    const leaving = cardPose(0, n, 0.5);
    const next = cardPose(1, n, 0.5);
    // Unterkante (76 px hoch, um die Mitte gekippt) kaum tiefer als die Oberkante der nächsten
    expect(leaving.y + 38 + 38 * Math.cos((leaving.tilt * Math.PI) / 180) - next.y).toBeLessThan(2);
  }
});

it("rastet beim Loslassen ein: kurzer Wisch reicht, Zurückziehen bricht ab, höchstens eine Karte", () => {
  expect(snapTo(0, 0.3, 0)).toBe(1);
  expect(snapTo(0, 0.1, 6)).toBe(1);
  expect(snapTo(0, 0.1, 0)).toBe(0);
  expect(snapTo(0, 0.4, -2)).toBe(0);
  expect(snapTo(2, 1.6, -30)).toBe(1);
});

it("die Feder kommt in gut einer halben Sekunde an, ohne sichtbar überzuschwingen", () => {
  let [p, v] = [0, 0];
  let most = 0;
  for (let i = 0; i < 36; i++) {
    [p, v] = spring(p, v, 1, 1 / 60);
    most = Math.max(most, p);
  }
  expect(p).toBeCloseTo(1, 2);
  expect(most).toBeLessThan(1.01);
});
