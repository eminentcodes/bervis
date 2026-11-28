'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function LandingMotion({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = main.current;
    if (!root || !window.IntersectionObserver || !window.matchMedia) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset.entered = 'true';
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12 });
    const scenes = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll-scene]'));
    let frame = 0;
    function paint() {
      frame = 0;
      const height = window.innerHeight;
      const positions = scenes.map(scene => {
        const rect = scene.getBoundingClientRect();
        if (scene.dataset.scrollScene === 'hero') return -rect.top / Math.max(1, rect.height);
        const signing = scene.dataset.scrollScene === 'signing';
        const start = height * (signing ? 0.65 : 0.93);
        const span = signing ? rect.height - height * 0.05 : Math.min(rect.height, height) + height * 0.40;
        return (start - rect.top) / Math.max(1, span);
      });
      scenes.forEach((scene, index) => {
        const progress = Math.max(0, Math.min(1, positions[index])).toFixed(3);
        if (scene.style.getPropertyValue('--scroll') !== progress) scene.style.setProperty('--scroll', progress);
      });
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(paint); }
    const size = window.ResizeObserver ? new ResizeObserver(schedule) : undefined;
    function stop() {
      observer.disconnect(); size?.disconnect(); window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame); frame = 0;
    }
    function sync() {
      stop();
      if (preference.matches) { scenes.forEach(scene => scene.style.removeProperty('--scroll')); return; }
      root?.querySelectorAll('[data-reveal]:not([data-entered])').forEach(element => observer.observe(element));
      if (root) size?.observe(root);
      window.addEventListener('scroll', schedule, { passive: true }); window.addEventListener('resize', schedule);
      paint();
    }
    sync();
    preference.addEventListener('change', sync);
    return () => { stop(); preference.removeEventListener('change', sync); };
  }, []);
  return <main className='landing-main' ref={main}>{children}</main>;
}
