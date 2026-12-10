// The page of one circle.
import { h, icon, avatar, clock, dialog, copy, plural, nameOf, date, COLORS } from "./ui.js";
import {
  change, person, endOfDay, isMember, isInvited, myDay, toConfirm,
  circleRings, checkInForm, voteButtons, inviteCard, rulesList, streakCard, missing,
} from "./parts.js";
import { read, isAddress } from "./chain.js";
import { wallet } from "./wallet.js";

export async function loadCircle(id) {
  const c = await read(`c/${id}`);
  if (c) c.loaded = Date.now();
  return c;
}

export const circlePage = {
  title: c => c ? c.habit : "Not found",
  load: loadCircle,
  draw: c => {
    if (!c) return missing("This circle does not exist.");
    return h("div", null,
      h("div", { class: "page-head" },
        h("h1", null, c.habit),
        h("button", { type: "button", onclick: () => copy(circleUrl(c), "Link copied.") }, icon("copy"), "Copy link")),
      isInvited(c) && inviteCard(c),
      c.status === "forming" && !isInvited(c) && formingCard(c),
      c.status === "ended" && endedCard(c),
      c.status === "active" && h("div", { class: "split" },
        h("div", null,
          streakCard(c),
          c.danger && dangerCard(c),
          isMember(c) && turnCard(c),
          dayCard(c, "today"),
          c.members.some(m => m.yesterday) && dayCard(c, "yesterday")),
        h("div", null, calendarCard(c), challengeCard(c), shieldCard(c), historyCard(c))),
      c.status === "ended" && c.recent && h("div", { class: "split" }, calendarCard(c), historyCard(c)),
      h("div", { class: "split" }, rulesCard(c), peopleCard(c)));
  },
};

const circleUrl = c => `${location.href.split("#")[0]}#/c/${c.id}`;

function formingCard(c) {
  return h("section", { class: "card" },
    h("h2", null, "Waiting for your people"),
    h("p", null, "The streak starts when the first person joins. Send them this invite:"),
    h("div", { class: "row" },
      h("button", { class: "main", type: "button", onclick: () => copy(`Join my circle "${c.habit}" on Don't Break It: ${circleUrl(c)}`, "Invite copied. Paste it in a message.") }, icon("copy"), "Copy invite")));
}

function endedCard(c) {
  return h("section", { class: "card" },
    h("h2", null, "This circle has ended"),
    h("p", null, `Its best streak was ${plural(c.best, "day")}.`));
}

function dangerCard(c) {
  const behind = c.members.filter(m => m.yesterday && m.yesterday.state !== "confirmed");
  const them = { absent: " did not check in", pending: " still has to be confirmed", disputed: " has a disputed check-in" };
  const you = { absent: " did not check in", pending: " still have to be confirmed", disputed: " have a disputed check-in" };
  const grace = c.seconds < c.grace * 3600;
  return h("section", { class: "card warn" },
    h("h2", null, "Yesterday is not safe yet"),
    h("ul", null, behind.map(m => h("li", null, person(m), (m.address === wallet.address ? you : them)[m.yesterday.state]))),
    h("p", null, "Time left to confirm: ", clock(endOfDay(c)), "."),
    grace && h("p", null, "Time left to check in for yesterday: ", clock(c.loaded + (c.grace * 3600 - c.seconds) * 1000), "."));
}

// turnCard says what you have to do today.
function turnCard(c) {
  const state = myDay(c);
  const note = (look, name, title, text) => h("section", { class: `card done ${look}` }, icon(name), h("div", null, h("strong", null, title), h("p", null, text)));
  if (state === "done") return note("", "check", "You are done for today", c.counts ? "Today counts for the whole circle." : "Now the others have to finish.");
  if (state === "wait") return note("wait", "clock", "You checked in", "Ask someone in your circle to confirm it.");
  if (state === "start") return note("wait", "clock", "You start tomorrow", "The others were already going when you joined.");
  const [title, text] = {
    yesterday: ["Save yesterday", "Check in for yesterday first. After that, you can check in for today."],
    redo: ["Your check-in was disputed", "Read why below, then check in again."],
    check: ["Your turn", "Say what you did today. Your circle will see it."],
  }[state];
  return h("section", { class: "card turn" }, h("h2", null, title), h("p", null, text), checkInForm(c));
}

