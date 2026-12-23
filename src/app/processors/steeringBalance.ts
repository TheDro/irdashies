// TODO: Figure out what this means physically
const RATIO_MIN_CURVATURE = 0.001;

export interface SteeringBalanceSample {
  /** Steering wheel angle in radians. */
  steer: number;
  /** Yaw rate in radians per second, with the same handedness as steer. */
  yawRate: number;
  /** Speed in metres per second. */
  speed: number;
}

const finite = (value: number): boolean => Number.isFinite(value);

/** `|steer| / |yawRate / speed|` with curvature clamped to a minimum magnitude. */
const steeringRatio = (steer: number, yawRate: number, speed: number): number => {
  const curvature = yawRate / speed;
  const clampedCurvature = Math.max(Math.abs(curvature), RATIO_MIN_CURVATURE);
  return Math.abs(steer) / clampedCurvature;
};

/**
 * Tracks the steering-to-curvature ratio: `|steer| / |yawRate / speed|`,
 * with curvature clamped to a minimum magnitude to stay bounded through
 * left-right transitions. Undefined when below speed or reversing.
 */
export class SteeringBalanceEstimator {
  ratio: number | undefined;

  reset(): void {
    this.ratio = undefined;
  }

  update(sample: SteeringBalanceSample): void {
    const { steer, yawRate, speed } = sample;
    if (
      !finite(steer) ||
      !finite(yawRate) ||
      !finite(speed)
    ) {
      this.ratio = undefined;
      return;
    }

    this.ratio = steeringRatio(steer, yawRate, speed);
  }
}
