import "@testing-library/jest-dom/vitest";

// jsdom lacks the layout APIs Primer's overlays and responsive hooks call; these
// stand-ins report no media match and no size changes.
class InertMediaQueryList implements MediaQueryList {
  readonly matches = false;
  onchange = null;
  constructor(readonly media: string) {}
  addListener(): void {
    // Never matches, so never notifies.
  }
  removeListener(): void {
    // Nothing was registered.
  }
  addEventListener(): void {
    // Never matches, so never notifies.
  }
  removeEventListener(): void {
    // Nothing was registered.
  }
  dispatchEvent(): boolean {
    return false;
  }
}

if (typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string): MediaQueryList => new InertMediaQueryList(query);
}

// Primer's tooltips use the popover API; without it they load a polyfill that
// jsdom cannot run. These make the API present and inert.
if (!Reflect.has(HTMLElement.prototype, "popover")) {
  // Reflects the attribute, as a browser's does.
  Object.defineProperty(HTMLElement.prototype, "popover", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("popover");
    },
    set(this: HTMLElement, value: string | null) {
      if (value === null) this.removeAttribute("popover");
      else this.setAttribute("popover", value);
    }
  });
  HTMLElement.prototype.showPopover = () => undefined;
  HTMLElement.prototype.hidePopover = () => undefined;
  HTMLElement.prototype.togglePopover = () => false;
}

if (typeof globalThis.ResizeObserver !== "function") {
  globalThis.ResizeObserver = class {
    observe = (): undefined => undefined;
    unobserve = (): undefined => undefined;
    disconnect = (): undefined => undefined;
  };
}

// Pointer capture, which the touch drag on a reorder handle takes. jsdom's own throws for the
// synthetic pointers `fireEvent` sends, as they are never active.
HTMLElement.prototype.setPointerCapture = () => undefined;
HTMLElement.prototype.releasePointerCapture = () => undefined;
