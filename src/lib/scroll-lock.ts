type ScrollStyle = {
  overflow: string;
  overscrollBehavior: string;
  paddingRight: string;
  paddingLeft: string;
};

export type ScrollLockTarget = {
  documentElement: { style: ScrollStyle; clientWidth: number };
  body: { style: ScrollStyle };
  innerWidth: number;
  direction: string;
};

/** Hide page scroll while a modal is open, and keep the layout from shifting when the scrollbar disappears. */
export function lockPageScroll(target: ScrollLockTarget) {
  const html = target.documentElement.style;
  const body = target.body.style;
  const previous = {
    htmlOverflow: html.overflow,
    bodyOverflow: body.overflow,
    htmlOverscroll: html.overscrollBehavior,
    bodyOverscroll: body.overscrollBehavior,
    bodyPaddingRight: body.paddingRight,
    bodyPaddingLeft: body.paddingLeft,
  };
  const gap = Math.max(0, target.innerWidth - target.documentElement.clientWidth);
  html.overflow = "hidden";
  body.overflow = "hidden";
  html.overscrollBehavior = "contain";
  body.overscrollBehavior = "contain";
  if (gap > 0) {
    if (target.direction === "rtl") body.paddingLeft = `${gap}px`;
    else body.paddingRight = `${gap}px`;
  }
  return () => {
    html.overflow = previous.htmlOverflow;
    body.overflow = previous.bodyOverflow;
    html.overscrollBehavior = previous.htmlOverscroll;
    body.overscrollBehavior = previous.bodyOverscroll;
    body.paddingRight = previous.bodyPaddingRight;
    body.paddingLeft = previous.bodyPaddingLeft;
  };
}
