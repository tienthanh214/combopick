// A short flick or deliberate pull commits a gesture. A tap on the grip
// toggles the same two sizes as the accessible expand/collapse button.
function sheetIntent(distance, elapsed, height, expanded){
  const flick=Math.abs(distance)>=36 && Math.abs(distance)/Math.max(1,elapsed)>=0.55;
  if(distance>0&&(flick||distance>=Math.min(112,height*0.18)))return 'dismiss';
  if(distance<0&&!expanded&&(flick||distance<=-48))return 'expand';
  return 'stay';
}

function setupBasketSheet(dialog){
  const header=dialog.querySelector('.sheetTop');
  const grip=dialog.querySelector('#grip');
  const expand=dialog.querySelector('#expand');
  const back=dialog.querySelector('#back');
  let active=false, expanded=false, drag=null, suppressTap=false;
  function setSize(full){
    expanded=full;
    dialog.classList.toggle('full',active&&expanded);
    const action=expanded?'Thu nhỏ giỏ':'Mở rộng giỏ';
    expand.innerHTML=icon(expanded?'collapse':'expand');
    expand.setAttribute('aria-label',action);
    expand.title=action;
  }
  function clearDrag(){
    dialog.classList.remove('dragging');
    dialog.style.removeProperty('--pull');
    dialog.style.removeProperty('--lift');
    drag=null;
  }
  function setView(key,mobile){
    active=mobile&&key==='basket';
    if(!active)clearDrag();
    dialog.classList.toggle('basketSheet',active);
    grip.hidden=expand.hidden=!active;
    back.hidden=!mobile||!['show','compare'].includes(key);
    setSize(expanded);
  }
  function reset(){
    expanded=false;
    setView(null,false);
    suppressTap=false;
  }
  function start(y,time,id){
    drag={y,time,id,height:dialog.getBoundingClientRect().height};
    suppressTap=false;
  }
  function move(y){
    const dy=y-drag.y;
    if(Math.abs(dy)<5&&!suppressTap)return;
    suppressTap=true;
    dialog.classList.add('dragging');
    dialog.style.setProperty('--pull',Math.max(0,dy)+'px');
    dialog.style.setProperty('--lift',Math.max(0,-dy)+'px');
  }
  function finish(y,time){
    const intent=sheetIntent(y-drag.y,time-drag.time,drag.height,expanded);
    clearDrag();
    if(intent==='dismiss')dialog.close();
    else if(intent==='expand')setSize(true);
  }

  // Pointer capture makes header dragging work with a mouse, pen or finger.
  header.addEventListener('pointerdown',event=>{
    const button=event.target.closest('button');
    if(!active||!event.isPrimary||event.button!==0||(button&&button!==grip))return;
    start(event.clientY,event.timeStamp,event.pointerId);
    event.target.setPointerCapture(event.pointerId);
  });
  header.addEventListener('pointermove',event=>{
    if(drag?.id===event.pointerId)move(event.clientY);
  });
  header.addEventListener('pointerup',event=>{
    if(drag?.id===event.pointerId)finish(event.clientY,event.timeStamp);
  });
  header.addEventListener('pointercancel',clearDrag);
  header.addEventListener('lostpointercapture',event=>{
    if(drag?.id===event.pointerId)clearDrag();
  });
  grip.addEventListener('click',event=>{
    if(active&&!suppressTap)setSize(!expanded);
    suppressTap=false;
  });

  // Keep ordinary content scrolling native. Only intercept a downward touch
  // that began at the very top, away from controls and the draggable header.
  dialog.addEventListener('touchstart',event=>{
    if(!active||header.contains(event.target))return;
    if(event.touches.length!==1){clearDrag();return}
    if(dialog.scrollTop>0||event.target.closest('button,input,select,label,a,[role=listbox]'))return;
    start(event.touches[0].clientY,event.timeStamp,'body');
  },{passive:true});
  dialog.addEventListener('touchmove',event=>{
    if(drag?.id!=='body')return;
    const y=event.touches[0].clientY;
    if(event.touches.length!==1||!event.cancelable||(!suppressTap&&y<drag.y)){
      clearDrag();
      return;
    }
    if(y>drag.y)event.preventDefault();
    move(y);
  },{passive:false});
  dialog.addEventListener('touchend',event=>{
    if(drag?.id==='body')finish(event.changedTouches[0].clientY,event.timeStamp);
  });
  dialog.addEventListener('touchcancel',clearDrag);
  return {setView,reset,toggle(){if(active)setSize(!expanded)}};
}
if(typeof module!=='undefined')module.exports={sheetIntent,setupBasketSheet};
