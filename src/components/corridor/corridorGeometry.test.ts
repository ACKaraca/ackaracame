import { describe, expect, it } from 'vitest';
import { createFrame, frameAt, mainCurve } from './corridorGeometry';

describe('corridorGeometry frameAt', () => {
  it('produces the same orthonormal frame whether allocating or writing into out', () => {
    const curve = mainCurve(96);
    const out = createFrame();
    const distances = [-10, 0, 12.5, 40, curve.getLength(), curve.getLength() + 20];

    for (const distance of distances) {
      const allocated = frameAt(curve, distance);
      const reused = frameAt(curve, distance, out);

      expect(reused).toBe(out);
      expect(reused.point.distanceTo(allocated.point)).toBeLessThan(1e-6);
      expect(reused.tangent.distanceTo(allocated.tangent)).toBeLessThan(1e-6);
      expect(reused.right.distanceTo(allocated.right)).toBeLessThan(1e-6);
      expect(reused.up.distanceTo(allocated.up)).toBeLessThan(1e-6);
    }
  });

  it('reuses the exact out frame and vector instances across repeated calls', () => {
    const curve = mainCurve(64);
    const out = createFrame();
    const { point, tangent, right, up } = out;

    const first = frameAt(curve, 8, out);
    const second = frameAt(curve, 32, out);

    expect(first).toBe(out);
    expect(second).toBe(out);
    expect(second.point).toBe(point);
    expect(second.tangent).toBe(tangent);
    expect(second.right).toBe(right);
    expect(second.up).toBe(up);
  });
});
