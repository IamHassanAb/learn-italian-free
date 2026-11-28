import { h, mount } from "../ui.js";
import { explain, LATEST_TIME } from "../lib/push.js";

// Settings: the daily reminder on this phone.
export function reminderCard(ctx) {
  const card = h("section", { class: "card stack", id: "reminder" });
  const reminder = ctx.reminder;
  let busy = false, message = null;        // message: {text, bad}
  let status = null, asked = 0;            // status: what happens next, as the project sees it; {text, bad}

  // Only the newest answer is shown, so a slow earlier one cannot overwrite it.
  const look = async () => {
    const mine = ++asked;
    status = null;
    if (!reminder.state().on) return;
    let answer;
    try { answer = await reminder.next(); }
    catch (e) { answer = { text: e.status ? explain(e) : "Could not check with your project. Are you online?", bad: true }; }
    if (mine === asked) { status = answer; paint(); }
  };

  const run = async (work, done) => {
    busy = true; message = null; paint();
    try { const result = await work(); message = done ? { text: done(result) } : null; }
    catch (e) { message = { text: explain(e), bad: true }; }
    busy = false; look(); paint();
  };

  function paint() {
    const s = reminder.state();
    const time = h("input", { type: "time", id: "rem-time", value: s.time, max: LATEST_TIME, disabled: busy, onChange: (e) => run(() => reminder.setTime(e.target.value), () => (reminder.state().on ? `Saved. You will be reminded at ${reminder.state().time}.` : "Saved.")) });
    const body = !reminder.supported() ? [h("p", { class: "muted small" }, "This browser cannot show reminders. On iPhone and iPad, add the app to the Home Screen first.")]
      : !reminder.signedIn() && !s.on ? [h("p", { class: "muted small" }, "Set up sync and sign in below first: the reminder is sent from your own Supabase project.")]
      : [h("div", { class: "field" }, h("label", { for: "rem-time" }, "Time (your phone's time)"), time),
        s.on ? h("p", { class: "small" }, h("strong", { class: "ok" }, "On. "), `At ${s.time}, unless you have already practised that day (5 cards, a drill, a retold story or a ticked block).`)
          : h("p", { class: "muted small" }, "One notification a day at most, and none once you have practised. Turn it on only on the phone you want reminded."),
        s.on ? h("p", { id: "rem-next", class: status && status.bad ? "bad small" : "small", role: "status" }, status ? status.text : "Checking with your project…") : null,
        s.on ? h("div", { class: "row" },
          h("button", { class: "btn", type: "button", disabled: busy, onClick: () => run(() => reminder.test(), () => "Test sent. It should appear in a few seconds.") }, "Send a test"),
          h("button", { class: "btn ghost", type: "button", disabled: busy, onClick: () => run(() => reminder.turnOff(), (told) => (told ? "Reminder off." : "Off on this phone. Your project could not be reached and will drop this phone the next time it tries.")) }, "Turn off"))
          : h("button", { class: "btn warm", type: "button", disabled: busy, onClick: () => run(() => reminder.turnOn(time.value), () => "Reminder on. Send a test to check it arrives.") }, busy ? "Working…" : "Turn on")];
    mount(card, h("h2", null, "Daily reminder"), body, message ? h("p", { class: message.bad ? "bad small" : "small", role: "status" }, message.text) : null);
  }
  look(); paint();
  return card;
}
