import { describe, expect, it } from 'vitest';
import type { Session, Telemetry } from '@irdashies/types';
import { DriverControlsProcessor } from './DriverControlsProcessor';

const frame = (values: Record<string, number | boolean>): Telemetry =>
  Object.fromEntries(
    Object.entries(values).map(([key, current]) => [key, { value: [current] }])
  ) as unknown as Telemetry;

describe('DriverControlsProcessor', () => {
  it('projects full-precision input and engine values', () => {
    const processor = new DriverControlsProcessor();
    processor.init({} as Session);
    processor.onFrame(
      frame({
        Brake: 0.123456,
        BrakeRaw: 0.223456,
        Throttle: 0.765432,
        Clutch: 0.25,
        Gear: 3,
        Speed: 52.4,
        SteeringWheelAngle: -0.4321,
        BrakeABSactive: true,
        YawRate: 0.05678,
        RPM: 6342,
        LatAccel: -3.21,
        LongAccel: 6.54,
      })
    );

    expect(processor.snapshot()).toMatchObject({
      brake: 0.123456,
      brakeRaw: 0.223456,
      throttle: 0.765432,
      clutch: 0.25,
      gear: 3,
      speed: 52.4,
      steeringWheelAngle: -0.4321,
      brakeAbsActive: true,
      rpm: 6342,
      latAccel: -3.21,
      longAccel: 6.54,
      version: 1,
    });
  });

  it('publishes only changes and resets at lifecycle boundaries', () => {
    const processor = new DriverControlsProcessor();
    const telemetry = frame({ Gear: 2, RPM: 5000, YawRate: 0.01 });
    processor.onFrame(telemetry);
    expect(processor.snapshot().version).toBe(1);
    processor.onFrame(telemetry);
    expect(processor.snapshot().version).toBe(1);

    processor.onLifecycle({ type: 'sessionNumChange' });
    expect(processor.snapshot()).toMatchObject({
      gear: undefined,
      rpm: undefined,
      steeringRatio: undefined,
      latAccel: undefined,
      longAccel: undefined,
      version: 2,
    });
  });

  describe('steering ratio', () => {
    const session = (carId: number) =>
      ({
        DriverInfo: {
          DriverCarIdx: 3,
          Drivers: [{ CarIdx: 3, CarID: carId }],
        },
      }) as unknown as Session;

    const drive = (
      processor: DriverControlsProcessor,
      values: Record<string, number>,
      seconds: number,
      start: number
    ) => {
      for (let i = 1; i <= seconds * 60; i += 1) {
        processor.onFrame(
          frame({ Gear: 3, SessionTime: start + i / 60, ...values })
        );
      }
      return start + seconds;
    };
    const cornering = {
      SteeringWheelAngle: 1,
      YawRate: 0.24,
      Speed: 12,
      LatAccel: 2,
    };

    it('reads a ratio immediately once above speed', () => {
      const processor = new DriverControlsProcessor();
      processor.init(session(1));
      drive(processor, cornering, 1, 0);
      expect(processor.snapshot().steeringRatio).toBeDefined();
    });

    it('clears on lifecycle boundaries and car changes', () => {
      const processor = new DriverControlsProcessor();
      processor.init(session(1));
      let time = drive(processor, cornering, 1, 0);
      expect(processor.snapshot().steeringRatio).toBeDefined();

      processor.init(session(2));
      time = drive(processor, { ...cornering, Speed: 5 }, 0.1, time);
      expect(processor.snapshot().steeringRatio).toBeUndefined();

      processor.onLifecycle({ type: 'disconnect' });
      drive(processor, cornering, 1, time);
      expect(processor.snapshot().steeringRatio).toBeUndefined();
    });
  });
});
