import { h, speakBtn, mount } from "../ui.js";
import { proverbRows, nextProverb, MODULE } from "../lib/proverbs.js";

// One proverb with its meaning and sound, and "Another one". What has been shown is remembered on this device only.
export function proverbCard(ctx) {
  const rows = proverbRows(ctx.content), box = h("section", { class: "card stack proverb", "aria-live": "polite" });
  if (!rows.length) return null;
  function next() {
    const p = nextProverb(rows, ctx.store.state.settings.seenProverbs || []);
    ctx.store.setting("seenProverbs", p.seen);
    mount(box, h("p", { class: "eyebrow" }, "Proverbio"),
      h("div", { class: "row" }, h("p", { class: "proverb-it", lang: "it" }, p.row[0]), speakBtn(ctx, p.row[0])),
      h("p", { class: "muted" }, p.row[1]),
      h("button", { class: "btn ghost small", type: "button", onClick: next }, "Another one"));
  }
  next();
  return box;
}

export function proverbView(ctx) {
  return h("div", { class: "stack" }, h("div", null, h("p", { class: "eyebrow" }, "Proverbs"), h("h1", null, "A proverb"), h("p", { class: "muted" }, "Say it out loud. Try it on someone today.")),
    proverbCard(ctx) || h("p", { class: "muted" }, "No proverbs are in this copy of the course."),
    h("a", { class: "btn ghost", href: `#/library/${MODULE}` }, "See all of them"));
}
