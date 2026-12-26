import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
} from "three";

// Floating motes follow helical paths above the platform. A spin releases
// them radially without allocating a new particle system for every click.
export function createPortal() {
  const uniforms = {
    time: { value: 0 },
    charge: { value: 0 },
    pointScale: { value: 1 },
  };
  const geometry = new BufferGeometry();
  const seeds = Array.from({ length: 132 }, (_, index) => [
    index * 2.39996,
    (index * 0.75488) % 1,
    (index * 0.43823) % 1,
  ]).flat();
  geometry.setAttribute("position", new Float32BufferAttribute(seeds, 3));
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
    uniform float time,charge,pointScale;
    varying float brightness, tint;
    void main(){
       float seed=position.z;
       float height=fract(position.y+time*(.058+seed*.042));
       float phase=position.x+time*(.3+seed*.33)+charge*1.6;
       float radius=(1.74+1.77*seed+charge*1.05)*(.73+.38*height);
       vec3 point=vec3(cos(phase)*radius,6.1*height-2.85,sin(phase)*radius-3.5);
       point.y+=sin(phase)*.3;
       brightness=sin(height*3.14159)*(.46+.35*sin(phase*4.+time)+charge);
       tint=seed;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
       gl_PointSize=pointScale*(3.+8.*seed+charge*7.);
    }`,
    fragmentShader: `
    varying float brightness,tint;
    void main(){
      vec2 offset=abs(gl_PointCoord-.5)*2.;
      float core=1.-smoothstep(.0,.36,length(offset));
      float crossLight=pow(max(0.,1.-max(offset.x,offset.y)),2.)*exp(-min(offset.x,offset.y)*13.);
      vec3 color=mix(vec3(.33,.86,1.),vec3(1.,.68,.92),tint);
      gl_FragColor=vec4(color,brightness*(core+crossLight));
    }`,
  });
  const portal = new Points(geometry, material);
  portal.frustumCulled = false;
  return { portal, uniforms };
}
