"use client";

import { useEffect, useRef } from "react";

type Rgb = [number, number, number];
type Ripple = { x: number; y: number; start: number; color: Rgb };
type Cell = { x: number; y: number; seed: number; slot: number };

const BASE: Rgb = [17, 42, 39];
const VERDIGRIS: Rgb = [104, 190, 170];
const COPPER: Rgb = [226, 132, 74];
const ALERT: Rgb = [226, 84, 62];
const CODE_LENGTH = 6;
const RIPPLE_MS = 1600;

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const css = (c: Rgb) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})`;

/**
 * Decorative field of metal cells. During the code step six of them become
 * code slots, and `lit` of those are filled.
 */
export function HexField({
  codeStep,
  lit,
  alertAt,
  className,
}: {
  codeStep: boolean;
  lit: number;
  alertAt: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef({ codeStep, lit, alertAt });
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    target.current = { codeStep, lit, alertAt };
    redraw.current();
  }, [codeStep, lit, alertAt]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
    const slotGlow = new Array<number>(CODE_LENGTH).fill(0);
    const pointer = { x: -9999, y: -9999, strength: 0, inside: false };
    let slotsShown = 0;
    let seen = { ...target.current };
    let cells: Cell[] = [];
    let ripples: Ripple[] = [];
    let width = 0;
    let height = 0;
    let radius = 0;
    let frame = 0;

    const slotCell = (slot: number) => cells.find((c) => c.slot === slot);

    function layout() {
      const box = canvas!.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas!.width = Math.round(width * ratio);
      canvas!.height = Math.round(height * ratio);
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);

      radius = Math.min(40, Math.max(24, width / 17));
      const stepX = Math.sqrt(3) * radius;
      const stepY = 1.5 * radius;
      const rows = Math.ceil(height / 2 / stepY) + 1;
      const cols = Math.ceil(width / 2 / stepX) + 1;
      cells = [];
      for (let row = -rows; row <= rows; row++) {
        const shift = row % 2 === 0 ? 0.5 : 0;
        for (let col = -cols; col <= cols; col++) {
          const slot = row === 0 ? col + CODE_LENGTH / 2 : -1;
          cells.push({
            x: width / 2 + (col + shift) * stepX,
            y: height / 2 + row * stepY,
            seed: Math.random(),
            slot: slot >= 0 && slot < CODE_LENGTH ? slot : -1,
          });
        }
      }
    }

    function addRipple(x: number, y: number, color: Rgb) {
      if (motionQuery.matches) return;
      ripples = [...ripples.slice(-7), { x, y, color, start: performance.now() }];
    }

    function hexPath(x: number, y: number, r: number) {
      ctx!.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i + Math.PI / 6;
        ctx!.lineTo(x + r * Math.cos(angle), y + r * Math.sin(angle));
      }
      ctx!.closePath();
    }

    function draw(now: number) {
      const still = motionQuery.matches;
      const want = target.current;

      if (want.codeStep && !seen.codeStep) {
        addRipple(width / 2, height / 2, VERDIGRIS);
      }
      if (want.lit > seen.lit) {
        const cell = slotCell(want.lit - 1);
        if (cell) addRipple(cell.x, cell.y, COPPER);
      }
      if (want.alertAt > seen.alertAt) addRipple(width / 2, height / 2, ALERT);
      seen = { ...want };

      const ease = still ? 1 : 0.12;
      slotsShown += ((want.codeStep ? 1 : 0) - slotsShown) * ease;
      for (let i = 0; i < CODE_LENGTH; i++) {
        const goal = want.codeStep && i < want.lit ? 1 : 0;
        slotGlow[i] += (goal - slotGlow[i]) * ease;
      }
      pointer.strength += ((pointer.inside ? 1 : 0) - pointer.strength) * 0.08;
      ripples = ripples.filter((r) => now - r.start < RIPPLE_MS);

      ctx!.clearRect(0, 0, width, height);
      const time = still ? 0 : now / 1000;
      const reach = radius * 4.5;

      for (const cell of cells) {
        const wave =
          Math.sin(cell.x * 0.006 + time * 0.5) *
          Math.cos(cell.y * 0.008 - time * 0.35);
        let level = 0.08 + 0.1 * (wave + 1) * (0.5 + cell.seed * 0.7);

        const near = Math.hypot(cell.x - pointer.x, cell.y - pointer.y) / reach;
        if (near < 1) level += (1 - near) ** 2 * 0.6 * pointer.strength;

        let color = mix(BASE, VERDIGRIS, Math.min(level, 0.85));
        let lift = level * 0.05;

        for (const ripple of ripples) {
          const age = (now - ripple.start) / RIPPLE_MS;
          const front = age * Math.max(width, height) * 0.8;
          const gap =
            Math.abs(Math.hypot(cell.x - ripple.x, cell.y - ripple.y) - front) /
            (radius * 2.2);
          if (gap < 1) {
            const power = (1 - gap) ** 2 * (1 - age);
            color = mix(color, ripple.color, power * 0.75);
            lift += power * 0.08;
          }
        }

        if (cell.slot >= 0) {
          color = mix(color, BASE, slotsShown * 0.8);
          color = mix(color, COPPER, slotGlow[cell.slot]);
          lift += slotGlow[cell.slot] * 0.05;
        }

        hexPath(cell.x, cell.y, radius * (0.9 + lift));
        ctx!.fillStyle = css(color);
        ctx!.fill();
        if (cell.slot >= 0 && slotsShown > 0.01) {
          ctx!.globalAlpha = slotsShown;
          ctx!.strokeStyle = css(COPPER);
          ctx!.lineWidth = 2;
          ctx!.stroke();
          ctx!.globalAlpha = 1;
        }
      }
    }

    function loop(now: number) {
      draw(now);
      frame = requestAnimationFrame(loop);
    }

    // With reduced motion there is no loop: draw only when something changes.
    function start() {
      cancelAnimationFrame(frame);
      if (motionQuery.matches) draw(performance.now());
      else frame = requestAnimationFrame(loop);
    }

    redraw.current = () => {
      if (motionQuery.matches) draw(performance.now());
    };

    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
      pointer.inside = true;
    };
    const leave = () => {
      pointer.inside = false;
    };
    const press = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      addRipple(event.clientX - box.left, event.clientY - box.top, VERDIGRIS);
    };

    const observer = new ResizeObserver(() => {
      layout();
      draw(performance.now());
    });
    observer.observe(canvas);
    layout();
    start();
    motionQuery.addEventListener("change", start);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("pointerdown", press);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motionQuery.removeEventListener("change", start);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointerdown", press);
      redraw.current = () => {};
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
