'use client';

import { useEffect, useState } from 'react';

export type DetectedScreenProfile = 'tablet' | 'tv';

/**
 * Adaptive Multi-Screen detector:
 * - Large landscape displays (>= 1600px) without coarse touch pointer -> recommends TV Kiosk mode
 * - Touch devices / tablets / standard laptops -> Interactive Control View (Tablet)
 */
export function useScreenMode() {
  const [recommendedMode, setRecommendedMode] = useState<DetectedScreenProfile>('tablet');
  const [viewport, setViewport] = useState({ width: 0, height: 0, isTouch: true });

  useEffect(() => {
    function evaluate() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const isCoarse = window.matchMedia('(pointer: coarse)').matches;
      const isTVLike = width >= 1600 && !isCoarse;
      setViewport({ width, height, isTouch: isCoarse });
      setRecommendedMode(isTVLike ? 'tv' : 'tablet');
    }

    evaluate();
    window.addEventListener('resize', evaluate);
    return () => window.removeEventListener('resize', evaluate);
  }, []);

  return { recommendedMode, viewport };
}
