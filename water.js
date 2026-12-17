// Coordinates are in basin space. The water simulation and the light grid
// share a square cell pitch, independent of the screen resolution.
const vertex = `#version 300 es
out vec2 uv;
void main(){
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv*2.-1.,0.,1.);
}`;

const basin = `
const vec2 domain = vec2(6.,11./3.);
const float travel=.94, radius=2.1, surface=-.174, floorY=-.592;
const vec2 pivot=vec2(0.,-1.80);
const vec3 sun = normalize(vec3(-.86,1.22,-.64));
uniform float stone;
uniform float windTime;
uniform sampler2D waves;
vec2 track(float a) { return pivot+radius*vec2(sin(a),cos(a)); }
vec2 axis(vec2 p) {
  vec2 q=p-pivot;
  return q.y>.73034*abs(q.x) ? q-radius*q/length(q)
                            : p-track(q.x<0.?-travel:travel);
}
float wall(vec2 p) { return length(axis(p))-1.; }
vec2 local(vec2 p) { return p-track(stone); }
// Patches of stronger wind travel across the channel. The stone shelters
// a narrow strip on its downwind side.
float breeze(vec2 p) {
  float drift=dot(p,vec2(1.63,.43))-1.29*windTime;
  float front=sin(drift+.89*sin(2.4*p.y-.61*windTime));
  float gust=sin(dot(p,vec2(2.71,-1.7))-2.13*windTime+.7*cos(drift));
  vec2 q=local(p);
  float lee=smoothstep(.35,.91,q.x)*(1.-smoothstep(.95,2.1,q.x))
            *(1.-smoothstep(.22,.80,abs(q.y-.24*q.x)));
  return (.94+.22*front+.14*gust)*(1.-.35*lee);
}
// Shared by the ray intersections, shadow, displacement and contact line.
// The three rows map the tilted ellipsoid to a unit sphere.
const vec3 radii=vec3(.765,.492,.741);
const mat3 frame=mat3(1.,.066,.028, .033,1.,-.033, -.072,-.052,1.);
vec3 center() { return vec3(track(stone),-.100).xzy; }
vec3 pebbleFrame(vec3 q) { return (frame*q)/radii; }
vec3 rockGradient(vec3 k) { return (k/radii)*frame; }
// First-order distance in the water plane, in world units.
vec3 shoreline(vec2 p, float y) {
  vec3 k=pebbleFrame(vec3(p.x,y,p.y)-center());
  vec2 g=rockGradient(k).xz;
  return vec3(.5*(dot(k,k)-1.),g)/max(length(g),.18);
}
vec2 state(ivec2 cell) {
  vec4 v = texelFetch(waves,cell,0);
#ifdef PACKED
  return ((v.rg*65280.+v.ba*255.)-32768.)/32768.*.25;
#else
  return v.rg;
#endif
}
vec4 encode(vec2 s) {
#ifdef PACKED
  vec2 q=round(clamp(s*131072.+32768.,0.,65535.));
  return vec4(floor(q/256.),mod(q,256.))/255.;
#else
  return vec4(s,0.,1.);
#endif
}
`;

const simulation = `#version 300 es
precision highp float;
precision highp sampler2D;
${basin}
uniform float previous;
uniform vec4 pulse;
in vec2 uv;
out vec4 result;
float neighbor(ivec2 c, vec2 p, float h, ivec2 offset) {
  vec2 q=p+vec2(offset)*domain/vec2(textureSize(waves,0));
  return wall(q)>0. ? h : state(c+offset).x;
}
float volume(vec2 p) {
  vec3 k=pebbleFrame(vec3(p.x,surface-center().y,p.y));
  float r=dot(k,k);
  return 1.-smoothstep(.42,1.20,r);
}
void main() {
  vec2 p=(uv-.5)*domain;
  if (wall(p)>0.) { result=encode(vec2(0)); return; }
  ivec2 c=ivec2(gl_FragCoord.xy);
  vec2 s=state(c);
  float h=s.x;
  float lap=neighbor(c,p,h,ivec2(-1,0))+neighbor(c,p,h,ivec2(1,0))
           +neighbor(c,p,h,ivec2(0,-1))+neighbor(c,p,h,ivec2(0,1))-4.*h;
  float v=(s.y+.362*lap)*.988;
  // Continuous wind pressure excites long waves in the same grid as
  // the bow wave, so they too reflect from the curved ends.
  float pressure=sin(dot(p,vec2(4.28,1.73))-7.82*windTime+.45*sin(2.*p.y-.86*windTime))
             +.57*sin(dot(p,vec2(6.6,-2.1))-11.78*windTime+.72*cos(p.x-.77*windTime));
  v+=.000024*breeze(p)*pressure;
  h+=v+.023*lap;
  // A change in the submerged volume pushes a bow wave and leaves a trough.
  h+=.06*(volume(local(p))-volume(p-track(previous)));
  float r=length(p-pulse.xy)/max(.001,pulse.z);
  h+=pulse.w*(1.-r*r)*exp(-r*r);
  float under=smoothstep(-.16,-.015,shoreline(p,surface).x);
  result=encode(vec2(h*.999,v)*mix(.84,1.,under));
}`;

