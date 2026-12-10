// Pieces that several pages share.
import { h, s, icon, rings, avatar, clock, dialog, toast, celebrate, copy, plural, nameOf, initial, date, COLORS } from "./ui.js";
import { wallet, call, connect, Missing } from "./wallet.js";
import { ADENA, FAUCET } from "./config.js";
import { read } from "./chain.js";

const BADGES = [
  ["first-day", "First day", "Have one check-in count", 1],
  ["one-week", "One week", "Reach 7 check-ins in one streak", 7],
  ["one-month", "One month", "Reach 30 check-ins in one streak", 30],
  ["hundred", "One hundred", "Reach 100 check-ins in one streak", 100],
  ["one-year", "One year", "Reach 365 check-ins in one streak", 365],
  ["comeback", "Comeback", "Lose a streak of 7, then reach 7 again", "M-28.7 -8A25 25 0 1 1 -24 12L-17.5 8.5A17.5 17.5 0 1 0 -19.5 -6L-11 -3.5L-27 10L-37 -9Z"],
  ["big-circle", "Big circle", "Reach 7 in a circle of 5 or more people", "M-8 -25a8 8 0 1 1 16 0a8 8 0 1 1 -16 0M16 -8a8 8 0 1 1 16 0a8 8 0 1 1 -16 0M7 20a8 8 0 1 1 16 0a8 8 0 1 1 -16 0M-23 20a8 8 0 1 1 16 0a8 8 0 1 1 -16 0M-32 -8a8 8 0 1 1 16 0a8 8 0 1 1 -16 0"],
  ["challenger", "Challenger", "Win a weekly challenge", "M0 -32L7.4 -10.2L30.4 -9.9L12 3.9L18.8 25.9L0 12.6L-18.8 25.9L-12 3.9L-30.4 -9.9L-7.4 -10.2Z"],
];

const refresh = () => window.dispatchEvent(new Event("refresh"));

// act runs something that needs the wallet, and tells the person how it goes.
let busy = false;
export async function act(work, done) {
  if (busy) return false;
  busy = true;
  document.body.classList.add("busy");
  try {
    toast("Waiting for Adena. Approve it in the pop-up.", "busy");
    await work();
    toast(done);
    setTimeout(refresh, 3000); // in case the network was a moment behind
    return true;
  } catch (error) {
    toast("");
    if (error instanceof Missing) guide(error.what);
    else toast(error.message || "That did not work. Please try again.", "bad");
    return false;
  } finally {
    busy = false;
    document.body.classList.remove("busy");
    refresh();
  }
}

// change calls the app for a circle, then celebrates if that made the streak grow.
export async function change(c, done, func, ...args) {
  const worked = await act(() => call(func, c.id, ...args), done);
  if (!worked) return false;
  const now = await read(`c/${c.id}`).catch(() => null);
  if (now && now.status === "active" && now.streak > c.streak) celebrate(now.streak);
  return true;
}

export const signIn = () => act(connect, "You are connected.");

// guide helps people who have no wallet or no coins yet.
export function guide(what) {
  if (what === "coins") {
    dialog("Get test coins",
      h("p", null, "Every change costs a tiny bit of test coins. They are free and have no real value."),
      h("ol", { class: "steps" },
        h("li", null, "Copy your wallet address.", h("button", { class: "small", type: "button", onclick: () => copy(wallet.address, "Address copied.") }, icon("copy"), "Copy address")),
        h("li", null, "Paste it in the faucet and ask for coins.", link(FAUCET, "Open the faucet")),
        h("li", null, "Come back here and try again.")));
    return;
  }
  dialog("Get a wallet first",
    h("p", null, "A wallet is your account here. It is free."),
    h("ol", { class: "steps" },
      h("li", null, "Install Adena in Chrome on a computer.", link(ADENA, "Get Adena")),
      h("li", null, "Make a new wallet in Adena. Keep its secret words private, and never type them on a website."),
      h("li", null, "Refresh this page and choose Connect.", h("button", { class: "small", type: "button", onclick: () => location.reload() }, "I have Adena"))),
    h("p", { class: "soft" }, "On a phone? You can look around here, but taking part needs a computer for now."));
}

export function link(href, label) {
  return h("a", { class: "button small", href, target: "_blank", rel: "noopener" }, label);
}

export const person = p => h("a", { href: `#/u/${p.address}` }, p.address === wallet.address ? "You" : nameOf(p));

export const endOfDay = c => c.loaded + (86400 - c.seconds) * 1000;

export const isMember = c => c.members.some(m => m.address === wallet.address);
export const isInvited = c => c.status !== "ended" && c.invited.some(p => p.address === wallet.address);
const founderOf = c => c.members.find(m => m.address === c.founder) || { address: c.founder, name: "" };

// What I can do today in a circle: "yesterday", "start", "check", "redo", "wait" or "done".
export function myDay(c) {
  const me = c.members.find(m => m.address === wallet.address);
  if (!me || c.status !== "active") return "";
  if (me.owes) return "yesterday";
  if (!me.today) return "start";
  return { absent: "check", disputed: "redo", pending: "wait", confirmed: "done" }[me.today.state];
}

// The check-ins of others that I have not voted on.
export function toConfirm(c) {
  if (!isMember(c) || c.status !== "active") return [];
  const list = [];
  for (const day of ["yesterday", "today"]) {
    for (const m of c.members) {
      const mark = m[day];
      if (m.address !== wallet.address && mark?.note !== undefined && !mark.votes.some(v => v.by === wallet.address)) list.push({ m, mark, day });
    }
  }
  return list;
}

