// The home page and the smaller pages. Each page has load, which reads from the
// chain, and draw, which shows it.
import { h, icon, avatar, clock, copy, plural, nameOf, date, short, rings, calm, COLORS } from "./ui.js";
import {
  act, signIn, link, person, endOfDay, isMember, isInvited, myDay, toConfirm,
  circleRings, checkInForm, voteButtons, inviteCard, badgeGrid, stat, missing,
} from "./parts.js";
import { loadCircle } from "./circle.js";
import { read, isAddress } from "./chain.js";
import { wallet, call } from "./wallet.js";
import { ADENA, FAUCET } from "./config.js";

/* Home: a welcome for visitors, and the dashboard for people with a wallet. */

export const home = {
  title: () => wallet.address ? "My circles" : "",
  load: async () => wallet.address ? loadDashboard() : { chain: await read("home").catch(() => null) },
  draw: data => data.me ? drawDashboard(data) : drawWelcome(data.chain),
};

function drawWelcome(chain) {
  return h("div", { class: "welcome" },
    h("section", { class: "hero" },
      h("div", null,
        h("h1", null, "One habit. Your people. ", h("em", null, "One streak.")),
        h("p", null, "Keep a daily habit with friends, family or your team. You confirm each other, and if the group misses a day, everyone loses the streak."),
        h("div", { class: "row" },
          h("button", { class: "main big", type: "button", onclick: signIn }, "Connect wallet"),
          h("a", { class: "button big", href: "#/help" }, "How it works"))),
      example()),
    h("section", null,
      h("h2", null, "Three things a day"),
      h("ol", { class: "three" },
        h("li", null, h("h3", null, "Do your habit"), h("p", null, "Run, read, study, pray, practice. Anything you all want to do daily.")),
        h("li", null, h("h3", null, "Check in"), h("p", null, "Write one line about what you did, before midnight.")),
        h("li", null, h("h3", null, "Confirm your people"), h("p", null, "Say yes to what they did. If something looks fake, dispute it.")))),
    h("section", null,
      h("h2", null, "Fair for everyone"),
      h("div", { class: "grid" },
        tile("Life happens", "Every 7 days in a row earns a shield. It saves one missed day."),
        tile("Your own midnight", "Each circle has its own timezone, and can allow extra hours after midnight."),
        tile("No arguing about it", "The app always shows who missed a day, and why. A vote settles disputes."),
        tile("Nobody can change it", "The rules lock when a circle starts. The streak is on a blockchain, so not even we can edit it."))),
    h("section", null, h("h2", null, "Badges you keep"), badgeGrid([])),
    chain && newCircles(chain),
    h("section", { class: "card center" },
      h("h2", null, "Start in five minutes"),
      setupSteps(),
      h("button", { class: "main big", type: "button", onclick: signIn }, "Connect wallet")));
}

const tile = (title, text) => h("div", { class: "card" }, h("h3", null, title), h("p", null, text));

// example is a streak card that plays through a day.
function example() {
  const names = ["A", "T", "M", "Z"];
  const states = names.map(() => calm() ? "confirmed" : "absent");
  let days = 12;
  const draw = () => h("div", { class: "streak" },
    h("div", { class: "count" }, h("strong", null, String(days)), h("span", null, "days together")),
    rings(states.map((state, i) => ({ state, color: COLORS[i], label: names[i] })), "An example circle. A ring lights up once that person is confirmed."),
    h("p", null, states.every(x => x === "confirmed") ? "Everyone is confirmed. Today counts." : "Example: Morning run"));
  const box = draw();
  if (calm()) return box;

  let step = 0;
  const timer = setInterval(() => {
    if (step > 2 && !box.isConnected) return clearInterval(timer);
    const at = step++ % 12;
    if (at < 8) states[at >> 1] = at % 2 ? "confirmed" : "pending";
    if (at === 7) days++;
    if (at === 11) states.fill("absent");
    // Only change what is different, so that the colors fade.
    const next = draw(), marks = box.querySelectorAll("svg [class]");
    next.querySelectorAll("svg [class]").forEach((node, i) => marks[i].setAttribute("class", node.getAttribute("class")));
    for (const part of ["strong", "p"]) box.querySelector(part).textContent = next.querySelector(part).textContent;
  }, 850);
  return box;
}

function setupSteps() {
  return h("ol", { class: "steps" },
    h("li", null, "Install the free Adena wallet in Chrome on a computer.", link(ADENA, "Get Adena")),
    h("li", null, "Get free test coins. They have no real value.", link(FAUCET, "Get test coins")),
    h("li", null, "Connect, start a circle and invite your people."));
}

