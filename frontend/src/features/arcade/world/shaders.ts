/**
 * The programs for the graphics card. They calculate with the brightness of
 * light and not of the screen, which only the last one turns into colors for
 * people.
 */

/** Seen from the ground, where the sun is. It comes from the left behind whoever enters. */
export const towardsSun = [-0.6, 0.66, 0.38] as const;

const surroundings = `
const vec3 sun = normalize(vec3(${towardsSun.join(", ")}));
const vec3 sunLight = vec3(1.0, 0.77, 0.52) * 2.9;
const vec3 horizon = vec3(1.0, 0.5, 0.27);
vec3 toLight(vec3 color) { return color * color * (color * 0.3 + 0.7); }
/** A summer evening */
vec3 readSky(vec3 direction) {
  float height = max(0.0, direction.y);
  vec3 color = mix(horizon, vec3(0.72, 0.33, 0.46), smoothstep(0.0, 0.17, height));
  color = mix(color, vec3(0.15, 0.24, 0.66), smoothstep(0.1, 0.46, height));
  color = mix(color, vec3(0.04, 0.09, 0.38), smoothstep(0.42, 1.0, height));
  float towards = max(0.0, dot(direction, sun));
  return color + vec3(1.0, 0.55, 0.28) * (0.3 * pow(towards, 5.0) + 0.5 * pow(towards, 60.0));
}
/** What comes from the clouds below */
const vec3 lightFromBelow = vec3(0.5, 0.3, 0.36);
vec3 mirrorSurroundings(vec3 direction) {
  return mix(lightFromBelow * 0.8, readSky(direction), smoothstep(-0.18, 0.12, direction.y));
}
vec3 addHaze(vec3 color, float distance) {
  return mix(color, mix(horizon, vec3(0.62, 0.36, 0.52), 0.5), 0.6 * smoothstep(38.0, 165.0, distance));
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

/** Whether the sun reaches a place, with soft edges. */
const shadows = `
uniform highp sampler2DShadow shadowMap;
uniform mat4 sunView;
float findSunlight(vec3 place, vec3 normal) {
  vec4 inSun = sunView * vec4(place + normal * 0.06, 1.0);
  vec3 spot = inSun.xyz * 0.5 + 0.5;
  if (any(lessThan(spot, vec3(0.0))) || any(greaterThan(spot, vec3(1.0)))) return 1.0;
  float texel = 1.0 / float(textureSize(shadowMap, 0).x);
  // Another pattern for every pixel hides the steps.
  float turn = 6.2831853 * random(gl_FragCoord.xy);
  float sum = 0.0;
  for (int index = 0; index < 10; index++) {
    float angle = turn + float(index) * 2.4;
    float radius = sqrt((float(index) + 0.5) / 10.0) * 2.6 * texel;
    sum += texture(shadowMap, vec3(spot.xy + radius * vec2(cos(angle), sin(angle)), spot.z - 0.0009));
  }
  return sum / 10.0;
}
/** Plastic: soft light everywhere, a sharp highlight and the sky on top. */
vec3 lightSurface(vec3 color, vec3 normal, vec3 toEye, vec3 place, float gloss, float sunlight) {
  float upwards = normal.y * 0.5 + 0.5;
  vec3 fromSky = mix(lightFromBelow * 0.6, vec3(0.34, 0.4, 0.74), upwards);
  // Light comes from the horizon as well, more from where the sun is.
  fromSky += horizon * 0.22 * (1.0 - abs(normal.y)) * (0.6 + 0.4 * dot(normal, sun));
  float direct = smoothstep(-0.12, 1.0, dot(normal, sun)) * sunlight;
  vec3 lit = color * (fromSky * 0.95 + sunLight * direct * 0.62);
  float facing = max(0.0, dot(normal, toEye));
  float edge = pow(1.0 - facing, 5.0);
  vec3 between = normalize(sun + toEye);
  float highlight = pow(max(0.0, dot(normal, between)), 220.0) * 3.2
    + pow(max(0.0, dot(normal, between)), 26.0) * 0.22;
  float polish = min(1.0, gloss);
  lit += sunLight * highlight * polish * sunlight * step(0.0, dot(normal, sun));
  lit += mirrorSurroundings(reflect(-toEye, normal)) * polish * (0.045 + 0.55 * edge);
  // A little light around the outline, like on photos of toys
  lit += color * readSky(vec3(normal.x, 0.3, normal.z)) * 0.35 * pow(1.0 - facing, 3.0);
  return lit;
}
`;

export const solidProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 color;
layout(location = 3) in vec2 finish;
uniform mat4 camera;
uniform mat4 placement;
out vec3 worldNormal;
out vec3 worldPlace;
out vec3 ownPlace;
out vec3 surfaceColor;
out vec2 surfaceFinish;
out float distance;
void main() {
  vec4 place = placement * vec4(corner, 1.0);
  gl_Position = camera * place;
  worldNormal = mat3(placement) * normal;
  worldPlace = place.xyz;
  ownPlace = corner;
  surfaceColor = color;
  surfaceFinish = finish;
  distance = gl_Position.w;
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 worldNormal;
in vec3 worldPlace;
in vec3 ownPlace;
in vec3 surfaceColor;
in vec2 surfaceFinish;
in float distance;
uniform vec3 eye;
uniform float ghostliness;
uniform float time;
uniform vec3 monitorLight;
out vec4 pixel;
${surroundings}
${shadows}
void main() {
  vec3 normal = normalize(worldNormal);
  vec3 toEye = normalize(eye - worldPlace);
  float gloss = surfaceFinish.x;
  float glow = min(1.0, surfaceFinish.y);
  vec3 color = toLight(surfaceColor);

  // Nothing is perfectly even: matte things have a grain, shiny ones waves.
  vec3 spot = ownPlace * 34.0;
  float grain = readNoise(spot.xy + spot.z * 1.7) + readNoise(spot.zy * 1.9 + 7.0) - 1.0;
  float isNear = 1.0 - smoothstep(6.0, 22.0, distance);
  float isMatte = 1.0 - min(1.0, gloss * 1.6);
  color *= 1.0 + grain * (0.05 + 0.3 * isMatte) * isNear;
  normal = normalize(normal + grain * isMatte * 0.12 * isNear * vec3(1.0, -1.0, 1.0));

  float sunlight = findSunlight(worldPlace, normal);
  vec3 lit = lightSurface(color, normal, toEye, worldPlace, gloss, sunlight);
  vec3 toMonitor = vec3(0.0, 8.0, -31.0) - worldPlace;
  lit += color * monitorLight * max(0.0, dot(normal, normalize(toMonitor)))
    * 1.1 / (1.0 + 0.014 * dot(toMonitor, toMonitor));
  lit = mix(lit, color * max(1.15, 1.35 * surfaceFinish.y), glow);

  // Like a hologram, but one of soft light
  float edge = pow(1.0 - max(0.0, dot(normal, toEye)), 2.5);
  float lines = 0.88 + 0.12 * sin(worldPlace.y * 46.0 - time * 2.4);
  float brightness = dot(lit, vec3(0.3, 0.55, 0.15));
  vec3 ghost = mix(lit * 0.45, vec3(0.2, 0.6, 1.0) * (0.3 + 1.1 * brightness + 1.1 * edge), 0.8) * lines;
  pixel = vec4(
    addHaze(mix(lit, ghost, ghostliness), distance),
    1.0 - 0.45 * ghostliness
  );
}`,
};

