// Each drop follows a ballistic arc between two points in basin space.
// Neighbouring drops share a launch point so the water rises in short
// strands, then breaks apart as their launch speeds diverge.
const maxDrops = 64;
class WaterSpray {
  beads = [];
  impacts = [];
  positions = new Float32Array(maxDrops*4);
  velocities = new Float32Array(maxDrops*4);
  lastTrail = 0;
  lastBurst = -Infinity;

  clear() {
    this.beads.length = this.impacts.length = 0;
    this.lastTrail = 0;
    this.lastBurst = -Infinity;
    this.crest = null;
  }

  jet(now, x, z, endX, endZ, speed, size, count) {
    for (let i=0; i<count && this.beads.length<maxDrops; i++) {
      const fraction = i/count;
      const vy = speed * (1-(.43+.38*Math.random())*fraction);
      const duration = vy/12;
      const drift = .44*fraction;
      this.beads.push({
        start: now + i*(5+12*Math.random()), x, z, vy, duration,
        vx: (endX-x)*12/speed + (Math.random()-.5)*drift,
        vz: (endZ-z)*12/speed + (Math.random()-.5)*drift,
        diameter: size * (i===0 ? 1 : .24+.52*Math.random()),
      });
    }
  }

  // At the end stop, a fan of droplets lifts off the curved wall and
  // folds inward. The landing radius leaves the stone and lip clear.
  burst(now, side, force) {
    if (force<.20 || now-this.lastBurst<215) return;
    this.lastBurst = now;
    this.crest = {side, force};
    const cx = 2.1*Math.sin(.94), cz = 2.1*Math.cos(.94)-1.8;
    const streams = Math.round(3+5*force);
    for (let i=0; i<streams; i++) {
      const fan = (i+.65*Math.random())/streams-.5;
      const angle = 2.32+1.30*fan;
      const landing = angle + fan*1.14 + .48*(Math.random()-.5);
      const r = .827+.095*Math.random();
      const speed = (4.38+2.36*Math.random()-.96*Math.abs(fan))*Math.sqrt(force);
      this.jet(now+Math.random()*76, side*(cx+.94*Math.sin(angle)), cz+.94*Math.cos(angle),
        side*(cx+r*Math.sin(landing)), cz+r*Math.cos(landing),
        speed, (.051+.053*Math.random())*Math.sqrt(force), 2+Math.floor(3*force));
    }
  }

  // Skim the two shoulders of the moving stone. Space the emissions by
  // distance, so a held pointer or a slow drag cannot produce a fountain.
  trail(now, x, velocity, delta) {
    const speed = Math.abs(velocity);
    if (speed<1.10 || Math.abs(x)>.77 || Math.abs(delta)<.0001) return;
    this.lastTrail += Math.abs(delta);
    if (this.lastTrail<.19) return;
    this.lastTrail = 0;
    const power = Math.min(1,(speed-.95)/1.92);
    for (const edge of [-1,1]) {
      const r = 2.1+edge*(.81+.08*Math.random());
      const a = x+Math.sign(velocity)*.104;
      const end = a+Math.sign(velocity)*(.05+.16*Math.random());
      this.jet(now+Math.random()*32, r*Math.sin(a), r*Math.cos(a)-1.8,
        r*Math.sin(end), r*Math.cos(end)-1.8, (3.3+1.37*Math.random())*Math.sqrt(power),
        .034+.043*power*Math.random(), 3);
    }
  }

  sample(now) {
    let count=0, remaining=0;
    for (const b of this.beads) {
      const t=(now-b.start)/1000;
      if (t>=b.duration) {
        if (b.diameter>.038 && t-b.duration<.09 && this.impacts.length<8) {
          this.impacts.push([b.x+b.vx*b.duration,b.z+b.vz*b.duration,
            .048+.38*b.diameter,-Math.min(.043,b.diameter*.49)]);
        }
        continue;
      }
      this.beads[remaining++]=b;
      if (t<0) continue;
      const i=4*count++;
      this.positions[i]=b.x+b.vx*t;
      this.positions[i+1]=-.174+t*(b.vy-12*t);
      this.positions[i+2]=b.z+b.vz*t;
      this.positions[i+3]=b.diameter;
      this.velocities[i]=b.vx;
      this.velocities[i+1]=b.vy-24*t;
      this.velocities[i+2]=b.vz;
      this.velocities[i+3]=t;
    }
    this.beads.length=remaining;
    const age=(now-this.lastBurst)/1000;
    if (age>.36) this.crest=null;
    return count || this.crest ? {count, positions:this.positions, velocities:this.velocities,
      crest: this.crest && [this.crest.side, this.crest.force, age]} : null;
  }
}

