/**
 * The programs for the graphics card. Colors may be brighter than white: the
 * last program turns that into the glow around everything that shines.
 */

/** The city in the evening, as on the start page. Also what shiny surfaces mirror. */
const surroundings = `
const vec3 haze = vec3(0.30, 0.10, 0.36);
/** Without details, for surfaces that mirror it. */
vec3 mirrorSky(vec3 direction) {
  float height = direction.y;
  float west = 0.5 - 0.5 * direction.z;
  vec3 color = mix(vec3(0.42, 0.13, 0.55), vec3(0.06, 0.03, 0.2), smoothstep(0.0, 0.75, height));
  color += vec3(1.0, 0.36, 0.42) * exp(-abs(height) * 5.0) * (0.25 + 0.75 * west * west);
  // The ring of lights in the roof
  color += vec3(0.75, 0.8, 1.0) * smoothstep(0.1, 0.0, abs(height - 0.82)) * 0.9;
  return height < 0.0 ? mix(color, vec3(0.05, 0.02, 0.13), smoothstep(0.0, -0.35, height)) : color;
}
vec3 addHaze(vec3 color, float distance) {
  return mix(color, haze, 0.45 * smoothstep(25.0, 90.0, distance));
}
float random(vec2 place) {
  return fract(sin(dot(place, vec2(127.1, 311.7))) * 43758.5453);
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
out vec3 surfaceColor;
out vec2 surfaceFinish;
out float distance;
void main() {
  vec4 place = placement * vec4(corner, 1.0);
  gl_Position = camera * place;
  worldNormal = mat3(placement) * normal;
  worldPlace = place.xyz;
  surfaceColor = color;
  surfaceFinish = finish;
  distance = gl_Position.w;
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 worldNormal;
in vec3 worldPlace;
in vec3 surfaceColor;
in vec2 surfaceFinish;
in float distance;
uniform vec3 eye;
uniform float cameraYaw;
uniform float ghostliness;
uniform float time;
uniform vec3 monitorLight;
out vec4 pixel;
${surroundings}
float face(vec3 direction, vec3 light) {
  return max(0.0, dot(direction, light));
}
/** A colored lamp in the hall. */
vec3 shine(vec3 normal, vec3 toEye, vec3 place, vec3 color, float gloss) {
  vec3 way = place - worldPlace;
  vec3 light = normalize(way);
  float strength = 1.0 / (1.0 + 0.012 * dot(way, way));
  float highlight = gloss * pow(face(normal, normalize(light + toEye)), 40.0);
  return color * strength * (surfaceColor * face(normal, light) + highlight * 0.8);
}
void main() {
  vec3 normal = normalize(worldNormal);
  vec3 toEye = normalize(eye - worldPlace);
  float cosine = cos(cameraYaw);
  float sine = sin(cameraYaw);
  // The first light turns with the camera like in paintRobot.ts, so that nobody
  // is ever in the dark.
  vec3 seen = vec3(
    normal.x * cosine - normal.z * sine,
    normal.y,
    normal.z * cosine + normal.x * sine
  );
  float gloss = surfaceFinish.x;
  float glow = min(1.0, surfaceFinish.y);
  float diffuse = 0.2 + 0.55 * face(seen, vec3(-0.54, 0.72, 0.43))
    + 0.16 * max(0.0, normal.y);
  float highlight = gloss * (
    0.8 * pow(face(seen, vec3(-0.407, 0.461, 0.787)), 68.0)
    + 0.16 * pow(face(seen, vec3(0.0, 0.74, 0.674)), 14.0)
    + 0.3 * pow(face(seen, vec3(0.65, 0.38, 0.657)), 56.0)
  );
  vec3 lit = surfaceColor * diffuse + highlight;
  lit += shine(normal, toEye, vec3(0.0, 8.0, -29.0), monitorLight * 1.5, gloss);
  lit += shine(normal, toEye, vec3(0.0, 5.0, -10.5), vec3(0.12, 0.6, 0.8), gloss);
  lit += shine(normal, toEye, vec3(-17.0, 6.0, -8.0), vec3(1.0, 0.16, 0.55), gloss);
  lit += shine(normal, toEye, vec3(17.0, 6.0, -8.0), vec3(0.42, 0.28, 1.2), gloss);
  float edge = pow(1.0 - max(0.0, dot(normal, toEye)), 4.0);
  lit += mirrorSky(reflect(-toEye, normal)) * min(1.0, gloss) * (0.1 + 0.6 * edge);
  // However many lamps there are, only what glows is brighter than white.
  lit = 1.0 - exp(-1.4 * lit);
  vec3 color = mix(lit, surfaceColor * max(1.28, 1.28 * surfaceFinish.y), glow);

  // Like a hologram: bluish, with lines that move upwards
  float lines = 0.72 + 0.28 * sin(worldPlace.y * 70.0 - time * 3.0);
  float brightness = dot(lit, vec3(0.3, 0.55, 0.15));
  vec3 ghost = (0.12 + 0.75 * brightness + 0.9 * edge) * vec3(0.3, 0.85, 1.3) * lines;
  pixel = vec4(
    addHaze(mix(color, ghost, ghostliness), distance),
    1.0 - 0.4 * ghostliness
  );
}`,
};

