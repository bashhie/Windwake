const {sin,cos,abs,max,min,sqrt,exp,PI} = Math;
export const sat = n => max(0,min(1,n));
const damp = (v,to,k,dt) => v+(to-v)*(1-exp(-k*dt));

// Directional swell, wind sea and crossing chop. Same coefficients in the vertex shader.
export const waves = [
  [34,.32,.94], [21,.186,.38], [15,.154,1.15], [10,.112,.66], [8.3,.081,-.45],
  [6.1,.059,.18], [5.3,.047,1.41], [4.22,.043,-.24], [3.72,.034,.88], [3.1,.029,.52],
  [2.68,.024,2.12], [2.15,.020,.09], [1.79,.016,-.63], [1.46,.014,.85],
  [1.23,.011,.27], [.96,.009,1.29], [.77,.0073,-.21], [.65,.0063,.62], [.49,.0044,.32], [.38,.0033,-.48]
].map(([length,amp,angle],i)=>{
  const k=2*PI/length;
  return {kx:k*cos(angle),kz:k*sin(angle),amp,omega:sqrt(9.81*k),phase:7*sin(i*61.7+3),chop:1.34};
});

// Invert the horizontal displacement so a probe at a world coordinate meets the crest.
export function height(x,z,t){
  let u=x,v=z,y;
  for(let pass=0;pass<3;pass++){
    let dx=0,dz=0;
    y=0;
    for(const w of waves){
      const a=w.kx*u+w.kz*v-w.omega*t+w.phase;
      const d=cos(a)*w.amp*w.chop*9.81/(w.omega*w.omega);
      dx+=w.kx*d; dz+=w.kz*d; y+=sin(a)*w.amp;
    }
    u=x-dx; v=z-dz;
  }
  return y;
}

export class Ride {
  t=0; x=0; z=0; y=height(0,0,0); vy=0; speed=10; heading=0;
  wind=11; steer=0; power=.61; tension=460;
  azimuth=.365; elevation=.385; yawRate=0; climb=0;
  roll=0; pitch=0; impact=0; body=this.y; bodyV=0;

  step(dt, input, trim) {
    const t=this.t+=dt;
    this.wind=10.7+1.06*sin(t*.57)+.66*cos(t*1.22)+.36*sin(t*2.6+.05*this.z);
    // Assisted tack. Steering tensions one back line, accelerating the wing across the window.
    const helm = .34*sin(.64*t+.42)+.19*sin(1.27*t)+.085*sin(t*2.09);
    this.steer=damp(this.steer,input+helm*(1-abs(input)),6,dt);
    this.power=damp(this.power,.59+.36*trim+.04*sin(t*1.82),4,dt);
    const {steer,power,wind,speed} = this;
    const apparent2 = wind*wind + speed*speed - 2*wind*speed*sin(this.heading-.16);
    const yawTarget=.31+.47*steer+.045*sin(t*.41);
    this.yawRate+=dt*((yawTarget-this.azimuth)*.051*apparent2-4.22*this.yawRate);
    this.azimuth+=dt*this.yawRate;
    const loft=.369+.065*cos(.84*t)+.051*sin(1.31*t)+.11*(power-.6)-.044*steer;
    this.climb+=dt*((loft-this.elevation)*7.2-3.4*this.climb-.21*this.yawRate);
    this.elevation+=dt*this.climb;
    const lift=.5*1.225*9*apparent2*(.116+.26*power+.13*abs(this.yawRate));
    this.tension=damp(this.tension,lift,6,dt);

    // Resolve line pull along the edged board. Planing drag increases quadratically.
    const forward=this.tension*cos(this.elevation)*cos(this.azimuth-this.heading);
    const side=this.tension*sin(this.azimuth-this.heading);
    this.heading=damp(this.heading,.20*steer+.00021*side+.031*sin(t*.87),1.85,dt);
    this.speed+=dt*(forward-(3.22+abs(steer)*.62)*speed*speed-26-25*this.impact)/84;
    const fx=sin(this.heading),fz=-cos(this.heading);
    this.x+=this.speed*fx*dt; this.z+=this.speed*fz*dt;
    const probe=(d,r)=>height(this.x+fx*d-fz*r,this.z+fz*d+fx*r,t);
    const bow=probe(.52,.04), tail=probe(-.52,0), mid=probe(0,0);
    const water=.25*(bow+tail+2*mid);
    const gravity=9.81-this.tension*sin(this.elevation)/84;
    const sink=water-this.y;
    const support=max(0, gravity+sink*290-this.vy*17);
    this.vy+=(support-gravity)*dt;
    this.y=max(this.y+dt*this.vy,mid-.12);
    this.pitch=damp(this.pitch,Math.atan(bow-tail),7,dt);
    this.roll=damp(this.roll,-.14*steer-.00032*side+.31*(probe(0,.24)-mid),4,dt);
    this.impact=max(this.impact*exp(-5*dt),sat((support-gravity)*.033));
    // Legs and torso absorb the high frequencies of board contact.
    this.bodyV+=((this.y-this.body)*94-14*this.bodyV)*dt;
    this.body+=this.bodyV*dt;
  }
}
