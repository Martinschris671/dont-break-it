// Decides which page to show, and keeps it fresh.
import { h, icon, copy, dialog, nameOf, short } from "./ui.js";
import { wallet, onWallet, refreshCoins, forget } from "./wallet.js";
import { guide, signIn, missing } from "./parts.js";
import { read } from "./chain.js";
import { home, userPage, topPage, helpPage } from "./pages.js";
import { circlePage } from "./circle.js";
import { newPage } from "./new.js";

const ROUTES = [
  [/^\/?$/, home, "home"],
  [/^\/new$/, newPage, "new"],
  [/^\/top$/, topPage, "top"],
  [/^\/help$/, helpPage, "help"],
  [/^\/c\/(\d+)$/, circlePage, ""],
  [/^\/u\/(\w+)$/, userPage, ""],
  [/^/, { title: () => "Not found", load: async () => null, draw: () => missing("This page does not exist.") }, ""],
];

const TABS = [["home", "#/", "home", "Home"], ["new", "#/new", "plus", "New"], ["top", "#/top", "cup", "Leaders"], ["help", "#/help", "help", "Help"]];

const main = document.getElementById("main");

let turn = 0;   // the newest request wins
let shown = ""; // the page on screen
let facts = ""; // what it was drawn from

// show draws the page in the address bar. Without fresh, it does not disturb someone who is typing.
async function show(fresh) {
  const mine = ++turn;
  const path = location.hash.slice(1);
  const [pattern, page, tab] = ROUTES.find(([pattern]) => pattern.test(path));
  const here = `${path} ${wallet.address}`;
  const arriving = here !== shown;
  if (arriving) {
    mark(tab);
    main.replaceChildren(h("div", { class: "loading", role: "status", "aria-label": "Loading" }, h("i"), h("i"), h("i")));
    scrollTo(0, 0);
  }
  try {
    const data = await page.load(path.match(pattern)[1]);
    if (mine !== turn) return;
    // The clock moves on, but that is not news.
    const now = JSON.stringify(data, (key, value) => key === "loaded" || key === "seconds" ? undefined : value);
    if (!arriving && (now === facts || (!fresh && typing()))) return;
    main.replaceChildren(page.draw(data));
    const title = page.title(data);
    document.title = title ? `${title} - Don't Break It` : "Don't Break It";
    if (arriving && shown) main.focus({ preventScroll: true });
    shown = here;
    facts = now;
  } catch (error) {
    if (mine !== turn || !arriving) return;
    shown = "";
    main.replaceChildren(h("div", { class: "card center" },
      h("h1", null, "Could not load this"),
      h("p", null, error.message),
      h("button", { class: "main", type: "button", onclick: () => show(true) }, "Try again")));
  }
}

function typing() {
  const on = document.activeElement;
  return Boolean(document.querySelector("dialog[open]") || (main.contains(on) && on.matches("input, select") && on.value));
}

function mark(tab) {
  for (const a of document.querySelectorAll("[data-nav]")) {
    if (a.dataset.nav === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

/* The wallet button */

let me = null;

async function loadMe() {
  const { address } = wallet;
  if (!address) return;
  const found = await read(`u/${address}`).catch(() => null);
  if (address !== wallet.address) return;
  me = found;
  drawAccount();
}

function drawAccount() {
  const box = document.getElementById("account");
  if (!wallet.address) return box.replaceChildren(h("button", { class: "main", type: "button", onclick: signIn }, "Connect"));
  const name = me?.address === wallet.address ? nameOf(me) : short(wallet.address);
  const { coins } = wallet;
  box.replaceChildren(h("button", { class: "account", type: "button", onclick: openAccount },
    h("b", null, name),
    coins !== null && h("span", { class: coins < 1 ? "low" : "" }, `${coins < 10 ? coins.toFixed(1) : Math.floor(coins)} coins`)));
}

function openAccount() {
  const close = dialog("Your wallet",
    h("p", { class: "code" }, wallet.address),
    wallet.coins !== null && h("p", null, `You have ${wallet.coins.toFixed(2)} test coins.`),
    h("div", { class: "menu" },
      h("button", { type: "button", onclick: () => copy(wallet.address, "Address copied.") }, icon("copy"), "Copy my address"),
      h("a", { class: "button", href: `#/u/${wallet.address}`, onclick: () => close() }, "My page and name"),
      h("button", { type: "button", onclick: () => { close(); guide("coins"); } }, "Get test coins"),
      h("button", { type: "button", onclick: () => { close(); forget(); } }, "Sign out")));
}

/* Start */

document.querySelector(".tabs").append(...TABS.map(([id, href, look, label]) => h("a", { href, "data-nav": id }, icon(look), label)));

document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault();
  main.focus();
});
addEventListener("hashchange", () => show(true));
addEventListener("refresh", () => { show(true); loadMe(); });
addEventListener("focus", () => show(false));
setInterval(() => { if (!document.hidden && !document.body.classList.contains("busy")) show(false); }, 20000);

onWallet(() => {
  drawAccount();
  if (shown.endsWith(` ${wallet.address}`)) return;
  loadMe();
  show(true);
});

drawAccount();
refreshCoins();
loadMe();
show(true);