/** Only the distance to the sun. */
export const shadowProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec3 corner;
uniform mat4 camera;
uniform mat4 placement;
void main() {
  gl_Position = camera * placement * vec4(corner, 1.0);
}`,
  fragment: `#version 300 es
precision mediump float;
void main() {}`,
};

/** Everything that is far away: the evening sky, and the clouds below. */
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
  gl_Position = vec4(place, 0.9999, 1.0);
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 direction;
uniform vec3 eye;
uniform float time;
out vec4 pixel;
${surroundings}
float readClouds(vec2 place) {
  float sum = 0.0;
  float strength = 0.5;
  for (int octave = 0; octave < 5; octave++) {
    sum += readNoise(place) * strength;
    place = mat2(1.6, 1.2, -1.2, 1.6) * place + 3.1;
    strength *= 0.5;
  }
  return sum;
}
void main() {
  vec3 look = normalize(direction);
  vec3 color = readSky(look);
  if (look.y > 0.015) {
    // Thin clouds high above
    vec2 place = look.xz / (look.y + 0.12) * 1.3 + time * 0.006;
    float veil = readClouds(vec2(place.x * 0.7, place.y * 1.8));
    float isCloud = smoothstep(0.5, 0.85, veil) * smoothstep(0.015, 0.2, look.y);
    color = mix(color, vec3(1.0, 0.74, 0.68), isCloud * 0.55);
  } else {
    // A sea of clouds far below
    float distance = (eye.y + 20.0) / max(0.004, -look.y);
    vec2 place = (eye.xz + look.xz * distance) * 0.028 + time * 0.01;
    float height = readClouds(place);
    // Brighter on the side of the sun
    float lit = clamp((height - readClouds(place + sun.xz * 0.22)) * 3.2 + 0.5, 0.0, 1.0);
    vec3 cloud = mix(vec3(0.3, 0.2, 0.44), vec3(1.0, 0.62, 0.46), lit * 0.8 + height * 0.25);
    float isFar = 1.0 - exp(-distance * 0.006);
    color = mix(cloud, readSky(vec3(look.x, 0.0, look.z)), clamp(isFar, 0.0, 1.0));
  }
  pixel = vec4(color, 1.0);
}`,
};

