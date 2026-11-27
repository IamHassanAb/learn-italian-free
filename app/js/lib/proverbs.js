// The proverb list is a library page (content/modules/basics-proverbs): a table of [Italian, meaning]. It ships with the
// app, so it works offline and only holds lines that were checked and approved. Pure functions, unit-tested.
export const MODULE = "basics-proverbs";
export const proverbRows = (content) => ((content.modules[MODULE] || { parts: [] }).parts.find((p) => p.type === "table") || { rows: [] }).rows;

// A random proverb not shown lately: each appears once before any repeats, and never twice in a row.
// seen: the Italian lines already shown on this device, oldest first. Returns {row, seen} or null.
export function nextProverb(rows, seen = [], rnd = Math.random) {
  if (!rows.length) return null;
  const known = seen.filter((s) => rows.some((r) => r[0] === s));
  let left = rows.filter((r) => !known.includes(r[0]));
  const startOver = !left.length;
  if (startOver) left = rows.length > 1 ? rows.filter((r) => r[0] !== known[known.length - 1]) : rows;
  const row = left[Math.floor(rnd() * left.length)];
  return { row, seen: [...(startOver ? [] : known), row[0]] };
}
