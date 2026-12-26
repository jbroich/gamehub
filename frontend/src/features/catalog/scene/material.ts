import { ShaderMaterial, Vector2, Vector3 } from "three";

// The same studio lighting is shared by the shell, glass and trim. It is
// evaluated in view space so reflections travel across the curved surfaces.
export function finish(color: number, gloss = 0.5, glow = 0, visor = false) {
  const base = new Vector3(
    (color >> 16) / 255,
    ((color >> 8) & 255) / 255,
    (color & 255) / 255,
  );
  const uniforms = {
    base: { value: base },
    gloss: { value: gloss },
    glow: { value: glow },
    gaze: { value: new Vector2() },
    blink: { value: 1 },
    joy: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    defines: visor ? { VISOR: 1 } : {},
    vertexShader: `
    varying vec3 surface;
    varying vec3 viewNormal;
    void main(){
      surface=position;
      viewNormal=normalMatrix*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
   `,
    fragmentShader: `
    varying vec3 surface;
    varying vec3 viewNormal;
    uniform vec3 base;
    uniform float gloss,glow,blink,joy;
    uniform vec2 gaze;
    float highlight(vec3 n,vec3 direction,float power){
      return pow(max(0.,dot(n,normalize(direction))),power);
    }
    void main(){
      vec3 n=normalize(viewNormal);
      vec3 viewRay=reflect(vec3(0.,0.,-1.),n);
      float rim=pow(1.-clamp(n.z,0.,1.),2.);
      float key=.5+.5*dot(n,normalize(vec3(-.6,.94,.46)));
      vec3 light=mix(vec3(.32,.23,.55),vec3(1.,.98,1.03),smoothstep(.0,1.18,key));
      vec3 paint=base*light;
      paint+=vec3(.39,.075,.29)*max(0.,-n.y)*(.24+max(0.,n.x));
      paint+=vec3(.08,.27,.54)*highlight(n,vec3(-.65,-.84,.21),5.);
      paint+=vec3(1.,.51,.35)*highlight(n,vec3(.95,.12,.08),7.)*.6;
      paint+=vec3(.67,.55,1.)*rim*.69;
      paint+=vec3(.22,.93,1.)*highlight(n,vec3(-.84,.66,.05),5.)*.63;
      paint+=vec3(1.,.82,.98)*highlight(n,vec3(.63,.7,.27),8.)*.41;
      paint=mix(paint,base,glow);
      #ifdef VISOR
        paint=vec3(.038,.044,.124)+vec3(.1,.085,.19)*pow(abs(n.y),2.);
        paint+=vec3(.24,.26,.56)*rim;
        paint+=vec3(.085,.04,.16)*smoothstep(.35,.52,viewRay.y);
        paint+=vec3(.16,.29,.45)*highlight(n,vec3(-.9,.45,.27),11.);
        paint+=vec3(.29,.06,.24)*highlight(n,vec3(.8,-.4,.15),8.);
        vec2 face=surface.xy-vec2(gaze.x*.078,gaze.y*.068);
        face.x=abs(face.x);
        vec2 eye=face-vec2(.39,.065);
        float pill=length(vec2(eye.x, max(abs(eye.y)-.10*blink,0.)))-.081;
        float happy=length(vec2(max(0.,abs(eye.x)-.096),eye.y-.075+4.4*eye.x*eye.x))-.032;
        float eyes=mix(pill,happy,joy);
        eyes=max(eyes,abs(eye.y)-max(.022,blink*.24));
        vec2 lip=face-vec2(.0,-.045);
        float mouth=length(vec2(max(0.,lip.x-.119),lip.y+.158-5.*lip.x*lip.x))-.027;
        float distanceToLed=min(eyes,mouth);
        float led=1.-smoothstep(-.008,.008,distanceToLed);
        vec3 blue=vec3(.035,.76,1.);
        paint+=blue*.52*exp(-max(0.,distanceToLed)*16.);
        paint=mix(paint,mix(blue,vec3(.84,1.,1.),.66+.3*face.y),led);
        vec2 cheek=(face-vec2(.642,-.146))*vec2(.86,1.66);
        paint+=vec3(.99,.23,.44)*exp(-dot(cheek,cheek)*122.);
        paint+=vec3(.074,.042,.095)*smoothstep(.06,.27,surface.y-.23*surface.x);
        // A painted gasket avoids two almost coincident curved surfaces.
        float gasket = 1.-smoothstep(.575,.589,surface.z);
        paint=mix(paint,vec3(.13,.12,.24)*light+rim*.22,gasket);
        paint+=vec3(.12,.15,.22)*exp(-abs(surface.z-.585)*145.);
      #endif
      vec3 reflection=vec3(.88,.96,1.)*highlight(viewRay,vec3(-.46,.86,.37),16.);
      reflection+=vec3(1.,.72,.87)*highlight(viewRay,vec3(.81,.52,-.17),24.);
      reflection+=vec3(.56,.68,1.)*highlight(viewRay,vec3(.08,.81,-.55),8.);
      paint+=gloss*reflection*.54;
      vec3 excess=max(paint-.8,0.);
      paint=min(paint,.8)+excess/(1.+excess*5.);
      gl_FragColor=vec4(paint,1.);
    }
   `,
  });
  return { material, uniforms };
}