/** Everything that is not in the hall. */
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
uniform float time;
out vec4 pixel;
${surroundings}
const float buildingsPerTurn = 40.0;
/** One row of houses with lights in the windows. */
vec4 drawCity(float angle, float height, float scale, float tallest, float seed, vec3 wall) {
  float place = angle * scale;
  float house = floor(place);
  float inHouse = fract(place);
  float size = tallest * (0.35 + 0.65 * random(vec2(house, seed)));
  // Some have a narrow part on top.
  float isTower = step(0.62, random(vec2(house, seed + 3.0)));
  float top = size + isTower * tallest * 0.22 * step(0.3, inHouse) * step(inHouse, 0.7);
  float blur = fwidth(height) + 0.0005;
  float isHouse = 1.0 - smoothstep(top - blur, top, height);
  vec2 window = vec2(inHouse * 7.0, height * scale * 6.0);
  vec2 inWindow = fract(window);
  float isWindow = step(0.25, inWindow.x) * step(inWindow.x, 0.72)
    * step(0.3, inWindow.y) * step(inWindow.y, 0.72);
  float light = random(floor(window) + vec2(house * 13.0, seed));
  float isLit = step(0.66, light) * isWindow * step(0.0, height) * step(height, size - 0.008);
  vec3 lamp = light > 0.93 ? vec3(0.4, 1.0, 1.1) : light > 0.86 ? vec3(1.3, 0.35, 0.8) : vec3(1.2, 0.72, 0.4);
  return vec4(mix(wall, lamp, isLit * 0.85), isHouse);
}
void main() {
  vec3 look = normalize(direction);
  float angle = atan(look.x, -look.z);
  float height = asin(clamp(look.y, -1.0, 1.0));
  vec3 color = mix(vec3(0.85, 0.3, 0.34), vec3(0.66, 0.14, 0.48), smoothstep(0.0, 0.13, height));
  color = mix(color, vec3(0.32, 0.1, 0.56), smoothstep(0.08, 0.36, height));
  color = mix(color, vec3(0.1, 0.05, 0.28), smoothstep(0.28, 0.75, height));
  color = mix(color, vec3(0.03, 0.015, 0.1), smoothstep(0.7, 1.4, height));
  // Away from the sun, it is night already.
  float isNight = smoothstep(0.5, 2.4, abs(angle));
  color = mix(color, color * vec3(0.36, 0.36, 0.62), isNight);

  // Stars
  vec2 sky = vec2(angle * 60.0, height * 60.0);
  vec2 cell = floor(sky);
  float star = random(cell);
  float twinkle = 0.6 + 0.4 * sin(time * 1.5 + star * 90.0);
  float fromStar = length(fract(sky) - 0.5 - 0.3 * (vec2(random(cell + 7.0), random(cell + 11.0)) - 0.5));
  color += vec3(0.85, 0.85, 1.2) * step(0.93, star) * twinkle
    * smoothstep(0.13, 0.0, fromStar) * smoothstep(0.3, 0.6, height);

  // The sun behind the monitor, with stripes in its lower half
  vec2 fromSun = vec2(angle, height - 0.17);
  float sunDistance = length(fromSun);
  float sun = 1.0 - smoothstep(0.415, 0.42, sunDistance);
  float stripe = fract(fromSun.y * 21.0);
  float gap = clamp(0.5 - fromSun.y * 1.6, 0.0, 0.8);
  sun *= fromSun.y > 0.16 ? 1.0 : smoothstep(gap - 0.04, gap + 0.04, stripe);
  vec3 sunColor = mix(vec3(0.95, 0.13, 0.45), vec3(1.05, 0.62, 0.26), smoothstep(-0.2, 0.4, fromSun.y));
  color = mix(color, sunColor, sun);
  color += vec3(0.9, 0.28, 0.42) * exp(-max(0.0, sunDistance - 0.4) * 5.0) * 0.22;

  // Three rows of houses, the closest one is the darkest
  float turn = buildingsPerTurn / 6.2831853;
  vec4 far = drawCity(angle, height, turn * 2.6, 0.16, 1.0, vec3(0.42, 0.13, 0.42));
  color = mix(color, mix(far.rgb, color, 0.25), far.a);
  vec4 middle = drawCity(angle, height, turn * 1.7, 0.125, 2.0, vec3(0.2, 0.07, 0.3));
  color = mix(color, middle.rgb, middle.a);
  vec4 near = drawCity(angle, height + 0.03, turn, 0.1, 3.0, vec3(0.075, 0.03, 0.16));
  color = mix(color, near.rgb, near.a);
  // The streets far below
  float depth = smoothstep(0.0, -0.5, height);
  vec3 ground = mix(vec3(0.42, 0.14, 0.4), vec3(0.035, 0.015, 0.09), sqrt(depth));
  color = mix(color, ground, smoothstep(0.0, -0.06, height));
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
uniform vec2 pictureSize;
uniform vec3 monitorLight;
uniform sampler2D reflection;
uniform float hasReflection;
uniform float time;
out vec4 pixel;
${surroundings}
float drawLine(float offset, float width) {
  float blur = fwidth(offset) + 0.001;
  return (1.0 - smoothstep(width, width + blur, abs(offset))) * min(1.0, 2.0 * width / blur + 0.2);
}
vec3 readReflection(vec3 toEye) {
  if (hasReflection < 0.5) {
    return mirrorSky(vec3(-toEye.x, toEye.y, -toEye.z)) * 0.7;
  }
  // Polished, but not a perfect mirror
  vec2 place = gl_FragCoord.xy / pictureSize;
  vec2 spread = vec2(0.0016, 0.0042) * vec2(pictureSize.y / pictureSize.x, 1.0);
  vec3 sum = texture(reflection, place).rgb * 2.0;
  for (int index = 0; index < 8; index++) {
    float turn = float(index) * 2.4;
    vec2 offset = vec2(cos(turn), sin(turn)) * sqrt(float(index) + 0.6);
    sum += texture(reflection, place + offset * spread).rgb;
  }
  return sum / 10.0;
}
void main() {
  vec2 place = worldPlace.xz;
  vec2 fromMiddle = place - area.xy;
  float radius = length(fromMiddle);
  if (radius > area.z) discard;
  vec3 toEye = normalize(eye - worldPlace);

  // Large plates in rings around the middle
  float ring = floor(radius / 4.5);
  float inRing = radius / 4.5 - ring;
  float plateCount = 6.0 * (ring + 1.0);
  float around = (atan(fromMiddle.x, fromMiddle.y) / 6.2831853 + 0.5) * plateCount;
  float plate = random(vec2(floor(around), ring));
  float gapAround = min(fract(around), 1.0 - fract(around)) * radius * 6.2831853 / plateCount;
  float gapRing = min(inRing, 1.0 - inRing) * 4.5;
  float gap = max(
    1.0 - smoothstep(0.02, 0.05 + fwidth(radius), gapAround),
    1.0 - smoothstep(0.02, 0.05 + fwidth(radius), gapRing)
  );
  vec3 color = mix(vec3(0.05, 0.022, 0.12), vec3(0.085, 0.04, 0.19), plate);
  color = mix(color, vec3(0.3, 0.14, 0.75), gap * 0.4);

  // The way to the monitor, with arrows that run there
  float side = abs(place.x);
  float isOnWay = (1.0 - smoothstep(1.98, 2.0, side)) * smoothstep(-23.0, -22.0, place.y);
  color = mix(color, vec3(0.10, 0.035, 0.22), isOnWay * 0.8);
  float edges = drawLine(side - 2.05, 0.045) * smoothstep(-23.0, -22.0, place.y);
  color += vec3(2.0, 0.25, 0.95) * edges;
  float arrow = fract((place.y - side * 0.7) / 3.2 + time * 0.45);
  float pulse = smoothstep(0.86, 0.9, arrow) * (1.0 - smoothstep(0.94, 0.98, arrow));
  color += vec3(0.75, 0.3, 1.5) * pulse * isOnWay * (1.0 - smoothstep(1.3, 1.35, side)) * 0.75;

  // The stage
  float fromStage = length(place - stage.xy);
  float isOnStage = 1.0 - smoothstep(stage.z - 0.1, stage.z, fromStage);
  float turn = atan(place.x - stage.x, place.y - stage.y);
  float waves = pow(0.5 + 0.5 * cos(fromStage * 5.0 - time * 1.6), 12.0);
  float ticks = step(0.5, fract(turn * 9.549 + time * 0.05)) * drawLine(fromStage - stage.z * 0.82, 0.09);
  color = mix(color, vec3(0.02, 0.07, 0.17) + vec3(0.06, 0.42, 0.55) * waves * 0.7, isOnStage);
  color += vec3(0.15, 0.95, 1.15) * ticks * isOnStage;

  // The light of the monitor falls on the floor in front of it.
  vec2 fromMonitor = (place - vec2(0.0, -27.0)) * vec2(0.07, 0.085);
  color += monitorLight * 0.34 * exp(-dot(fromMonitor, fromMonitor) * 2.2);

  float slope = 1.0 - max(0.0, toEye.y);
  color += readReflection(toEye) * (0.24 + 0.6 * slope * slope * slope);

  float fromMarker = length(place - marker.xy);
  float markerSize = 0.42 + 0.07 * sin(time * 6.0);
  color += marker.z * vec3(2.2, 1.7, 0.4)
    * (drawLine(fromMarker - markerSize, 0.04) + 0.7 * (1.0 - smoothstep(0.08, 0.12, fromMarker)));
  pixel = vec4(addHaze(color, distance), 1.0);
}`,
};

/** Light on the floor, for example under a robot. Black is a shadow. */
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

/** The light of a lamp, visible in the air. */
export const beamProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec2 corner;
uniform mat4 camera;
uniform mat4 placement;
uniform vec3 eye;
/** Its length, and its radius at the lamp and at the end. */
uniform vec3 size;
out float along;
out float facing;
out float height;
void main() {
  float turn = corner.x * 6.2831853;
  along = corner.y;
  vec3 outwards = vec3(sin(turn), 0.0, cos(turn));
  float radius = mix(size.y, size.z, along);
  vec4 place = placement * vec4(outwards * radius - vec3(0.0, along * size.x, 0.0), 1.0);
  facing = abs(dot(normalize(mat3(placement) * outwards), normalize(eye - place.xyz)));
  height = place.y;
  gl_Position = camera * place;
}`,
  fragment: `#version 300 es
precision highp float;
in float along;
in float facing;
in float height;
uniform vec3 color;
out vec4 pixel;
void main() {
  float strength = pow(facing, 2.5) * pow(1.0 - along, 1.4) * smoothstep(0.0, 0.05, along)
    * smoothstep(0.0, 1.5, height);
  pixel = vec4(color * strength, 1.0);
}`,
};

