import { createElement, useLayoutEffect, useRef, type ComponentPropsWithoutRef, type PointerEvent } from "react";
import "./scroll-area.css";

type ScrollAreaProps = (
  | ({ as?: "div" } & ComponentPropsWithoutRef<"div">)
  | ({ as: "form" } & ComponentPropsWithoutRef<"form">)
  | ({ as: "ul" } & ComponentPropsWithoutRef<"ul">)
) & { axis?: "vertical" | "both" };

function getScrollMetrics(viewport: HTMLElement) {
  const height = viewport.clientHeight;
  const maxScroll = viewport.scrollHeight - height;
  const thumbHeight = Math.max(Math.min(24, height / 2), height * height / Math.max(1, viewport.scrollHeight));
  return { height, maxScroll, thumbHeight, travel: height - thumbHeight };
}

function observeScrollContent(viewport: HTMLElement, update: () => void) {
  const resize = new ResizeObserver(update);
  const observeChildren = () => {
    resize.disconnect();
    resize.observe(viewport);
    for (const child of viewport.children) resize.observe(child, { box: "border-box" });
    update();
  };
  const mutations = new MutationObserver((records) => {
    if (records.some((record) => record.target === viewport && record.type === "childList")) {
      observeChildren();
    } else {
      update();
    }
  });
  mutations.observe(viewport, { subtree: true, childList: true, characterData: true, attributes: true });
  observeChildren();
  return () => {
    mutations.disconnect();
    resize.disconnect();
  };
}

export function ScrollArea({
  as = "div",
  axis = "vertical",
  className = "",
  tabIndex = 0,
  dir,
  ...props
}: ScrollAreaProps) {
  const viewportRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; offset: number } | null>(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!viewport || !track || !thumb) return;

    const syncThumb = () => {
      const { height, maxScroll, thumbHeight, travel } = getScrollMetrics(viewport);
      track.hidden = maxScroll <= 0 || travel <= 0;
      if (track.hidden) return;
      const progress = Math.min(1, Math.max(0, viewport.scrollTop / maxScroll));
      track.style.blockSize = `${height}px`;
      thumb.style.blockSize = `${thumbHeight}px`;
      thumb.style.transform = `translateY(${progress * travel}px)`;
    };

    const scrollFromTrack = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || !event.cancelable) return;
      const { deltaMode, deltaY } = event;
      const distance = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? viewport.clientHeight : 1);
      const previous = viewport.scrollTop;
      viewport.scrollTop += distance;
      if (viewport.scrollTop !== previous) event.preventDefault();
    };

    viewport.addEventListener("scroll", syncThumb, { passive: true });
    track.addEventListener("wheel", scrollFromTrack, { passive: false });
    const stopObserving = observeScrollContent(viewport, syncThumb);
    return () => {
      stopObserving();
      viewport.removeEventListener("scroll", syncThumb);
      track.removeEventListener("wheel", scrollFromTrack);
      const activeDrag = drag.current;
      drag.current = null;
      if (activeDrag && track.hasPointerCapture(activeDrag.pointerId)) {
        track.releasePointerCapture(activeDrag.pointerId);
      }
    };
  }, [as, axis]);

  function scrollToPointer(event: PointerEvent<HTMLDivElement>, offset: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const { maxScroll, height, travel } = getScrollMetrics(viewport);
    if (travel <= 0) return;
    const trackBounds = event.currentTarget.getBoundingClientRect();
    const position = (event.clientY - trackBounds.top - offset) * height / trackBounds.height;
    viewport.scrollTop = Math.min(1, Math.max(0, position / travel)) * maxScroll;
  }

  function onTrackPointerDown(event: PointerEvent<HTMLDivElement>) {
    const thumb = thumbRef.current;
    if (!thumb || event.button !== 0 || !event.isPrimary || drag.current) return;
    event.preventDefault();
    if (event.target === thumb) {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointerId: event.pointerId, offset: event.clientY - thumb.getBoundingClientRect().top };
    } else {
      scrollToPointer(event, thumb.getBoundingClientRect().height / 2);
    }
  }

  function onTrackPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId === event.pointerId && event.currentTarget.hasPointerCapture(event.pointerId)) {
      scrollToPointer(event, drag.current.offset);
    }
  }

  function endTrackDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  }

  return (
    <div className={["scroll-area", className].filter(Boolean).join(" ")} data-scroll-axis={axis} dir={dir}>
      {createElement(as, { ...props, ref: viewportRef, tabIndex, className: "scroll-area-viewport" })}
      <div
        ref={trackRef}
        className="scroll-area-track"
        aria-hidden="true"
        hidden
        onClick={(event) => event.stopPropagation()}
        onPointerDown={onTrackPointerDown}
        onPointerMove={onTrackPointerMove}
        onPointerUp={endTrackDrag}
        onPointerCancel={endTrackDrag}
        onLostPointerCapture={endTrackDrag}
      >
        <div ref={thumbRef} className="scroll-area-thumb" />
      </div>
    </div>
  );
}