import "./theme";
import { isMenuActive } from "./menu";
import { calculatePath } from "./rank";
import type { PathStrategy } from "./rank-rules";
import { loadConfig, saveConfig } from "./settings";

const input = document.querySelector<HTMLInputElement>("#rank")!;
const quickMode = document.querySelector<HTMLInputElement>("#input-mode")!;
const rankLabel = document.querySelector<HTMLLabelElement>("label[for=rank]")!;
const rankHint = document.querySelector<HTMLElement>("#rank-hint")!;
const quickEntry = document.querySelector<HTMLElement>("#quick-entry")!;
const quickRank = document.querySelector<HTMLOutputElement>("#quick-rank")!;
const [tens, ones] = quickRank.querySelectorAll("span");
const keys = document.querySelector<HTMLElement>("#quick-keys")!;
const digitButtons = Array.from(keys.querySelectorAll("button"));
const backspace = document.querySelector<HTMLButtonElement>("#backspace")!;
const printRank = document.querySelector<HTMLElement>(".print-rank")!;
const form = input.form!;
const select = document.querySelector<HTMLSelectElement>(
  "select[name=strategy]",
)!;
const result = document.querySelector<HTMLElement>("#result")!;
// Keep unchanged rows available while the first digit of a new pair is pending.
const list = document.createElement("ol");
list.className = "rank-path";
// Preserve list semantics in Safari with list-style: none.
list.setAttribute("role", "list");
const summary = document.querySelector<HTMLElement>("#path-summary")!;
const rowTemplate = document.querySelector<HTMLTemplateElement>("#path-step")!;
const alertTemplate =
  document.querySelector<HTMLTemplateElement>("#result-alert")!;
let rank: number | null = null;
let digits = "";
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
function setRank(value: number | null) {
  rank = value;
  printRank.textContent = rank === null ? "—" : String(rank);
  render();
}
function readRank() {
  return input.validity.valid ? Number(input.value.normalize("NFKC")) : null;
}
function showRankError(invalid: boolean) {
  input.ariaInvalid = String(invalid);
  rankHint.hidden = !invalid;
}
function parseRank() {
  cancelParse();
  showRankError(input.validity.patternMismatch);
  setRank(readRank());
}
function schedule() {
  if (input.hidden || form.classList.contains("composing")) return;
  // Clear corrections immediately, but wait for a pause before reporting errors.
  if (!rankHint.hidden && !input.validity.patternMismatch) showRankError(false);
  clearTimeout(timer);
  timer = setTimeout(parseRank, 200);
}
input.addEventListener("input", schedule);
input.addEventListener("compositionstart", () => {
  form.classList.add("composing");
  cancelParse();
  showRankError(false);
});
input.addEventListener("compositionend", () => {
  form.classList.remove("composing");
  schedule();
});

function showDigits(value: string) {
  digits = value;
  const current = value.length === 2 ? Number(value) : null;
  tens.hidden = current !== null && current < 10;
  tens.textContent = tens.hidden ? "" : (value[0] ?? "");
  ones.textContent = value[1] ?? "";
  backspace.ariaDisabled = String(!value);
  for (const key of digitButtons) {
    // Keep keyboard focus on 0 even when it can't be the next digit.
    key.ariaDisabled = String(value === "0" && Number(key.textContent) < 2);
  }
  setRank(current);
}

keys.addEventListener("click", (event) => {
  const key = event.target;
  if (!(key instanceof HTMLButtonElement) || key.ariaDisabled === "true")
    return;
  // A completed pair is replaced by the next pair, without a clear step.
  showDigits((digits.length === 1 ? digits : "") + key.textContent);
  if (rank !== null) input.value = String(rank);
});
backspace.addEventListener("click", () => {
  if (digits) showDigits(digits.slice(0, -1));
});

document.addEventListener("keydown", (event) => {
  if (
    !quickMode.checked ||
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;

  // Use the character so Num Lock off keeps the keypad's navigation keys.
  const { key, target } = event;
  const button =
    key === "Backspace" && !event.shiftKey
      ? backspace
      : digitButtons.find((digit) => digit.textContent === key);
  if (!button || isMenuActive()) return;
  if (
    target instanceof HTMLElement &&
    target !== quickMode &&
    (target.isContentEditable || target.closest("input, textarea, select"))
  )
    return;

  event.preventDefault();
  button.click();
});

function setQuickMode(quick: boolean) {
  cancelParse();
  const current =
    quick && !form.classList.contains("composing") ? readRank() : rank;
  form.classList.remove("composing");
  input.hidden = quick;
  input.disabled = quick;
  showRankError(false);
  quickEntry.hidden = !quick;
  keys.hidden = !quick;
  rankLabel.htmlFor = quick ? quickRank.id : input.id;
  if (quick) {
    showDigits(
      current !== null && current < 100 ? String(current).padStart(2, "0") : "",
    );
  } else {
    schedule();
  }
}
quickMode.addEventListener("change", () => {
  setQuickMode(quickMode.checked);
  saveConfig({ inputMode: quickMode.checked ? "quick" : "normal" });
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
const config = loadConfig();
select.value = config.strategy ?? "efficient";
select.addEventListener("change", () => {
  render();
  saveConfig({ strategy: select.value as PathStrategy });
});
form.addEventListener("submit", (event) => event.preventDefault());
input.disabled = false;
select.disabled = false;
quickMode.checked = config.inputMode === "quick";
if (quickMode.checked) setQuickMode(true);
quickMode.closest("label")!.hidden = false;
// Browsers can restore control values after the module runs, without an input event.
window.addEventListener("pageshow", () => {
  if (timer === undefined) schedule();
});
