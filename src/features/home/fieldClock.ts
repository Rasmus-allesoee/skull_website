// Every screen update costs the browser and the operating system about the
// same, however little of the picture changed. So everything in the field moves
// in the same frames, 30 times a second. A skull turns about 3° a second, which
// is less than one CSS pixel per frame.
export const fieldInterval = 1000 / 30;
// Displays do not divide evenly into the interval. Accept a frame this early.
const slack = 4;

type Step = (elapsedMs: number) => void;
const steps = new Set<Step>();
let timer = 0;
let request = 0;
let last = 0;

function frame(now: number) {
  const elapsed = now - last;
  if (elapsed < fieldInterval - slack) {
    request = requestAnimationFrame(frame);
    return;
  }
  last = now;
  // A long gap means the page was busy. Continue from the same pose.
  for (const step of steps) step(Math.min(70, elapsed));
  timer = window.setTimeout(() => {
    request = requestAnimationFrame(frame);
  }, fieldInterval / 2);
}

/** Calls `step` with the time passed since the previous shared frame. */
export function onFieldFrame(step: Step) {
  steps.add(step);
  if (steps.size === 1) {
    last = performance.now();
    request = requestAnimationFrame(frame);
  }
  return () => {
    steps.delete(step);
    if (steps.size) return;
    clearTimeout(timer);
    cancelAnimationFrame(request);
  };
}
