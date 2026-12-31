/**
 * The sky and its colors, for every program of the graphics card, so that sky,
 * clouds, haze and reflections fit together without a seam.
 */

/** Seen from the ground, where the sun is. It comes from the left behind whoever enters. */
export const towardsSun = [-0.6, 0.66, 0.38] as const;

/** The middle of the lowest clouds, and how high they rise from there, in meters. */
export const sea = { bottom: -39, height: 27, tile: 230 } as const;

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

/** A clear morning above the clouds */
export const surroundings = `
const vec3 sun = normalize(vec3(${towardsSun.join(", ")}));
/** Clouds look best in low light, which draws long shadows. */
const vec3 cloudSun = normalize(vec3(sun.x, sun.y * 0.62, sun.z));
const vec3 sunLight = ${toLight(0xffe9c4)} * 2.75;
const vec3 skyHigh = ${toLight(0x1479cf)};
const vec3 skyMiddle = ${toLight(0x6fcbf3)};
const vec3 skyLow = ${toLight(0xdcf1fa)};
const vec3 skyGlow = ${toLight(0xffb487)};
const vec3 cloudLight = ${toLight(0xfffaf2)};
const vec3 cloudShade = ${toLight(0x7ea9ec)};
const vec3 cloudGlow = ${toLight(0xffb396)};
/** What comes from the clouds below */
const vec3 lightFromBelow = vec3(0.6, 0.63, 0.74);
vec3 toLight(vec3 color) { return color * color * (color * 0.3 + 0.7); }
vec3 readSky(vec3 look) {
  vec3 color = mix(skyLow, skyMiddle, smoothstep(-0.04, 0.2, look.y));
  color = mix(color, skyHigh, smoothstep(0.08, 0.7, look.y));
  float towards = max(dot(look, sun), 0.0);
  float belowSun = 0.5 + 0.5 * dot(look.xz / max(length(look.xz), 0.001), normalize(sun.xz));
  color = mix(color, skyGlow, 0.55 * belowSun * belowSun * belowSun * exp(-abs(look.y) * 7.0));
  return color + skyGlow * (0.16 * pow(towards, 8.0) + 0.35 * pow(towards, 60.0));
}
/** A large soft lamp, like in the studio of a photographer */
float readLamp(vec3 look, vec3 middle, vec2 size) {
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.01), middle));
  vec2 away = abs(vec2(dot(look, side), dot(look, cross(middle, side)))) / size;
  float edge = pow(pow(away.x, 5.0) + pow(away.y, 5.0), 0.2);
  return step(0.0, dot(look, middle)) * (1.0 - smoothstep(0.75, 1.1, edge));
}
vec3 mirrorSurroundings(vec3 look) {
  vec3 color = mix(cloudLight * 0.7, readSky(look), smoothstep(-0.08, 0.05, look.y));
  color += cloudLight * 2.6 * readLamp(look, normalize(vec3(-0.35, 0.95, 0.55)), vec2(0.44, 0.22));
  return color + cloudLight * 1.6 * readLamp(look, normalize(vec3(0.95, 0.4, 0.45)), vec2(0.13, 0.42));
}
/** Far things take on the color of the sky, and what sinks into the clouds disappears. */
vec3 addHaze(vec3 color, vec3 place, vec3 eye) {
  vec3 ray = place - eye;
  float far = length(ray);
  color = mix(color, readSky(ray / max(far, 0.001)) * 0.96, 0.9 * smoothstep(70.0, 470.0, far));
  return mix(color, mix(cloudShade, cloudLight, 0.6), 0.94 * smoothstep(-9.0, -19.0, place.y));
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
