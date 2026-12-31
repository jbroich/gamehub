/**
 * The programs for the graphics card. The light is the same as in
 * `paintRobot.ts`: it turns with the camera, so that nobody is ever in the dark.
 */

const distanceFog = `
const vec3 fogColor = vec3(0.075, 0.03, 0.165);
vec3 addFog(vec3 color, float distance) {
  return mix(color, fogColor, smoothstep(16.0, 60.0, distance));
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
out vec3 surfaceColor;
out vec2 surfaceFinish;
out float worldHeight;
out float distance;
void main() {
  vec4 place = placement * vec4(corner, 1.0);
  gl_Position = camera * place;
  worldNormal = mat3(placement) * normal;
  surfaceColor = color;
  surfaceFinish = finish;
  worldHeight = place.y;
  distance = gl_Position.w;
}`,
  fragment: `#version 300 es
precision highp float;
in vec3 worldNormal;
in vec3 surfaceColor;
in vec2 surfaceFinish;
in float worldHeight;
in float distance;
uniform float cameraYaw;
uniform float ghostliness;
uniform float time;
out vec4 pixel;
${distanceFog}
float face(vec3 direction, vec3 light) {
  return max(0.0, dot(direction, light));
}
void main() {
  vec3 normal = normalize(worldNormal);
  float cosine = cos(cameraYaw);
  float sine = sin(cameraYaw);
  vec3 seen = vec3(
    normal.x * cosine - normal.z * sine,
    normal.y,
    normal.z * cosine + normal.x * sine
  );
  float gloss = surfaceFinish.x;
  float glow = surfaceFinish.y;
  float diffuse = 0.28 + 0.73 * face(seen, vec3(-0.54, 0.72, 0.43))
    + 0.19 * max(0.0, normal.y);
  float pinkEdge = pow(face(seen, vec3(0.87, 0.37, -0.31)), 3.0);
  float blueEdge = pow(face(seen, vec3(-0.88, 0.22, -0.14)), 3.0);
  float highlight = gloss * (
    0.71 * pow(face(seen, vec3(-0.407, 0.461, 0.787)), 68.0)
    + 0.21 * pow(face(seen, vec3(0.0, 0.74, 0.674)), 14.0)
    + 0.25 * pow(face(seen, vec3(0.65, 0.38, 0.657)), 56.0)
  );
  float brightness = mix(diffuse, 1.28, glow);
  vec3 lit = surfaceColor * brightness + highlight * (1.0 - glow)
    + gloss * (pinkEdge * vec3(0.65, 0.28, 0.92) + blueEdge * vec3(0.21, 0.42, 0.7));
  // Like a hologram: bluish, with lines that move upwards
  float lines = 0.75 + 0.25 * sin(worldHeight * 70.0 - time * 3.0);
  vec3 ghost = (0.18 + dot(lit, vec3(0.3, 0.55, 0.15))) * vec3(0.45, 0.85, 1.25) * lines;
  pixel = vec4(addFog(mix(lit, ghost, ghostliness), distance), 1.0 - 0.45 * ghostliness);
}`,
};

export const floorProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec2 corner;
uniform mat4 camera;
uniform vec4 area;
out vec2 place;
out float distance;
void main() {
  place = mix(area.xy, area.zw, corner);
  gl_Position = camera * vec4(place.x, 0.0, place.y, 1.0);
  distance = gl_Position.w;
}`,
  fragment: `#version 300 es
precision highp float;
in vec2 place;
in float distance;
uniform vec3 stage;
uniform vec3 marker;
uniform float time;
out vec4 pixel;
${distanceFog}
float drawLine(float offset, float width) {
  float blur = fwidth(offset) + 0.001;
  return 1.0 - smoothstep(width, width + blur, abs(offset));
}
void main() {
  vec2 tile = fract(place / 2.0 + 0.5) - 0.5;
  float grid = max(drawLine(tile.x * 2.0, 0.018), drawLine(tile.y * 2.0, 0.018));
  vec3 color = vec3(0.095, 0.045, 0.2);
  // A carpet leads from the entrance to the back.
  float carpet = 1.0 - smoothstep(2.3, 2.34, abs(place.x));
  color = mix(color, vec3(0.16, 0.07, 0.34), carpet);
  color += vec3(0.32, 0.16, 0.62) * grid * 0.55;
  color += vec3(1.0, 0.18, 0.4) * drawLine(abs(place.x) - 2.32, 0.035) * 0.9;

  float fromStage = length(place - stage.xy);
  float isOnStage = 1.0 - smoothstep(stage.z, stage.z + 0.04, fromStage);
  float rings = drawLine(fract(fromStage * 0.7 - time * 0.12) - 0.5, 0.02);
  color = mix(color, vec3(0.07, 0.13, 0.32) + rings * vec3(0.08, 0.2, 0.3), isOnStage);
  color += vec3(0.3, 0.9, 1.0) * drawLine(fromStage - stage.z, 0.05);

  float fromMarker = length(place - marker.xy);
  float markerSize = 0.38 + 0.06 * sin(time * 6.0);
  color += marker.z * vec3(1.0, 0.88, 0.25) * drawLine(fromMarker - markerSize, 0.035);
  pixel = vec4(addFog(color, distance), 1.0);
}`,
};

/** The light under a robot. */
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
  pixel = vec4(color.rgb, color.a * strength * strength);
}`,
};

/** The picture of a game on its machine. */
export const screenProgram = {
  vertex: `#version 300 es
layout(location = 0) in vec2 corner;
uniform mat4 camera;
uniform mat4 placement;
uniform vec4 area;
uniform vec2 depth;
out vec2 imagePlace;
out float distance;
void main() {
  imagePlace = vec2(corner.x, 1.0 - corner.y);
  gl_Position = camera * placement * vec4(
    (corner.x - 0.5) * area.x, area.z + corner.y * area.y,
    depth.x - corner.y * depth.y, 1.0
  );
  distance = gl_Position.w;
}`,
  fragment: `#version 300 es
precision highp float;
in vec2 imagePlace;
in float distance;
uniform sampler2D image;
uniform float brightness;
out vec4 pixel;
${distanceFog}
void main() {
  vec2 edge = abs(imagePlace - 0.5) * 2.0;
  float shade = 1.0 - 0.35 * pow(max(edge.x, edge.y), 6.0);
  pixel = vec4(addFog(texture(image, imagePlace).rgb * shade * brightness, distance), 1.0);
}`,
};