export function circleRings(c) {
  const people = c.members.map((m, i) => ({
    color: COLORS[i], label: initial(m), state: c.status === "active" && m.today ? m.today.state : "absent",
  }));
  if (people.length === 1) people.push({ color: COLORS[1], label: "?", state: "absent" });
  const done = people.filter(p => p.state === "confirmed").length;
  return rings(people, `${done} of ${plural(people.length, "person")} confirmed today`);
}

// Notes that people are still typing survive when the page refreshes.
const drafts = new Map();

export function checkInForm(c) {
  const state = myDay(c);
  const input = h("input", {
    name: "note", maxlength: 140, required: true, autocomplete: "off", "aria-label": `What did you do for ${c.habit}?`,
    placeholder: "What did you do?", value: drafts.get(c.id) || "", oninput: () => drafts.set(c.id, input.value),
  });
  const label = { yesterday: "Save yesterday", redo: "Check in again" }[state] || "Check in";
  return h("form", {
    class: "inline",
    onsubmit: async event => {
      event.preventDefault();
      if (!input.value.trim()) return input.focus();
      if (await change(c, "Checked in. Now someone has to confirm it.", "CheckIn", input.value.trim())) drafts.delete(c.id);
    },
  }, input, h("button", { class: "main" }, label));
}

export function voteButtons(c, m, mark, day) {
  const mine = mark.votes.find(v => v.by === wallet.address);
  const yes = label => h("button", { class: mine ? "plain" : "main small", type: "button", onclick: () => change(c, "Confirmed.", "Confirm", m.address, day) }, label);
  const no = h("button", { class: mine ? "plain" : "small", type: "button", onclick: () => askDispute(c, m, day) }, "Dispute");
  if (!mine) return h("div", { class: "votes" }, yes("Confirm"), no);
  return h("div", { class: "votes" }, mine.yes ? no : yes("Take back dispute"));
}

function askDispute(c, m, day) {
  const input = h("input", { name: "reason", required: true, maxlength: 140, placeholder: "What is wrong with it?", "aria-label": "Reason", autocomplete: "off" });
  const close = dialog("Dispute this check-in",
    h("p", null, `This votes against ${nameOf(m)}'s check-in for ${day}. To count, it then needs more people for it than against it.`),
    h("p", null, "They can check in again, and you can take it back."),
    h("form", {
      onsubmit: event => {
        event.preventDefault();
        if (!input.value.trim()) return input.focus();
        close();
        change(c, "Disputed.", "Dispute", m.address, day, input.value.trim());
      },
    }, input, h("button", { class: "main" }, "Dispute it")));
}

export function inviteCard(c) {
  return h("section", { class: "card invite" },
    h("h2", null, "You are invited"),
    h("p", null, person(founderOf(c)), " wants to keep a streak with you: ", h("strong", null, c.habit), "."),
    rulesList(c),
    h("div", { class: "row" },
      h("button", { class: "main", type: "button", onclick: () => change(c, "You joined. Let's go!", "Join") }, "Join and agree"),
      h("button", { type: "button", onclick: () => change(c, "Declined.", "Leave") }, "Decline")));
}

export function rulesList(c) {
  return h("ul", { class: "rules" },
    h("li", null, h("b", null, "Every day: "), `check in before midnight (${c.zone}).`),
    h("li", null, h("b", null, "A day counts when: "), c.misses ? `at most ${plural(c.misses, "person")} missed it, and at least two are confirmed.` : "everyone is confirmed."),
    h("li", null, h("b", null, "Grace time: "), c.grace ? `${plural(c.grace, "hour")} after midnight to check in for the day before.` : "none."),
    h("li", null, h("b", null, "Voting: "), "confirm or dispute until the end of the next day."));
}

export function badgeGrid(earned) {
  return h("ul", { class: "badges" }, BADGES.map(([id, name, how, mark], i) => {
    const got = earned.find(e => e.id === id);
    const art = typeof mark === "number"
      ? s("text", { "text-anchor": "middle", y: 15, "font-size": mark > 99 ? 38 : 44, "font-weight": 700 }, String(mark))
      : s("path", { d: mark });
    return h("li", { class: got ? "got" : "", style: `--c:${COLORS[i]}` },
      s("svg", { viewBox: "-72 -72 144 144", "aria-hidden": "true" }, s("circle", { r: 62 }), art),
      h("strong", null, name),
      h("span", null, got ? `Earned ${date(got.day)}` : how));
  }));
}

export function stat(value, label) {
  return h("div", { class: "stat" }, h("strong", null, String(value)), h("span", null, label));
}

// streakCard is the big dark card of a circle.
export function streakCard(c) {
  const done = c.streak ? (c.streak - 1) % 7 + 1 : 0;
  return h("section", { class: "streak" },
    h("div", { class: "count" }, h("strong", null, String(c.streak)), h("span", null, c.streak === 1 ? "day together" : "days together")),
    circleRings(c),
    h("div", { class: "week", role: "img", "aria-label": `${done} of 7 days to the next shield` }, Array.from({ length: 7 }, (_, i) => h("i", { class: i < done ? "on" : "" }))),
    h("p", { class: "ends" },
      h("span", null, c.shields === 2 ? "You have both shields" : `${done} of 7 days to the next shield`),
      h("span", null, c.counts ? "Today counts. " : "", clock(endOfDay(c)), " left today")));
}

export function missing(text) {
  return h("div", { class: "card center" }, h("h1", null, "Nothing here"), h("p", null, text), h("a", { class: "button main", href: "#/" }, "Go home"));
}
