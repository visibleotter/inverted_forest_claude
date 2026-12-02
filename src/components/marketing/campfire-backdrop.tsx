'use client';

import { useEffect, useRef } from 'react';

/**
 * A slow fire burning at the foot of a dark section, drawn live in a small
 * WebGL shader rather than played from a GIF: a GIF of fire is several
 * megabytes, banded to 256 colours and cannot be held to the palette.
 *
 * The flame is built from the palette alone — forest for the dark, glow
 * for the flame, paper for the hottest core — and kept dim, because text
 * sits on top of it. It renders at reduced resolution (fire is soft, so
 * nobody sees the difference), stops when scrolled out of view, and shows
 * a single still frame to anyone who asked for reduced motion. Without
 * WebGL the wrapper's own warm glow is what remains.
 */

const VERTEX = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAGMENT = `
precision mediump float;
uniform vec2 r;
uniform float t;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
// One tongue of flame rooted at the bottom: w is its width at the
// logs, h its height, both in units of the section (see main).
float tongue(float x, float y, float sway, float tear, float w, float h) {
  float rise = y / h;
  float xd = x + (sway - 0.5) * 0.5 * rise * h;
  float width = w * (1.0 - rise);
  if (width <= 0.0) return 0.0;
  float inside = 1.0 - abs(xd) / width;
  return clamp(inside + (tear - 0.5) * (0.8 + rise * 1.6), 0.0, 1.0);
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  // One unit is the section's height, unless the section is a tall,
  // narrow phone column — then the fire is sized from the width instead,
  // so it stays a campfire at the foot rather than a wall of flame.
  float unit = min(r.y, r.x * 1.4);
  float x = (gl_FragCoord.x - r.x * 0.5) / unit;
  float y = gl_FragCoord.y / unit;

  // Rising turbulence: a slow sway for the whole fire, quicker detail
  // that tears the edges into licks. Both scroll upward.
  float sway = fbm(vec2(x * 2.2, y * 2.6 - t * 0.9));
  float tear = fbm(vec2(x * 6.0 + sway * 1.5, y * 5.0 - t * 2.2));

  // Three tongues of uneven height, as a real fire has: a tall one in
  // the middle and two lower ones leaning out from the logs.
  float f = tongue(x, y, sway, tear, 0.17, 0.56);
  f = max(f, 0.75 * tongue(x - 0.15, y, sway, tear, 0.10, 0.36));
  f = max(f, 0.75 * tongue(x + 0.17, y, sway, tear, 0.11, 0.40));
  // A wider, fainter flame around all three: the heat haze that keeps
  // the tongues from looking cut out of paper.
  float haze = tongue(x, y, sway, tear, 0.34, 0.72);

  vec3 forest = vec3(0.086, 0.157, 0.122);
  vec3 glow = vec3(0.780, 0.733, 0.455);
  vec3 paper = vec3(0.941, 0.937, 0.890);

  vec3 c = mix(forest, glow * 0.22, smoothstep(0.0, 0.8, haze) * 0.6);
  // Kept dim on purpose: this is a backdrop for reading, not a fireplace.
  c = mix(c, glow * 0.30, smoothstep(0.0, 0.25, f));
  c = mix(c, glow * 0.68, smoothstep(0.15, 0.55, f));
  c = mix(c, paper * 0.85, smoothstep(0.65, 1.0, f) * 0.45);

  // The light the fire throws around it, breathing slowly.
  float breathe = 0.8 + 0.2 * sin(t * 0.9) * sin(t * 1.7 + 1.3);
  c += glow * 0.10 * breathe * exp(-length(vec2(x * 0.8, y * 1.5)) * 3.2);

  // Sparks drifting up out of the fire and fading.
  for (int i = 0; i < 16; i++) {
    float k = float(i);
    float life = fract(t * (0.07 + 0.06 * hash(vec2(k, 1.0))) + hash(vec2(k, 2.0)));
    vec2 at = vec2(
      (hash(vec2(k, 3.0)) - 0.5) * 0.3 + sin(t * 1.1 + k * 2.3) * 0.03 * life,
      0.06 + life * 0.75
    );
    float d = length(vec2(x, y) - at);
    c += glow * (1.0 - life) * 0.75 * smoothstep(0.005, 0.0, d);
  }

  gl_FragColor = vec4(c, 1.0);
}
`;

/** Pixels of canvas per CSS pixel. Fire is soft; full resolution is waste. */
const SCALE = 0.6;
/** The fire moves slowly; 30 frames a second is plenty. */
const FRAME_MS = 1000 / 30;

export function CampfireBackdrop({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: false,
      powerPreference: 'low-power'
    });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    const position = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(program, 'r');
    const uTime = gl.getUniformLocation(program, 't');

    const resize = () => {
      const width = Math.max(1, Math.round(canvas.clientWidth * SCALE));
      const height = Math.max(1, Math.round(canvas.clientHeight * SCALE));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(uRes, width, height);
    };

    const draw = (seconds: number) => {
      resize();
      gl.uniform1f(uTime, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.dataset.ready = 'true';
    };

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = 0;
    let visible = false;
    const start = performance.now();

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) return;
      last = now;
      draw((now - start) / 1000 + 20);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (still.matches) draw(23);
      else if (visible) frame = requestAnimationFrame(loop);
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      run();
    });
    observer.observe(canvas);
    const onResize = () => still.matches && draw(23);
    window.addEventListener('resize', onResize);
    still.addEventListener('change', run);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      still.removeEventListener('change', run);
    };
  }, []);

  return (
    <div aria-hidden className={className}>
      <canvas
        ref={canvasRef}
        className="h-full w-full opacity-0 transition-opacity duration-1000 data-[ready=true]:opacity-100"
      />
    </div>
  );
}
