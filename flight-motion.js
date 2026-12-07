const gentleDuration = 1022.0937728881836;
const samples = 60;

// Figma Smart Animate's Gentle spring: mass 1, stiffness 100, damping 15.
function gentleProgress(seconds) {
  const decay = 7.5;
  const frequency = Math.sqrt(100 - decay ** 2);
  return 1 - Math.exp(-decay * seconds)
    * (Math.cos(frequency * seconds) + decay / frequency * Math.sin(frequency * seconds));
}

function clipRight(percent) {
  return `inset(-20px ${Math.max(0, percent)}% 0 0)`;
}

export function captureFlightLayout(root) {
  const result = new Map();
  for (const panel of root.querySelectorAll('[data-flight-panel]')) {
    const style = getComputedStyle(panel);
    const clip = style.clipPath.match(/^inset\(-20px ([\d.]+)%/);
    result.set(panel.dataset.flightPanel, {
      bounds: panel.getBoundingClientRect(),
      opacity: Number(style.opacity),
      inset: clip ? Number(clip[1]) : Number(panel.dataset.flightClip),
    });
  }
  return result;
}

export function playFlightLayout(root, previous) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const panel of root.querySelectorAll('[data-flight-panel]')) {
    const first = previous.get(panel.dataset.flightPanel);
    if (!first) continue;
    const last = panel.getBoundingClientRect();
    if (!last.width || !first.bounds.width) continue;
    const deltaX = first.bounds.left - last.left;
    const deltaY = first.bounds.top - last.top;
    const nextOpacity = Number(getComputedStyle(panel).opacity);
    const nextInset = Number(panel.dataset.flightClip);
    const frames = Array.from({ length:samples + 1 }, (_, index) => {
      const offset = index / samples;
      const p = index === samples ? 1 : gentleProgress(offset * gentleDuration / 1000);
      return {
        offset,
        transform: `translate(${deltaX * (1 - p)}px, ${deltaY * (1 - p)}px)`,
        opacity: Math.max(0, Math.min(1, first.opacity + (nextOpacity - first.opacity) * p)),
        clipPath: clipRight(first.inset + (nextInset - first.inset) * p),
      };
    });
    panel.animate(frames, { duration:gentleDuration });
  }
}
