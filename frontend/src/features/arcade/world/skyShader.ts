import { mistHeight, surroundings } from "./surroundings";

/** Calm on purpose: the platform and the robots are what people look at. */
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
uniform vec3 eye;
uniform float time;
out vec4 pixel;
${surroundings}
/**
 * A ball far away, which the sky covers like the moon during the day.
 *
 * @param size the sine of half the angle that it fills
 */
void addPlanet(inout vec3 color, vec3 look, vec3 middle, float size, vec3 light, vec3 dark, float bands) {
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), middle));
  vec3 top = cross(middle, side);
  if (dot(look, middle) < 0.0) return;
  vec2 place = vec2(dot(look, side), dot(look, top)) / size;
  // Tilted a little
  place = mat2(0.94, 0.34, -0.34, 0.94) * place;
  float radius = length(place);
  float blur = fwidth(radius) + 0.002;
  float isInside = 1.0 - smoothstep(1.0 - blur, 1.0, radius);
  if (isInside > 0.0) {
    vec3 normal = vec3(place, sqrt(max(0.0, 1.0 - radius * radius)));
    float wave = readNoise(vec2(normal.x * 1.6, normal.y * bands)) * 0.7
      + readNoise(normal.xy * vec2(3.0, bands * 2.6) + 9.0) * 0.3;
    vec3 surface = mix(dark, light, smoothstep(0.25, 0.75, wave));
    float day = smoothstep(-0.25, 0.8, dot(normal, normalize(vec3(-0.6, 0.62, 0.5))));
    color = mix(color, mix(color, surface, 0.72) * mix(0.72, 1.06, day), isInside * 0.85);
  }
}
void main() {
  vec3 look = normalize(direction);
  vec3 color = readSky(look);
  addPlanet(color, look, normalize(vec3(0.5, 0.27, -0.82)), 0.15, vec3(0.86, 0.62, 0.62), vec3(0.62, 0.36, 0.52), 5.0);
  addPlanet(color, look, normalize(vec3(-0.36, 0.3, -0.88)), 0.05, vec3(0.78, 0.8, 0.9), vec3(0.5, 0.52, 0.72), 2.0);
  addPlanet(color, look, normalize(vec3(-0.75, 0.26, 0.6)), 0.12, vec3(0.5, 0.74, 0.78), vec3(0.3, 0.46, 0.66), 4.0);
  if (look.y < -0.01) {
    // Slow streaks in the mist below, which show how high everything is
    float far = (${mistHeight.toFixed(1)} - eye.y) / look.y;
    vec2 ground = eye.xz + look.xz * far + time * vec2(0.5, 0.2);
    float streaks = readNoise(ground * vec2(0.012, 0.03)) * 0.6 + readNoise(ground * vec2(0.03, 0.07) + 5.0) * 0.4;
    float visible = 1.0 - smoothstep(60.0, 420.0, far);
    color = mix(color, mistLight, smoothstep(0.4, 0.75, streaks) * 0.5 * visible);
  }
  pixel = vec4(color, 1.0);
}`,
};