/** Small lights that drift through the hall. */
export const sparkProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec3 seed;
uniform mat4 camera;
uniform float time;
uniform float pixelSize;
out vec3 color;
void main() {
  vec3 place = vec3(
    (seed.x - 0.5) * 44.0 + sin(time * 0.3 + seed.y * 40.0) * 0.8,
    fract(seed.y + time * (0.006 + 0.012 * seed.z)) * 15.0,
    -13.0 + (seed.z - 0.5) * 44.0 + cos(time * 0.25 + seed.x * 40.0) * 0.8
  );
  gl_Position = camera * vec4(place, 1.0);
  float size = 0.035 + 0.05 * fract(seed.x * 17.0);
  gl_PointSize = clamp(size * pixelSize / gl_Position.w, 1.0, 24.0);
  float pulse = 0.5 + 0.5 * sin(time * 1.3 + seed.x * 60.0);
  color = mix(vec3(1.3, 0.4, 1.1), vec3(0.4, 1.1, 1.4), step(0.5, seed.z)) * pulse
    * smoothstep(0.0, 1.0, place.y) * smoothstep(1.0, 4.0, gl_Position.w);
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 color;
out vec4 pixel;
void main() {
  float strength = max(0.0, 1.0 - 2.0 * length(gl_PointCoord - 0.5));
  pixel = vec4(color * strength * strength, 1.0);
}`,
};

export const monitorProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 share;
uniform mat4 camera;
out vec2 imagePlace;
void main() {
  imagePlace = share;
  gl_Position = camera * vec4(corner, 1.0);
}`,
  fragment: `#version 300 es
precision highp float;
in vec2 imagePlace;
uniform sampler2D previousImage;
uniform sampler2D image;
uniform float progress;
uniform float time;
out vec4 pixel;
void main() {
  // The new picture comes in from the left behind a line of light.
  float front = progress * 1.3 - 0.15;
  float isNew = 1.0 - smoothstep(front - 0.06, front, imagePlace.x);
  vec3 color = mix(texture(previousImage, imagePlace).rgb, texture(image, imagePlace).rgb, isNew);
  float edge = exp(-abs(imagePlace.x - front) * 60.0) * step(progress, 0.999);
  color = color * 1.12 + vec3(0.6, 0.8, 1.6) * edge;
  color *= 0.97 + 0.03 * sin(imagePlace.y * 900.0);
  color += color * 0.1 * smoothstep(0.02, 0.0, abs(fract(imagePlace.y + time * 0.06) - 0.5));
  pixel = vec4(color, 1.0);
}`,
};

