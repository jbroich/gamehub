import type { Vector } from "./matrix";

/** Place, size, and the color with its opacity. */
export const numbersPerParticle = 8;
const mostParticles = 420;

interface Particle {
  place: [number, number, number];
  speed: [number, number, number];
  size: number;
  growth: number;
  color: Vector;
  opacity: number;
  /** Light is added to what is behind it, smoke covers it. */
  isLight: boolean;
  age: number;
  lifetime: number;
}

const between = (from: number, to: number) =>
  from + Math.random() * (to - from);

/** Smoke and sparks that disappear after a moment. */
export class Particles {
  private readonly particles: Particle[] = [];
  private readonly numbers = new Float32Array(
    mostParticles * numbersPerParticle,
  );

  private add(particle: Omit<Particle, "age">) {
    // The oldest ones are almost gone anyway.
    if (this.particles.length >= mostParticles) this.particles.shift();
    this.particles.push({ ...particle, age: 0 });
  }

  /** In a ring along the floor, for example where somebody lands. */
  addRing([x, y, z]: Vector, count: number, speed: number) {
    for (let index = 0; index < count; index++) {
      const angle = ((index + Math.random()) / count) * 2 * Math.PI;
      const outwards = speed * between(0.7, 1.2);
      this.add({
        place: [x + Math.sin(angle) * 0.3, y + 0.12, z + Math.cos(angle) * 0.3],
        speed: [
          Math.sin(angle) * outwards,
          between(0.2, 0.9),
          Math.cos(angle) * outwards,
        ],
        size: between(0.22, 0.42),
        growth: 1.1,
        color: [1, 0.97, 0.94],
        opacity: 0.75,
        isLight: false,
        lifetime: between(0.4, 0.75),
      });
    }
  }

  /** Behind somebody who runs. */
  addDust([x, y, z]: Vector) {
    this.add({
      place: [x + between(-0.2, 0.2), y + 0.1, z + between(-0.2, 0.2)],
      speed: [between(-0.4, 0.4), between(0.4, 1), between(-0.4, 0.4)],
      size: between(0.14, 0.26),
      growth: 0.9,
      color: [1, 0.96, 0.92],
      opacity: 0.5,
      isLight: false,
      lifetime: between(0.35, 0.6),
    });
  }

  /** Out of the jet of somebody who climbs. */
  addSparks([x, y, z]: Vector, count: number) {
    for (let index = 0; index < count; index++) {
      this.add({
        place: [x + between(-0.1, 0.1), y, z + between(-0.1, 0.1)],
        speed: [between(-1.2, 1.2), between(-5, -2), between(-1.2, 1.2)],
        size: between(0.08, 0.17),
        growth: -0.2,
        color: [0.45, 0.85, 1],
        opacity: 1,
        isLight: true,
        lifetime: between(0.18, 0.35),
      });
    }
  }

  move(seconds: number) {
    for (let index = this.particles.length - 1; index >= 0; index--) {
      const particle = this.particles[index];
      if (!particle) continue;
      particle.age += seconds;
      if (particle.age > particle.lifetime) {
        this.particles.splice(index, 1);
        continue;
      }
      const { place, speed } = particle;
      place[0] += speed[0] * seconds;
      // Nothing gets through the floor.
      place[1] = Math.max(0.05, place[1] + speed[1] * seconds);
      place[2] += speed[2] * seconds;
      const slowdown = Math.exp(-seconds * 3.5);
      for (const axis of [0, 1, 2] as const) speed[axis] *= slowdown;
      particle.size = Math.max(0.01, particle.size + particle.growth * seconds);
    }
  }

  /** For the graphics card, see `numbersPerParticle`. */
  describe(): { numbers: Float32Array<ArrayBuffer>; count: number } {
    this.particles.forEach((particle, index) => {
      const { place, size, color, age, lifetime, isLight } = particle;
      const opacity = particle.opacity * (1 - (age / lifetime) ** 2);
      this.numbers.set(
        [
          ...place,
          size,
          color[0] * opacity,
          color[1] * opacity,
          color[2] * opacity,
          isLight ? 0 : opacity,
        ],
        index * numbersPerParticle,
      );
    });
    return { numbers: this.numbers, count: this.particles.length };
  }
}
