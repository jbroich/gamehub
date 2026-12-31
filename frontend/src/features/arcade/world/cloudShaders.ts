import { fullPicture, sea, surroundings } from "./surroundings";

/** How large the pattern below is, in pixels. */
export const billowSize = 1024;

/** Balls of different sizes on top of each other, in a pattern that repeats. */
export const billowHeightProgram = {
  vertex: fullPicture,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
out vec4 pixel;
vec3 scatter(vec2 cell, float seed) {
  vec3 mixed = fract(vec3(cell.xyx + seed * 7.3) * vec3(0.1031, 0.1030, 0.0973));
  mixed += dot(mixed, mixed.yxz + 33.33);
  return fract((mixed.xxy + mixed.yzz) * mixed.zyx);
}
/** Half a ball in every cell */
float pile(vec2 spot, float cells, float seed) {
  vec2 cell = floor(spot * cells);
  vec2 inside = fract(spot * cells);
  float top = 0.0;
  for (int row = -1; row <= 1; row++) {
    for (int column = -1; column <= 1; column++) {
      vec2 neighbor = vec2(float(column), float(row));
      vec3 numbers = scatter(mod(cell + neighbor, cells), seed);
      float radius = mix(0.55, 1.0, numbers.z);
      vec2 away = neighbor + 0.15 + 0.7 * numbers.xy - inside;
      float height = radius * sqrt(max(0.0, 1.0 - dot(away, away) / (radius * radius)));
      float blend = max(0.24 - abs(top - height), 0.0) / 0.24;
      top = max(top, height) + blend * blend * 0.06;
    }
  }
  return top;
}
void main() {
  const float turn = 6.2831853;
  vec2 spot = place + 0.012 * vec2(sin(turn * place.y * 3.0), sin(turn * (place.x * 2.0 + 0.3)));
  float swell = 0.5 + 0.25 * sin(turn * (place.x + place.y * 2.0)) + 0.25 * sin(turn * (place.x * 2.0 - place.y + 0.4));
  float height = 0.56 * pile(spot, 5.0, 1.0) * (0.5 + 0.5 * swell);
  height += 0.29 * pile(spot + 0.02 * height, 11.0, 2.0) * (0.45 + 0.55 * swell);
  height += 0.095 * pile(spot + 0.03 * height, 26.0, 3.0);
  height += 0.03 * pile(spot + 0.03 * height, 57.0, 4.0);
  height += 0.008 * pile(spot, 121.0, 5.0);
  pixel = vec4(height, 0.0, 0.0, 1.0);
}`,
};

/** Height, both slopes, and how deep a place lies between the others. */
export const billowProgram = {
  vertex: fullPicture,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
uniform sampler2D heights;
out vec4 pixel;
void main() {
  const float pixelStep = 1.0 / ${billowSize.toFixed(1)};
  float height = texture(heights, place).r;
  float slopeX = texture(heights, place + vec2(pixelStep, 0.0)).r - texture(heights, place - vec2(pixelStep, 0.0)).r;
  float slopeZ = texture(heights, place + vec2(0.0, pixelStep)).r - texture(heights, place - vec2(0.0, pixelStep)).r;
  float hollow = 0.0;
  for (int level = 3; level <= 7; level++) hollow += textureLod(heights, place, float(level)).r - height;
  pixel = vec4(height, slopeX / (2.0 * pixelStep), slopeZ / (2.0 * pixelStep), hollow * 0.2);
}`,
};

const seaPlace = `
uniform sampler2D billows;
uniform float time;
const float seaHeight = ${sea.height.toFixed(1)};
const float seaTile = ${sea.tile.toFixed(1)};
vec2 findSpot(vec2 ground) { return (ground - time * vec2(0.55, 0.2)) / seaTile; }
`;

