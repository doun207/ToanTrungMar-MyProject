'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TooltipState {
  text: string;
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'CODE', 'PRE']);

function findOverflowTarget(start: EventTarget | null): { el: HTMLElement; text: string } | null {
  if (!(start instanceof HTMLElement)) return null;

  let current: HTMLElement | null = start;
  let depth = 0;

  while (current && depth < 5) {
    if (SKIP_TAGS.has(current.tagName)) return null;
    if (current.getAttribute('data-no-overflow-tooltip') === 'true') return null;

    const explicitFullText = current.getAttribute('data-full-text');
    const isHorizontalClipped = current.scrollWidth > current.clientWidth + 1;
    const isVerticalClipped =
      current.scrollHeight > current.clientHeight + 2 &&
      window.getComputedStyle(current).overflowY !== 'auto' &&
      window.getComputedStyle(current).overflowY !== 'scroll';

    if (explicitFullText && explicitFullText.trim().length > 0) {
      const normalized = explicitFullText.trim();
      const visibleText = (current.innerText || current.textContent || '').trim();
      if (isHorizontalClipped || isVerticalClipped || normalized.length > visibleText.length + 2) {
        return { el: current, text: normalized };
      }
    }

    if (isHorizontalClipped || isVerticalClipped) {
      const style = window.getComputedStyle(current);
      const isTruncatedStyle =
        style.textOverflow === 'ellipsis' ||
        style.overflowX === 'hidden' ||
        style.overflow === 'hidden' ||
        style.webkitLineClamp !== 'none';

      if (isTruncatedStyle || current.className.toString().includes('truncate')) {
        const rawText = (current.innerText || current.textContent || '').replace(/\s+/g, ' ').trim();
        if (rawText.length > 0 && rawText.length <= 1200) {
          return { el: current, text: rawText };
        }
      }
    }

    current = current.parentElement;
    depth += 1;
  }

  return null;
}

export function AutoOverflowTooltip() {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [mounted, setMounted] = useState(false);

  const activeElRef = useRef<HTMLElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);

    if (typeof window === 'undefined' || !window.matchMedia) {
      return undefined;
    }

    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!canHover.matches) {
      return undefined;
    }

    const restoreNativeTitle = (el: HTMLElement | null) => {
      if (!el) return;
      const origTitle = el.getAttribute('data-orig-title');
      if (origTitle !== null) {
        el.setAttribute('title', origTitle);
        el.removeAttribute('data-orig-title');
      }
    };

    const clearTooltip = () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
      restoreNativeTitle(activeElRef.current);
      activeElRef.current = null;
      setTooltip(null);
    };

    const showForTarget = (el: HTMLElement, text: string) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      if (el.hasAttribute('title')) {
        const currentTitle = el.getAttribute('title') || '';
        el.setAttribute('data-orig-title', currentTitle);
        el.removeAttribute('title');
      }

      activeElRef.current = el;

      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const showBelow = rect.top < 72 || rect.bottom + 84 < viewportH / 2;
      const top = showBelow ? Math.min(viewportH - 16, rect.bottom + 6) : Math.max(12, rect.top - 6);
      const centerX = rect.left + rect.width / 2;
      const clampedLeft = Math.max(16, Math.min(viewportW - 16, centerX));

      setTooltip({
        text,
        top,
        left: clampedLeft,
        placement: showBelow ? 'bottom' : 'top',
      });
    };

    const handlePointerOver = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;

      const found = findOverflowTarget(event.target);
      if (!found) {
        if (activeElRef.current && event.target instanceof Node && !activeElRef.current.contains(event.target)) {
          clearTooltip();
        }
        return;
      }

      if (activeElRef.current === found.el) return;

      clearTooltip();
      activeElRef.current = found.el;

      hoverTimerRef.current = window.setTimeout(() => {
        if (activeElRef.current === found.el && document.body.contains(found.el)) {
          showForTarget(found.el, found.text);
        }
      }, 120);
    };

    const handlePointerOut = (event: PointerEvent) => {
      const el = activeElRef.current;
      if (!el) return;
      const related = event.relatedTarget;
      if (related instanceof Node && el.contains(related)) return;
      clearTooltip();
    };

    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    window.addEventListener('scroll', clearTooltip, true);
    window.addEventListener('resize', clearTooltip);
    document.addEventListener('keydown', clearTooltip);

    return () => {
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      window.removeEventListener('scroll', clearTooltip, true);
      window.removeEventListener('resize', clearTooltip);
      document.removeEventListener('keydown', clearTooltip);
      clearTooltip();
    };
  }, []);

  if (!mounted || !tooltip || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="tooltip"
      aria-live="off"
      style={{
        top: `${tooltip.top}px`,
        left: `${tooltip.left}px`,
        transform:
          tooltip.placement === 'bottom' ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
      }}
      className="pointer-events-none fixed z-[140] max-w-[min(420px,calc(100vw-24px))] rounded-xl border border-slate-700/80 bg-slate-900/95 px-3 py-2 text-xs font-medium leading-relaxed text-white shadow-xl backdrop-blur-xs break-words whitespace-pre-wrap animate-in fade-in duration-100"
    >
      {tooltip.text}
    </div>,
    document.body,
  );
}
