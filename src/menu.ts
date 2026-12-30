const trigger = document.querySelector<HTMLButtonElement>("#menu-trigger")!;
const menu = document.querySelector<HTMLElement>("#header-menu")!;
const aboutTrigger =
  document.querySelector<HTMLButtonElement>("#about-trigger")!;
const about = document.querySelector<HTMLDialogElement>("#about-dialog")!;

export function isMenuActive() {
  return (
    about.open ||
    menu.matches(":focus-within") ||
    (menu.hasAttribute("popover") && menu.matches(":popover-open"))
  );
}

const printAbout = about
  .querySelector("section")!
  .cloneNode(true) as HTMLElement;
printAbout.classList.add("print-about");
printAbout.querySelector("#about-title")!.removeAttribute("id");
const printDescription = printAbout.querySelector(".about-description")!;
printDescription.removeAttribute("autofocus");
printDescription.removeAttribute("tabindex");
for (const decoration of printAbout.querySelectorAll("img, svg, hr")) {
  decoration.remove();
}
document.querySelector("#result")!.after(printAbout);

const supportsHas = CSS.supports("selector(:has(*))");
aboutTrigger.addEventListener("click", () => {
  about.showModal();
  if (!supportsHas) document.documentElement.classList.add("about-open");
});
about.addEventListener("close", () => {
  if (!supportsHas) document.documentElement.classList.remove("about-open");
  (trigger.hidden ? aboutTrigger : trigger).focus();
});
if (!("closedBy" in HTMLDialogElement.prototype)) {
  const onBackdrop = (event: PointerEvent) => {
    if (event.target !== about) return false;
    const rect = about.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };
  let backdropPointer: number | undefined;
  about.addEventListener("pointerdown", (event) => {
    backdropPointer =
      event.button === 0 && onBackdrop(event) ? event.pointerId : undefined;
  });
  about.addEventListener("pointercancel", () => {
    backdropPointer = undefined;
  });
  about.addEventListener("pointerup", (event) => {
    if (event.pointerId !== backdropPointer) return;
    backdropPointer = undefined;
    if (onBackdrop(event)) about.close();
  });
}

if ("showPopover" in HTMLElement.prototype) {
  trigger.hidden = false;
  // An open popover can follow its trigger offscreen and still receive Tab.
  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && menu.matches(":popover-open")) {
      menu.hidePopover();
    }
  });
  menu.addEventListener("toggle", () => {
    if (menu.matches(":popover-open")) visibility.observe(trigger);
    else visibility.disconnect();
  });
  document.addEventListener("focusin", ({ target }) => {
    if (
      target instanceof Node &&
      !trigger.contains(target) &&
      !menu.contains(target) &&
      menu.matches(":popover-open")
    ) {
      menu.hidePopover();
    }
  });
  if (!CSS.supports("position-area", "bottom span-left")) {
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      const { width, height } = menu.getBoundingClientRect();
      const viewport = document.documentElement;
      menu.style.top = `${Math.max(0, Math.min(rect.bottom, viewport.clientHeight - height))}px`;
      menu.style.left = `${Math.max(0, Math.min(rect.right - width, viewport.clientWidth - width))}px`;
    };
    menu.addEventListener("toggle", (event) => {
      if ((event as ToggleEvent).newState === "open") {
        position();
        window.addEventListener("resize", position);
        window.addEventListener("scroll", position, true);
      } else {
        window.removeEventListener("resize", position);
        window.removeEventListener("scroll", position, true);
      }
    });
  }
} else {
  menu.removeAttribute("popover");
  menu.classList.add("menu-inline");
}
