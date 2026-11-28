import { useEffect } from 'react';
import { createGesture, swipeStep, wheelPixels, wheelStep, type Step } from '../core/gesture.ts';
import { stepRoute } from '../core/route.ts';
import { KNOWN } from '../state/known.ts';
import { currentRoute, go } from '../state/route.ts';

const gesture = createGesture();

/** Whether an event started on the 3D view itself, not on a panel or the dock over it. */
const onScene = (target: EventTarget | null) =>
  target instanceof Element && target.closest('.scene') !== null;

/** Steps the route, only in the spaces that have items to step through. */
function step(dir: Step) {
  if (dir === 0) return;
  const route = currentRoute();
  if (route.space !== 'career' && route.space !== 'projects') return;
  go(stepRoute(route, dir, KNOWN));
}

function onWheel(e: WheelEvent) {
  if (!onScene(e.target) || e.ctrlKey) return; // Ctrl + wheel is the browser's zoom.
  step(wheelStep(gesture, wheelPixels(e.deltaX, e.deltaY, e.deltaMode), e.timeStamp));
}

/** The touch or pen that may become a swipe; a second finger cancels it (a pinch). */
let swipe: { id: number; x: number; y: number } | null = null;

function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse') return; // Only a finger or a pen swipes.
  swipe =
    swipe === null && onScene(e.target) ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
}

function onPointerUp(e: PointerEvent) {
  if (!swipe || swipe.id !== e.pointerId) return;
  const { x, y } = swipe;
  swipe = null;
  step(swipeStep(gesture, e.clientX - x, e.clientY - y, e.timeStamp));
}

function onPointerCancel() {
  swipe = null;
}

/**
 * Scroll wheel, trackpad and swipe step through career stops and projects, one step per
 * gesture (`core/gesture.ts`). Only input that lands on the 3D view counts, so scrolling a
 * panel or the dock never changes the route.
 */
export function useGestures(): void {
  useEffect(() => {
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, []);
}
