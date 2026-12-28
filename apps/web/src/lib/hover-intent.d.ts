export interface TooltipHandle {
  current: Element | null;
  element: HTMLElement;
  show(trigger: Element): void;
  hide(): void;
  destroy(): void;
}

export interface HoverCardHandle {
  open: boolean;
  show(): void;
  hide(): void;
  destroy(): void;
}

export interface MenuAimHandle {
  destroy(): void;
}

export function tooltips(
  root?: Document | Element,
  opts?: {
    selector?: string;
    delay?: number;
    skip?: number;
    grace?: number;
    gap?: number;
    side?: "top" | "bottom" | "left" | "right";
    container?: HTMLElement;
    onShow?: (trigger: Element) => void;
    onHide?: () => void;
  },
): TooltipHandle;

export function hoverCard(
  trigger: Element,
  card: HTMLElement,
  opts?: {
    delay?: number;
    grace?: number;
    hold?: number;
    slack?: number;
    focusDelay?: number;
    window?: number;
    speed?: number;
    show?: (card: HTMLElement, trigger: Element) => void;
    hide?: (card: HTMLElement, trigger: Element) => void;
    onOpen?: () => void;
    onClose?: () => void;
    debug?: boolean;
    container?: HTMLElement;
  },
): HoverCardHandle;

export function menuAim(
  menu: Element,
  opts?: {
    items?: string;
    window?: number;
    speed?: number;
    hold?: number;
    grace?: number;
    slack?: number;
    orientation?: "vertical" | "horizontal";
    onOpen?: (item: Element, panel: HTMLElement) => void;
    onClose?: (item: Element, panel: HTMLElement) => void;
    debug?: boolean;
  },
): MenuAimHandle;

export function prefetchOnIntent(
  root?: Document | Element,
  opts?: {
    selector?: string;
    load?: (href: string, link: Element) => void;
    focus?: number;
    touch?: number;
    sameOrigin?: boolean;
  },
): { prefetched: Set<string>; destroy(): void };

export function intent(
  el: Element,
  fn: (el: Element) => void,
  opts?: { window?: number; speed?: number },
): { destroy(): void };
