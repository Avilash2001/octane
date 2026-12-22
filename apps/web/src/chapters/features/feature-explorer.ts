/**
 * Shows the feature explorer one group at a time (spec #63, story 30). The
 * markup is FeatureExplorer.astro's and GroupSwitcher.astro's.
 *
 * This is behaviour, not motion, so it runs from the component's own script
 * and works even if the motion layer never loads. It announces each change with
 * a GROUP_SHOWN event, which the motion layer uses to bring the group in.
 */
import { twoDigits } from "./two-digits.ts";

/** Fired on the explorer when another group comes into view; `detail` is that group's panel. */
export const GROUP_SHOWN = "octane:group-shown";

/** How far a finger must travel sideways to count as a swipe, in px. */
const SWIPE_DISTANCE = 64;
/** And how much further sideways than up or down. */
const SWIPE_SLANT = 1.6;

function find<T extends HTMLElement>(root: HTMLElement, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`The feature explorer has no ${selector}`);
  return found;
}

export function startFeatureExplorer(explorer: HTMLElement): void {
  const list = find(explorer, "[data-group-list]");
  const tabs = [...list.querySelectorAll<HTMLAnchorElement>("a")];
  const panels = [...explorer.querySelectorAll<HTMLElement>("[data-feature-group]")];
  const titles = panels.map((panel) => find(panel, "h3"));

  const switcher = find(explorer, "[data-group-switcher]");
  const openButton = find(switcher, "[data-group-open]");
  const place = find(switcher, "[data-group-place]");
  const name = find(switcher, "[data-group-name]");
  const menu = find(switcher, "[data-group-menu]");
  const picks = [...menu.querySelectorAll<HTMLButtonElement>("[data-group-pick]")];
  const status = find(switcher, "[data-group-status]");

  let current = 0;

  /** Shows one group everywhere it is named. Past the last group comes the first. */
  const show = (index: number): void => {
    current = (index + panels.length) % panels.length;
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === current));
      tab.tabIndex = i === current ? 0 : -1;
    });
    panels.forEach((panel, i) => {
      panel.hidden = i !== current;
    });
    picks.forEach((pick, i) => {
      if (i === current) pick.setAttribute("aria-current", "true");
      else pick.removeAttribute("aria-current");
    });
    place.textContent = `${twoDigits(current + 1)} / ${twoDigits(panels.length)}`;
    name.textContent = titles[current]!.textContent!.trim();
  };

  /** Shows another group and announces it with GROUP_SHOWN. */
  const switchTo = (index: number): void => {
    show(index);
    explorer.dispatchEvent(new CustomEvent(GROUP_SHOWN, { detail: panels[current] }));
  };

  /* Desktop: the list of links becomes tabs. */
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-orientation", "vertical");
  tabs.forEach((tab, i) => {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panels[i]!.id);
    // A tab leads nowhere, and Lenis would scroll to a link's target.
    tab.removeAttribute("href");
    tab.addEventListener("click", () => {
      if (i !== current) switchTo(i);
    });
  });
  list.addEventListener("keydown", (event) => {
    // Alt+Left and the like are the browser's.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const to = {
      ArrowDown: current + 1,
      ArrowRight: current + 1,
      ArrowUp: current - 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: panels.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    switchTo(to);
    tabs[current]!.focus();
  });
  panels.forEach((panel, i) => {
    panel.setAttribute("role", "tabpanel");
    panel.tabIndex = 0;
    // The tab or the switcher shows the title now; the panel keeps it as its name.
    titles[i]!.classList.add("sr-only");
  });

  /* Phones: the sticky switcher and the swipe. */
  const setMenu = (isOpen: boolean): void => {
    menu.hidden = !isOpen;
    openButton.setAttribute("aria-expanded", String(isOpen));
  };
  /** Switches group from the switcher or a swipe, which can happen deep in a long group. */
  const switchOnPhone = (index: number): void => {
    setMenu(false);
    if (index !== current) switchTo(index);
    status.textContent = `Group ${current + 1} of ${panels.length}: ${name.textContent}`;
    // The next group is read from its top. With reduced motion the page is simply there.
    if (explorer.getBoundingClientRect().top < 0) {
      explorer.scrollIntoView({ behavior: document.documentElement.dataset.motion === "full" ? "smooth" : "auto" });
    }
  };
  openButton.addEventListener("click", () => setMenu(menu.hidden));
  for (const step of switcher.querySelectorAll<HTMLButtonElement>("[data-group-step]")) {
    step.addEventListener("click", () => switchOnPhone(current + Number(step.dataset.groupStep)));
  }
  picks.forEach((pick, i) => {
    pick.addEventListener("click", () => {
      switchOnPhone(i);
      openButton.focus({ preventScroll: true });
    });
  });
  switcher.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || menu.hidden) return;
    setMenu(false);
    openButton.focus({ preventScroll: true });
  });
  // Tabbing on past the list closes it, or it would cover what has focus next.
  switcher.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !switcher.contains(event.relatedTarget as Node)) setMenu(false);
  });
  document.addEventListener("click", (event) => {
    if (!switcher.contains(event.target as Node)) setMenu(false);
  });

  let swipe: { x: number; y: number } | null = null;
  const swipeArea = find(explorer, "[data-group-panels]");
  swipeArea.addEventListener("pointerdown", (event) => {
    // A second finger is a pinch, not a swipe, and a drag on a slider is the slider's.
    const isSwipe =
      event.pointerType === "touch" && event.isPrimary && !(event.target as Element).closest('input[type="range"]');
    swipe = isSwipe ? { x: event.clientX, y: event.clientY } : null;
  });
  swipeArea.addEventListener("pointercancel", () => {
    swipe = null;
  });
  swipeArea.addEventListener("pointerup", (event) => {
    if (!swipe) return;
    const across = event.clientX - swipe.x;
    const down = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(across) < SWIPE_DISTANCE || Math.abs(across) < Math.abs(down) * SWIPE_SLANT) return;
    switchOnPhone(current + (across < 0 ? 1 : -1));
  });

  show(0);
  explorer.dataset.live = "";
}
