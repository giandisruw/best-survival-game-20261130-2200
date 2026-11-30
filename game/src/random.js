// A small seeded random number generator (mulberry32): the same seed gives the same
// world and the same screenshot scenes, which is what makes the staged shots repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [min, max] from a random function. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** A point inside the world with a margin from the edges. */
export function randomPoint(random, width, height, margin) {
  return {
    x: margin + random() * (width - margin * 2),
    y: margin + random() * (height - margin * 2),
  };
}
