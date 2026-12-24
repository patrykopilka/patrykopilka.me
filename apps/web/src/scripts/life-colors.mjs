// Each ramp runs from birth through generations 2, 3 and 4+, then a
// one-generation trace. Light backgrounds need their own higher-contrast inks.
export const firefly = {
  dark:  ["#e4ff66", "#80fa48", "#16db76", "#00a584", "#154637"],
  light: ["#acd500", "#60b503", "#06a55d", "#007462", "#bce7ce"],
};

// Keep display history separate from the binary grid used to count neighbors.
export function updateAges(ages, previous, next) {
  for (let i = 0; i < ages.length; i++) {
    if (next[i]) ages[i] = previous[i] ? Math.min(ages[i] + 1, 4) : 1;
    else ages[i] = previous[i] ? 5 : 0;
  }
}
