function move(id, data) {
  return Object.freeze({ id, cost: 0, lunge: 0, ...data });
}

const standingThrow = move('throw', {
  startup: 4, active: 2, recovery: 24, reach: 75, top: 116, height: 66,
  damage: 16, chip: 0, hitstun: 30, blockstun: 0, hitstop: 8, knockback: 9,
});

const kestrel = Object.freeze({
  id: 'kestrel', name: 'KESTREL', maxHp: 100, maxMeter: 100,
  speed: 7.2, jumpSpeed: 15.6, width: 66, height: 148, pushHalfWidth: 46,
  moves: Object.freeze({
    throw: standingThrow,
    air: move('air', {
      startup: 5, active: 9, recovery: 12, reach: 94, top: 24, height: 91,
      damage: 12, chip: 1, hitstun: 16, blockstun: 8, hitstop: 7, knockback: 3.1,
    }),
    light: move('light', {
      startup: 4, active: 3, recovery: 12, reach: 82, top: 114, height: 48,
      damage: 9, chip: 1, hitstun: 14, blockstun: 8, hitstop: 6, knockback: 2.1,
    }),
    heavy: move('heavy', {
      startup: 13, active: 4, recovery: 25, reach: 148, top: 127, height: 75,
      damage: 22, chip: 3, hitstun: 24, blockstun: 12, hitstop: 10, knockback: 5.7,
    }),
    special: move('special', {
      startup: 9, active: 6, recovery: 25, reach: 111, top: 124, height: 79,
      damage: 28, chip: 5, hitstun: 28, blockstun: 13, hitstop: 12, knockback: 7,
      cost: 45, lunge: 12,
    }),
  }),
});

const anvil = Object.freeze({
  id: 'anvil', name: 'ANVIL', maxHp: 100, maxMeter: 100,
  speed: 5.9, jumpSpeed: 14.9, width: 78, height: 159, pushHalfWidth: 54,
  moves: Object.freeze({
    throw: standingThrow,
    air: move('air', {
      startup: 5, active: 10, recovery: 14, reach: 100, top: 16, height: 111,
      damage: 13, chip: 1, hitstun: 18, blockstun: 9, hitstop: 8, knockback: 3.8,
    }),
    light: move('light', {
      startup: 5, active: 3, recovery: 13, reach: 91, top: 117, height: 54,
      damage: 10, chip: 1, hitstun: 15, blockstun: 8, hitstop: 6, knockback: 2.2,
    }),
    heavy: move('heavy', {
      startup: 15, active: 5, recovery: 27, reach: 165, top: 146, height: 88,
      damage: 25, chip: 3, hitstun: 26, blockstun: 13, hitstop: 10, knockback: 6.2,
    }),
    special: move('special', {
      startup: 19, active: 5, recovery: 30, reach: 226, top: 92, height: 57,
      damage: 33, chip: 5, hitstun: 33, blockstun: 15, hitstop: 13, knockback: 7.5,
      cost: 45,
    }),
  }),
});

export const FIGHTERS = Object.freeze([kestrel, anvil]);
