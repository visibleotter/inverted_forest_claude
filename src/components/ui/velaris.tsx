'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * A slow, living gradient behind a dark band: willow greens drifting over
 * deep water, with a patch of the warm light moving across it.
 *
 * Adapted from «Velaris» (21st.dev). Kept: the three layers of simplex
 * noise, the vignette, the film grain. Changed:
 * - the site's palette only — forest ground, fern and moss, a little glow —
 *   and a ceiling on brightness, so paper text on it keeps its contrast at
 *   the lightest point of the drift;
 * - no extra light added in the centre, which washed the text out;
 * - stops drawing when off screen or in a background tab;
 * - with "reduce motion" on, one still frame instead of the drift;
 * - without WebGL, or if the shader fails, the canvas stays hidden and the
 *   band keeps its plain dark ground (`soft-dark` on the caller);
 * - height comes from the content, not a fixed `100vh`.
 */

const VERTEX = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT = `
precision mediump float;
varying vec2 vUv;

uniform vec2  u_resolution;
uniform float u_time;
uniform float u_grain;
uniform vec3  u_colors[4];
uniform vec3  u_bg;
uniform float u_ceiling;

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                     -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  vec2 uv = vUv;
  vec2 p = uv - 0.5;
  p.x *= u_resolution.x / u_resolution.y;

  float t = u_time * 0.1;
  float n1 = snoise(p * 0.4  + vec2( t * 0.2,  -t * 0.3));
  float n2 = snoise(p * 0.55 + vec2(-t * 0.15,  t * 0.25) + n1 * 0.25);
  float n3 = snoise(p * 0.75 + vec2( t * 0.1,  -t * 0.2)  + n2 * 0.2);

  vec3 col = u_bg;
  col = mix(col, u_colors[0], smoothstep(-0.2, 0.5, n1) * 0.85);
  col = mix(col, u_colors[1], smoothstep(-0.1, 0.6, n2) * 0.7);
  col = mix(col, u_colors[2], smoothstep(-0.3, 0.4, n3) * 0.6);
  // The warm light on the water: its own slower field, so it drifts
  // across the band as one patch instead of flickering where others meet.
  float n4 = snoise(p * 0.3 + vec2(-t * 0.12, t * 0.08) + 3.7);
  col = mix(col, u_colors[3], smoothstep(0.25, 0.85, n4) * 0.6);

  float dist = length(p) * 1.5;
  float vignette = 1.0 - smoothstep(0.3, 1.2, dist);
  col = mix(mix(u_bg, col, 0.35), col, vignette);

  // Never lighter than the ceiling: the text on top is the point. The cap
  // is on relative luminance (WCAG's measure), scaling the colour down
  // whole, so the warm patch stays warm instead of greying out.
  float lum = dot(pow(col, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722));
  if (lum > u_ceiling) col *= pow(u_ceiling / lum, 1.0 / 2.2);

  float grain = fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453 + u_time);
  col += (grain - 0.5) * u_grain * 0.1;

  gl_FragColor = vec4(col, 1.0);
}
`;

// forest ground; fern, moss, deep fern, and the warm glow on the water
const PALETTE = ['#2A4A3A', '#3D6552', '#1F3A2C', '#C7BB74'];
const GROUND = '#16281F';

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number
  ];
}

export function Velaris({
  bg = GROUND,
  colors = PALETTE,
  speed = 1.5,
  grain = 0.25,
  ceiling = 0.095,
  fadeBottom = false,
  className,
  children
}: {
  bg?: string;
  colors?: string[];
  speed?: number;
  grain?: number;
  /**
   * Highest relative luminance any point may reach. 0.095 keeps paper at
   * 85% opacity above 4.5:1 at the lightest point, grain included —
   * measured in the browser over a thousand seconds of drift.
   */
  ceiling?: number;
  /** Melt the bottom edge into the page, as `soft-bottom` does. */
  fadeBottom?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorsKey = colors.join(',');

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn('velaris: shader', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('velaris: link', gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program, name);
    const loc = {
      res: u('u_resolution'),
      time: u('u_time'),
      grain: u('u_grain'),
      colors: u('u_colors'),
      bg: u('u_bg'),
      ceiling: u('u_ceiling')
    };
    gl.uniform1f(loc.grain, grain);
    gl.uniform1f(loc.ceiling, ceiling);
    gl.uniform3f(loc.bg, ...rgb(bg));
    gl.uniform3fv(loc.colors, new Float32Array(colorsKey.split(',').slice(0, 4).flatMap(rgb)));

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A soft gradient loses nothing at a lower resolution; the grain is
    // the only fine detail, and one pixel per CSS pixel is enough for it.
    const scale = Math.min(window.devicePixelRatio || 1, 1);

    let raf = 0;
    let visible = true;
    // A fixed moment for the still frame, chosen to show the warm light.
    const STILL = 18000;

    const draw = (ms: number) => {
      gl.uniform2f(loc.res, canvas.width, canvas.height);
      gl.uniform1f(loc.time, (ms * 0.001 * speed) % 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      canvas.style.opacity = '1';
    };

    const loop = (ms: number) => {
      draw(ms + STILL);
      raf = visible && !reduce ? requestAnimationFrame(loop) : 0;
    };

    const start = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };

    const resize = () => {
      canvas.width = Math.max(1, Math.round(container.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(container.clientHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (reduce || !visible) draw(STILL);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !reduce) start();
    });
    io.observe(container);

    resize();
    start();

    return () => {
      ro.disconnect();
      io.disconnect();
      cancelAnimationFrame(raf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buffer);
    };
  }, [bg, colorsKey, speed, grain, ceiling]);

  return (
    <div ref={containerRef} className={cn('relative isolate overflow-hidden', className)}>
      <canvas
        ref={canvasRef}
        aria-hidden
        // Hidden until the first frame is drawn, so a failed start shows
        // the plain dark ground behind it and never a blank box.
        style={{
          opacity: 0,
          ...(fadeBottom
            ? {
                maskImage: 'linear-gradient(to bottom, #000 0, var(--ramp-out))',
                WebkitMaskImage: 'linear-gradient(to bottom, #000 0, var(--ramp-out))'
              }
            : null)
        }}
        // -z-[1], like the `soft-dark` ground, and after it in the DOM, so
        // it paints over that ground and under the content.
        className="pointer-events-none absolute inset-0 -z-[1] h-full w-full transition-opacity duration-700"
      />
      {children}
    </div>
  );
}
