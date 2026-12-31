/**
 * The sky and its colors, for every program of the graphics card, so that sky,
 * haze and reflections fit together without a seam.
 */

/** Seen from the ground, where the sun is. It comes from the left behind whoever enters. */
export const towardsSun = [-0.6, 0.66, 0.38] as const;

/** Below, everything disappears in mist. In meters. */
export const mistHeight = -26;

/** The programs calculate with the brightness of light and not of the screen. */
const toLight = (color: number): string => {
  const channels = [color >> 16, (color >> 8) & 255, color & 255].map(
    (channel) => {
      const share = channel / 255;
      return share <= 0.04045
        ? share / 12.92
        : ((share + 0.055) / 1.055) ** 2.4;
    },
  );
  return `vec3(${channels.map((channel) => channel.toFixed(4)).join(", ")})`;
};

/** A calm afternoon, in the colors of the hub */
export const surroundings = `
const vec3 sun = normalize(vec3(${towardsSun.join(", ")}));
const vec3 sunLight = ${toLight(0xffe6c8)} * 2.35;
const vec3 skyHigh = ${toLight(0x4a58b8)};
const vec3 skyMiddle = ${toLight(0x8f9ee0)};
const vec3 skyLow = ${toLight(0xe3cfe6)};
const vec3 skyGlow = ${toLight(0xffc9a4)};
const vec3 mist = ${toLight(0xb6b0dc)};
const vec3 mistLight = ${toLight(0xd6cdea)};
/** The lamps of a studio, which only shiny things mirror */
const vec3 lampLight = ${toLight(0xfffaf2)};
/** What comes from the mist below */
const vec3 lightFromBelow = vec3(0.5, 0.49, 0.64);
vec3 toLight(vec3 color) { return color * color * (color * 0.3 + 0.7); }
vec3 readSky(vec3 look) {
  vec3 color = mix(skyLow, skyMiddle, smoothstep(0.0, 0.26, look.y));
  color = mix(color, skyHigh, smoothstep(0.16, 0.8, look.y));
  float belowSun = 0.5 + 0.5 * dot(look.xz / max(length(look.xz), 0.001), normalize(sun.xz));
  color = mix(color, skyGlow, 0.4 * belowSun * belowSun * exp(-abs(look.y) * 6.0));
  return mix(color, mist, smoothstep(0.02, -0.3, look.y));
}
/** A large soft lamp, like in the studio of a photographer */
float readLamp(vec3 look, vec3 middle, vec2 size) {
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.01), middle));
  vec2 away = abs(vec2(dot(look, side), dot(look, cross(middle, side)))) / size;
  float edge = pow(pow(away.x, 5.0) + pow(away.y, 5.0), 0.2);
  return step(0.0, dot(look, middle)) * (1.0 - smoothstep(0.75, 1.1, edge));
}
vec3 mirrorSurroundings(vec3 look) {
  vec3 color = mix(mistLight * 0.7, readSky(look), smoothstep(-0.08, 0.05, look.y));
  color += lampLight * 2.6 * readLamp(look, normalize(vec3(-0.35, 0.95, 0.55)), vec2(0.44, 0.22));
  return color + lampLight * 1.6 * readLamp(look, normalize(vec3(0.95, 0.4, 0.45)), vec2(0.13, 0.42));
}
/** Far things take on the color of the sky, and what is far below disappears in the mist. */
vec3 addHaze(vec3 color, vec3 place, vec3 eye) {
  vec3 ray = place - eye;
  float far = length(ray);
  color = mix(color, readSky(ray / max(far, 0.001)) * 0.96, 0.9 * smoothstep(70.0, 470.0, far));
  return mix(color, mist, 0.97 * smoothstep(-8.0, ${mistHeight.toFixed(1)}, place.y));
}
float random(vec2 place) {
  vec3 mixed = fract(vec3(place.xyx) * 0.1031);
  mixed += dot(mixed, mixed.yzx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}
float readNoise(vec2 place) {
  vec2 cell = floor(place);
  vec2 inside = fract(place);
  inside = inside * inside * (3.0 - 2.0 * inside);
  return mix(
    mix(random(cell), random(cell + vec2(1.0, 0.0)), inside.x),
    mix(random(cell + vec2(0.0, 1.0)), random(cell + vec2(1.0, 1.0)), inside.x),
    inside.y
  );
}
`;

/** For everything that is painted on the whole picture. */
export const fullPicture = `#version 300 es
layout(location = 0) in vec2 corner;
out vec2 place;
void main() {
  place = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;
