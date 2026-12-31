import { portals } from "./hall";
import { fullPicture, surroundings } from "./surroundings";

/**
 * The programs for the graphics card. They calculate with the brightness of
 * light and not of the screen, which only the last one turns into colors for
 * people.
 */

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
  vec3 fromSky = mix(lightFromBelow * 0.62, vec3(0.38, 0.52, 0.8), upwards);
  // Light comes from the horizon as well, warmer from where the sun is.
  fromSky += mix(skyLow, skyGlow, 0.5 + 0.5 * dot(normal, sun)) * 0.16 * (1.0 - abs(normal.y));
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

/** Details that nobody has to build, on surfaces that know their place on them. */
const coverings = `
/** Metal or ceramic plates with joints, vents and screws */
void drawPlates(vec2 spot, float blur, inout vec3 color, inout float gloss, out vec2 slope) {
  slope = vec2(0.0);
  float visible = 1.0 - smoothstep(0.1, 0.42, blur);
  if (visible <= 0.0) return;
  float row = floor(spot.y);
  float along = spot.x + random(vec2(row, 3.0)) * 1.7;
  float column = floor(along / 1.7);
  vec2 inside = vec2(along - column * 1.7, spot.y - row);
  vec2 size = vec2(1.7, 1.0);
  float number = random(vec2(column, row) + 0.5);
  // Some are divided again, so that nobody sees the pattern.
  if (number > 0.6) {
    float isSecond = step(0.68, inside.x);
    size.x = mix(0.68, 1.02, isSecond);
    inside.x -= isSecond * 0.68;
    number = fract(number * 7.3 + isSecond * 0.37);
  } else if (number < 0.24) {
    float isUpper = step(0.36, inside.y);
    size.y = mix(0.36, 0.64, isUpper);
    inside.y -= isUpper * 0.36;
    number = fract(number * 9.1 + isUpper * 0.43);
  }
  vec2 fromEdge = min(inside, size - inside);
  float edge = min(fromEdge.x, fromEdge.y);
  float width = 0.014 + blur * 0.6;
  float joint = (1.0 - smoothstep(width * 0.6, width * 1.5, edge)) * min(1.0, 0.03 / width);
  float rim = (1.0 - smoothstep(0.02, 0.075, edge)) * (1.0 - joint);
  vec2 outwards = sign(inside - size * 0.5);
  slope = (fromEdge.x < fromEdge.y ? vec2(outwards.x, 0.0) : vec2(0.0, outwards.y)) * rim * visible;
  color *= mix(1.0, 0.87 + 0.17 * fract(number * 13.0), visible);
  gloss *= mix(1.0, 0.75 + 0.5 * fract(number * 23.0), visible);
  float kind = fract(number * 31.0);
  if (kind > 0.87) {
    // Vents
    vec2 away = abs(inside / size - 0.5);
    float isVent = step(away.x, 0.33) * step(away.y, 0.27);
    float slit = smoothstep(0.2, 0.3, abs(fract(inside.y * 12.0) - 0.5));
    color *= 1.0 - 0.7 * isVent * slit * visible;
    slope.y += isVent * (fract(inside.y * 12.0) - 0.5) * visible;
  } else if (kind > 0.5) {
    float fromScrew = length(fromEdge - 0.095);
    float screw = 1.0 - smoothstep(0.02, 0.03 + blur * 0.5, fromScrew);
    color *= 1.0 - 0.5 * screw * visible;
  } else if (kind < 0.09) {
    // A second plate on top
    vec2 away = abs(inside - size * 0.5) - size * 0.27;
    float fromFrame = abs(max(away.x, away.y));
    color *= 1.0 - 0.45 * (1.0 - smoothstep(width * 0.6, width * 1.5, fromFrame)) * visible;
  }
  color *= 1.0 - 0.62 * joint * visible;
}
/** Floors with panes, some of them with somebody at home */
void drawWindows(vec2 spot, float blur, inout vec3 color, inout float gloss, inout float glow) {
  float visible = 1.0 - smoothstep(0.25, 0.8, blur);
  vec2 cells = vec2(spot.x / 0.85, spot.y);
  vec2 cell = floor(cells);
  vec2 inside = fract(cells);
  float number = random(cell + 0.5);
  vec2 soft = vec2(blur / 0.85, blur) + 0.02;
  float isColumn = step(0.5, abs(mod(cell.x, 5.0) - 2.0) - 1.5);
  vec2 border = vec2(mix(0.07, 0.24, isColumn), 0.2);
  vec2 opening = smoothstep(border, border + soft, inside) * smoothstep(border, border + soft, 1.0 - inside);
  float pane = mix(0.55, opening.x * opening.y, visible);
  float isLit = step(0.8, number) * visible;
  vec3 glass = mix(vec3(0.05, 0.16, 0.3), vec3(0.12, 0.3, 0.46), fract(number * 17.0));
  // The sky is in the upper part of the panes.
  glass += vec3(0.1, 0.22, 0.32) * smoothstep(0.3, 1.0, inside.y) * visible;
  glass = mix(glass, vec3(1.0, 0.8, 0.5), isLit * 0.85);
  color = mix(color * mix(1.0, 0.8 + 0.2 * smoothstep(0.0, 0.12, inside.y), visible), glass, pane);
  gloss = mix(gloss, 1.1, pane);
  glow = max(glow, isLit * pane * 0.5);
}
`;

