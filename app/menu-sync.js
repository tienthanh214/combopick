'use strict';
const MenuSync=(()=>{
  const schema=typeof module==='undefined'?MenuSchema:require('./menu-schema.js');
  const hour=3600000;

  function validateFamilies(menus){
    const byId=new Map(menus.map(menu=>[menu.id,menu]));
    const contexts=new Set();
    for(const menu of menus){
      if(!menu.context)continue;
      const {family,period,tier}=menu.context;
      if(byId.get(family)?.context?.family!==family||typeof menu.sources.stores!=='string'){
        throw Error('Incomplete price group '+menu.id);
      }
      const key=JSON.stringify([family,period,tier]);
      if(contexts.has(key))throw Error('Duplicate price group '+menu.id);
      contexts.add(key);
    }
    return menus;
  }

  function sameScope(a,b){
    return a.scope===b.scope&&a.channel===b.channel&&
      ['family','period','tier'].every(key=>a.context?.[key]===b.context?.[key]);
  }

  function merge(bundled,received){
    const menus=new Map(bundled.map(menu=>[menu.id,menu]));
    const ids=new Set();
    for(const snapshot of received){
      schema.validate(snapshot);
      if(ids.has(snapshot.id))throw Error('Duplicate snapshot '+snapshot.id);
      ids.add(snapshot.id);
      const existing=menus.get(snapshot.id);
      if(existing&&!sameScope(existing,snapshot))throw Error('Scope changed for '+snapshot.id);
      if(!existing||schema.order(snapshot,existing)>0)menus.set(snapshot.id,snapshot);
    }
    return validateFamilies([...menus.values()]);
  }

  function create(bundled,{url,fetcher=fetch,storage,clock=Date.now}={}){
    let menus=bundled;
    let lastCheck=null;
    let pending;
    let base=null;
    if(url){
      base=new URL(url);
      const local=base.hostname==='localhost'||base.hostname==='127.0.0.1'||base.hostname==='[::1]';
      if(base.protocol!=='https:'&&!(local&&base.protocol==='http:'))throw Error('Menu feed requires HTTPS');
      if(base.username||base.password||base.search||base.hash||!base.pathname.endsWith('/')){
        throw Error('Invalid menu feed URL');
      }
    }
    const key='goigon-menus-v1:'+base?.href;
    if(base){
      try{
        const cached=JSON.parse(storage?.getItem(key)||'null');
        if(cached){
          menus=merge(bundled,cached.menus);
          if(cached.checked<=clock()&&Number.isFinite(cached.checked))lastCheck=cached.checked;
        }
      }catch{
        // Storage may be unavailable, full or from an older schema.
      }
    }

    async function json(file){
      const response=await fetcher(new URL(file,base),{
        credentials:'omit',cache:'no-cache',redirect:'error',signal:AbortSignal.timeout(12000)
      });
      if(!response.ok)throw Error('Menu server returned '+response.status);
      return response.json();
    }

    async function check(){
      const manifest=await json('manifest.json');
      if(manifest?.schema!==1||!Array.isArray(manifest.menus)||!manifest.menus.length){
        throw Error('Unsupported menu manifest');
      }
      const ids=new Set();
      const byId=new Map(menus.map(menu=>[menu.id,menu]));
      for(const entry of manifest.menus){
        if(!schema.validId(entry?.id)||typeof entry.version!=='string'||!schema.version.test(entry.version)||
           ids.has(entry.id)){
          throw Error('Invalid menu manifest entry');
        }
        ids.add(entry.id);
      }
      const received=[];
      for(const entry of manifest.menus){
        const existing=byId.get(entry.id);
        const observed=entry.version.split('.')[0];
        if(existing&&schema.order({...entry,observed},existing)<=0)continue;
        const snapshot=await json(entry.id+'/'+entry.version+'.json');
        if(snapshot?.id!==entry.id||snapshot.version!==entry.version)throw Error('Snapshot does not match manifest');
        received.push(snapshot);
      }
      if(received.length)menus=merge(menus,received);
      lastCheck=clock();
      try{
        storage?.setItem(key,JSON.stringify({checked:lastCheck,menus}));
      }catch{
        // A downloaded menu can still be used during this session.
      }
      return {menus,updated:received.length};
    }

    return {
      get enabled(){return !!base},
      get menus(){return menus},
      refresh(force=false){
        if(pending)return pending;
        if(!base||(!force&&lastCheck!==null&&lastCheck>clock()-hour&&lastCheck<=clock())){
          return Promise.resolve({menus,updated:0,skipped:true});
        }
        pending=check().finally(()=>{pending=null});
        return pending;
      }
    };
  }

  return {create};
})();
if(typeof module!=='undefined')module.exports=MenuSync;
