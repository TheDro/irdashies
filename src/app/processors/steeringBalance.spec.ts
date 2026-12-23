import { describe, expect, it } from 'vitest';
import {
  SteeringBalanceEstimator,
  type SteeringBalanceSample,
} from './steeringBalance';

const STEP = 1 / 60;

/** Drives the estimator with a steady sample for some seconds on a shared clock. */
const createDriver = () => {
  const estimator = new SteeringBalanceEstimator();
  let time = 100;
  const run = (
    sample: Partial<SteeringBalanceSample>,
    seconds: number
  ): undefined => {
    for (let i = 0; i < Math.round(seconds / STEP); i += 1) {
      time += STEP;
      estimator.update({
        steer: 0,
        yawRate: 0,
        speed: 12,
        time,
        ...sample,
      });
    }
    return undefined;
  };
  const skip = (seconds: number) => {
    time += seconds;
  };
  return { estimator, run, skip };
};

const corner = (
  steer: number,
  curvature: number,
  speed = 12
): Partial<SteeringBalanceSample> => ({
  steer,
  yawRate: speed * curvature,
  speed,
});

describe('SteeringBalanceEstimator', () => {
  describe('ratio', () => {
    const ratioAfter = (
      sample: Partial<SteeringBalanceSample>
    ): number | undefined => {
      const driver = createDriver();
      driver.run(sample, 1);
      return driver.estimator.ratio;
    };

    it('reads without needing calibration', () => {
      const driver = createDriver();
      driver.run(corner(1, 0.02), 1);
      expect(driver.estimator.ratio).toBeDefined();
    });

    it('reads undefined until above speed', () => {
      const driver = createDriver();
      expect(driver.estimator.ratio).toBeUndefined();
    });

    it('reads steer / curvature at full speed', () => {
      // steer=0.8, curvature=0.02 → ratio=40
      expect(ratioAfter(corner(0.8, 0.02))).toBeCloseTo(40, 1);
    });

    it('reads the same magnitude in both directions', () => {
      expect(ratioAfter(corner(1, 0.02))).toBeCloseTo(50, 1);
      expect(ratioAfter(corner(-1, -0.02))).toBeCloseTo(50, 1);
    });

    it('reads defined for countersteering', () => {
      // steer=-0.2, curvature=0.02 → |steer| / clamp(0.02, 0.05) = 0.2/0.05 = 4
      expect(ratioAfter(corner(-0.2, 0.02))).toBeCloseTo(4, 1);
    });

    it('clamps to minimum curvature when there is no yaw', () => {
      // steer=0.5, curvature=0 → 0.5 / RATIO_MIN_CURVATURE = 0.5/0.05 = 10
      expect(ratioAfter(corner(0.5, 0))).toBeCloseTo(10, 1);
    });

    it('reads undefined when slow or reversing', () => {
      const driver = createDriver();
      driver.run(corner(1, 0.02), 1);
      expect(driver.estimator.ratio).toBeDefined();
      driver.run({ ...corner(1, 0.02), speed: 5 }, 0.1);
      expect(driver.estimator.ratio).toBeUndefined();
    });

    it('reads undefined while reversing', () => {
      expect(ratioAfter({ ...corner(1, 0.02), gear: -1 })).toBeUndefined();
    });

    it('holds ratio undefined on a paused clock', () => {
      const estimator = new SteeringBalanceEstimator();
      const sample = { steer: 0.8, yawRate: 0.2, speed: 12 };
      estimator.update({ ...sample, time: 1.0 });
      estimator.update({ ...sample, time: 1.0 });
      expect(estimator.ratio).toBeUndefined();
    });

    it('re-primes after a seek without losing ratio', () => {
      const driver = createDriver();
      driver.run(corner(1, 0.02), 1);
      driver.skip(-50);
      driver.run(corner(0.8, 0.02), 0.02);
      expect(driver.estimator.ratio).toBeDefined();
    });

    it('clears on reset', () => {
      const driver = createDriver();
      driver.run(corner(1, 0.02), 1);
      driver.estimator.reset();
      expect(driver.estimator.ratio).toBeUndefined();
    });
  });
});
