// Reads the app's data from the chain. Nothing here needs a wallet.
import { REALM, RPC } from "./config.js";

const encode = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const decode = data => new TextDecoder().decode(Uint8Array.from(atob(data), c => c.charCodeAt(0)));

async function post(path, data) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12000);
  try {
    const reply = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: "1", method: "abci_query", params: [path, encode(data), "0", false] }),
      signal: stop.signal,
    });
    return await reply.json();
  } finally {
    clearTimeout(timer);
  }
}

async function query(path, data) {
  for (let attempt = 1; ; attempt++) {
    try {
      const { result } = await post(path, data);
      const { Data, Error: failure } = result.response.ResponseBase;
      if (failure) throw new Error("The chain refused the request.");
      return decode(Data || "");
    } catch (error) {
      if (attempt === 3) throw new Error("The network is not answering. Check your internet and try again.");
      await new Promise(done => setTimeout(done, 600 * attempt));
    }
  }
}

// read returns one of the app's data pages, or null if it does not exist.
export async function read(page) {
  const data = JSON.parse(await query("vm/qrender", `${REALM}:data/${page}`));
  return data.error ? null : data;
}

// balance returns someone's coins in GNOT.
export async function balance(address) {
  const coins = (await query(`bank/balances/${address}`, "")).match(/(\d+)ugnot/);
  return coins ? Number(coins[1]) / 1e6 : 0;
}

// isAddress checks a wallet address, and its checksum, so that typing mistakes are caught.
export function isAddress(text) {
  if (!/^g1[02-9ac-hj-np-z]{38}$/.test(text)) return false;
  const letters = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  const codes = [...text.slice(2)].map(c => letters.indexOf(c));
  let sum = 1;
  for (const code of [3, 0, 7, ...codes]) {
    const high = sum >>> 25;
    sum = ((sum & 0x1ffffff) << 5) ^ code;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => {
      if ((high >>> i) & 1) sum ^= g;
    });
  }
  return sum >>> 0 === 1;
}