export const floorProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec2 corner;
uniform mat4 camera;
uniform vec3 area;
out vec3 worldPlace;
out float distance;
void main() {
  vec2 place = area.xy + (corner * 2.0 - 1.0) * area.z;
  worldPlace = vec3(place.x, 0.0, place.y);
  gl_Position = camera * vec4(worldPlace, 1.0);
  distance = gl_Position.w;
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 worldPlace;
in float distance;
uniform vec3 area;
uniform vec3 stage;
uniform vec3 marker;
uniform vec3 eye;
uniform vec3 monitorLight;
uniform float time;
out vec4 pixel;
${surroundings}
${shadows}
float drawLine(float offset, float width) {
  float blur = fwidth(offset) + 0.001;
  return 1.0 - smoothstep(width - blur * 0.5, width + blur * 0.5, abs(offset));
}
/** From 0 in the gap to 1 on the plate */
float findPlate(float fromGap) {
  return smoothstep(0.012, 0.055 + fwidth(fromGap), fromGap);
}
void main() {
  vec2 place = worldPlace.xz;
  vec2 fromMiddle = place - area.xy;
  float radius = length(fromMiddle);
  if (radius > area.z) discard;
  vec3 toEye = normalize(eye - worldPlace);
  float isNear = 1.0 - smoothstep(12.0, 34.0, distance);

  // Plates in rings around the middle, each a little different
  const float plateDepth = 2.6;
  float ring = floor(radius / plateDepth);
  float inRing = radius - ring * plateDepth;
  float plateCount = 6.0 * (ring + 1.0);
  float angle = atan(fromMiddle.x, fromMiddle.y);
  float around = (angle / 6.2831853 + 0.5) * plateCount + ring * 0.5;
  float plateWidth = radius * 6.2831853 / plateCount;
  float acrossPlate = fract(around) * plateWidth;
  float number = random(vec2(mod(floor(around), plateCount), ring));
  float gapAround = min(acrossPlate, plateWidth - acrossPlate);
  float gapRing = min(inRing, plateDepth - inRing);
  float plate = min(findPlate(gapAround), findPlate(gapRing));
  vec3 color = mix(vec3(0.8, 0.69, 0.62), vec3(0.89, 0.79, 0.7), number);
  if (number > 0.88) color = vec3(0.6, 0.52, 0.86);
  if (number < 0.07) color = vec3(0.36, 0.72, 0.72);
  float gloss = 0.32;
  // The edges of the plates are round and catch the light.
  vec2 outwards = fromMiddle / max(radius, 0.001);
  vec2 sideways = vec2(outwards.y, -outwards.x);
  float roundRing = (1.0 - smoothstep(0.02, 0.13, gapRing)) * (inRing < plateDepth * 0.5 ? -1.0 : 1.0);
  float roundSide = (1.0 - smoothstep(0.02, 0.13, gapAround)) * (acrossPlate < plateWidth * 0.5 ? -1.0 : 1.0);
  vec2 slope = (outwards * roundRing + sideways * roundSide) * isNear;

  // A track to the monitor, made of rubber
  float side = abs(place.x);
  float isOnWay = (1.0 - smoothstep(2.0, 2.0 + fwidth(side), side)) * smoothstep(-23.4, -23.3, place.y);
  color = mix(color, vec3(0.27, 0.27, 0.6), isOnWay);
  plate = mix(plate, 1.0, isOnWay);
  slope *= 1.0 - isOnWay;
  gloss = mix(gloss, 0.08, isOnWay);
  float speckles = readNoise(place * 46.0) * readNoise(place * 21.0 + 5.0);
  color *= 1.0 + isOnWay * isNear * (speckles - 0.25) * 0.55;
  float edges = drawLine(side - 1.78, 0.07);
  float arrow = fract((place.y - side * 0.75) / 4.4);
  float isArrow = drawLine(arrow - 0.5, 0.055) * (1.0 - step(0.95, side));
  color = mix(color, vec3(1.0, 0.9, 0.76), clamp(edges + isArrow, 0.0, 1.0) * isOnWay * 0.92);

  // The stage is an island of its own.
  float fromStage = length(place - stage.xy);
  float isOnStage = 1.0 - smoothstep(stage.z, stage.z + fwidth(fromStage), fromStage);
  vec3 stageColor = mix(vec3(0.2, 0.24, 0.52), vec3(0.26, 0.34, 0.66), step(0.5, fract(fromStage * 0.8)));
  color = mix(color, stageColor, isOnStage);
  plate = mix(plate, 1.0, isOnStage);
  slope *= 1.0 - isOnStage;
  color = mix(color, vec3(0.45, 0.85, 1.0), isOnStage * drawLine(fromStage - stage.z * 0.9, 0.06) * 0.8);

  // Worn a little, and darker where it meets something
  float wear = readNoise(place * 0.9) * 0.6 + readNoise(place * 3.7) * 0.4;
  color *= 0.9 + 0.2 * wear;
  color *= mix(0.42, 1.0, plate);
  gloss *= 0.6 + 0.8 * wear;

  vec3 normal = normalize(vec3(slope.x * 0.55, 1.0, slope.y * 0.55));
  float sunlight = findSunlight(worldPlace, normal);
  vec3 lit = lightSurface(toLight(color), normal, toEye, worldPlace, gloss, sunlight);
  vec2 fromMonitor = (place - vec2(0.0, -28.0)) * vec2(0.075, 0.095);
  lit += toLight(color) * monitorLight * 1.1 * exp(-dot(fromMonitor, fromMonitor) * 2.4);

  float fromMarker = length(place - marker.xy);
  float markerSize = 0.42 + 0.06 * sin(time * 7.0);
  lit = mix(lit, vec3(1.0, 0.92, 0.7) * 1.05, marker.z
    * clamp(drawLine(fromMarker - markerSize, 0.045) + (1.0 - smoothstep(0.09, 0.12, fromMarker)), 0.0, 1.0));
  pixel = vec4(addHaze(lit, distance), 1.0);
}`,
};

/** Something round on the floor: darkness below somebody, or light. */
export const glowProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec2 corner;
uniform mat4 camera;
uniform vec4 place;
out vec2 offset;
void main() {
  offset = corner * 2.0 - 1.0;
  gl_Position = camera * vec4(
    place.x + offset.x * place.w, place.y, place.z + offset.y * place.w, 1.0
  );
}`,
  fragment: `#version 300 es
precision highp float;
in vec2 offset;
uniform vec4 color;
out vec4 pixel;
void main() {
  float strength = max(0.0, 1.0 - length(offset));
  pixel = vec4(color.rgb, color.a * strength * strength * (3.0 - 2.0 * strength));
}`,
};

