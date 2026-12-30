import {surf} from './surf.js';

export function controls(canvas){
  const panel=document.querySelector('nav');
  const help=document.querySelector('#help');
  const keys=new Set();
  let down=null,lateral=0,vertical=0,paused=false,sound=false,ctx,audio,timer;
  panel.hidden=new URLSearchParams(location.search).get('hud')==='0';
  function wake(){
    panel.classList.add('show');
    clearTimeout(timer);
    timer=setTimeout(()=>panel.classList.remove('show'),2400);
  }
  function label(id,active,title){
    const el=document.getElementById(id);
    el.classList.toggle('on',active);
    el.title=title;el.setAttribute('aria-label',title);
  }
  function refresh(){
    panel.classList.toggle('pinned',paused||!help.hidden);
    label('sound',sound,sound?'Mute (M)':'Enable sound (M)');
    label('pause',paused,paused?'Resume (Space)':'Pause (Space)');
    label('full',!!document.fullscreenElement,document.fullscreenElement?'Exit fullscreen (F)':'Fullscreen (F)');
    label('guide',!help.hidden,help.hidden?'Controls':'Close controls');
    audio?.(state,sound&&!paused&&!document.hidden);
  }
  let state;
  function action(id){
    if(id==='pause')paused=!paused;
    if(id==='sound'){
      if(!ctx){ctx=new AudioContext();audio=surf(ctx);}
      ctx.resume();sound=!sound;
    }
    if(id==='full'){
      if(document.fullscreenElement)document.exitFullscreen();
      else if(document.fullscreenEnabled)document.documentElement.requestFullscreen().catch(()=>{});
    }
    if(id==='guide')help.hidden=!help.hidden;
    wake();refresh();
  }
  document.querySelector('#full').hidden=!document.fullscreenEnabled;
  panel.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(button){action(button.id);if(e.detail)button.blur();}
  });
  addEventListener('fullscreenchange',refresh);
  document.addEventListener('visibilitychange',refresh);
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='Space'&&e.target.closest('button'))return;
    keys.add(e.code);
    const id={Space:'pause',KeyM:'sound',KeyF:'full',Escape:!help.hidden?'guide':null}[e.code];
    if(id&&!e.repeat){e.preventDefault();action(id);}
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  const axis=(a,b)=>+(keys.has(a)||keys.has(b));
  const clamp=x=>Math.max(-1,Math.min(1,x));
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);down=e;
    help.hidden=true;refresh();wake();
  });
  addEventListener('pointermove',e=>{
    if(!down){wake();return;}
    const size=Math.min(innerWidth,innerHeight)*.24;
    lateral=clamp((e.clientX-down.clientX)/size);
    vertical=clamp((down.clientY-e.clientY)/size);
  });
  function release(){down=null;lateral=vertical=0;}
  canvas.addEventListener('lostpointercapture',release);
  addEventListener('blur',()=>{keys.clear();release();});
  refresh();wake();
  return {
    get paused(){return paused;},
    get steer(){return clamp(lateral+axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft'));},
    get power(){return clamp(vertical+axis('KeyW','ArrowUp')-axis('KeyS','ArrowDown'));},
    update(ride){state=ride;if(sound&&!paused&&!document.hidden)audio(ride,true);}
  };
}