const sprayProjection = `#version 300 es
precision highp float;
precision highp sampler2D;
${basin}
uniform vec3 camera;
uniform vec2 span;
out float opacity;
out float daylight;
void projectWater(vec3 p){
  vec3 right=normalize(vec3(camera.z,0.,-camera.x));
  vec3 up=cross(camera,right);
  vec2 clip=vec2(dot(p,right),dot(p,up)+.13)*2./span;
  gl_Position=vec4(clip,0.,1.);
  daylight=smoothstep(-1.04,1.04,stone);
  // The scene is ray traced without a depth buffer. Test the line to
  // the camera so the far-side spray disappears behind the moonstone.
  vec3 o=pebbleFrame(p-center()), ray=normalize(pebbleFrame(camera));
  float nearRock=length(o-ray*min(0.,dot(o,ray)));
  opacity=smoothstep(.94,1.04,nearRock)*smoothstep(surface,-.052,p.y);
  if(p.y<0.) opacity*=1.-smoothstep(-.018,.018,wall(p.xz-camera.xz*p.y/camera.y));
}
`;

const sprayVertex = sprayProjection + `
uniform vec4 drops[${maxDrops}], motion[${maxDrops}];
uniform float pixels;
out vec2 direction;
out float stretch;
out vec2 key;
void main(){
  vec4 drop=drops[gl_VertexID], velocity=motion[gl_VertexID];
  projectWater(drop.xyz);
  vec3 right=normalize(vec3(camera.z,0.,-camera.x));
  vec3 up=cross(camera,right);

  vec2 v=vec2(dot(velocity.xyz,right),-dot(velocity.xyz,up));
  direction=length(v)>.001 ? normalize(v) : vec2(0.,1.);
  stretch=1.+min(2.6,length(v)*(.115+.49*exp(-velocity.w*17.)));
  gl_PointSize=max(2.25,drop.w*pixels)*stretch;
  key=normalize(vec2(dot(sun,right),-dot(sun,up))+vec2(.0001));
}`;

const sprayFragment = `#version 300 es
precision highp float;
in float opacity;
in vec2 direction;
in float stretch;
in vec2 key;
in float daylight;
out vec4 result;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  vec2 axis=direction*dot(direction,q);
  vec2 disc=axis+(q-axis)*stretch;
  float r=length(disc);
  float aa=clamp(fwidth(r),.06,.53);
  float coverage=1.-smoothstep(1.-aa,1.+aa,r);
  vec3 n=vec3(disc,sqrt(max(0.,1.-r*r)));
  // A bright sky reflection, dark rim and a second glint where sunlight
  // focuses on the opposite side of the curved water surface.
  float spec=pow(max(0.,dot(n,normalize(vec3(key*.48,1.)))),27.);
  float focus=exp(-19.*dot(disc+.61*key,disc+.61*key));
  float rim=smoothstep(.56,.93,r);
  vec3 tint=mix(vec3(.21,.54,.75),vec3(.39,.73,.68),daylight);
  vec3 color=mix(tint,vec3(.045,.146,.196),rim);
  color+=vec3(.85,.96,1.)*(1.46*spec+.92*focus+.21*rim);
  float alpha=clamp(.39+.47*rim+spec+focus,0.,1.);
  result=vec4(color,coverage*alpha*opacity);
}`;

// A thin sheet follows the rounded wall. Its scalloped edge rises with
// the launch, then drains away before the individual drops land.
const crestSegments = 96;
const crestVertex = sprayProjection + `
uniform vec3 crest;
out vec2 uv;
void main(){
  float u=float(gl_VertexID/2)/${crestSegments}.0;
  float v=float(gl_VertexID%2);
  float side=crest.x, power=crest.y;
  float t=max(0.,crest.z-.038*abs(u*2.-1.));
  float a=2.32+(u-.5)*(1.57+t);
  float wave=.52+.26*sin(33.*u+7.*t)+.15*cos(57.*u-8.*t)+.07*sin(89.*u);
  float lift=(2.76+1.12*wave)*sqrt(power);
  float h=max(0.,t*(lift-12.*t))*smoothstep(0.,.21,min(u,1.-u));
  float r=.83+v*(.135-.39*t+.027*sin(u*57.+t*18.));
  vec2 p=track(side*travel)+r*vec2(side*sin(a),cos(a));
  projectWater(vec3(p.x,surface+.013+v*h,p.y));
  uv=vec2(u,v);
  opacity*=smoothstep(.0,.105,h);
}`;
const crestFragment = `#version 300 es
precision highp float;
in float opacity;
in float daylight;
in vec2 uv;
uniform vec3 crest;
out vec4 result;
void main(){
  float folds=sin(uv.x*96.+3.*sin(uv.x*33.)+uv.y*3.-crest.z*16.);
  float rim=smoothstep(.81,1.,uv.y);
  float shine=pow(max(0.,folds),6.);
  vec3 water=mix(vec3(.12,.38,.54),vec3(.29,.64,.59),daylight);
  vec3 light=vec3(.78,.97,1.)*(.44*shine+.71*rim);
  result=vec4(water+light,opacity*(.38+.34*rim+.26*shine));
}`;
