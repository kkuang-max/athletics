"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Playback clock for a clip of `duration` seconds. Supports speed, looping a
 * segment, and frame stepping.
 */
export function usePlayback(duration: number, fps: number, initialSpeed = 0.5, initialT = 0) {
  const [t, setTState] = useState(initialT);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(initialSpeed);
  const [loop, setLoop] = useState<[number, number] | null>(null);
  const tRef = useRef(t);
  const raf = useRef<number | null>(null);

  const setT = useCallback(
    (v: number) => {
      const c = Math.max(0, Math.min(duration, v));
      tRef.current = c;
      setTState(c);
    },
    [duration],
  );

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = ((now - last) / 1000) * speed;
      last = now;
      let next = tRef.current + dt;
      const [a, b] = loop ?? [0, duration];
      if (next >= b) {
        if (loop) next = a + ((next - a) % Math.max(0.01, b - a));
        else {
          next = duration;
          tRef.current = next;
          setTState(next);
          setPlaying(false);
          return;
        }
      }
      if (loop && next < a) next = a;
      tRef.current = next;
      setTState(next);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [playing, speed, loop, duration]);

  const play = useCallback(() => {
    const [a, b] = loop ?? [0, duration];
    if (tRef.current >= b - 1e-3 || tRef.current < a) setT(a);
    setPlaying(true);
  }, [loop, duration, setT]);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, play, pause]);
  const step = useCallback(
    (dir: 1 | -1) => {
      setPlaying(false);
      const f = Math.round(tRef.current * fps) + dir;
      setT(f / fps);
    },
    [fps, setT],
  );
  const restart = useCallback(() => {
    setT(loop ? loop[0] : 0);
    setPlaying(true);
  }, [loop, setT]);

  return { t, setT, playing, play, pause, toggle, step, restart, speed, setSpeed, loop, setLoop };
}

/** Global keyboard shortcuts for a player: space, arrows, home. */
export function usePlayerKeys(player: { toggle: () => void; step: (d: 1 | -1) => void; restart: () => void }) {
  const ref = useRef(player);
  useEffect(() => {
    ref.current = player;
  });
  useEffect(() => {
    const p = ref;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [role=slider], .stage, [contenteditable]")) return;
      if (e.key === " " && !el.closest("button, a")) {
        e.preventDefault();
        p.current.toggle();
      } else if (e.key === "ArrowRight" || e.key === ".") {
        e.preventDefault();
        p.current.step(1);
      } else if (e.key === "ArrowLeft" || e.key === ",") {
        e.preventDefault();
        p.current.step(-1);
      } else if (e.key === "Home") {
        e.preventDefault();
        p.current.restart();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