const waterSurface = `
uniform float wakeAge;
uniform float energy;
uniform float wakeOrigin;
vec3 displacement(vec2 p) {
  vec2 size=vec2(textureSize(waves,0));
  vec2 q=clamp((p/domain+.5)*size-.5,vec2(1.),size-2.001);
  ivec2 c=ivec2(floor(q));
  vec2 f=fract(q);
  // Bilinear height and central differences, also on packed texture targets.
  float a=state(c).x, b=state(c+ivec2(1,0)).x;
  float d=state(c+ivec2(0,1)).x, e=state(c+ivec2(1)).x;
  float h=mix(mix(a,b,f.x),mix(d,e,f.x),f.y);
  vec2 l=vec2(state(c-ivec2(1,0)).x,state(c+ivec2(-1,1)).x);
  vec2 r=vec2(state(c+ivec2(2,0)).x,state(c+ivec2(2,1)).x);
  vec2 u=vec2(state(c-ivec2(0,1)).x,state(c+ivec2(1,-1)).x);
  vec2 v=vec2(state(c+ivec2(0,2)).x,state(c+ivec2(1,2)).x);
  vec2 slope=vec2(mix(mix(b-l.x,e-l.y,f.y),mix(r.x-a,r.y-d,f.y),f.x),
                  mix(mix(d-u.x,e-u.y,f.x),mix(v.x-a,v.y-b,f.x),f.y));
  slope*=.5*vec2(textureSize(waves,0))/domain;
  // Outside the basin the grid stores zeros. Ease into the lip before
  // the derivative stencil starts sampling those dry cells.
  slope*=smoothstep(.012,.049,-wall(p));
  return vec3(h,slope);
}
// Height and spatial derivatives of a travelling, gently bent wave crest.
// Both the camera rays and the light grid use the same surface.
vec3 ripple(vec2 p, vec2 k, float frequency, vec2 bend, float drift) {
  float crossPhase=dot(p,bend)-drift*windTime;
  float angle=dot(p,k)-frequency*windTime+.92*sin(crossPhase);
  return vec3(sin(angle),cos(angle)*(k+.92*cos(crossPhase)*bend));
}
vec3 water(vec2 p) {
  vec3 wave=displacement(p);
  // Shorter waves have different speeds and headings. A small returning
  // component breaks up the crests without reversing the prevailing wind.
  wave+=breeze(p)*(
      .0035*ripple(p,vec2(13.9,5.6),7.83,vec2(-1.6,4.2),.83)
     +.0024*ripple(p,vec2(18.7,-5.7),9.47,vec2(1.7,5.1),1.53)
     +.0021*ripple(p,vec2(6.7,-18.1),9.08,vec2(5.2,2.4),2.73)
     +.0015*ripple(p,vec2(15.1,19.5),11.31,vec2(-5.3,4.6),-.67)
     +.0010*ripple(p,vec2(-23.1,14.2),12.72,vec2(3.1,5.2),1.21));
  float h=wave.x;
  vec2 slope=wave.yz;
  // Only the local impact ring dies away after the stone arrives.
  vec2 offset=p-track(wakeOrigin);
  float distanceToStone=length(offset);
  float front=distanceToStone-.91*wakeAge;
  float arc=front*21.+1.06*sin(5.*p.y);
  float ringStrength=.0054*energy*(1.-smoothstep(.74,1.32,front));
  h+=ringStrength*sin(arc);
  slope+=ringStrength*cos(arc)*(21.*offset/max(.01,distanceToStone)+vec2(0.,5.3*cos(5.*p.y)));
  // Menisci on the stationary lip and the moving wet pebble.
  vec3 shore=shoreline(p,surface+h);
  float edge=exp(min(0.,wall(p))/.039);
  float ring=exp(-max(0.,shore.x)/.041);
  h+=.019*edge+.031*ring;
  slope+=.487*edge*axis(p)-.756*ring*shore.yz;
  return vec3(surface+h,slope);
}
`;

// Trace a mesh of parallel sun rays forward. Overlapping triangles deposit
// light additively. A smaller projected area means brighter light.
const lightVertex = `#version 300 es
precision highp float;
precision highp sampler2D;
${basin}
${waterSurface}
uniform int columns;
out vec2 source;
void main() {
  vec2 size=vec2(textureSize(waves,0));
  vec2 grid=vec2(gl_VertexID%columns,gl_VertexID/columns);
  vec2 p=((grid+2.)/size-.5)*domain;
  vec3 w=water(p);
  vec3 ray=refract(-sun,normalize(vec3(-w.y,1.,-w.z)),1./1.333);
  vec2 hit=p+ray.xz*(floorY-w.x)/ray.y;
  source=p;
  gl_Position=vec4(hit*2./domain,0.,1.);
}`;
const lightFragment = `#version 300 es
precision highp float;
${basin}
in vec2 source;
out vec4 result;
void main(){
  vec2 a=dFdx(source),b=dFdy(source);
  float intensity=abs(a.x*b.y-a.y*b.x);
  float clear=smoothstep(-.02,.025,shoreline(source,surface).x);
  clear*=1.-smoothstep(-.015,.0,wall(source));
  result=vec4(min(6.,intensity*20736.)*clear/8.,0.,0.,1.);
}`;
