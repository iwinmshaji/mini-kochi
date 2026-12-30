import * as THREE from 'three'

export const shared = {
  uFocus: { value: new THREE.Vector2() },
  uNear: { value: 3600 },
  uFar: { value: 4700 },
  uHaze: { value: new THREE.Color() },
  uLit: { value: 0 },
  uGlow: { value: 0 },
  uTime: { value: 0 },
  uRain: { value: 0 },
  uPixel: { value: 1 },
  uSunDir: { value: new THREE.Vector3(0, 0, 1) },
  uSunCol: { value: new THREE.Color() },
  uCam: { value: new THREE.Vector3() },
  uWater: { value: new THREE.Color() },
  uSky: { value: new THREE.Color() }
}

export function patch(material, { head = '', vertex = '', fragHead = '', colour = '', glow = '', sink = true, key = 'x' } = {}) {
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
uniform vec2 uFocus; uniform float uNear, uFar; varying vec3 vW; varying float vFade; varying float vLocalZ;
${head}`)
      .replace('#include <project_vertex>', `
vec4 wp0 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wp0 = instanceMatrix * wp0;
#endif
wp0 = modelMatrix * wp0;
vFade = smoothstep(uNear, uFar, distance(wp0.xy, uFocus));
vLocalZ = position.z;
${sink ? 'transformed.z *= 1.0 - vFade;' : ''}
vW = wp0.xyz;
${vertex}
#include <project_vertex>`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uHaze; uniform float uLit, uGlow, uTime, uRain; varying vec3 vW; varying float vFade; varying float vLocalZ;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
${fragHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${colour}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${glow}`)
  }
  material.customProgramCacheKey = () => key
  return material
}

export const noise = `
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
 vec4 h = fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5453);
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }`

export const waterMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: shared,
  vertexShader: `attribute vec2 aTile; varying vec2 vT; varying vec3 vW;
void main(){ vT = aTile; vW = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.); }`,
  fragmentShader: `uniform vec3 uWater,uSky,uSunCol,uSunDir,uCam,uHaze; uniform vec2 uFocus; uniform float uTime,uGlow,uRain,uNear,uFar;
varying vec2 vT; varying vec3 vW; ${noise}
void main(){
 if(vT.x<0.||vT.y<0.||vT.x>1.||vT.y>1.) discard;
 float d = distance(vW.xy,uFocus);
 float far = smoothstep(500., 4200., d);
 vec2 p = vW.xy;
 float a = n1(p*.035+vec2(uTime*.35,uTime*.12)), b = n1(p*.08-vec2(uTime*.3,uTime*.42)), c = n1(p*.011+uTime*.05);
 vec3 n = normalize(vec3((a-.5)*.34+(b-.5)*.26, (b-.5)*.34-(a-.5)*.22, 1.));
 vec3 v = normalize(uCam-vW);
 float fres = pow(1.-max(dot(n,v),0.),3.);
 vec3 col = uWater*(.9+.16*c);
 col = mix(col,uSky,clamp(fres*.75,0.,.6));
 float spec = pow(max(dot(reflect(-uSunDir,n),v),0.),70.);
 col += uSunCol*spec*mix(1.,.45,far)*(1.-uRain*.9)*(1.-.94*smoothstep(.62,.9,normalize(uCam-vW).z));
 float ring = smoothstep(.8,.95,n1(p*.22+floor(uTime*7.)*13.1));
 col += ring*uRain*.10;
 float alpha = 1.-smoothstep(uNear*.72,uFar*.92,d);
 gl_FragColor = vec4(col,alpha);
}`
})

export const glowMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: shared,
  vertexShader: `attribute vec3 aColour; attribute float aSize; uniform float uPixel; uniform vec2 uFocus; uniform float uNear,uFar; varying vec3 vC; varying float vA;
void main(){ vec4 w = modelMatrix*vec4(position,1.); gl_Position = projectionMatrix*viewMatrix*w;
 float s = aSize*uPixel/gl_Position.w; vA = min(1., s/3.)*(1.-smoothstep(uNear,uFar*1.1,distance(w.xy,uFocus))); gl_PointSize = clamp(s,3.,420.); vC = aColour; }`,
  fragmentShader: `uniform float uGlow; varying vec3 vC; varying float vA;
void main(){ float r = length(gl_PointCoord-.5)*2.; if(r>1.) discard; float g = pow(1.-r,2.4)+.6*smoothstep(.22,.0,r); gl_FragColor = vec4(vC*g*uGlow*vA,1.); }`
})

export const rainMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  depthTest: false,
  uniforms: { ...shared, uAspect: { value: 1 }, uTilt: { value: 0.12 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }',
  fragmentShader: `uniform float uTime,uRain,uAspect,uTilt; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
void main(){ float o = 0.;
 for(int i=0;i<4;i++){ float k = float(i);
  vec2 g = vec2(vUv.x*uAspect+vUv.y*uTilt, vUv.y)*vec2(38.+k*26., 2.2+k*1.3);
  float col = floor(g.x); float r = h(vec2(col,k)); g.y += uTime*(3.4+k*.8+r*1.4)+r*17.;
  vec2 f = fract(g); float on = step(.62,h(vec2(col,floor(g.y)+k*7.)));
  float w = smoothstep(.14,.0,abs(f.x-.5)); float len = smoothstep(.0,.05,f.y)*smoothstep(.42,.08,f.y);
  o += on*w*len*(.42-.07*k); }
 gl_FragColor = vec4(vec3(.82,.9,.98), o*uRain*.8); }`
})
