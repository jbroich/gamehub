import { Mesh, OrthographicCamera, WebGLRenderer } from "three";
import { buildScene } from "./buildScene";
import { createPortal } from "./portal";
import { Orbit } from "./orbit";

export function startScene(
  canvas: HTMLCanvasElement,
  onReady: (ready: boolean) => void,
) {
  const { scene, toy, head, arms, face, accent } = buildScene();
  const { portal, uniforms } = createPortal();
  scene.add(portal);
  const camera = new OrthographicCamera(-4, 4, 3.8, -3.8, 0.1, 80);
  camera.position.z = 14;
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const orbit = new Orbit();
  let drag:
    | { x: number; y: number; yaw: number; pitch: number; pointerId: number }
    | undefined;
  let visible = false,
    paused = false,
    contextLost = false,
    showingGames = false;
  let pixelBudget = 520_000;
  let slowFrames = 0;
  let frame: number | undefined;
  let previousTime: number | undefined;
  let nextFrame = 0;

  function draw() {
    if (contextLost) return;
    const { time, pitch, yaw, gazeX, gazeY, charge } = orbit;
    toy.position.y = 0.23 + 0.105 * Math.sin(time * 1.78) + charge * 0.25;
    toy.rotation.set(
      0.02 + pitch,
      -0.33 + yaw + gazeX * 0.24,
      0.115 + 0.037 * Math.cos(time * 1.31) - charge * 0.24,
      "YXZ",
    );
    head.rotation.set(
      0.042 + gazeY * 0.145,
      gazeX * 0.16,
      0.024 * Math.sin(time * 1.3),
    );
    arms.forEach((arm, index) => {
      const side = index === 0 ? -1 : 1;
      arm.rotation.z =
        side *
        (-0.22 +
          side * 0.16 +
          0.105 * Math.sin(time * 1.76 + index) +
          0.63 * charge);
      arm.rotation.y = -side * 0.28;
    });
    face.gaze.value.set(gazeX, -gazeY);
    const blink = Math.abs((time % 4.5) - 4.25);
    face.blink.value =
      paused || reducedMotion.matches ? 1 : Math.min(1, blink * 9);
    face.joy.value = charge;
    uniforms.time.value = time;
    uniforms.charge.value = charge;
    renderer.render(scene, camera);
  }

  function canDraw() {
    return visible && !document.hidden && !contextLost && !showingGames;
  }

  function animate(now: number) {
    frame = undefined;
    if (!canDraw()) return;
    if (paused || reducedMotion.matches) {
      draw();
      return;
    }
    frame = requestAnimationFrame(animate);
    // Keep the cadence on high-refresh displays without delaying a drag.
    if (!drag && now + 1 < nextFrame) return;
    const elapsed = previousTime === undefined ? 0 : now - previousTime;
    previousTime = now;
    nextFrame =
      drag || now - nextFrame > 1000 / 60
        ? now + 1000 / 60
        : nextFrame + 1000 / 60;
    // Step down only after sustained pressure. Ignore isolated stalls such
    // as first shader compilation and never resize on every frame.
    slowFrames = elapsed > 25 ? slowFrames + 1 : 0;
    if (slowFrames >= 12 && pixelBudget > 180_000) {
      pixelBudget = Math.max(180_000, Math.floor(pixelBudget * 0.6));
      slowFrames = 0;
      resize();
    }
    orbit.advance(Math.min(0.08, elapsed / 1000));
    draw();
  }

  function refresh() {
    previousTime = undefined;
    nextFrame = 0;
    slowFrames = 0;
    if (!canDraw()) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
    } else if (frame === undefined) {
      frame = requestAnimationFrame(animate);
    }
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const halfHeight = Math.max(3.55, (3.45 * height) / width);
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.right = (halfHeight * width) / height;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    const density = Math.min(
      1.5,
      window.devicePixelRatio,
      Math.sqrt(pixelBudget / (width * height)),
    );
    uniforms.pointScale.value = density;
    if (
      canvas.width !== Math.floor(width * density) ||
      canvas.height !== Math.floor(height * density)
    ) {
      renderer.setDrawingBufferSize(width, height, density);
    }
    refresh();
  }
  function reset() {
    orbit.reset();
    refresh();
  }
  function spin() {
    if (paused || reducedMotion.matches) {
      orbit.rotate(orbit.yaw + Math.PI / 2, orbit.pitch);
    } else orbit.turnAround();
    refresh();
  }
  const events = new AbortController();
  const options = { signal: events.signal };
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      orbit.rotate(orbit.yaw, orbit.pitch);
      drag = {
        x: event.clientX,
        y: event.clientY,
        yaw: orbit.yaw,
        pitch: orbit.pitch,
        pointerId: event.pointerId,
      };
      canvas.setPointerCapture(event.pointerId);
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (drag?.pointerId === event.pointerId) {
        orbit.rotate(
          drag.yaw + ((event.clientX - drag.x) * 6) / canvas.clientWidth,
          drag.pitch + ((event.clientY - drag.y) * 2) / canvas.clientHeight,
        );
        if (paused || reducedMotion.matches) refresh();
      } else if (!drag && !paused && !reducedMotion.matches) {
        orbit.look(
          (event.offsetX / canvas.clientWidth) * 2 - 1,
          (event.offsetY / canvas.clientHeight) * 2 - 1,
        );
      }
    },
    options,
  );
  canvas.addEventListener("pointerleave", () => orbit.look(0, 0), options);
  canvas.addEventListener(
    "lostpointercapture",
    () => {
      drag = undefined;
      orbit.look(0, 0);
    },
    options,
  );
  canvas.addEventListener("dblclick", reset, options);
  canvas.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Home" || event.key === "Enter") reset();
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        orbit.rotate(
          orbit.yaw + (event.key === "ArrowLeft" ? -0.3 : 0.3),
          orbit.pitch,
        );
        refresh();
      } else return;
      event.preventDefault();
    },
    options,
  );
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      contextLost = true;
      refresh();
      onReady(false);
    },
    options,
  );
  canvas.addEventListener(
    "webglcontextrestored",
    () => {
      contextLost = false;
      resize();
      onReady(true);
    },
    options,
  );
  document.addEventListener("visibilitychange", refresh, options);
  reducedMotion.addEventListener("change", refresh, options);
  const sizeObserver = new ResizeObserver(resize);
  const visibilityObserver = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    refresh();
  });
  function dispose() {
    events.abort();
    sizeObserver.disconnect();
    visibilityObserver.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    scene.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    portal.geometry.dispose();
    portal.material.dispose();
    renderer.dispose();
  }
  try {
    resize();
    sizeObserver.observe(canvas);
    visibilityObserver.observe(canvas);
    onReady(true);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    spin,
    dispose,
    showGames(show: boolean) {
      showingGames = show;
      refresh();
    },
    setPaused(isPaused: boolean) {
      paused = isPaused;
      refresh();
    },
    setFinish(color: number) {
      accent.set(
        (color >> 16) / 255,
        ((color >> 8) & 255) / 255,
        (color & 255) / 255,
      );
      refresh();
    },
  };
}
