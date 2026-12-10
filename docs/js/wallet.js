// Talks to the Adena wallet. The wallet asks the person to approve every change.
import { CHAIN, CHAIN_NAME, REALM, RPC } from "./config.js";
import { balance } from "./chain.js";

const KEY = "dont-break-it.address";

export const wallet = { address: remembered(), coins: null };

const listeners = [];
export const onWallet = listener => listeners.push(listener);
const changed = () => listeners.forEach(listener => listener());

// A problem that the page answers with a guide instead of an error message.
export class Missing extends Error {
  constructor(what) {
    super(what);
    this.what = what; // "wallet" or "coins"
  }
}

function remembered() {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}

function setAddress(address) {
  if (address === wallet.address) return;
  wallet.address = address;
  wallet.coins = null;
  try { address ? localStorage.setItem(KEY, address) : localStorage.removeItem(KEY); } catch { /* private window */ }
  changed();
  refreshCoins();
}

export const forget = () => setAddress("");

export async function refreshCoins() {
  const { address } = wallet;
  if (!address) return;
  try {
    const coins = await balance(address);
    if (address !== wallet.address) return;
    wallet.coins = coins;
    changed();
  } catch { /* shown again on the next refresh */ }
}

async function account(adena) {
  const reply = await adena.GetAccount();
  if (reply.status !== "success") throw new Error(explain(reply));
  return reply.data;
}

export async function connect() {
  const adena = window.adena;
  if (!adena) throw new Missing("wallet");
  const reply = await adena.AddEstablish("Don't Break It");
  if (reply.status !== "success" && reply.type !== "ALREADY_CONNECTED") throw new Error(explain(reply));

  let me = await account(adena);
  if (me.chainId !== CHAIN) {
    await adena.AddNetwork({ chainId: CHAIN, chainName: CHAIN_NAME, rpcUrl: RPC });
    await adena.SwitchNetwork(CHAIN);
    me = await account(adena);
    if (me.chainId !== CHAIN) throw new Error(`Please switch Adena to the ${CHAIN_NAME} network, then try again.`);
  }
  setAddress(me.address);
  watch(adena);
}

let watching = false;
function watch(adena) {
  if (watching || !adena.On) return;
  watching = true;
  adena.On("changedAccount", address => { if (typeof address === "string" && address) setAddress(address); });
}

// call runs one of the app's functions.
export async function call(func, ...args) {
  const before = wallet.address;
  await connect();
  if (before && before !== wallet.address) throw new Error("Adena is on a different account now. Look at the page again, then retry.");
  wallet.coins = await balance(wallet.address);
  changed();
  if (wallet.coins < 0.1) throw new Missing("coins");

  const reply = await window.adena.DoContract({
    messages: [{
      type: "/vm.m_call",
      value: { caller: wallet.address, send: "", max_deposit: "", pkg_path: REALM, func, args: args.map(String) },
    }],
    memo: "",
  });
  if (reply.status !== "success") throw new Error(explain(reply));
  refreshCoins();
}

// What the app can say no with.
const REASONS = [
  "that person is already in the circle", "only the founder can invite people", "a circle holds 8 people at most",
  "this circle has ended", "this circle is not active", "you have no open invite to this circle", "you are not in this circle",
  "you joined today, so your first day is tomorrow", "you already checked in today", "you cannot vote on your own check-in",
  "there is no check-in on that day", "there is nothing left for you to confirm", "that is not a valid wallet address",
];

function explain({ type = "", message = "", data }) {
  if (/REJECT/.test(type)) return "You cancelled it in Adena.";
  if (/LOCKED/.test(type)) return "Unlock Adena, then try again.";
  const details = message + JSON.stringify(data ?? "");
  const reason = REASONS.find(text => details.includes(text));
  if (reason) return reason[0].toUpperCase() + reason.slice(1) + ".";
  if (/insufficient/i.test(details)) return "You do not have enough test coins.";
  return "That did not work. " + (message || "Please try again.");
}