/* Dashboard */

async function loadDashboard() {
  const me = await read(`u/${wallet.address}`);
  const circles = (await Promise.all(me.circles.map(c => loadCircle(c.id)))).filter(Boolean);
  const order = ["active", "forming", "ended"];
  circles.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return { me, circles };
}

function drawDashboard({ me, circles }) {
  const mine = circles.filter(isMember);
  const active = mine.filter(c => c.status === "active");
  const tasks = active.flatMap(c => {
    const list = [];
    if (["check", "redo", "yesterday"].includes(myDay(c))) list.push(checkInTask(c));
    const waiting = toConfirm(c);
    if (waiting.length) list.push(confirmTask(c, waiting));
    return list;
  });

  return h("div", null,
    h("div", { class: "page-head" },
      h("h1", null, me.name ? `Hi, ${me.name}` : "Hi there"),
      h("a", { class: "button main", href: "#/new" }, icon("plus"), "New circle")),
    !me.name && mine.length > 0 && nameCard(""),
    circles.filter(isInvited).map(inviteCard),
    active.length > 0 && h("section", null,
      h("h2", null, "To do today"),
      tasks.length ? h("div", { class: "tasks" }, tasks) : allDone(active)),
    h("section", null,
      h("h2", null, "My circles"),
      mine.length ? h("div", { class: "grid" }, mine.map(circleCard)) : noCircles()),
    h("section", null,
      h("h2", null, "My records"),
      records(me)),
    h("section", null, h("h2", null, "My badges"), badgeGrid(me.badges)),
    h("p", { class: "soft" }, "A day goes on your record after the next day ends, so there is time to dispute it."));
}

function allDone(active) {
  return h("div", { class: "card done" }, icon("check"),
    h("div", null, h("strong", null, "All done for now"), h("p", null, "The day ends in ", clock(Math.min(...active.map(endOfDay))), ".")));
}

function records(p) {
  return h("div", { class: "stats" }, stat(p.best, "Longest streak"), stat(p.days, "Check-ins that counted"), stat(p.wins, "Weekly challenges won"));
}

function noCircles() {
  return h("div", { class: "card center" },
    h("h3", null, "Start your first circle"),
    h("p", null, "Pick one habit and invite at least one person. Waiting for an invite? Send your friend your wallet address."),
    h("div", { class: "row" },
      h("a", { class: "button main", href: "#/new" }, "Start a circle"),
      h("button", { type: "button", onclick: () => copy(wallet.address, "Address copied.") }, icon("copy"), "Copy my address")));
}

function checkInTask(c) {
  const why = {
    yesterday: "Yesterday is not safe yet. Check in for it now.",
    redo: "Your check-in was disputed. You can do it again.",
    check: h("span", null, clock(endOfDay(c)), " left"),
  }[myDay(c)];
  return h("div", { class: "card task" },
    h("div", null, h("a", { class: "name", href: `#/c/${c.id}` }, c.habit), h("p", null, why)),
    checkInForm(c));
}

function confirmTask(c, waiting) {
  return h("div", { class: "card task" },
    h("a", { class: "name", href: `#/c/${c.id}` }, `Confirm your people in ${c.habit}`),
    waiting.map(({ m, mark, day }) => h("div", { class: "line" },
      avatar(m, COLORS[c.members.indexOf(m)]),
      h("p", null, person(m), day === "yesterday" ? " yesterday: " : ": ", mark.note),
      voteButtons(c, m, mark, day))));
}

function circleCard(c) {
  const there = c.members.filter(m => m.today?.state === "confirmed").length;
  const state = c.status === "forming" ? "Waiting for someone to join"
    : c.status === "ended" ? "Ended"
    : c.danger ? "Yesterday is not safe yet"
    : c.counts ? "Today counts"
    : `${there} of ${c.members.length} confirmed today`;
  return h("a", { class: `card circle${c.status === "ended" ? " over" : ""}`, href: `#/c/${c.id}` },
    h("h3", null, c.habit),
    h("div", { class: "mini" }, circleRings(c)),
    h("div", { class: "circle-foot" }, h("strong", null, plural(c.streak, "day")), h("span", null, state)));
}

function nameCard(name) {
  const input = h("input", { name: "name", maxlength: 20, required: true, value: name, placeholder: "Your name", "aria-label": "Your name", autocomplete: "nickname" });
  return h("form", {
    class: "card inline-card",
    onsubmit: event => {
      event.preventDefault();
      if (input.value.trim()) act(() => call("SetName", input.value.trim()), "Your name is saved.");
    },
  },
  h("div", null, h("strong", null, "What should your friends call you?"), h("p", null, "Anyone can see this name.")),
  h("div", { class: "inline" }, input, h("button", { class: "main" }, "Save")));
}

