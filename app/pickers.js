// Preserve the original selects as the source of values and change events,
// including paired min/max updates. Older browsers keep native controls.
const Pickers=(()=>{
  const triggers=new WeakMap();
  let current=null, prefix='',typed=0;
  function close(){
    if(!current)return;
    const {button,panel}=current;
    current=null;
    button.setAttribute('aria-expanded','false');
    button.removeAttribute('aria-activedescendant');
    button.removeAttribute('aria-controls');
    panel.remove();
    prefix='';
  }
  function highlight(index){
    const {panel,button,select}=current;
    if(!select.options[index]||select.options[index].disabled)return;
    panel.children[current.index]?.classList.remove('highlight');
    current.index=index;
    const row=panel.children[index];
    row.classList.add('highlight');
    button.setAttribute('aria-activedescendant',row.id);
    const top=row.offsetTop, bottom=top+row.offsetHeight;
    if(top<panel.scrollTop+5)panel.scrollTop=top-5;
    else if(bottom>panel.scrollTop+panel.clientHeight-5)panel.scrollTop=bottom-panel.clientHeight+5;
  }
  function commit(index){
    const {select,button}=current;
    if(!select.options[index]||select.options[index].disabled)return;
    close();
    button.focus({preventScroll:true});
    if(select.selectedIndex===index)return;
    select.selectedIndex=index;
    select.dispatchEvent(new Event('change',{bubbles:true}));
    sync();
  }
  function open(select,button){
    close();
    const panel=document.createElement('div');
    panel.popover='manual';
    panel.id='picker-list';
    panel.className='pickerList'+(select.id==='shop'?' restaurants':'');
    panel.setAttribute('role','listbox');
    // Keep focus on the trigger. A modal otherwise refocuses itself on
    // mouse down and dismisses the option before its click is delivered.
    panel.onmousedown=e=>e.preventDefault();
    panel.setAttribute('aria-label',button.getAttribute('aria-label'));
    for(const option of select.options){
      const row=document.createElement('div');
      row.id='pick-'+option.index;
      row.setAttribute('role','option');
      row.setAttribute('aria-selected',option.selected);
      if(option.disabled)row.setAttribute('aria-disabled','true');
      row.textContent=option.text;
      if(select.id==='shop'){
        const mark=document.createElement('i');
        mark.textContent=option.value==='kfc'?'KFC':option.text[0];
        mark.setAttribute('aria-hidden','true');
        row.prepend(mark);
      }
      row.onclick=()=>commit(option.index);
      panel.append(row);
    }
    (button.closest('dialog')||document.body).append(panel);
    current={panel,select,button,index:-1};
    button.focus({preventScroll:true});
    button.setAttribute('aria-expanded','true');
    button.setAttribute('aria-controls',panel.id);
    panel.showPopover();
    const r=button.getBoundingClientRect();
    const below=innerHeight-r.bottom-16,above=r.top-16;
    const up=below<Math.min(panel.scrollHeight,265)&&above>below;
    const width=Math.min(innerWidth-24,Math.max(r.width,select.id==='shop'?264:select.dataset.bound||['min','max'].includes(select.id)?104:222));
    panel.style.width=width+'px';
    panel.style.maxHeight=Math.min(388,up?above:below)+'px';
    panel.style.left=Math.max(12,Math.min(innerWidth-width-12,r.left))+'px';
    panel.style.top=(up?r.top-6-panel.offsetHeight:r.bottom+6)+'px';
    highlight(select.selectedIndex);
  }
  function keydown(event,select,button){
    const key=event.key;
    if(event.metaKey||event.ctrlKey)return;
    if(key==='Tab'){close();return}
    if(key==='Escape'&&current){
      event.preventDefault();event.stopPropagation();close();return;
    }
    if(key===' '||key==='Enter'){
      event.preventDefault();
      if(current)commit(current.index);
      else open(select,button);
      return;
    }
    const nav=['ArrowDown','ArrowUp','Home','End'].includes(key);
    if(!nav&&key.length!==1)return;
    event.preventDefault();
    if(!current)open(select,button);
    if(!nav){
      const now=performance.now();
      prefix=(now-typed>750?'':prefix)+key.toLowerCase();
      typed=now;
      highlight([...select.options].findIndex(o=>!o.disabled&&o.text.toLowerCase().startsWith(prefix)));
      return;
    }
    const step=key==='ArrowDown'||key==='Home'?1:-1;
    let index=key==='Home'?0:key==='End'?select.length-1:current.index+step;
    while(select.options[index]?.disabled)index+=step;
    highlight(index);
  }
  function sync(){
    if(!HTMLElement.prototype.showPopover)return;
    for(const select of document.querySelectorAll('select')){
      let button=triggers.get(select);
      if(!button){
        button=document.createElement('button');
        button.type='button';
        button.className=select.id==='shop'?'shopPicker':'picker';
        button.setAttribute('role','combobox');
        button.setAttribute('aria-label',select.getAttribute('aria-label')||select.parentElement.firstChild.textContent.trim());
        button.setAttribute('aria-haspopup','listbox');
        button.setAttribute('aria-expanded','false');
        button.onclick=()=>current?.button===button?close():open(select,button);
        button.onkeydown=e=>keydown(e,select,button);
        select.before(button);
        select.hidden=true;
        triggers.set(select,button);
      }
      const value=select.selectedOptions[0]?.text||'—';
      button.textContent=value;
      button.disabled=select.disabled;
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(current&&!current.panel.contains(e.target)&&!current.button.contains(e.target))close();
  },true);
  document.addEventListener('focusin',e=>{
    if(current&&e.target!==current.button&&!current.panel.contains(e.target)&&e.target!==current.panel.parentElement)close();
  });
  document.addEventListener('scroll',e=>{if(current&&e.target!==current.panel)close()},true);
  document.addEventListener('close',close,true);
  window.addEventListener('resize',close);
  return {sync,field:s=>triggers.get(s)||s};
})();
