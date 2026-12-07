const starSize = { width: 114, height: 124 };
const mascotPadding = 24;
const duration = 2.55;

const clamp = value => Math.max(0, Math.min(1, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const envelope = (t, start, peak, end) => t < peak
  ? smooth((t - start) / (peak - start))
  : smooth((end - t) / (end - peak));

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

const source = new Image();
source.src = new URL('./assets/mascot.png', import.meta.url).href;
const ready = source.decode();

export function animateMascot(canvas, button) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const context = canvas.getContext('2d');
  const pixelRatio = 3;
  canvas.width = 162 * pixelRatio;
  canvas.height = 172 * pixelRatio;
  let starDensity = 1;
  let starBody;
  let faceLayer;
  let deformed;
  let frame;
  let started;
  let disposed = false;
  const hover = {
    inside: false, enteredAt: -Infinity,
    amount: 0, lookX: 0, lookY: 0, smile: 0, lastFrame: 0
  };

  function prepareStar(image) {
    starDensity = image.width / starSize.width;
    const canvas = makeCanvas(image.width, image.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height);
    const rgb = new Float32Array(pixels.data);
    const scaled = value => Math.round(value * starDensity);
    const indexOf = (x, y) => (y * image.width + x) * 4;
    const bounds = { left: scaled(37), right: scaled(65), top: scaled(45), bottom: scaled(73) };
    const rounds = Math.min(2000, Math.round(360 * starDensity * starDensity));
    for (let pass = 0; pass < rounds; pass += 1) {
      for (let y = bounds.top + 1; y < bounds.bottom; y += 1) {
        for (let x = bounds.left + 1; x < bounds.right; x += 1) {
          const center = indexOf(x, y);
          for (let c = 0; c < 3; c += 1) {
            const i = center + c;
            rgb[i] = (rgb[i - 4] + rgb[i + 4] + rgb[i - image.width * 4] + rgb[i + image.width * 4]) / 4;
          }
        }
      }
    }
    pixels.data.set(rgb);
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  }

  function risingPose(time) {
    // The compressed starting pose opens into one small hop at the wave's apex.
    const ascent = smooth((time - .10) / .31);
    const stretch = smooth((time - .10) / .29);
    const landing = smooth((time - .41) / .23);
    const widthSettle = smooth((time - .39) / .25);
    return {
      offsetY: mix(18, -5, ascent) + 5 * landing,
      width: mix(.80, 1.044, stretch) - .044 * widthSettle,
      opacity: smooth((time - .075) / .29)
    };
  }

  function drawFace(time) {
    const ctx = faceLayer.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, faceLayer.width, faceLayer.height);
    ctx.drawImage(starBody, 0, 0);
    ctx.save();
    const glint = envelope(time, .20, .42, .71);
    if (glint > 0) {
      const head = (18 + 99 * clamp((time - .20) / .51)) * starDensity;
      const sheen = ctx.createLinearGradient(head - 34 * starDensity, 0, head + 34 * starDensity, 0);
      sheen.addColorStop(0, 'rgba(255,235,172,0)');
      sheen.addColorStop(.5, 'rgba(255,235,172,' + .17 * glint + ')');
      sheen.addColorStop(1, 'rgba(255,235,172,0)');
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, faceLayer.width, faceLayer.height);
    }
    ctx.restore();
    ctx.save();
    ctx.scale(starDensity, starDensity);
    ctx.translate(50, 57.7);
    ctx.rotate(-.10);

    const blink = envelope(time, 1.34, 1.42, 1.51);
    const introSmile = envelope(time, .19, .43, .77);
    ctx.fillStyle = '#fff6ca';
    ctx.strokeStyle = '#fff6ca';
    ctx.shadowColor = '#fff3a8';
    ctx.shadowBlur = 2.2 * starDensity;
    ctx.lineCap = 'round';

    for (const x of [-5.8, 5.8]) {
      ctx.beginPath();
      ctx.ellipse(x + hover.lookX, -2 + hover.lookY, mix(2.1, 2.25, blink), mix(2.95, .6, blink), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // The mouth travels with the gaze, preserving a gap below the lower eye edge.
    ctx.translate(.78 * hover.lookX, 1.04 * hover.lookY);
    ctx.lineWidth = 2.15;
    ctx.beginPath();
    ctx.moveTo(-4.8, 8.9);
    ctx.quadraticCurveTo(-2.0, 9.0 + .25 * introSmile + .69 * hover.smile,
      1.25 + .5 * hover.smile, 7.35 - .9 * introSmile - 1.65 * hover.smile);
    ctx.stroke();
    ctx.restore();
  }

  function waveTip(time) {
    // Stretch the top-facing ray from its tip while leaving the base and face still.
    const flourish = envelope(time, .20, .41, .62);
    const settle = envelope(time, .41, .61, .79);
    const length = 4.4 * flourish - 1.05 * settle;
    if (Math.abs(length) < .03) return faceLayer;
    const { width, height } = faceLayer;
    const padding = Math.round(mascotPadding * starDensity);
    const source = faceLayer.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height);
    const output = deformed.getContext('2d');
    const result = output.createImageData(deformed.width, deformed.height);

    for (let y = 0; y < deformed.height; y += 1) {
      const localY = (y - padding) / starDensity;
      const verticalWeight = smooth((63 - localY) / 48);
      for (let x = 0; x < deformed.width; x += 1) {
        const localX = (x - padding) / starDensity;
        const weight = verticalWeight * Math.exp(-((localX - 88) ** 2) / 800);
        const sourceX = x - padding - length * weight * starDensity;
        const sourceY = y - padding + .38 * length * weight * starDensity;
        const x0 = Math.floor(sourceX);
        const y0 = Math.floor(sourceY);
        if (x0 < 0 || x0 >= width - 1 || y0 < 0 || y0 >= height - 1) continue;
        const fx = sourceX - x0;
        const fy = sourceY - y0;
        const i = (y0 * width + x0) * 4;
        const below = i + width * 4;
        const destination = (y * deformed.width + x) * 4;
        const a = (1 - fx) * (1 - fy) * source.data[i + 3];
        const b = fx * (1 - fy) * source.data[i + 7];
        const c = (1 - fx) * fy * source.data[below + 3];
        const d = fx * fy * source.data[below + 7];
        const alpha = a + b + c + d;
        if (alpha <= 0) continue;
        for (let channel = 0; channel < 3; channel += 1) {
          result.data[destination + channel] = (a * source.data[i + channel] +
            b * source.data[i + 4 + channel] + c * source.data[below + channel] +
            d * source.data[below + 4 + channel]) / alpha;
        }
        result.data[destination + 3] = alpha;
      }
    }
    output.putImageData(result, 0, 0);
    return deformed;
  }

  function updateHover(now, inside) {
    if (inside && !hover.inside) hover.enteredAt = now;
    hover.inside = inside;

    const dt = hover.lastFrame ? Math.min(40, now - hover.lastFrame) : 16;
    hover.lastFrame = now;
    const responseTime = inside ? 74 : 96;
    const mixAmount = reducedMotion.matches ? 1 : 1 - Math.exp(-dt / responseTime);
    const target = inside ? 1 : 0;
    const desiredX = 3.40 * target;
    const desiredY = 5.75 * target;
    hover.amount = mix(hover.amount, target, mixAmount);
    hover.lookX = mix(hover.lookX, desiredX, mixAmount);
    hover.lookY = mix(hover.lookY, desiredY, mixAmount);
    if (Math.abs(hover.amount - target) < .002) hover.amount = target;
    if (Math.abs(hover.lookX - desiredX) < .004) hover.lookX = desiredX;
    if (Math.abs(hover.lookY - desiredY) < .004) hover.lookY = desiredY;

    const elapsed = (now - hover.enteredAt) / 1000;
    const breath = reducedMotion.matches ? .64 : .61 + .21 * Math.cos((elapsed - .45) * 2 * Math.PI / 2.45);
    const desiredSmile = inside ? breath : 0;
    hover.smile = mix(hover.smile, desiredSmile, mixAmount);
    const transitioning = Math.abs(hover.amount - target) > .004 ||
      Math.abs(hover.lookX - desiredX) > .004 || Math.abs(hover.lookY - desiredY) > .004 ||
      Math.abs(hover.smile - desiredSmile) > .004 || (inside && !reducedMotion.matches);
    if (!transitioning) {
      hover.amount = target;
      hover.lookX = desiredX;
      hover.lookY = desiredY;
      hover.smile = desiredSmile;
      hover.lastFrame = 0;
    }
    return transitioning;
  }

  function draw(time) {
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, 162, 172);
    context.imageSmoothingQuality = 'high';
    const pose = risingPose(time);
    drawFace(time);
    const sprite = waveTip(time);
    const padding = sprite === deformed ? mascotPadding : 0;
    const emphasis = 1 + .028 * envelope(time, .18, .41, .76);
    const lean = reducedMotion.matches ? 0 : hover.amount;
    context.save();
    context.globalAlpha = pose.opacity;
    context.translate(81 + 2.7 * lean, 86 + pose.offsetY - (emphasis - 1) * 43 + 3.6 * lean);
    context.translate(0, 18);
    context.rotate(4 * Math.PI / 180 * lean);
    context.translate(0, -18);
    context.scale(pose.width * emphasis, emphasis);
    context.drawImage(sprite, -starSize.width / 2 - padding, -starSize.height / 2 - padding,
      starSize.width + 2 * padding, starSize.height + 2 * padding);
    context.restore();
  }

  function schedule() {
    if (!disposed && starBody && frame === undefined) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = undefined;
    started ??= now;
    const time = reducedMotion.matches ? duration : Math.min((now - started) / 1000, duration);
    const active = button.matches(':hover, :focus-visible');
    const changing = updateHover(now, active);
    draw(time);
    if (time < duration || changing) schedule();
  }

  const events = ['pointerenter', 'pointerleave', 'focus', 'blur'];
  for (const event of events) button.addEventListener(event, schedule);
  ready.then(() => {
    if (disposed) return;
    starBody = prepareStar(source);
    faceLayer = makeCanvas(starBody.width, starBody.height);
    const pad = Math.round(mascotPadding * starDensity);
    deformed = makeCanvas(starBody.width + pad * 2, starBody.height + pad * 2);
    schedule();
  }).catch(() => {
    if (!disposed) {
      canvas.style.background = 'center / 114px 124px no-repeat url("' + source.src + '")';
    }
  });

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    for (const event of events) button.removeEventListener(event, schedule);
  };
}
