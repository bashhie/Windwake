// Stereo turbulence, the low thud of board contact, and brighter rail spray.
export function surf(ctx){
  const buffer=ctx.createBuffer(2,ctx.sampleRate*8,ctx.sampleRate);
  for(let i=0;i<2;i++){
    const data=buffer.getChannelData(i);
    for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1;
  }
  const master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
  function noise(type,hz,q,start){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),volume=ctx.createGain();
    source.buffer=buffer;source.loop=true;
    filter.type=type;filter.frequency.value=hz;filter.Q.value=q;
    volume.gain.value=0;
    source.connect(filter).connect(volume).connect(master);source.start(0,start);
    return (time,level,freq,response)=>{
      volume.gain.setTargetAtTime(level,time,response);
      filter.frequency.setTargetAtTime(freq,time,response);
    };
  }
  const wind=noise('lowpass',300,.54,0),hiss=noise('bandpass',2000,.71,2.25);
  const wash=noise('bandpass',420,.69,4.7),thud=noise('lowpass',118,1.5,7);
  return (s,on,time=ctx.currentTime)=>{
    const hit=s.impact,flow=s.speed*.1;
    master.gain.setTargetAtTime(on?.55:0,time,.07);
    wind(time,.91,45+17*s.wind+.26*s.tension,.24);
    wash(time,.14+hit*.31,290+flow*166+hit*310,.13);
    hiss(time,.026+flow*.039+hit*.122,3000+hit*2700,.051);
    thud(time,.85*hit,74+hit*48,.023);
  };
}
