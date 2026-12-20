import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { JOGGING_SPEED_MPS } from './constants';
import { isJoggingSpeed } from './engine';
import { estimateSpeedMps, speedFromCadence, speedFromPaceSecondsPerMeter } from './motion';

describe('jogging speed estimate', () => {
  it('prefers platform speed or pace over the accelerometer cadence estimate', () => {
    assert.equal(speedFromPaceSecondsPerMeter(0.4), 2.5);
    assert.deepEqual(estimateSpeedMps({ platformSpeedMps: 2.4, cadenceStepsPerSecond: 1 }), {
      speedMps: 2.4,
      source: 'platform',
    });
    assert.deepEqual(estimateSpeedMps({ paceSecondsPerMeter: 0.4, cadenceStepsPerSecond: 1 }), {
      speedMps: 2.5,
      source: 'platform',
    });
  });

  it('estimates speed from cadence when pace and speed are unavailable', () => {
    const speed = speedFromCadence(2.2);
    assert.equal(speed, 2.2 * 1.05);
    assert.equal(isJoggingSpeed(speed), speed >= JOGGING_SPEED_MPS);
    assert.deepEqual(estimateSpeedMps({ cadenceStepsPerSecond: 1.5 }), {
      speedMps: 1.5 * 1.05,
      source: 'accelerometer',
    });
  });
});