/** The clouds below, as mountains that slowly move past. */
export const seaProgram = {
  vertex: `#version 300 es
precision highp float;
layout(location = 0) in vec2 corner;
uniform mat4 camera;
out vec3 worldPlace;
${seaPlace}
void main() {
  worldPlace = vec3(corner.x, ${sea.bottom.toFixed(1)} + seaHeight * textureLod(billows, findSpot(corner), 0.0).r, corner.y);
  gl_Position = camera * vec4(worldPlace, 1.0);
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 worldPlace;
uniform vec3 eye;
out vec4 pixel;
${surroundings}
${seaPlace}
void main() {
  vec2 spot = findSpot(worldPlace.xz);
  vec4 billow = texture(billows, spot);
  vec4 detail = texture(billows, mat2(0.8, 0.6, -0.6, 0.8) * spot * 4.3 + 0.37);
  vec3 ray = worldPlace - eye;
  float far = length(ray);
  vec3 look = ray / far;
  float closeness = 1.0 - smoothstep(40.0, 170.0, far);
  vec2 slope = (billow.yz + detail.yz * 0.12 * closeness) * seaHeight / seaTile;
  vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
  // Whatever is higher between here and the sun takes the light away.
  float shadow = 0.0;
  for (int tap = 1; tap <= 3; tap++) {
    float rise = float(tap * tap) * 1.7;
    float higher = textureLod(billows, spot + cloudSun.xz / cloudSun.y * rise / seaTile, float(tap) + 1.0).r;
    shadow = max(shadow, (higher - billow.r) * seaHeight - rise);
  }
  float hollow = clamp(billow.a * 5.0 + detail.a * closeness, -1.0, 1.0);
  float sunlight = smoothstep(-0.25, 0.85, dot(normal, cloudSun)) * (1.0 - 0.8 * smoothstep(-0.8, 3.0, shadow));
  sunlight *= 1.0 - 0.55 * max(hollow, 0.0);
  vec3 shade = mix(cloudShade, cloudLight, 0.12 + 0.3 * normal.y * (1.0 - max(hollow, 0.0)));
  vec3 color = mix(shade, cloudLight * 1.08, sunlight);
  // Light that has passed through a cloud is warm.
  color = mix(color, cloudGlow * 1.08, sunlight * (1.0 - sunlight) * 4.0 * 0.26);
  float facing = max(dot(normal, -look), 0.0);
  color = mix(color, cloudLight * 1.05, 0.5 * pow(1.0 - facing, 4.0));
  color += cloudGlow * 0.5 * pow(max(dot(look, sun), 0.0), 5.0) * (1.0 - facing);
  float haze = 1.0 - exp(-pow(far / 300.0, 1.7));
  color = mix(color, readSky(normalize(vec3(look.x, max(look.y, -0.02), look.z))), haze);
  pixel = vec4(color, 1.0);
}`,
};

/**
 * Clouds that rise from below or float around, as pictures that always face
 * the camera. Every picture has been lit from six sides, and the program mixes
 * them for the sun of the arcade.
 */
