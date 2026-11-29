import { test } from "node:test";
import assert from "node:assert/strict";
import { candidate } from "../scripts/dribbble-cards.mjs";

test("a Dribbble card becomes a To review candidate", () => {
  const row = candidate({ idSlug: "123-a-shot", imageURL: "https://cdn.example/x.png", title: "A\tshot", designer: "Someone", likes: "300" });
  assert.deepEqual(row, { link: "https://dribbble.com/shots/123-a-shot", thumb: "https://cdn.example/x.png?resize=400x300", image: "https://cdn.example/x.png", title: "A shot", from: "dribbble" });
});