/** Smoke and sparks. Colors are already multiplied with their opacity. */
export const particleProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec4 placeAndSize;
layout(location = 1) in vec4 color;
uniform mat4 camera;
uniform float pixelSize;
out vec4 particleColor;
void main() {
  gl_Position = camera * vec4(placeAndSize.xyz, 1.0);
  gl_PointSize = clamp(placeAndSize.w * pixelSize / gl_Position.w, 1.0, 220.0);
  particleColor = color;
}`,
  fragment: `#version 300 es
precision highp float;
in vec4 particleColor;
out vec4 pixel;
void main() {
  vec2 offset = gl_PointCoord * 2.0 - 1.0;
  float radius = dot(offset, offset);
  if (radius > 1.0) discard;
  // Round like a ball of cotton, with the sun from above
  float shade = 0.82 - 0.2 * offset.y - 0.12 * offset.x;
  float shape = smoothstep(1.0, 0.55, radius);
  pixel = vec4(particleColor.rgb * shade, particleColor.a) * shape;
}`,
};

export const monitorProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 share;
uniform mat4 camera;
out vec2 imagePlace;
out vec3 worldPlace;
void main() {
  imagePlace = share;
  worldPlace = corner;
  gl_Position = camera * vec4(corner, 1.0);
}`,
  fragment: `#version 300 es
precision highp float;
in vec2 imagePlace;
in vec3 worldPlace;
uniform vec3 eye;
uniform sampler2D previousImage;
uniform sampler2D image;
uniform float progress;
out vec4 pixel;
${surroundings}
void main() {
  // The new picture pushes the old one aside.
  float moved = progress * progress * (3.0 - 2.0 * progress);
  float isNew = step(1.0 - moved, imagePlace.x);
  vec3 color = isNew > 0.5
    ? texture(image, vec2(imagePlace.x - 1.0 + moved, imagePlace.y)).rgb
    : texture(previousImage, vec2(imagePlace.x + moved, imagePlace.y)).rgb;
  color = toLight(color) * 1.12;
  vec2 fromEdge = min(imagePlace, 1.0 - imagePlace) * vec2(20.0, 8.4);
  color *= 0.45 + 0.55 * smoothstep(0.0, 0.3, min(fromEdge.x, fromEdge.y));
  // The glass in front of it
  vec3 normal = normalize(vec3(-worldPlace.x * 0.038, 0.0, 1.0));
  vec3 toEye = normalize(eye - worldPlace);
  float edge = pow(1.0 - max(0.0, dot(normal, toEye)), 5.0);
  color += mirrorSurroundings(reflect(-toEye, normal)) * (0.025 + 0.4 * edge);
  pixel = vec4(color, 1.0);
}`,
};