export const cloudProgram = {
  vertex: `#version 300 es
precision highp float;
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 placeAndSize;
/** Which picture, 1 or -1 if it is mirrored, and how opaque it is */
layout(location = 2) in vec3 kind;
uniform mat4 camera;
uniform vec3 eye;
out vec2 imagePlace;
out vec3 sunSide;
out vec3 worldPlace;
out float strength;
${surroundings}
void main() {
  vec3 toEye = normalize(eye - placeAndSize.xyz);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
  vec3 up = normalize(mix(cross(toEye, right), vec3(0.0, 1.0, 0.0), 0.5));
  worldPlace = placeAndSize.xyz
    + (right * (corner.x - 0.5) * kind.y * 1.3333 + up * (corner.y - 0.08)) * placeAndSize.w;
  // A little away from the border, or the neighbor would shine through.
  vec2 inside = mix(vec2(0.004), vec2(0.996), corner);
  imagePlace = vec2(
    (mod(kind.x, 4.0) + inside.x) / 4.0,
    (floor(kind.x / 4.0) + 1.0 - inside.y) / 4.0
  );
  sunSide = vec3(dot(cloudSun, right) * kind.y, dot(cloudSun, up), dot(cloudSun, toEye));
  strength = kind.z * smoothstep(0.5, 1.6, length(eye - placeAndSize.xyz) / placeAndSize.w);
  gl_Position = camera * vec4(worldPlace, 1.0);
}`,
  fragment: `#version 300 es
precision highp float;
in vec2 imagePlace;
in vec3 sunSide;
in vec3 worldPlace;
in float strength;
uniform sampler2D image;
uniform vec3 eye;
out vec4 pixel;
${surroundings}
void main() {
  vec4 first = texture(image, imagePlace);
  float opacity = first.a * strength
    * smoothstep(${(sea.bottom + sea.height * 0.42).toFixed(1)}, ${(sea.bottom + sea.height * 0.75).toFixed(1)}, worldPlace.y);
  if (opacity < 0.004) discard;
  vec3 second = texture(image, imagePlace + vec2(0.0, 0.5)).rgb;
  // Lit from the right, the left and above, then from below, the front and behind
  vec3 near = first.rgb * first.rgb;
  vec3 distant = second * second;
  vec3 share = sunSide * sunSide;
  float sunlight = (sunSide.x > 0.0 ? near.r : near.g) * share.x
    + (sunSide.y > 0.0 ? near.b : distant.r) * share.y
    + (sunSide.z > 0.0 ? distant.g : distant.b) * share.z;
  vec3 ray = worldPlace - eye;
  float far = length(ray);
  vec3 look = ray / far;
  float skylight = near.b * 0.5 + (near.r + near.g + distant.g) * 0.13 + distant.r * 0.11;
  vec3 color = cloudShade * (0.42 + 0.75 * skylight);
  float lit = smoothstep(0.03, 1.02, sunlight) * (0.72 + 0.28 * smoothstep(0.15, 0.75, skylight));
  color = mix(color, cloudLight * 1.14, lit);
  color = mix(color, cloudGlow * 1.08, lit * (1.0 - lit) * 4.0 * 0.2);
  // Thin borders in front of the sun shine.
  color += sunLight * 0.3 * distant.b * pow(max(dot(look, sun), 0.0), 6.0);
  color = mix(color, readSky(look), 1.0 - exp(-pow(far / 520.0, 1.6)));
  pixel = vec4(color, 1.0) * opacity;
}`,
};

export const skyProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec2 corner;
uniform vec3 forward;
uniform vec3 right;
uniform vec3 up;
uniform vec2 shift;
out vec3 direction;
void main() {
  vec2 place = corner * 2.0 - 1.0;
  direction = forward + right * (place.x - shift.x) + up * (place.y - shift.y);
  gl_Position = vec4(place, 0.99999, 1.0);
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 direction;
uniform sampler2D billows;
uniform float time;
out vec4 pixel;
${surroundings}
void main() {
  vec3 look = normalize(direction);
  vec3 color = readSky(look);
  float towards = max(dot(look, sun), 0.0);
  // Fine clouds of ice, drawn out by the wind high above
  if (look.y > 0.02) {
    vec2 high = look.xz / (look.y + 0.16);
    vec2 wind = vec2(high.x * 0.8 + high.y * 0.5, high.y * 0.18 - high.x * 0.1);
    float strands = textureLod(billows, wind * 0.21 + time * 0.0004, 2.0).r * 0.7
      + textureLod(billows, wind * vec2(0.9, 0.5) - time * 0.0007, 2.0).r * 0.45;
    float veil = smoothstep(0.42, 0.85, strands) * smoothstep(0.05, 0.3, look.y);
    color = mix(color, cloudLight + skyGlow * pow(towards, 6.0) * 0.4, veil * 0.42);
  }
  color += sunLight * (2.0 * smoothstep(0.99925, 0.9996, towards) + 0.17 * pow(towards, 700.0));
  pixel = vec4(color, 1.0);
}`,
};
