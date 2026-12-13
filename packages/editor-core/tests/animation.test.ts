import { describe, it, expect } from 'vitest';
import { applyEasing, lerp, sampleProperty } from '../src/animation.js';
import type { AnimationClip } from '../src/types.js';

describe('animation', () => {
  it('linear easing', () => { expect(applyEasing(0.5, 'linear')).toBeCloseTo(0.5); });
  it('ease-in slower start', () => { expect(applyEasing(0.5, 'ease-in')).toBeLessThan(0.5); });
  it('ease-out faster start', () => { expect(applyEasing(0.5, 'ease-out')).toBeGreaterThan(0.5); });
  it('ease-in-out midpoint', () => { expect(applyEasing(0.5, 'ease-in-out')).toBeCloseTo(0.5); });
  it('lerp', () => { expect(lerp(0, 10, 0.25)).toBe(2.5); });
  it('sampleProperty interpolates', () => {
    const clip: AnimationClip = { id: 'c1', name: 't', duration: 2, loop: true, keyframes: [
      { id: 'k1', objectId: 'o1', time: 0, property: 'position', value: { x: 0, y: 0, z: 0 }, interpolation: 'linear' },
      { id: 'k2', objectId: 'o1', time: 2, property: 'position', value: { x: 4, y: 0, z: 0 }, interpolation: 'linear' },
    ]};
    expect(sampleProperty(clip, 'o1', 'position', 1)?.x).toBeCloseTo(2);
    expect(sampleProperty(clip, 'o1', 'position', 0)?.x).toBe(0);
    expect(sampleProperty(clip, 'o1', 'position', 99)?.x).toBe(4);
    expect(sampleProperty(clip, 'missing', 'position', 1)).toBeNull();
  });
});