/** What can be seen in a portal: the game, or only slow swirls. */
export const portalProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec2 corner;
uniform mat4 camera;
uniform mat4 placement;
/** The height of its middle and its radius */
uniform vec2 size;
out vec2 offset;
void main() {
  offset = corner * 2.0 - 1.0;
  gl_Position = camera * placement * vec4(offset.x * size.y, size.x + offset.y * size.y, 0.0, 1.0);
}`,
  fragment: `#version 300 es
precision highp float;
in vec2 offset;
uniform sampler2D image;
uniform float isOpen;
uniform float isNear;
uniform float time;
out vec4 pixel;
${surroundings}
void main() {
  float radius = length(offset);
  if (radius > 1.0) discard;
  float turn = atan(offset.y, offset.x);
  float swirl = sin(turn * 3.0 + radius * 7.0 - time * 1.1) * 0.5 + 0.5;
  float second = sin(turn * 2.0 - radius * 11.0 + time * 0.7) * 0.5 + 0.5;
  vec3 idle = mix(vec3(0.05, 0.05, 0.2), vec3(0.2, 0.16, 0.5), swirl * 0.55 + second * 0.35);
  float rim = smoothstep(0.62, 1.0, radius);
  vec2 wobble = 0.03 * rim * vec2(sin(turn * 6.0 + time * 1.6), cos(turn * 5.0 - time * 1.6));
  vec3 game = toLight(texture(image, vec2(0.5 + offset.x * 0.5, 0.5 - offset.y * 0.5) + wobble).rgb);
  vec3 open = game * (1.0 + 0.2 * isNear)
    + rim * mix(vec3(0.3, 0.6, 1.0), vec3(1.0, 0.7, 0.9), swirl) * (0.45 + 0.3 * isNear);
  // Deeper than the ring around it
  float depth = 1.0 - 0.55 * smoothstep(0.86, 1.0, radius) * step(offset.y * 0.7 - offset.x * 0.5, 0.95);
  pixel = vec4(mix(idle, open, isOpen) * depth, 1.0);
}`,
};

const fullPicture = `#version 300 es
layout(location = 0) in vec2 corner;
out vec2 place;
void main() {
  place = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * How much of the sky every place sees. It is darker in corners and where
 * things touch, which is what makes them look solid.
 */
export const occlusionProgram = {
  vertex: fullPicture,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
uniform highp sampler2D depths;
/** From the middle to the edge of the picture, one meter ahead */
uniform vec2 halfSize;
uniform vec2 shift;
uniform vec2 range;
out vec4 pixel;
${surroundings}
vec3 findPlace(vec2 where) {
  float depth = texture(depths, where).r * 2.0 - 1.0;
  float distance = 2.0 * range.x * range.y / (range.y + range.x - depth * (range.y - range.x));
  return vec3((where * 2.0 - 1.0 - shift) * halfSize, 1.0) * distance;
}
void main() {
  vec3 own = findPlace(place);
  if (own.z > 70.0) { pixel = vec4(1.0); return; }
  vec3 normal = normalize(cross(dFdy(own), dFdx(own)));
  if (normal.z > 0.0) normal = -normal;
  float turn = 6.2831853 * random(gl_FragCoord.xy);
  float reach = 0.85;
  vec2 onPicture = reach / (own.z * halfSize) * 0.5;
  float sum = 0.0;
  for (int index = 0; index < 14; index++) {
    float angle = turn + float(index) * 2.4;
    float radius = (float(index) + 0.6) / 14.0;
    vec3 way = findPlace(place + onPicture * radius * vec2(cos(angle), sin(angle))) - own;
    float squared = dot(way, way);
    sum += max(0.0, dot(way, normal) - 0.012 * own.z * 0.3 - 0.01) / (squared + 0.02)
      * smoothstep(reach * reach * 2.0, 0.0, squared);
  }
  pixel = vec4(vec3(clamp(1.0 - sum * 0.105, 0.0, 1.0)), 1.0);
}`,
};

/** Makes a picture half as large, the first time only of what shines. */
export const shrinkProgram = {
  vertex: fullPicture,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
uniform sampler2D image;
uniform vec2 texel;
uniform float threshold;
out vec4 pixel;
void main() {
  vec3 sum = texture(image, place).rgb * 4.0;
  sum += texture(image, place + texel * vec2(1.0, 1.0)).rgb;
  sum += texture(image, place + texel * vec2(-1.0, 1.0)).rgb;
  sum += texture(image, place + texel * vec2(1.0, -1.0)).rgb;
  sum += texture(image, place + texel * vec2(-1.0, -1.0)).rgb;
  vec3 color = min(sum / 8.0, vec3(3.0));
  float brightness = max(color.r, max(color.g, color.b));
  color *= threshold > 0.0 ? max(0.0, brightness - threshold) / max(brightness, 0.001) : 1.0;
  pixel = vec4(color, 1.0);
}`,
};

/** Makes it large again, which blurs it. */
export const growProgram = {
  vertex: fullPicture,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
uniform sampler2D image;
uniform vec2 texel;
out vec4 pixel;
void main() {
  vec3 sum = texture(image, place).rgb * 4.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      if (x == 0 && y == 0) continue;
      sum += texture(image, place + texel * vec2(float(x), float(y))).rgb * (x == 0 || y == 0 ? 2.0 : 1.0);
    }
  }
  pixel = vec4(sum / 16.0 * 0.8, 1.0);
}`,
};

/** Puts everything together and turns light into the colors of a screen. */
export const finishProgram = {
  vertex: fullPicture,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
uniform sampler2D image;
uniform sampler2D glow;
uniform sampler2D occlusion;
uniform float hasOcclusion;
out vec4 pixel;
void main() {
  vec3 color = texture(image, place).rgb;
  if (hasOcclusion > 0.5) {
    // Blurred over the pattern of 4 by 4 pixels
    vec2 texel = 1.0 / vec2(textureSize(occlusion, 0));
    float open = 0.0;
    for (int x = 0; x < 4; x++) {
      for (int y = 0; y < 4; y++) {
        open += texture(occlusion, place + (vec2(float(x), float(y)) - 1.5) * texel).r;
      }
    }
    // What shines is not dark in corners.
    float brightness = max(color.r, max(color.g, color.b));
    // Never gray: some light always bounces back from the surface itself.
    vec3 shade = mix(vec3(0.16, 0.1, 0.22), vec3(1.0), open / 16.0);
    color *= mix(shade, vec3(1.0), smoothstep(0.85, 1.5, brightness));
  }
  color += texture(glow, place).rgb * 0.16;
  vec2 fromMiddle = place - 0.5;
  color *= 1.0 - 0.32 * dot(fromMiddle, fromMiddle);
  // Bright light gets closer to white, like on film.
  color *= 0.94;
  color = clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
  color = pow(color, vec3(1.0 / 2.2));
  color = mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.18);
  // Hides the steps between dark colors.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  pixel = vec4(color + (grain - 0.5) / 160.0, 1.0);
}`,
};