const CHIPS = { absent: "Not yet", pending: "Needs confirming", confirmed: "Confirmed", disputed: "Disputed" };

// dayCard shows how everyone is doing today or did yesterday.
function dayCard(c, day) {
  const here = c.members.filter(m => m[day]);
  const later = c.members.filter(m => !m.today);
  const waiting = toConfirm(c).filter(x => x.day === day);
  const row = m => {
    const mark = m[day];
    return h("li", null,
      avatar(m, COLORS[c.members.indexOf(m)]),
      h("div", { class: "who" },
        h("div", { class: "name-line" }, person(m), h("span", { class: `chip ${mark.state}` }, day === "yesterday" && mark.state === "absent" ? "Missed" : CHIPS[mark.state])),
        mark.note && h("p", null, mark.note),
        mark.votes?.filter(v => !v.yes).map(v => h("p", { class: "bad-text" }, "Disputed by ", nameOf(c.members.find(x => x.address === v.by) || { address: v.by }), `: ${v.reason}`))),
      isMember(c) && mark.note !== undefined && m.address !== wallet.address && voteButtons(c, m, mark, day));
  };
  return h("section", { class: "card" },
    h("div", { class: "card-head" },
      h("h2", null, day === "today" ? "Today" : "Yesterday"),
      waiting.length > 1 && h("button", { class: "small", type: "button", onclick: () => confirmEveryone(c) }, "Confirm everyone")),
    h("ul", { class: "people" }, here.map(row)),
    day === "today" && later.length > 0 && h("p", { class: "soft" }, `Starting tomorrow: ${later.map(nameOf).join(", ")}.`));
}

function confirmEveryone(c) {
  const close = dialog("Confirm everyone?",
    h("p", null, "Only do this if you believe all of these:"),
    h("ul", { class: "rules" }, toConfirm(c).map(({ m, mark, day }) => h("li", null, h("b", null, nameOf(m)), ` (${day}): ${mark.note}`))),
    h("button", { class: "main", type: "button", onclick: () => { close(); change(c, "Everyone is confirmed.", "ConfirmAll"); } }, "Confirm everyone"));
}

function calendarCard(c) {
  const words = { c: "counted", s: "saved", m: "missed" };
  const states = new Map([...c.recent].map((letter, i) => [c.until - c.recent.length + 1 + i, words[letter]]));
  const last = c.status === "ended" ? c.until : c.day;
  const first = last - (last + 3) % 7 - 28; // a Monday, four weeks back
  return h("section", { class: "card" },
    h("h2", null, "Calendar"),
    h("div", { class: "calendar" },
      [..."MTWTFSS"].map(letter => h("span", { class: "head", "aria-hidden": "true" }, letter)),
      Array.from({ length: 35 }, (_, i) => {
        const day = first + i, state = states.get(day) || "";
        return h("span", { class: `day ${state} ${day === c.day ? "today" : ""} ${day > c.day ? "later" : ""}`, title: date(day) + (state && `, ${state}`) }, date(day).split(" ")[1]);
      })),
    h("p", { class: "legend" },
      h("span", null, h("i", { class: "counted" }), "Counted"),
      h("span", null, h("i", { class: "saved" }), "Saved by a shield"),
      h("span", null, h("i", { class: "missed" }), "Missed")));
}

function challengeCard(c) {
  const { name, how, goal, score, wins } = c.challenge;
  const done = Math.min(score, goal);
  return h("section", { class: "card" },
    h("div", { class: "card-head" }, h("h2", null, `This week: ${name}`), done === goal && h("span", { class: "chip confirmed" }, "Won")),
    h("p", null, how),
    h("div", { class: "bar", role: "img", "aria-label": `${done} of ${goal} days` }, Array.from({ length: goal }, (_, i) => h("i", { class: i < done ? "on" : "" }))),
    h("p", { class: "soft" }, `${done} of ${plural(goal, "day")} done. Challenges won: ${wins}.`));
}

