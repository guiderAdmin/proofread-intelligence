"use client";

import React, { useLayoutEffect, useRef, useState } from "react";

interface TaggingLeaderLineProps {
  rootRef: React.RefObject<HTMLDivElement | null>;
  fromId: string | null;
  toId: string | null;
  color?: string;
}

/**
 * Curved flexible SVG connector tying the active CG bounding box on the page preview
 * to its matching review card on the right (matching Proofreader's LeaderLine UX).
 */
export const TaggingLeaderLine: React.FC<TaggingLeaderLineProps> = ({
  rootRef,
  fromId,
  toId,
  color = "#D85B2A",
}) => {
  const [isVisible, setIsVisible] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const pathBgRef = useRef<SVGPathElement>(null);
  const pathMainRef = useRef<SVGPathElement>(null);
  const circleStartRef = useRef<SVGCircleElement>(null);
  const circleEndRef = useRef<SVGCircleElement>(null);

  useLayoutEffect(() => {
    const root = rootRef?.current;
    if (!root || !fromId || !toId) {
      setIsVisible(false);
      return undefined;
    }

    let rafId = 0;

    const draw = () => {
      const fromElement = document.getElementById(fromId);
      const toElement = document.getElementById(toId);

      if (!root || !fromElement || !toElement) {
        setIsVisible(false);
        return;
      }

      const r = root.getBoundingClientRect();
      const a = fromElement.getBoundingClientRect();
      const b = toElement.getBoundingClientRect();

      if (r.width === 0 || a.width === 0 || b.width === 0) {
        setIsVisible(false);
        return;
      }

      // Hide smoothly if either endpoint is completely scrolled out of its viewport container
      const fromScroll = fromElement.closest(".overflow-auto");
      const toScroll = toElement.closest(".overflow-y-auto");
      if (fromScroll) {
        const sr = fromScroll.getBoundingClientRect();
        if (a.bottom < sr.top || a.top > sr.bottom) {
          setIsVisible(false);
          return;
        }
      }
      if (toScroll) {
        const sr = toScroll.getBoundingClientRect();
        if (b.bottom < sr.top || b.top > sr.bottom) {
          setIsVisible(false);
          return;
        }
      }

      setIsVisible(true);

      const x1 = a.right - r.left;
      const y1 = Math.max(8, Math.min(r.height - 8, a.top + a.height / 2 - r.top));
      const x2 = b.left - r.left;
      const y2 = Math.max(8, Math.min(r.height - 8, b.top + Math.min(34, b.height / 2) - r.top));

      const curveSpan = Math.max(40, Math.abs(x2 - x1) * 0.5);
      const d = `M ${x1} ${y1} C ${x1 + curveSpan} ${y1}, ${x2 - curveSpan} ${y2}, ${x2} ${y2}`;

      if (svgRef.current) {
        svgRef.current.setAttribute("width", String(r.width));
        svgRef.current.setAttribute("height", String(r.height));
      }
      if (pathBgRef.current) pathBgRef.current.setAttribute("d", d);
      if (pathMainRef.current) pathMainRef.current.setAttribute("d", d);
      if (circleStartRef.current) {
        circleStartRef.current.setAttribute("cx", String(x1));
        circleStartRef.current.setAttribute("cy", String(y1));
      }
      if (circleEndRef.current) {
        circleEndRef.current.setAttribute("cx", String(x2));
        circleEndRef.current.setAttribute("cy", String(y2));
      }
    };

    const scheduleDraw = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(draw);
    };

    scheduleDraw();

    const ro = new ResizeObserver(scheduleDraw);
    ro.observe(root);
    window.addEventListener("scroll", scheduleDraw, true);
    window.addEventListener("resize", scheduleDraw);

    const interval = setInterval(scheduleDraw, 120);

    return () => {
      clearInterval(interval);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("scroll", scheduleDraw, true);
      window.removeEventListener("resize", scheduleDraw);
    };
  }, [rootRef, fromId, toId]);

  if (!fromId || !toId) return null;

  return (
    <svg
      ref={svgRef}
      className={`pointer-events-none absolute inset-0 z-40 hidden lg:block transition-opacity duration-200 ${
        isVisible ? "opacity-100" : "opacity-0"
      }`}
      style={{ overflow: "visible" }}
    >
      <path
        ref={pathBgRef}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        className="opacity-15"
      />
      <path
        ref={pathMainRef}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray="5 5"
        className="opacity-90 drop-shadow-2xs"
      />
      <circle
        ref={circleStartRef}
        r="3.5"
        fill="#fff"
        stroke={color}
        strokeWidth="2"
      />
      <circle
        ref={circleEndRef}
        r="3.5"
        fill="#fff"
        stroke={color}
        strokeWidth="2"
      />
    </svg>
  );
};
