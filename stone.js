// Polished moonstone with buried mineral layers under a clear wet skin.
const moonstone = `
float intersectStone(vec3 o,vec3 d) {
  vec3 r=pebbleFrame(o-center()), v=pebbleFrame(d);
  float t=-dot(r,v)/dot(v,v);
  vec3 k=r+t*v;
  float delta=1.-dot(k,k);
  return delta<0. ? 100. : t-sqrt(delta/dot(v,v));
}
float occlusion(vec3 p) {
  vec3 a=pebbleFrame(p-center()),v=normalize(pebbleFrame(sun));
  float t=max(0.,-dot(a,v));
  float dist=length(a+t*v);
  return smoothstep(.914-t*.044,1.04+t*.052,dist);
}
vec3 environment(vec3 d) {
  vec2 p=d.xz/(abs(d.y)+.41);
  float foliage=smoothstep(.363,.654,cloud(p*4.77)+.12*(1.-d.y));
  vec3 sky=mix(vec3(.76,.865,1.),vec3(.236,.326,.311),foliage);
  return mix(vec3(.12,.157,.157),sky,smoothstep(-.16,.19,d.y));
}
vec3 pebble(vec3 p,vec3 view) {
  vec3 q=p-center();
  vec3 k=pebbleFrame(q);
  vec3 n=normalize(rockGradient(k));
  // Map the whole exposed cap, including the back, without folding the
  // mineral pattern over a planar projection at shallow camera angles.
  vec2 st=.99*k.xz*inversesqrt(max(.18,1.+k.y))+vec2(.03,-.21);
  float a=-stone*.17+.56;
  st=mat2(cos(a),sin(a),-sin(a),cos(a))*st;
  vec4 broad=grain(st*5.2), small=grain(st*29.), dust=grain(st*194.);
  float cloudiness=cloud(st*3.);
  vec2 depth=st+.061*refract(-view,n,1./1.53).xz;
  float layers=depth.x+.23*cloud(depth*3.4)+.07*sin(depth.y*5.+.6)
              +.026*noise(13.*depth)+.012*small.b;
  float bands=.5+.5*cos(layers*44.+2.*sin(layers*16.));
  float threads=pow(bands,7.)*(.25+.75*cloudiness);
  float mica=smoothstep(.731,.96,dust.x)*smoothstep(.41,.69,small.b);
  vec3 mineral=mix(vec3(.564,.661,.688),vec3(.988,.904,.737),
             smoothstep(.23,.71,cloudiness+.09*bands));
  mineral+=.074*threads+.11*mica+.027*(dust.z-.5);
  // A single, branching iron-gold inclusion.
  float seam=layers-.34-.047*cloud(st*14.);
  float vein=min(abs(seam),abs(seam+.105*max(.0,st.y+.19)+.014*(small.g-.5))+.003);
  mineral=mix(mineral,vec3(.62,.425,.181)+.18*broad.r,.69*line(vein,.005));
  float film=.54*noise(st*2.7)+.21*broad.z+.21*cloudiness+.04*small.z;
  float wet=smoothstep(.46,.484,film);
  float ridge=exp(-sq((film-.47)*88.));
  vec2 ripple=.041*(broad.yz-.5)+.011*(small.xy-.5)+.006*(dust.xy-.5);
  n=normalize(n+vec3(ripple.x,0.,ripple.y)+.034*ridge*(small.xyz-.5));
  vec3 r=reflect(-view,n);
  float facing=soft(dot(n,view));
  float edge=smoothstep(surface-.05,surface+.15,p.y);
  float fresnel=.043+.66*pow(1.-facing,4.);
  vec3 transmission=mix(vec3(.18,.334,.306),vec3(1.),.36+.64*edge);
  float scatter=.433+.37*soft(.30+dot(n,sun)*.78)+.09*n.y;
  vec3 sky=environment(r);
  vec3 light=mix(vec3(.565,.759,1.),vec3(1.05,1.,.915),day());
  vec3 color=mineral*transmission*scatter*light;
  float glint=soft(dot(r,normalize(vec3(-.69,.67,-.39))));
  color+=sky*(fresnel+.114*wet+.013);
  color+=vec3(.92,.948,1.)*(.21*pow(glint,18.)+.88*pow(glint,212.));
  float flash=pow(soft(dot(n,normalize(vec3(.21,.91,.36)))),17.);
  color+=vec3(.024,.076,.171)*flash*(.42+.58*bands);
  color+=ridge*(.126*small.b-.086);
  vec2 cells=st*13.;
  vec4 bead=grain(floor(cells)+.5);
  vec2 disc=(fract(cells)-.29-.42*bead.xy)/(.054+.209*bead.b);
  float drop=(1.-smoothstep(.76,1.,length(disc)))*smoothstep(.64,.82,bead.a);
  color+=drop*(.51*exp(-16.*dot(disc+vec2(.31),disc+vec2(.31)))+.126*disc.y-.099);
  return color*(.64+.36*edge);
}
`;