/* A person */

export const userPage = {
  title: p => p ? nameOf(p) : "Not found",
  load: async address => isAddress(address) ? read(`u/${address}`) : null,
  draw: p => {
    if (!p) return missing("That wallet address is not right.");
    const circles = p.circles.filter(c => !c.invited);
    return h("div", null,
      h("div", { class: "page-head" },
        h("div", null, h("h1", null, nameOf(p)), p.name && h("p", { class: "soft" }, short(p.address))),
        h("button", { type: "button", onclick: () => copy(p.address, "Address copied.") }, icon("copy"), "Copy address")),
      p.address === wallet.address && nameCard(p.name),
      records(p),
      h("section", null, h("h2", null, "Badges"), badgeGrid(p.badges)),
      h("section", null, h("h2", null, "Circles"), circles.length ? circleLinks(circles) : h("p", { class: "soft" }, "No circles yet.")));
  },
};

/* Leaderboard */

export const topPage = {
  title: () => "Leaderboard",
  load: () => read("home"),
  draw: chain => h("div", null,
    h("div", { class: "page-head" }, h("h1", null, "Leaderboard")),
    h("div", { class: "split" },
      h("section", { class: "card" }, h("h2", null, "Circles"), chain.top.length
        ? h("ol", { class: "board" }, chain.top.map(c => h("li", null, h("a", { href: `#/c/${c.id}` }, c.habit), h("strong", null, plural(Math.max(c.best, c.streak), "day")))))
        : nobody()),
      h("section", { class: "card" }, h("h2", null, "People"), chain.people.length
        ? h("ol", { class: "board" }, chain.people.map(p => h("li", null, person(p), h("span", { class: "soft" }, plural(p.badges, "badge")), h("strong", null, plural(p.best, "day")))))
        : nobody())),
    newCircles(chain),
    h("p", { class: "soft" }, "Just for fun. There are no prizes, because one person can own several wallets.")),
};

const nobody = () => h("p", { class: "soft" }, "Nobody yet. You show up here once your first day is final.");

function newCircles({ newest }) {
  const open = newest.filter(c => c.status !== "ended");
  return open.length > 0 && h("section", null, h("h2", null, "New circles"), circleLinks(open));
}

function circleLinks(list) {
  const state = c => c.status === "active" ? plural(c.streak, "day") : c.status === "forming" ? "Starting" : "Ended";
  return h("ul", { class: "board card" }, list.map(c => h("li", null, h("a", { href: `#/c/${c.id}` }, c.habit), h("strong", null, state(c)))));
}

/* Help */

const QUESTIONS = [
  ["What is a circle?", "A group of 2 to 8 people who share one habit and one streak. You can be in many circles."],
  ["When does a day count?", "When everyone has checked in, and someone else has confirmed each of them. A circle can also choose to let up to three people miss a day."],
  ["What if I forget?", "If your circle has grace time, you can still check in for yesterday for a few hours after midnight. After that, a shield saves the day if you have one. If not, the streak goes back to zero."],
  ["How do I get shields?", "Every 7 days in a row earns one. You can hold two."],
  ["What if someone lies?", "Dispute it and say why. A check-in needs more people for it than against it. The person can check in again, and you can take your dispute back."],
  ["What if only two of us disagree?", "Nobody can break the tie, so the check-in does not count until one of you changes their mind."],
  ["When do I get my badge?", "After the next day ends. That gives your circle time to confirm or dispute. Monday's check-in is final when Tuesday ends."],
  ["Why does it need a wallet?", "Your streak lives on a blockchain, so nobody can edit it, not even us. The wallet is your account, and it asks you before every change."],
  ["Does it cost money?", "No. It runs on a test network, and the coins are free and have no value."],
  ["Who can see my notes?", "Everyone. Anything on a blockchain is public, so do not write private things."],
];

export const helpPage = {
  title: () => "How it works",
  load: async () => ({}),
  draw: () => h("div", { class: "help" },
    h("div", { class: "page-head" }, h("h1", null, "How it works")),
    h("section", { class: "card" }, h("h2", null, "Get started"), setupSteps()),
    h("section", null, h("h2", null, "Questions"), QUESTIONS.map(([q, a]) => h("details", { class: "card" }, h("summary", null, q), h("p", null, a))))),
};
