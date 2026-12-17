const scene = `#version 300 es
precision highp float;
precision highp sampler2D;
${basin}
${waterSurface}
uniform sampler2D minerals, light;
uniform vec2 span, resolution;
uniform vec3 camera;
in vec2 uv;
out vec4 result;

float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec4 grain(vec2 p) { return textureLod(minerals,p/512.,0.); }
float noise(vec2 p) { return grain(p).x; }
float sq(float x) { return x*x; }
float soft(float x) { return clamp(x,0.,1.); }
${dialMaterial}
${moonstone}

// The groove is the union of an annular sector and its two round ends.
// A ray can meet the inner arc, the outer arc, or either end.
float circleHit(vec2 o,vec2 d,float r,float signRoot) {
  float a=dot(d,d),b=dot(o,d),disc=b*b-a*(dot(o,o)-r*r);
  if(disc<0. || a<.000001) return 100.;
  float t=(-b+signRoot*sqrt(disc))/a;
  return t>0.?t:100.;
}
float exitWall(vec2 p,vec2 d) {
  vec2 q=p-pivot;
  float t=100.;
  for(int i=0;i<2;i++) {
    float s=i==0?-1.:1.;
    float hit=circleHit(q,d,radius+s,s);
    vec2 h=q+d*hit;
    if(h.y>=.73034*abs(h.x)) t=min(t,hit);
    vec2 end=p-track(s*travel);
    hit=circleHit(end,d,1.,1.);
    if(dot(end+d*hit,vec2(s*cos(travel),-sin(travel)))>=0.) t=min(t,hit);
  }
  return t;
}
vec3 wallColor(vec3 p) {
  vec2 a=axis(p.xz);
  vec3 n=vec3(-a.x,0.,-a.y);
  float lit=soft(dot(n,sun)*1.5);
  float ao=1.-.33*smoothstep(.15,.55,-p.y);
  float waterline=exp(-sq((p.y-surface-.018)/.011));
  vec3 mineral=basalt(p.xz*1.3+vec2(.41,.92)*p.y);
  vec3 color=mineral*(.45+.70*lit)*skyLight(p.xz)*ao;
  color+=vec3(.024,.095,.086)*smoothstep(.05,.27,-p.y);
  color+=.086*waterline*(.41+lit);
  return color;
}
float poolLight(vec2 p) {
  vec2 t=p/domain+.5;
  vec2 h=1.22/vec2(textureSize(light,0));
  float v=textureLod(light,t,0.).r*4.;
  v+=textureLod(light,t+h,0.).r+textureLod(light,t-h,0.).r;
  v+=textureLod(light,t+vec2(h.x,-h.y),0.).r+textureLod(light,t+vec2(-h.x,h.y),0.).r;
  return v;
}
vec3 bottom(vec3 p) {
  float w=-wall(p.xz);
  float k=shoreline(p.xz,surface).x;
  float contact=.29+.71*smoothstep(-.40,.19,k);
  float rim=smoothstep(-.055,.066,-wall(p.xz+sun.xz/sun.y*(-surface)
                                      +sun.xz*(surface-floorY)*.68));
  float direct=rim*occlusion(p);
  float focus=poolLight(p.xz);
  float depth=smoothstep(.0,.48,w);
  vec2 q=p.xz*vec2(4.,6.);
  float marbling=cloud(q+.37*cloud(q*1.6));
  vec3 mineral=mix(vec3(.12,.347,.319),vec3(.354,.627,.541),marbling);
  mineral+=.79*(basalt(p.xz)-.182);
  vec3 scatter=mix(vec3(.21,.56,.675),vec3(.84,1.,.92),day());
  vec3 color=mineral*(.42+.24*depth+.21*direct)*scatter;
  color+=direct*(.060*focus+.46*max(0.,focus-1.10))*mix(vec3(.178,.74,.96),vec3(.908,1.,.847),day());
  return color*contact;
}

vec3 pool(vec3 top,vec3 ray) {
  float farWall=exitWall(top.xz,ray.xz);
  float lipT=(surface+.019)/ray.y;
  vec3 side=wallColor(top+farWall*ray);
  if(farWall<lipT-.044) return side;
  float t=min(surface/ray.y,farWall);
  vec3 w=water(top.xz+t*ray.xz);
  t=min(w.x/ray.y,farWall);
  vec3 p=top+t*ray;
  w=water(p.xz);
  vec3 n=normalize(vec3(-w.y,1.,-w.z));
  vec3 trans=refract(ray,n,1./1.333);
  vec3 refl=reflect(ray,n);
  float baseT=(floorY-p.y)/trans.y;
  float wallT=exitWall(p.xz,trans.xz);
  float rockT=intersectStone(p,trans);
  vec3 through;
  if(rockT>0. && rockT<min(baseT,wallT)) through=pebble(p+trans*rockT,-trans)*vec3(.41,.78,.70);
  else if(wallT<baseT) through=wallColor(p+trans*wallT)+vec3(.0,.072,.088);
  else through=bottom(p+trans*baseT);

  vec2 outside=p.xz*.78+refl.xz*1.78+refl.y*vec2(-.86,1.3);
  float branch=cloud(outside*2.);
  vec3 ref=mix(vec3(.76,.843,.931),vec3(.167,.227,.211),smoothstep(.45,.63,branch));
  ref*=mix(vec3(.38,.602,.88),vec3(1.),day());
  float rt=exitWall(p.xz,refl.xz);
  float rs=intersectStone(p,refl);
  if(rs>0. && rs<rt) ref=pebble(p+refl*rs,-refl)*.86;
  else if(rt<10.) ref=mix(wallColor(p+refl*rt),ref,smoothstep(-.10,.09,p.y+rt*refl.y));
  float fresnel=.022+.978*pow(1.-soft(dot(-ray,n)),5.);
  float shadow=1.-smoothstep(-.12,.10,-wall(p.xz+sun.xz*(-p.y)/sun.y));
  vec2 towardEye=normalize(-ray.xz);
  float back=1.-smoothstep(-.52,-.263,dot(axis(p.xz)+.22*w.yz,towardEye));
  float sky=.07+.14*shadow+.33*max(back,1.-smoothstep(-.095,.035,wallT-baseT));
  float gleam=pow(soft(dot(refl,sun)),145.)*1.7;
  float shore=shoreline(p.xz,w.x).x;
  float meniscus=exp(-sq((shore-.021)/.031));
  vec3 wet=mix(through,ref,soft(fresnel+sky))+gleam+.22*meniscus*ref;
  float edge=smoothstep(-.009,.028,farWall-lipT);
  return mix(side,wet,edge);
}

vec3 channel(vec3 top,vec3 view,float dist) {
  // Analytic subpixel coverage of the projected ellipsoid. Use the same
  // ray for the visible face and the water behind the silhouette.
  vec3 o=pebbleFrame(top-center()), d=pebbleFrame(view);
  float dd=dot(d,d);
  float nearest=-dot(o,d)/dd;
  vec3 k=o+nearest*d;
  float discriminant=1.-dot(k,k);
  float aa=pixel()*max(.1,length(rockGradient(k)));
  float cover=smoothstep(-aa,aa,discriminant);
  vec3 hit=top+view*(nearest+sqrt(max(0.,discriminant)/dd));
  vec3 c;
  if(cover>=1. && hit.y>surface+.13) return pebble(hit,view);
  else {
    c=pool(top,-view);
    if(cover>0.) {
      float wet=smoothstep(-pixel()*1.5,pixel()*1.5,hit.y-water(hit.xz).x);
      if(wet>.0) c=mix(c,pebble(hit,view),wet*cover);
    }
  }
  if(dist>-pixel()) {
    vec2 n=normalize(axis(top.xz));
    float side=dot(-n,normalize(sun.xz));
    float a=1.-smoothstep(.0,.046,max(0.,dist));
    float shine=exp(-sq((dist-.019)/.009));
    vec3 rim=face(top.xz)*(1.+a*(side*.46-.23))+.23*shine*soft(side+.35);
    c=mix(c,rim,smoothstep(-pixel(),pixel(),dist));
  }
  return c;
}
void main() {
  vec3 right=normalize(vec3(camera.z,0.,-camera.x));
  vec3 up=cross(camera,right);
  vec2 screen=(uv-.5)*span+vec2(0.,-.13);
  vec3 top=screen.x*right+screen.y*up;
  top-=camera*top.y/camera.y;
  float dist=wall(top.xz);
  float outer=length(top.xz)-dialRadius;
  vec3 color;
  if(outer>pixel()) color=plinth(top,camera);
  else if(dist>.046) {
    color=face(top.xz);
    if(outer>-pixel()) color=mix(color,plinth(top,camera),smoothstep(-pixel(),pixel(),outer));
    // At low elevations the crown projects past the far edge of the groove.
    if(camera.y<.60 && dist<.50) {
      float t=intersectStone(top+camera*3.,-camera);
      if(t<3.) color=pebble(top+(3.-t)*camera,camera);
    }
  } else color=channel(top,camera,dist);
  color*=1.025-.226*dot(uv-.5,uv-.5);
  // Soft highlight shoulder keeps detail in wet minerals and focused light.
  vec3 hot=max(color-.76,vec3(0.));
  color=color-hot+.24*(1.-exp(-hot/.24));
  color+=(hash(gl_FragCoord.xy)-.5)*.012;
  result=vec4(color,1.);
}`;
