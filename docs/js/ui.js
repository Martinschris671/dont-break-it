// Small building blocks for the pages. Text always goes in as text, never as HTML.

export function h(tag, props, ...children) {
  return build(document.createElement(tag), props, children);
}

export function s(tag, props, ...children) {
  return build(document.createElementNS("http://www.w3.org/2000/svg", tag), props, children);
}

function build(node, props, children) {
  for (const [name, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "style") node.style.cssText = value;
    else if (name === "value") node.value = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false));
  return node;
}

export const COLORS = ["#5fd3a4", "#f2c66d", "#7cb8f2", "#f2938c", "#b79cf2", "#8fe0e6", "#d8e072", "#f2a8d4"];

export const plural = (n, unit) => `${n} ${n === 1 ? unit : unit === "person" ? "people" : unit + "s"}`;
export const short = address => `${address.slice(0, 6)}...${address.slice(-4)}`;
export const nameOf = person => person.name || short(person.address);
export const initial = person => (person.name || person.address.slice(2)).slice(0, 1).toUpperCase();
export const date = day => new Date(day * 864e5).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const ICONS = {
  home: "M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4Z",
  plus: "M12 5v14M5 12h14",
  cup: "M8 4h8v6a4 4 0 0 1-8 0ZM8 5.5H4.5c0 3 1.5 4.5 3.7 4.7M16 5.5h3.5c0 3-1.5 4.5-3.7 4.7M12 14v3.5M8.5 20h7",
  help: "M9.5 9.5a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.1.9-1.1 1.7M12 16.6v.1M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  shield: "M12 3.5 5 6v5.5c0 4 2.8 7 7 9 4.2-2 7-5 7-9V6Z",
  copy: "M9 9h10v10H9ZM15 9V5H5v10h4",
  close: "m6 6 12 12M18 6 6 18",
  clock: "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 7.5V12l3 2",
};

export const icon = name => s("svg", { class: "icon", viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d: ICONS[name] }));

// rings draws people as linked rings. Each one lights up as that person's day is done.
// A person is { color, state, label }, and state is absent, pending, confirmed or disputed.
export function rings(people, alt) {
  const R = 50, STEP = 82, PAD = 60;
  const width = PAD * 2 + STEP * (people.length - 1);
  const turn = Math.acos(STEP / 2 / R);
  const arc = (x, from, to) => {
    const at = angle => `${(x + R * Math.cos(angle)).toFixed(2)} ${(PAD + R * Math.sin(angle)).toFixed(2)}`;
    return `M${at(from)}A${R} ${R} 0 0 1 ${at(to)}`;
  };
  const x = i => PAD + STEP * i;
  const look = p => ({ class: `ring ${p.state}`, style: `--c:${p.color}` });
  const svg = s("svg", { class: "rings", viewBox: `0 0 ${width} ${PAD * 2}`, role: "img", "aria-label": alt, style: `--n:${people.length}` });
  people.forEach((p, i) => svg.append(s("circle", { ...look(p), cx: x(i), cy: PAD, r: R })));
  // Where two rings cross, the left one passes over at the top and the right one at the bottom.
  for (let i = 0; i + 1 < people.length; i++) {
    const top = -turn, bottom = Math.PI - turn;
    svg.append(
      s("path", { class: "gap", d: arc(x(i), top - .2, top + .2) }),
      s("path", { ...look(people[i]), d: arc(x(i), top - .32, top + .32) }),
      s("path", { class: "gap", d: arc(x(i + 1), bottom - .2, bottom + .2) }),
      s("path", { ...look(people[i + 1]), d: arc(x(i + 1), bottom - .32, bottom + .32) }),
    );
  }
  people.forEach((p, i) => svg.append(s("text", { class: p.state, x: x(i), y: PAD + 10 }, p.label)));
  return svg;
}

export function avatar(person, color) {
  return h("span", { class: "avatar", style: `--c:${color}`, "aria-hidden": "true" }, initial(person));
}

// clock shows the time left until a moment, and keeps itself up to date.
export function clock(end) {
  return h("span", { class: "clock", "data-end": end }, timeLeft(end));
}

function timeLeft(end) {
  const minutes = Math.max(0, Math.ceil((end - Date.now()) / 60000));
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return rest ? `${plural(hours, "hour")} ${rest} min` : plural(hours, "hour");
}

setInterval(() => {
  for (const node of document.querySelectorAll("[data-end]")) node.textContent = timeLeft(Number(node.dataset.end));
}, 5000);

let toastTimer;
export function toast(text, kind = "") {
  const box = document.getElementById("toast");
  clearTimeout(toastTimer);
  box.replaceChildren(text ? h("div", { class: `toast ${kind}` }, kind === "busy" && h("i", { class: "spinner" }), text) : "");
  if (text && kind !== "busy") toastTimer = setTimeout(() => box.replaceChildren(), kind === "bad" ? 8000 : 5000);
}

export function dialog(title, ...content) {
  const close = () => box.close();
  const box = h("dialog", { "aria-label": title },
    h("div", { class: "dialog-head" },
      h("h2", null, title),
      h("button", { class: "plain round", type: "button", "aria-label": "Close", onclick: close }, icon("close"))),
    ...content);
  box.addEventListener("click", event => { if (event.target === box) close(); });
  box.addEventListener("close", () => box.remove());
  document.body.append(box);
  box.showModal();
  box.querySelector("input")?.focus();
  return close;
}

export async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    dialog("Copy this", h("p", { class: "code" }, text));
  }
}

// celebrate marks a streak that just grew.
export function celebrate(days) {
  const layer = h("div", { class: "party", role: "status" },
    h("div", { class: "party-card" }, h("strong", null, String(days)), h("span", null, days === 1 ? "day together" : "days together")));
  document.body.append(layer);
  if (!calm()) {
    for (let i = 0; i < 28; i++) {
      const bit = h("i", { style: `--c:${COLORS[i % COLORS.length]}` });
      layer.append(bit);
      const angle = (i / 28) * 2 * Math.PI, far = 140 + Math.random() * 190;
      bit.animate([
        { transform: "translate(-50%,-50%) scale(.3)", opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * far}px), calc(-50% + ${Math.sin(angle) * far}px)) scale(1)`, opacity: 0 },
      ], { duration: 1200 + Math.random() * 600, easing: "cubic-bezier(.15,.8,.3,1)", fill: "forwards" });
    }
  }
  layer.addEventListener("click", () => layer.remove());
  setTimeout(() => layer.remove(), 2600);
}
