// The dial is turned from basalt. All measurements here use the same
// world-space units as the water, including the depth of the brass foot.
const dialMaterial = `
const float dialRadius=3.12;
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
  return .62+.38*mask;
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
vec3 brass(vec2 p,float facing) {
  float brush=grain(p*vec2(190.,500.)).a;
  float band=.5+.5*cos(6.*facing+.31*p.x+dot(camera.xz,vec2(2.4,1.3))-.83);
  vec3 gold=mix(vec3(.549,.343,.142),vec3(1.,.809,.489),.22+.78*band);
  gold+=pow(band,12.)*vec3(.235,.293,.334);
  return gold*(.87+.22*brush)*mix(vec3(.75,.809,.887),vec3(1.),day());
}
vec3 engrave(vec3 c,float d,float width,vec3 metal) {
  c*=1.-.77*line(d,width+.012);
  c+=line(d-.014,width+.001)*.083;
  return mix(c,metal,line(d,width));
}
vec3 face(vec2 p) {
  float r=length(p);
  vec2 n=p/max(.0001,r);
  float facing=dot(n,normalize(sun.xz));
  vec3 tint=skyLight(p);
  vec3 c=basalt(p)*tint;
  vec3 gold=brass(p,facing);
  float lathe=cos(630.*r)*smoothstep(2.94,3.,r);
  c+=.008*lathe;
  // Rolled outer lip, followed by two slender inlaid rings.
  float rounded=smoothstep(dialRadius-.063,dialRadius,r);
  c*=1.+rounded*(.63*facing-.31);
  c+=.24*exp(-sq((r-dialRadius+.043)/.012))*soft(facing+.34)*tint;
  c=engrave(c,r-2.982,.015,gold);
  c=engrave(c,r-2.912,.004,gold*.76);

  // The lunar and solar ends of the tide scale are cut into the same face.
  vec2 q=vec2(abs(p.x)-.836,p.y+1.50);
  float a=atan(q.y,q.x);
  float l=length(q);
  float mark;
  if (p.x<0.) {
    mark=max(l-.171,.156-length(q-vec2(-.076,-.049)));
    mark=min(mark,length(q-vec2(-.114,-.065))-.018);
  } else {
    float ray=abs(fract(a*12./tau+.5)-.5)*tau/12.;
    mark=min(l-.094,max(abs(l-.171)-.035,l*ray-.012));
  }
  float selected=p.x<0.?1.-day():day();
  float etch=1.-smoothstep(-pixel(),pixel(),mark);
  vec3 emblem=brass(p,.63+.55*q.x+.4*q.y)*(.74+.32*selected);
  c*=.98-.76*(1.-smoothstep(.003,.017,mark));
  c=mix(c,emblem,etch);
  c+=vec3(.108,.065,.03)*selected*exp(-51.*l*l);
  // A graduated arc echoes the path below the water, like a tide clock.
  vec2 radial=p-pivot;
  float angle=atan(radial.x,radial.y);
  if(abs(angle)<.86 && radial.y>0.) {
    float ring=length(radial);
    float i=round(angle/.052);
    float major=1.-step(.1,mod(abs(i),4.));
    float tick=max(abs(angle-.052*i)*3.29-.007,
                   abs(ring-3.31-.042*major)-.037-.042*major);
    float index=stone*(.832/travel);
    float shine=.55+.35*major+.43*exp(-sq((angle-index)*12.));
    c=mix(c,brass(p,angle)*shine,1.-smoothstep(-pixel(),pixel(),tick));
    float gem=abs((angle-index)*ring)+.68*abs(ring-3.548);
    c=engrave(c,gem-.048,.007,gold);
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
  // Occlusion from the plinth, then the wider penumbra cast on the table.
  float d=max(0.,length(p)-dialRadius);
  vec2 toSun=sun.xz*thickness/sun.y;
  vec2 nearest=p+toSun*soft(-dot(p,toSun)/dot(toSun,toSun));
  float light=smoothstep(-.075,.174,length(nearest)-dialRadius);
  vec3 shade=mix(vec3(.47,.481,.493),vec3(1.),light);
  float ao=1.-.61*exp(-d*10.)-.17*exp(-d*2.);
  return limestone*skyLight(p)*shade*ao;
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
  float knurl=cos(angle*256.);
  vec2 st=vec2(angle*dialRadius,h);
  vec3 shade=skyLight(hit.xz)*(.51+.46*f);
  vec3 c=basalt(st)*shade;
  float ribs=smoothstep(.075,.092,h)*(1.-smoothstep(.281,.30,h));
  c+=ribs*(.027*knurl+.028*sin(256.*angle))*shade;
  c*=1.-.5*smoothstep(.27,.415,h);
  c=mix(c,brass(st,f)*(.54+.36*f),line(h-.326,.022));
  return c;
}
`;
