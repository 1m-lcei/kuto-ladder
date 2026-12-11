// biome-ignore-all lint/style/noNonNullAssertion: Elements are owned by the static HTML/templates.
import "./theme";
import "./menu";
import { calculatePath } from "./rank";
import type { PathStrategy } from "./rank-rules";
import { loadConfig, saveConfig } from "./settings";

const input = document.querySelector<HTMLInputElement>("#rank")!;
const printRank = document.querySelector<HTMLElement>(".print-rank")!;
const form = input.form!;
const supportsHas = CSS.supports("selector(:has(*))");
const select = document.querySelector<HTMLSelectElement>(
  "select[name=strategy]",
)!;
const result = document.querySelector<HTMLElement>("#result")!;
const summary = document.querySelector<HTMLElement>("#path-summary")!;
const rowTemplate = document.querySelector<HTMLTemplateElement>("#path-step")!;
const alertTemplate =
  document.querySelector<HTMLTemplateElement>("#result-alert")!;
let rank: number | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function alert(message: string) {
  summary.textContent = "";
  const fragment = alertTemplate.content.cloneNode(true) as DocumentFragment;
  fragment.querySelector("span")!.textContent = message;
  result.replaceChildren(fragment);
}

function render() {
  try {
    const strategy = select.value as PathStrategy;
    const path = rank === null ? [] : calculatePath(rank, strategy);
    if (!path.length) {
      summary.textContent = "";
      result.replaceChildren();
      return;
    }
    const target = strategy === "target-second" ? 2 : 1;
    let list = result.querySelector("ol");
    if (!list) {
      list = document.createElement("ol");
      list.className = "rank-path";
      // Preserve list semantics in Safari with list-style: none.
      list.setAttribute("role", "list");
    }
    for (let index = 0; index <= path.length; index++) {
      const step = path[index];
      const current = step?.currentRank ?? target;
      const tone =
        index < 6
          ? "primary"
          : path.length >= 11 && index < 11
            ? "secondary"
            : "";
      const key = `${current}:${step?.nextRankRange.join(",") ?? ""}:${tone}`;
      const existing = list.children[index] as HTMLLIElement | undefined;
      if (existing?.dataset.step === key) continue;
      const fragment = rowTemplate.content.cloneNode(true) as DocumentFragment;
      const row = fragment.querySelector("li")!;
      row.dataset.step = key;
      row.dataset.content = index === 0 ? "📌" : String(index);
      if (tone) row.classList.add(tone);
      fragment.querySelector(".rank-number")!.textContent = `${current}位`;
      const range = fragment.querySelector(".rank-range")!;
      if (step) {
        const [max, min] = step.nextRankRange;
        range.append(`${max === min ? `${max}位` : `${min}位 〜 ${max}位`})`);
      } else range.remove();
      if (existing) existing.replaceWith(fragment);
      else list.append(fragment);
    }
    while (list.children.length > path.length + 1)
      list.lastElementChild!.remove();
    if (!list.isConnected) result.replaceChildren(list);
    const message = `${rank}位から${target}位まで${path.length}戦`;
    if (summary.textContent !== message) summary.textContent = message;
  } catch (error) {
    alert(`エラー: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function cancelParse() {
  clearTimeout(timer);
  timer = undefined;
}
function parseRank() {
  cancelParse();
  rank = input.validity.valid ? Number(input.value.normalize("NFKC")) : null;
  printRank.textContent = rank === null ? "—" : String(rank);
  render();
}
function schedule() {
  if (form.classList.contains("composing")) return;
  if (!supportsHas) {
    form.classList.toggle(
      "invalid-rank",
      !!input.value && !input.validity.valid,
    );
  }
  clearTimeout(timer);
  timer = setTimeout(parseRank, 200);
}
input.addEventListener("input", schedule);
input.addEventListener("compositionstart", () => {
  form.classList.add("composing");
  cancelParse();
});
input.addEventListener("compositionend", () => {
  form.classList.remove("composing");
  schedule();
});
let restoreRankFocus = false;
window.addEventListener("beforeprint", () => {
  restoreRankFocus = document.activeElement === input;
  // Composition cancels pending input, so the printed rank and path stay paired.
  if (timer !== undefined) parseRank();
});
window.addEventListener("afterprint", () => {
  // Firefox can blur the text field when entering print media.
  if (restoreRankFocus && document.activeElement === document.body)
    input.focus({ preventScroll: true });
  restoreRankFocus = false;
});
select.value = loadConfig().strategy ?? "efficient";
select.addEventListener("change", () => {
  render();
  saveConfig({ strategy: select.value as PathStrategy });
});
form.addEventListener("submit", (event) => event.preventDefault());
input.disabled = false;
select.disabled = false;
// Browsers can restore control values after the module runs, without an input event.
window.addEventListener("pageshow", () => {
  if (timer === undefined) schedule();
});