function shieldCard(c) {
  const full = c.shields === 2;
  return h("section", { class: "card shields" },
    h("div", null, [0, 1].map(i => h("span", { class: i < c.shields ? "on" : "" }, icon("shield")))),
    h("div", null,
      h("strong", null, plural(c.shields, "shield")),
      h("p", null, full ? "Each one saves a missed day. You cannot hold more." : `${plural(7 - c.streak % 7, "day")} until the next one. It saves a missed day.`)));
}

function historyCard(c) {
  if (!c.missed.length && !c.past.length) return null;
  const span = (from, to) => from === to ? date(from) : `${date(from)} to ${date(to)}`;
  const reasons = people => {
    const by = new Map();
    for (const p of people) by.set(p.why, [...(by.get(p.why) || []), nameOf(p)]);
    return [...by].map(([why, names]) => `${names.join(", ")} ${why}.`).join(" ");
  };
  return h("section", { class: "card" },
    h("h2", null, "History"),
    h("ul", { class: "history" }, [...c.missed].reverse().map(m => h("li", null,
      h("b", null, span(m.day, m.day + m.days - 1)), ` ${reasons(m.people)} `,
      m.shielded ? "A shield saved the streak." : `The streak of ${plural(m.lost, "day")} ended.`))),
    c.past.length > 0 && h("p", { class: "soft" }, `Past streaks: ${c.past.slice(-5).reverse().map(p => plural(p.days, "day")).join(", ")}.`));
}

function rulesCard(c) {
  return h("section", { class: "card" }, h("h2", null, "The rules"), rulesList(c), h("p", { class: "soft" }, "Locked for good. Nobody can change them."));
}

function peopleCard(c) {
  const room = c.members.length + c.invited.length < 8;
  return h("section", { class: "card" },
    h("h2", null, "People"),
    h("ul", { class: "people" },
      c.members.map((m, i) => h("li", null, avatar(m, COLORS[i]), h("div", { class: "who" }, h("div", { class: "name-line" }, person(m), m.address === c.founder && h("span", { class: "chip" }, "Founder"))))),
      c.status !== "ended" && c.invited.map(p => h("li", null, avatar(p, "transparent"), h("div", { class: "who" }, h("div", { class: "name-line" }, person(p), h("span", { class: "chip" }, "Invited")))))),
    c.status !== "ended" && isMember(c) && h("div", { class: "row" },
      c.founder === wallet.address && room && h("button", { type: "button", onclick: () => askInvite(c) }, icon("plus"), "Invite someone"),
      h("button", { class: "plain", type: "button", onclick: () => askLeave(c) }, "Leave this circle")));
}

function askInvite(c) {
  const input = h("input", { name: "friend", required: true, placeholder: "Their wallet address, g1...", "aria-label": "Wallet address", autocomplete: "off", spellcheck: "false" });
  const problem = h("p", { class: "bad-text", role: "alert" });
  const close = dialog("Invite someone",
    h("p", null, "Paste their wallet address. They agree to the rules when they join."),
    h("form", {
      onsubmit: event => {
        event.preventDefault();
        const friend = input.value.trim();
        if (!isAddress(friend)) {
          problem.textContent = "That address is not right. Please copy it again.";
          return;
        }
        close();
        change(c, "Invited. Now send them the link to this page.", "Invite", friend);
      },
    }, input, problem, h("button", { class: "main" }, "Invite")));
}

function askLeave(c) {
  const ends = c.status === "active" && c.members.length === 2;
  const close = dialog("Leave this circle?",
    h("p", null, ends ? "A circle needs two people, so this ends the circle and its streak for good." : c.status === "forming" ? "Nobody has joined yet, so this ends the circle." : "The others carry on without you. You keep your badges."),
    h("div", { class: "row" },
      h("button", { class: "danger", type: "button", onclick: () => { close(); change(c, "You left the circle.", "Leave"); } }, "Leave"),
      h("button", { type: "button", onclick: () => close() }, "Stay")));
}
