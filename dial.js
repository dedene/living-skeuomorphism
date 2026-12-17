// The dial is turned from basalt. All measurements here use the same
// world-space units as the water, including the depth of the brass foot.
const dialMaterial = `
const float dialRadius=3.12;
const float brassRadius=2.982;
const float thickness=.42;
const float tau=6.28318530718;
float day() { return smoothstep(-1.04,1.04,stone); }
float pixel() { return span.y/resolution.y; }
float line(float d,float halfWidth) {
  float aa=.72*pixel();
  return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(d));
}
float cloud(vec2 p) {
  return .49*noise(p)+.29*noise(p*2.15)+.15*noise(p*5.2)+.07*noise(p*12.);
}
float sunlight(vec2 p) {
  // Distant leaf shadows, softened by the apparent diameter of the sun.
  vec2 q=p+vec2(.047,-.019)*stone;
  float canopy=cloud(q*.69+11.);
  float d=dot(q,vec2(.76,-.57))+1.64*(canopy-.49);
  float mask=smoothstep(-3.55,-1.7,d)*(1.-smoothstep(1.86,3.98,d));
  vec2 drift=.074*sin(vec2(.73,.59)*windTime+.9*q.yx+4.*canopy);
  float leaves=cloud((q+drift)*vec2(1.24,2.1)+canopy);
  float shade=smoothstep(.22,.79,leaves)*smoothstep(.2,2.4,abs(d));
  return .62+.38*mask*(1.-.49*shade);
}
vec3 skyLight(vec2 p) {
  float s=sunlight(p);
  vec3 cool=vec3(.39,.536,.707)*(.77+.23*s);
  return mix(cool,mix(vec3(.69,.718,.746),vec3(1.09,1.017,.906),smoothstep(.59,1.02,s)),day());
}
vec3 basalt(vec2 p) {
  vec4 dust=grain(p*267.), grit=grain(p*91.), chip=grain(p*32.);
  vec2 q=vec2(p.x+.34*p.y,p.y-.16*p.x);
  float strata=cloud(q*vec2(1.4,4.35));
  float fossil=noise(q*vec2(3.,12.)+.72*strata+.084*chip.x);
  float graininess=.039*(chip.g-.5)+.058*(grit.a-.5)+.083*(dust.b-.5);
  float pores=smoothstep(.78,.96,grit.x)*smoothstep(.42,.85,chip.y);
  float spark=smoothstep(.77,.96,dust.x)*smoothstep(.28,.65,grit.y);
  float linework=exp(-sq((fossil-.68)*29.))*smoothstep(.43,.69,strata);
  vec3 base=vec3(.169,.192,.191)+vec3(.08,.071,.061)*(strata-.5);
  return base+graininess-.098*pores+.124*spark+.034*linework;
}
// A broad window on the sun side and a thin strip of cooler reflected sky.
// All polished surfaces see them in the same world-space directions.
vec3 studio(vec3 r,float blur) {
  vec3 across=normalize(vec3(-sun.z,0.,sun.x));
  vec2 uv=vec2(dot(r,across),dot(r,cross(sun,across)));
  vec2 pane=1.-smoothstep(vec2(.26,.39)-blur,vec2(.26,.39)+blur,abs(uv));
  float frame=smoothstep(.011-blur,.022+blur,abs(uv.x+.078));
  float key=pane.x*pane.y*frame*soft(dot(r,sun));
  float strip=exp(-sq((r.z+.84)/(.046+blur)))*smoothstep(.0,.32,r.y);
  return key*mix(vec3(.47,.68,1.),vec3(1.,.946,.83),day())
       +strip*vec3(.22,.31,.41);
}
float footprint(vec2 dir) {
  return pixel()*sqrt(1.+sq(dot(dir,camera.xz)/camera.y));
}
// A short, tapered score in dial coordinates. Keep the two lips of the
// groove together as the projected width drops below a screen pixel.
float hairline(vec2 p) {
  vec2 cell=p/.42+vec2(.17,.61);
  vec4 seed=grain(floor(cell)+.5);
  if(seed.w<.48) return 0.;
  vec2 q=.42*(fract(cell)-.5-.32*(seed.xy-.5));
  float angle=tau*seed.z;
  vec2 along=vec2(cos(angle),sin(angle)), across=vec2(-along.y,along.x);
  float u=dot(q,along), v=dot(q,across)+.17*u*u;
  float taper=1.-smoothstep(.012,.055+.071*seed.x,abs(u));
  float width=.0016+.0015*seed.y;
  float aa=max(width,.72*footprint(across));
  float cut=exp(-sq(v/aa));
  float lip=exp(-sq((v-.003)/aa));
  float catchLight=exp(-sq(dot(along,normalize(sun+camera).xz)/.21));
  return taper*(width/aa)*(.44+.56*seed.y)*((.148+.34*catchLight)*lip-.17*cut);
}
// A few diagonal scuffs cross the exposed crest of the brass. The angular
// cells wrap at the back of the dial and are independent of camera yaw.
float scuff(vec2 n,float angle,float r) {
  const float cells=86.;
  float arc=(angle/tau+.5)*cells;
  vec4 seed=grain(vec2(floor(arc)+.5,118.5));
  if(seed.w<.76) return 0.;
  float slope=1.86*(seed.x-.5);
  float u=(fract(arc)-.5)*(tau*brassRadius/cells)-.032*(seed.y-.5);
  float v=r+.032*(seed.z-.5);
  float d=u+slope*v;
  vec2 dir=vec2(-n.y,n.x)+slope*n;
  float width=.0024+.0028*seed.z;
  float aa=max(width,.68*length(dir)*footprint(normalize(dir)));
  float taper=1.-smoothstep(.005,.017+.024*seed.y,abs(v));
  float flash=soft(dot(normalize(dir),normalize(sun+camera).xz)+.48);
  return taper*(width/aa)*(.48*flash*exp(-sq((d-.005)/aa))-.34*exp(-sq(d/aa)));
}
vec3 brass(vec2 st,vec3 normal,vec3 tangent) {
  vec4 cut=grain(st*vec2(12.,218.));
  float patina=cloud(st*vec2(2.,11.));
  vec3 r=reflect(-camera,normal);
  vec3 halfVector=normalize(sun+camera);
  // Fine circumferential tool marks spread the reflection across the grain.
  float along=dot(halfVector,tangent);
  float across=dot(halfVector,cross(normal,tangent))+.038*(cut.x-.5);
  float sheen=exp(-sq(along/.155)-sq(across/.63))*soft(dot(normal,halfVector));
  float glint=exp(-sq(along/.039)-sq(across/.43))*soft(dot(normal,halfVector));
  vec3 alloy=mix(vec3(.64,.373,.153),vec3(1.,.79,.462),patina);
  vec3 gold=alloy*(.57+.26*r.y+.15*(cut.z-.5)+.52*sheen);
  gold+=alloy*studio(r,.16)*.42+glint*vec3(.52,.53,.44);
  return gold*mix(vec3(.65,.766,.93),vec3(1.),day());
}
// Burnished gold on a cut face picks up both the window and the dark
// surround. The cut direction determines the narrow specular streak.
vec3 gilt(vec3 normal,vec2 along) {
  vec3 ray=reflect(-camera,normal);
  vec3 halfVector=normalize(sun+camera);
  float light=soft(dot(normal,sun));
  float streak=exp(-sq(dot(halfVector.xz,along)/.105)
                   -sq((1.-dot(halfVector,normal))/.135));
  float horizon=smoothstep(-.16,.19,ray.y);
  vec3 gold=vec3(1.,.695,.32)*(.15+.50*light+.22*horizon);
  gold+=vec3(.67,.55,.31)*studio(ray,.075)+vec3(.52,.48,.32)*streak;
  gold+=vec3(.39,.30,.15)*exp(-sq((ray.y-.18)/.12));
  return gold*mix(vec3(.74,.83,.98),vec3(1.),day());
}
// Project the bottom of a V cut onto its opening. Integrate both bevels
// across the pixel so that the narrow graduations survive oblique views.
vec3 vCut(vec3 base,vec2 n,float d,float width,float depth,float shine) {
  float aa=.68*footprint(n);
  if(abs(d)>width+.012+aa) return base;
  float view=dot(camera.xz,n)/camera.y;
  float centre=clamp(depth*view,-width,width);
  vec3 edges=smoothstep(vec3(-aa),vec3(aa),vec3(d+width,d-centre,d-width));
  vec2 coverage=edges.xy-edges.yz;
  vec2 along=vec2(-n.y,n.x);
  // The tool leaves a slightly curved profile. Average it across narrow
  // strokes so the specular line rolls over the rim without shimmering.
  float offset=d-centre;
  float distanceToLip=max(aa,width-sign(offset)*centre);
  float curve=smoothstep(.04,1.,abs(offset)/distanceToLip);
  float slope=(depth/width)*(1.+.45*(curve-.5)*smoothstep(2.4,6.,width/aa));
  vec3 normal=normalize(vec3(n.x*slope,1.,n.y*slope));
  vec3 left=gilt(normal,along);
  vec3 right=gilt(normal*vec3(-1.,1.,-1.),along);
  float rim=abs(d)-width;
  float sunSide=dot(n,sun.xz)*sign(d);
  base*=1.-.56*(1.-smoothstep(.004-aa,.004+aa,rim));
  base+=.14*soft(-sunSide)*exp(-sq((rim-.007)/max(.003,aa)));
  float valley=1.-.28*exp(-sq(offset/(.22*width+aa)))*width/(width+aa);
  return base*(1.-edges.x+edges.z)+shine*valley*(coverage.x*left+coverage.y*right);
}
float symbolDistance(vec2 q,bool moon) {
  float l=length(q);
  if(moon) {
    float crescent=max(l-.171,.156-length(q+vec2(.076,.049)));
    return min(crescent,length(q+vec2(.114,.065))-.019);
  }
  return l-.097;
}
vec3 emblem(vec3 base,vec2 p,vec2 q) {
  bool moon=p.x<0.;
  float selected=moon?1.-day():day();
  if(!moon && length(q)>.115) {
    float a=round(atan(q.y,q.x)*12./tau)*tau/12.;
    vec2 dir=vec2(cos(a),sin(a)), across=vec2(-dir.y,dir.x);
    float tip=abs(dot(q,dir)-.171)-.036;
    float aa=.68*footprint(dir);
    vec3 ray=vCut(base,across,dot(q,across),.015,.005,.88+.28*selected);
    return mix(base,ray,1.-smoothstep(-aa,aa,tip));
  }
  vec2 mirror=vec2(sign(p.x),1.);
  const float depth=.009, bevel=.010;
  vec2 view=mirror*camera.xz/camera.y;
  float top=symbolDistance(q,moon);
  if(top>.025+pixel()/camera.y) return base;
  // Follow the eye ray down to the recessed floor. A second ray from
  // there to the sun tests whether the basalt lip blocks the light.
  vec2 bottom=q-depth*view;
  float floorEdge=symbolDistance(bottom,moon)+bevel;
  float z=floorEdge<0.?depth:depth*soft(-top/max(.0001,floorEdge-top));
  vec2 hit=q-z*view;
  vec2 e=vec2(.001,0.);
  vec2 grad=mirror*vec2(symbolDistance(hit+e,moon)-symbolDistance(hit-e,moon),
                        symbolDistance(hit+e.yx,moon)-symbolDistance(hit-e.yx,moon));
  grad/=max(length(grad),.00001);
  float aa=.69*footprint(grad);
  float opening=1.-smoothstep(-aa,aa,top);
  float floorMask=1.-smoothstep(-aa,aa,floorEdge);
  vec3 facet=normalize(vec3(-grad.x*depth,bevel,-grad.y*depth));
  vec3 edge=gilt(facet,vec2(-grad.y,grad.x));
  // Radial tooling on the sun and a satin grain on the crescent.
  vec2 radial=bottom*mirror/max(.001,length(bottom));
  vec2 along=moon?vec2(.91,-.415):radial;
  vec2 tooling=moon?bottom*vec2(38.,210.):vec2(length(bottom)*48.,atan(radial.y,radial.x)*16.);
  vec2 brush=grain(tooling).xy-.5;
  vec2 tilt=.12*brush-bottom*mirror*1.36;
  vec3 normal=normalize(vec3(tilt.x,1.,tilt.y));
  vec3 gold=gilt(normal,along)*(.93+.19*brush.y);
  float shadow=symbolDistance(bottom+depth*mirror*sun.xz/sun.y,moon);
  gold*=1.-.40*smoothstep(-.007,.003,shadow);
  gold*=.80+.20*smoothstep(0.,.016,-floorEdge);
  base*=.46+.54*smoothstep(.001-aa,.007+aa,top);
  base+=.14*soft(-dot(grad,sun.xz))*exp(-sq((top-.006)/max(.003,aa)));
  vec3 metal=mix(edge,gold,floorMask)*(.89+.31*selected);
  return mix(base,metal,opening);
}
vec3 face(vec2 p) {
  float r=length(p);
  vec2 n=p/max(.0001,r);
  float facing=dot(n,normalize(sun.xz));
  vec3 tint=skyLight(p);
  vec4 pits=grain(p*68.);
  float grainSlope=pits.g-pits.b;
  float polish=cloud(p*vec2(1.7,3.8));
  // Handling smooths the shoulder and the two resting places of the stone.
  // These patches stay put even when the stone moves to the other end.
  float rimDistance=max(0.,wall(p));
  float ends=smoothstep(.86,1.76,abs(p.x))*exp(-rimDistance*6.);
  float shoulder=smoothstep(2.63,3.07,r);
  float handling=max(ends,shoulder*(.45+.55*abs(n.x)));
  float wear=handling*smoothstep(.19,.67,.67*polish+.33*noise(p*6.));
  float rounded=smoothstep(dialRadius-.078,dialRadius,r);
  float roll=rounded*1.50;
  vec3 normal=normalize(vec3(n.x*sin(roll),cos(roll),n.y*sin(roll))
                        +vec3(pits.r-.5,0.,grainSlope)*(.055-.034*wear));
  vec3 reflected=reflect(-camera,normal);
  float grazing=pow(1.-soft(dot(camera,normal)),3.);
  // The nearby window occupies different angles across the face.
  vec3 toWindow=normalize(5.8*sun-vec3(p.x,0.,p.y));
  float window=exp(-sq(length(reflected-toWindow)/.57));
  vec3 c=basalt(p)*tint*(.81+.29*polish+rounded*(.48*facing-.31));
  c+=tint*(.009+.126*window+.095*grazing)*(.42+.68*polish+.27*grainSlope);
  c+=(.034+.126*rounded+.072*grazing+.091*wear)
     *studio(normalize(reflected+sun-toWindow),.22-.12*wear);
  c+=wear*tint*(.037+.083*window+.061*grazing-.021*grainSlope);
  c*=1.-.26*exp(-rimDistance*13.)-.29*exp(-sq(length(local(p))/.94));
  c+=vec3(.012,.065,.059)*exp(-rimDistance*8.)*soft(dot(-normalize(axis(p)),sun.xz)+.5);
  c+=.15*exp(-sq((r-dialRadius+.05)/.010))*soft(facing+.31)*tint;
  if(r>2.86) {
    float azimuth=atan(n.y,n.x);
    float d=r-brassRadius;
    float finish=.94+.13*wear+.078*(grain(vec2(azimuth*24.,d*122.)).r-.5);
    c=vCut(c,n,d,.024,.006,finish*(1.+scuff(n,azimuth,d)));
    c=vCut(c,n,r-2.912,.006,.0015,.78);
  }
  c+=tint*hairline(p)*(.26+.74*handling);

  vec2 q=vec2(abs(p.x)-.836,p.y+1.50);
  if(length(q)<.26) c=emblem(c,p,q);
  // A graduated arc echoes the path below the water, like a tide clock.
  vec2 radial=p-pivot;
  float angle=atan(radial.x,radial.y);
  float ring=length(radial);
  if(abs(angle)<.86 && radial.y>0. && ring>3.24 && ring<3.65) {
    float i=round(angle/.052);
    float major=1.-step(.1,mod(abs(i),4.));
    vec2 radialDir=radial/ring;
    vec2 across=vec2(radialDir.y,-radialDir.x);
    float tick=(angle-.052*i)*ring;
    float end=abs(ring-3.31-.042*major)-.037-.042*major;
    float index=stone*(.832/travel);
    float shine=.89+.24*major+.33*exp(-sq((angle-index)*12.));
    float aa=.68*footprint(radialDir);
    vec3 cut=vCut(c,across,tick,.011+.003*major,.004,shine);
    c=mix(c,cut,1.-smoothstep(-aa,aa,end));
    float gem=(abs((angle-index)*ring)+.68*abs(ring-3.548)-.048)/1.21;
    vec2 side=(sign(angle-index)*across+.68*sign(ring-3.548)*radialDir)/1.21;
    c=vCut(c,side,gem,.009,.003,1.26);
    c+=vec3(.29,.194,.084)*exp(-sq(gem/.036));
  }
  return c;
}
vec3 tabletop(vec2 p) {
  vec2 q=p*vec2(1.6,2.4);
  vec4 coarse=grain(q*29.), fine=grain(q*119.);
  float veins=cloud(q*vec2(.39,.77)+.12*cloud(q*1.1));
  float layer=noise(q*vec2(.88,4.)+1.3*veins+.05*coarse.x);
  vec3 limestone=vec3(.758,.748,.70)+.12*(veins-.5)+.037*(layer-.5)
    +.038*(coarse.z-.5)+.050*(fine.y-.5)-.129*smoothstep(.784,.986,fine.b)*coarse.b;
  // Open pores and narrow calcite seams in the honed limestone.
  float bed=cloud(q*vec2(.51,1.8)+.62*veins+.28*layer);
  float seam=abs(bed-.57+.008*(coarse.g-.5));
  float fossil=smoothstep(.64,.89,coarse.r)*smoothstep(.41,.72,bed);
  limestone+=vec3(.095,.076,.044)*(bed-.5);
  limestone+=.052*exp(-sq(seam/.012))*smoothstep(.4,.74,veins);
  limestone-=fossil*(.038+.14*smoothstep(.33,.86,fine.a));
  // Occlusion from the plinth, then the wider penumbra cast on the table.
  float d=max(0.,length(p)-dialRadius);
  vec2 toSun=sun.xz*thickness/sun.y;
  vec2 nearest=p+toSun*soft(-dot(p,toSun)/dot(toSun,toSun));
  float light=smoothstep(-.088,.198,length(nearest)-dialRadius);
  vec3 shade=mix(vec3(.47,.481,.493),vec3(1.),light);
  float ao=1.-.44*exp(-d*32.)-.32*exp(-d*7.)-.14*exp(-d*1.95);
  return limestone*skyLight(p+toSun)*shade*ao;
}
vec3 plinth(vec3 top,vec3 view) {
  vec3 foot=top-view*(thickness/view.y);
  vec2 d=-view.xz,p=top.xz;
  float b=dot(p,d),a=dot(d,d);
  float det=b*b-a*(dot(p,p)-dialRadius*dialRadius);
  float t=(-b-sqrt(max(0.,det)))/a;
  if(det<0. || t<0. || t*view.y>thickness) return tabletop(foot.xz);
  vec3 hit=top-view*t;
  vec2 n=hit.xz/dialRadius;
  float f=dot(n,normalize(sun.xz));
  float h=-hit.y;
  float angle=atan(n.x,n.y);
  vec3 tangent=vec3(-n.y,0.,n.x);
  float phase=angle*256.;
  float ridge=cos(phase);
  float aa=smoothstep(.04,.28,abs(dot(n,view.xz)));
  float flute=aa*sin(phase)*.52;
  vec2 st=vec2(angle*dialRadius,h);
  vec3 side=vec3(n.x,0.,n.y);
  vec3 facet=normalize(side+flute*tangent);
  vec3 shade=skyLight(hit.xz)*(.60+.36*f);
  vec3 c=basalt(st)*shade;
  float ribs=smoothstep(.075,.092,h)*(1.-smoothstep(.281,.30,h));
  c+=ribs*shade*(.036*aa*ridge+.106*flute*dot(tangent,sun));
  c+=ribs*.082*studio(reflect(-view,facet),.19);
  c+=.054*shade*(line(h-.068,.005)+line(h-.29,.004));
  c*=1.-.69*smoothstep(.29,.418,h);
  float bevel=clamp((.332-h)*30.,-1.,1.);
  vec3 trim=brass(st,normalize(side+vec3(0.,bevel,0.)),tangent);
  c=mix(c,trim*(.85+.22*f),line(h-.332,.027));
  return c;
}
`;
