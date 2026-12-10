// The page that starts a circle.
import { h, icon, copy, plural } from "./ui.js";
import { act, rulesList } from "./parts.js";
import { read, isAddress } from "./chain.js";
import { wallet, call } from "./wallet.js";
import { ADENA } from "./config.js";

// What someone has filled in so far. It survives looking at another page.
let draft = null;

const IDEAS = ["Read 10 pages", "Exercise for 20 minutes", "Study for an hour", "Pray together", "No junk food"];

const MISSES = [
  [0, "All or nothing", "Everyone has to show up every day."],
  [1, "One can miss", "A day still counts if one person misses it."],
  [2, "Two can miss", "Good for bigger groups."],
  [3, "Three can miss", "The most relaxed."],
];

const GRACE = [
  [0, "None", "Midnight is the end."],
  [3, "3 hours", "Good for night owls."],
  [12, "12 hours", "Until noon the next day."],
];

// Minutes ahead of UTC.
const ZONES = [-720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0, 60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 525, 540, 570, 600, 630, 660, 720, 765, 780, 840];

function zoneName(minutes) {
  if (!minutes) return "UTC";
  const size = Math.abs(minutes), rest = size % 60;
  return `UTC${minutes < 0 ? "-" : "+"}${Math.floor(size / 60)}${rest ? ":" + rest : ""}`;
}

function localZone() {
  const here = -new Date().getTimezoneOffset();
  return ZONES.includes(here) ? here : 0;
}

export const newPage = {
  title: () => "New circle",
  load: async () => ({}),
  draw: () => {
    draft ||= { habit: "", friends: [""], zone: localZone(), grace: 3, misses: 0 };
    const summary = h("div", { class: "card" });
    const friends = h("div", { class: "friends" });

    const update = () => {
      const people = draft.friends.filter(text => text.trim()).length + 1;
      summary.replaceChildren(
        h("h2", null, "What everyone agrees to"),
        h("p", null, h("strong", null, draft.habit.trim() || "Your habit"), `, every day, with ${plural(Math.max(2, people), "person")}.`),
        rulesList({ zone: zoneName(draft.zone), misses: draft.misses, grace: draft.grace }),
        h("p", { class: "soft" }, "These rules lock once you start."));
    };

    const addFriend = () => {
      draft.friends.push("");
      drawFriends();
      [...friends.querySelectorAll("input")].at(-1).focus();
    };

    const drawFriends = () => friends.replaceChildren(
      ...draft.friends.map(friendRow),
      draft.friends.length < 7 ? h("button", { class: "small", type: "button", onclick: addFriend }, icon("plus"), "Add another person") : "");

    const friendRow = (value, i) => {
      const problem = h("p", { class: "bad-text", role: "alert" });
      const input = h("input", {
        value, required: i === 0, placeholder: "g1...", "aria-label": `Wallet address of person ${i + 1}`, autocomplete: "off", spellcheck: "false",
        oninput: () => { draft.friends[i] = input.value; problem.textContent = ""; update(); },
        onchange: () => input.fine(),
      });
      input.fine = () => {
        problem.textContent = trouble(input.value.trim());
        return !problem.textContent;
      };
      const remove = () => { draft.friends.splice(i, 1); drawFriends(); update(); };
      return h("div", null,
        h("div", { class: "inline" }, input, draft.friends.length > 1 && h("button", { class: "plain round", type: "button", "aria-label": "Remove this person", onclick: remove }, icon("close"))),
        problem);
    };

    const choose = (name, options) => h("div", { class: "choices" }, options.map(([value, title, text]) => h("label", null,
      h("input", { type: "radio", name, checked: draft[name] === value, onchange: () => { draft[name] = value; update(); } }),
      h("span", null, h("b", null, title), text))));

    const habit = h("input", { id: "habit", value: draft.habit, maxlength: 60, required: true, placeholder: "For example: Read 10 pages", autocomplete: "off", oninput: () => { draft.habit = habit.value; update(); } });
    const zone = h("select", { id: "zone", onchange: () => { draft.zone = Number(zone.value); update(); } },
      ZONES.map(z => h("option", { value: z, selected: z === draft.zone }, zoneName(z) + (z === localZone() ? " (your time)" : ""))));

    const submit = event => {
      event.preventDefault();
      if (!draft.habit.trim()) return habit.focus();
      const wrong = [...friends.querySelectorAll("input")].filter(input => !input.fine());
      if (wrong.length) return wrong[0].focus();
      create();
    };

    drawFriends();
    update();
    return h("div", null,
      h("div", { class: "page-head" }, h("h1", null, "Start a circle")),
      h("form", { class: "split", onsubmit: submit },
        h("div", null,
          h("section", { class: "card" },
            h("label", { class: "label", for: "habit" }, "What will you do every day?"),
            habit,
            h("div", { class: "ideas" }, IDEAS.map(text => h("button", { class: "small", type: "button", onclick: () => { habit.value = draft.habit = text; update(); } }, text)))),
          h("section", { class: "card" },
            h("h2", { class: "label" }, "Who is in?"),
            h("p", null, "Paste their wallet addresses, up to 7 people."),
            friends,
            h("p", { class: "soft" }, "No address yet? ", h("button", { class: "plain", type: "button", onclick: askFriend }, "Copy a message that asks for it"))),
          h("section", { class: "card" },
            h("h2", { class: "label" }, "How strict?"),
            choose("misses", MISSES),
            h("p", { class: "soft" }, "At least two people always have to show up.")),
          h("section", { class: "card" },
            h("h2", { class: "label" }, "Extra time after midnight?"),
            choose("grace", GRACE),
            h("label", { class: "label", for: "zone" }, "Which timezone?"),
            zone)),
        h("div", { class: "sticky" }, summary, h("button", { class: "main big wide" }, "Start the circle"))));
  },
};

function trouble(address) {
  if (!address) return "";
  if (!isAddress(address)) return "That address is not right. Please copy it again.";
  if (address === wallet.address) return "That is your own address. You are already in.";
  if (draft.friends.filter(text => text.trim() === address).length > 1) return "You added this person twice.";
  return "";
}

function askFriend() {
  const site = location.href.split("#")[0];
  copy(`I want to keep a daily habit with you on Don't Break It (${site}). Please install the Adena wallet from ${ADENA} and send me your wallet address. It starts with g1.`, "Message copied. Send it to your friend.");
}

const myCircles = async () => wallet.address ? (await read(`u/${wallet.address}`)).circles.filter(c => !c.invited).map(c => c.id) : [];

async function create() {
  const friends = draft.friends.map(text => text.trim()).filter(Boolean).join(",");
  const timezone = zoneName(draft.zone).slice(3) || "0";
  let before = [];
  const worked = await act(async () => {
    before = await myCircles();
    await call("NewCircle", draft.habit.trim(), friends, timezone, draft.grace, draft.misses);
  }, "Your circle is ready. Now send your friends the invite.");
  if (!worked) return;

  draft = null;
  // Open it: it is the circle on my list that was not there before.
  for (let i = 0; i < 8; i++) {
    const made = (await myCircles().catch(() => [])).find(id => !before.includes(id));
    if (made) {
      location.hash = `#/c/${made}`;
      return;
    }
    await new Promise(done => setTimeout(done, 1000));
  }
  location.hash = "#/";
}
