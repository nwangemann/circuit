/** Rain on the wet road: rings where drops land, streaks in the air, spray behind the car. */
export const RAIN = {
  rings: {
    cell: 1.2,
    minPeriod: 1.5,
    maxPeriod: 3,
    life: 0.8,
    radius: 0.5,
    width: 0.06,
    bend: 0.008,
    fade: 60,
  },
  streaks: {
    count: { high: 600, medium: 300, low: 0 },
    length: 0.4,
    speed: 9,
    slantDeg: 8,
    strength: 0.5,
  },
  spray: {
    perCar: 24,
    fromSpeed: 10,
    life: 0.5,
    rise: 0.6,
    size: 0.5,
    maxPixels: 48,
    strength: 0.35,
  },
} as const;

/** A ring's radius (metres) and strength (0 to 1) `age` seconds after its drop landed. */
export function ringAt(age: number): { radius: number; strength: number } {
  const { life, radius } = RAIN.rings;
  if (age < 0 || age >= life) return { radius: 0, strength: 0 };
  return { radius: (radius * age) / life, strength: 1 - age / life };
}