export const solidProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 color;
layout(location = 3) in vec2 finish;
layout(location = 4) in vec3 covering;
uniform mat4 camera;
uniform mat4 placement;
out vec3 worldNormal;
out vec3 worldPlace;
out vec3 ownPlace;
out vec3 surfaceColor;
out vec2 surfaceFinish;
out vec3 surfaceCovering;
out float distance;
void main() {
  vec4 place = placement * vec4(corner, 1.0);
  gl_Position = camera * place;
  worldNormal = mat3(placement) * normal;
  worldPlace = place.xyz;
  ownPlace = corner;
  surfaceColor = color;
  surfaceFinish = finish;
  surfaceCovering = covering;
  distance = gl_Position.w;
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 worldNormal;
in vec3 worldPlace;
in vec3 ownPlace;
in vec3 surfaceColor;
in vec2 surfaceFinish;
in vec3 surfaceCovering;
in float distance;
uniform vec3 eye;
uniform float ghostliness;
uniform float time;
uniform vec3 monitorLight;
out vec4 pixel;
${surroundings}
${shadows}
${coverings}
void main() {
  vec3 normal = normalize(worldNormal);
  vec3 toEye = normalize(eye - worldPlace);
  float gloss = surfaceFinish.x;
  float glow = min(1.0, surfaceFinish.y);
  vec3 color = toLight(surfaceColor);
  vec2 spot = surfaceCovering.xy;
  // Calculated for every pixel, because it depends on its neighbors.
  vec3 stepX = dFdx(worldPlace);
  vec3 stepY = dFdy(worldPlace);
  vec2 spotX = dFdx(spot);
  vec2 spotY = dFdy(spot);
  if (surfaceCovering.z > 0.5) {
    float blur = max(length(spotX), length(spotY));
    vec2 slope = vec2(0.0);
    if (surfaceCovering.z < 1.5) drawPlates(spot, blur, color, gloss, slope);
    else drawWindows(spot, blur, color, gloss, glow);
    float turn = spotX.x * spotY.y - spotY.x * spotX.y;
    if (abs(turn) > 1e-9 && dot(slope, slope) > 0.0) {
      vec3 along = normalize((stepX * spotY.y - stepY * spotX.y) * sign(turn));
      vec3 upwards = normalize((stepY * spotX.x - stepX * spotY.x) * sign(turn));
      normal = normalize(normal + (along * slope.x + upwards * slope.y) * 0.5);
    }
  }

  // Nothing is perfectly even: matte things have a grain, shiny ones waves.
  float isNear = 1.0 - smoothstep(6.0, 22.0, distance);
  if (isNear > 0.0) {
    vec3 fine = ownPlace * 34.0;
    float grain = readNoise(fine.xy + fine.z * 1.7) + readNoise(fine.zy * 1.9 + 7.0) - 1.0;
    float isMatte = 1.0 - min(1.0, gloss * 1.6);
    color *= 1.0 + grain * (0.05 + 0.3 * isMatte) * isNear;
    normal = normalize(normal + grain * isMatte * 0.12 * isNear * vec3(1.0, -1.0, 1.0));
  }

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
    addHaze(mix(lit, ghost, ghostliness), worldPlace, eye),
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

/** Where the lanes to the gates are, see hall.ts. */
const gateRows = portals
  .filter((_, index) => index % 2 === 0)
  .map(({ front }) => front.z.toFixed(2));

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
const float gateRows[${gateRows.length}] = float[](${gateRows.join(", ")});
float drawLine(float offset, float width) {
  float blur = fwidth(offset) + 0.001;
  return 1.0 - smoothstep(width - blur * 0.5, width + blur * 0.5, abs(offset));
}
/** From 0 in the gap to 1 on the plate */
float findPlate(float fromGap) {
  return smoothstep(0.014, 0.05 + fwidth(fromGap), fromGap);
}
float fill(float inside) {
  return smoothstep(-0.5, 0.5, inside / (fwidth(inside) + 0.0005));
}
void main() {
  vec2 place = worldPlace.xz;
  vec2 fromMiddle = place - area.xy;
  float radius = length(fromMiddle);
  if (radius > area.z) discard;
  vec3 toEye = normalize(eye - worldPlace);
  float isNear = 1.0 - smoothstep(12.0, 38.0, distance);
  vec3 light = vec3(0.0);

  // Plates with six sides
  const vec2 pattern = vec2(1.0, 1.7320508);
  const float plateSize = 1.55;
  vec2 scaled = place / plateSize;
  vec4 cells = floor(vec4(scaled, scaled - vec2(0.5, 1.0)) / pattern.xyxy) + 0.5;
  vec4 insides = vec4(scaled - cells.xy * pattern, scaled - (cells.zw + 0.5) * pattern);
  bool isFirst = dot(insides.xy, insides.xy) < dot(insides.zw, insides.zw);
  vec2 inside = isFirst ? insides.xy : insides.zw;
  vec2 cell = isFirst ? cells.xy : cells.zw + 17.5;
  vec2 folded = abs(inside);
  bool isSide = folded.x > dot(folded, pattern * 0.5);
  float fromEdge = (0.5 - max(dot(folded, pattern * 0.5), folded.x)) * plateSize;
  vec2 towardsEdge = (isSide ? vec2(1.0, 0.0) : pattern * 0.5) * sign(inside);
  float number = random(cell + 0.37);
  float plate = findPlate(fromEdge);
  vec3 color = mix(vec3(0.5, 0.54, 0.67), vec3(0.67, 0.69, 0.79), number);
  float gloss = 0.5;
  vec2 slope = towardsEdge * (1.0 - smoothstep(0.02, 0.1, fromEdge)) * isNear;
  float kind = fract(number * 17.0);
  if (kind > 0.8) {
    // Dark ones with a frame of light
    color = vec3(0.2, 0.22, 0.36);
    light += vec3(0.2, 0.75, 1.0) * drawLine(fromEdge - 0.24, 0.018) * 0.8;
  } else if (kind > 0.62) {
    // With a smaller plate on top
    float inner = findPlate(abs(fromEdge - 0.26));
    plate *= mix(1.0, inner, 0.8);
    color *= mix(1.0, 0.93, step(0.26, fromEdge));
  } else if (kind < 0.07) {
    // With vents
    float slit = smoothstep(0.18, 0.3, abs(fract(inside.y * plateSize * 7.0) - 0.5));
    plate *= 1.0 - 0.7 * slit * step(0.3, fromEdge) * isNear;
  } else if (kind < 0.12) color = vec3(0.6, 0.54, 0.9);
  float screw = length(vec2(fromEdge - 0.13, (isSide ? inside.y : dot(inside, vec2(-pattern.y, pattern.x) * 0.5 * sign(inside.x * inside.y))) * plateSize));
  color *= 1.0 - 0.45 * (1.0 - smoothstep(0.018, 0.034, screw)) * isNear;

  // Dark lanes lead to the gates, and one to the monitor.
  float side = abs(place.x);
  float lane = -1.0;
  for (int index = 0; index < ${gateRows.length}; index++) {
    float inLane = 0.62 - abs(place.y - gateRows[index]);
    lane = max(lane, min(inLane, 9.9 - side));
  }
  float isLane = fill(lane);
  float isLaneEdge = fill(lane) * (1.0 - fill(lane - 0.07));
  float way = min(1.95 - side, place.y + 23.3);
  float isWay = fill(way);
  isLane *= 1.0 - isWay;
  float isDark = max(isLane, isWay);
  float joint = isWay > 0.5 ? abs(fract(place.y / 2.4) - 0.5) * 2.4 : abs(fract(side / 1.6) - 0.5) * 1.6;
  vec3 dark = mix(vec3(0.17, 0.2, 0.31), vec3(0.22, 0.26, 0.4), step(0.5, fract((isWay > 0.5 ? place.y / 4.8 : side / 3.2) + 0.25)));
  color = mix(color, dark, isDark);
  plate = mix(plate, findPlate(1.2 - joint), isDark);
  slope *= 1.0 - isDark;
  gloss = mix(gloss, 0.75, isDark);
  light *= 1.0 - isDark;
  vec3 gilded = vec3(0.95, 0.72, 0.3);
  float isGold = max(isLaneEdge * (1.0 - isWay), isWay * (1.0 - fill(way - 0.1)));
  // Arrows that run towards the monitor
  float arrow = fract((place.y + side * 0.7) / 3.2);
  float isArrow = drawLine(arrow - 0.5, 0.035) * fill(0.78 - side) * isWay;
  float pulse = 0.35 + 0.65 * smoothstep(0.75, 1.0, fract(place.y / 19.2 + time * 0.22));
  light += vec3(0.3, 0.85, 1.0) * isArrow * pulse;
  float isTrack = drawLine(side - 1.5, 0.022) * isWay + drawLine(lane - 0.3, 0.018) * isLane;
  light += vec3(0.3, 0.8, 1.0) * isTrack * 0.45;

  // Rings of gold, and a dark one along the edge
  float isBorder = fill(radius - (area.z - 3.4));
  float turn = atan(fromMiddle.x, fromMiddle.y) / 6.2831853;
  float segment = abs(fract(turn * 48.0) - 0.5) * 2.0;
  color = mix(color, mix(vec3(0.2, 0.23, 0.35), vec3(0.85, 0.86, 0.91), step(0.5, fract(turn * 24.0 + 0.25))), isBorder);
  plate = mix(plate, findPlate((1.0 - segment) * radius * 0.065), isBorder);
  slope *= 1.0 - isBorder;
  light *= 1.0 - isBorder;
  float tick = step(0.8, fract(turn * 192.0)) * fill(0.16 - abs(radius - area.z + 2.6));
  color = mix(color, gilded, tick * isBorder);
  isGold = max(isGold, drawLine(radius - area.z + 3.4, 0.09));
  isGold = max(isGold, drawLine(radius - area.z + 0.75, 0.07));

  // The stage is an island of its own.
  float fromStage = length(place - stage.xy);
  float isOnStage = fill(stage.z - fromStage);
  isGold = max(isGold * (1.0 - isOnStage), drawLine(fromStage - stage.z - 1.1, 0.06) * (1.0 - isWay));
  float stageTurn = atan(place.x - stage.x, place.y - stage.y) / 6.2831853;
  float stageJoint = min(abs(fract(stageTurn * 12.0) - 0.5) * fromStage * 0.52, abs(fromStage - stage.z * 0.62));
  color = mix(color, vec3(0.17, 0.2, 0.34), isOnStage);
  plate = mix(plate, findPlate(stageJoint), isOnStage);
  slope *= 1.0 - isOnStage;
  light = mix(light, vec3(0.3, 0.8, 1.0) * drawLine(fromStage - stage.z * 0.86, 0.04) * 0.8, isOnStage);
  color = mix(color, gilded, isGold);
  gloss = mix(gloss, 0.95, isGold);
  plate = max(plate, isGold);

  // Worn a little, and darker where it meets something
  float wear = readNoise(place * 0.9) * 0.6 + readNoise(place * 3.7) * 0.4;
  color *= 0.93 + 0.14 * wear;
  color *= mix(0.4, 1.0, plate);
  gloss *= 0.7 + 0.6 * wear;

  vec3 normal = normalize(vec3(slope.x * 0.55, 1.0, slope.y * 0.55));
  float sunlight = findSunlight(worldPlace, normal);
  vec3 lit = lightSurface(toLight(color), normal, toEye, worldPlace, gloss, sunlight) + light;
  vec2 fromMonitor = (place - vec2(0.0, -28.0)) * vec2(0.075, 0.095);
  lit += toLight(color) * monitorLight * 1.1 * exp(-dot(fromMonitor, fromMonitor) * 2.4);

  float fromMarker = length(place - marker.xy);
  float markerSize = 0.42 + 0.06 * sin(time * 7.0);
  lit = mix(lit, vec3(1.0, 0.92, 0.7) * 1.05, marker.z
    * clamp(drawLine(fromMarker - markerSize, 0.045) + (1.0 - smoothstep(0.09, 0.12, fromMarker)), 0.0, 1.0));
  pixel = vec4(addHaze(lit, worldPlace, eye), 1.0);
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
    vec3 shade = mix(vec3(0.12, 0.13, 0.24), vec3(1.0), open / 16.0);
    color *= mix(shade, vec3(1.0), smoothstep(0.85, 1.5, brightness));
  }
  color += texture(glow, place).rgb * 0.16;
  vec2 fromMiddle = place - 0.5;
  color *= 1.0 - 0.32 * dot(fromMiddle, fromMiddle);
  // Bright light gets closer to white, like on film.
  color *= 0.88;
  color = clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), 0.0, 1.0);
  color = pow(color, vec3(1.0 / 2.2));
  color = mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.18);
  // Hides the steps between dark colors.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  pixel = vec4(color + (grain - 0.5) / 160.0, 1.0);
}`,
};