/** What can be seen in a portal: the game, or nothing but light. */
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
void main() {
  float radius = length(offset);
  if (radius > 1.0) discard;
  float turn = atan(offset.y, offset.x);
  float swirl = sin(turn * 3.0 + radius * 9.0 - time * 1.8) * 0.5 + 0.5;
  float second = sin(turn * 5.0 - radius * 14.0 + time * 1.1) * 0.5 + 0.5;
  float rim = smoothstep(0.55, 1.0, radius);
  vec3 idle = mix(vec3(0.05, 0.02, 0.16), vec3(0.24, 0.09, 0.6), swirl * 0.6 + second * 0.3)
    * (0.35 + 0.8 * rim);
  vec2 wobble = 0.02 * rim * vec2(sin(turn * 6.0 + time * 2.0), cos(turn * 5.0 - time * 2.0));
  vec3 game = texture(image, vec2(0.5 + offset.x * 0.5, 0.5 - offset.y * 0.5) + wobble).rgb;
  vec3 open = game * (1.0 + 0.25 * isNear)
    + rim * rim * mix(vec3(0.2, 1.1, 1.4), vec3(1.4, 0.4, 1.4), swirl) * (0.8 + 0.6 * isNear);
  pixel = vec4(mix(idle, open, isOpen), 1.0);
}`,
};

const fullPicture = `#version 300 es
layout(location = 0) in vec2 corner;
out vec2 place;
void main() {
  place = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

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
  vec3 color = min(sum / 8.0, vec3(4.0));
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
  pixel = vec4(sum / 16.0 * 0.85, 1.0);
}`,
};

/** Puts the glow on top and brings everything back to what a screen can show. */
export const finishProgram = {
  vertex: fullPicture,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
uniform sampler2D image;
uniform sampler2D glow;
out vec4 pixel;
void main() {
  vec3 color = texture(image, place).rgb + texture(glow, place).rgb * 0.62;
  vec2 fromMiddle = place - 0.5;
  color *= 1.0 - 0.55 * dot(fromMiddle, fromMiddle);
  color = mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.08);
  // Bright colors get closer to white instead of being cut off.
  vec3 bright = max(color - 0.72, 0.0);
  color = min(color, 0.72) + 0.28 * (1.0 - exp(-bright / 0.28));
  // Hides the steps between dark colors.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  pixel = vec4(color + (grain - 0.5) / 160.0, 1.0);
}`,
};
