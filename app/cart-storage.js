'use strict';
const CartStorage=(()=>{
  const key='goigon-cart-v1';
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);

  function load(storage,menus){
    const saved=new Map(),contexts=new Map();
    let stored;
    try{stored=JSON.parse(storage?.getItem(key)||'null')}
    catch{return {saved,contexts,brand:null}}
    const byId=new Map(menus.map(menu=>[menu.id,menu]));
    const isBrand=id=>byId.has(id)&&(!byId.get(id).context||byId.get(id).context.family===id);
    if(!object(stored))return {saved,contexts,brand:null};
    for(const [id,value] of Object.entries(object(stored.carts)?stored.carts:{})){
      const menu=byId.get(id);
      if(!menu||!object(value)||!object(value.cart))continue;
      const cart=Object.fromEntries(Object.entries(value.cart).filter(([id,qty])=>
        Object.hasOwn(menu.items,id)&&Number.isSafeInteger(qty)&&qty>=1&&qty<=100));
      if(Object.values(cart).reduce((a,b)=>a+b,0)>100)continue;
      const ranges=Object.fromEntries(Object.entries(object(value.ranges)?value.ranges:{}).filter(([id,range])=>
        Object.hasOwn(cart,id)&&object(range)&&Number.isSafeInteger(range.min)&&Number.isSafeInteger(range.max)&&
        range.min>=0&&range.min<=cart[id]&&range.max>=cart[id]&&range.max<=100));
      const hasRanges=Object.keys(ranges).length>0;
      if(value.sample===true&&!hasRanges)continue;
      saved.set(id,{
        cart,sample:false,promo:false,choice:null,ranges:hasRanges?ranges:null,
        allowOther:!hasRanges||value.allowOther!==false,preview:false
      });
    }
    for(const [family,id] of Object.entries(object(stored.contexts)?stored.contexts:{})){
      if(isBrand(family)&&byId.get(id)?.context?.family===family)contexts.set(family,id);
    }
    return {saved,contexts,brand:isBrand(stored.brand)?stored.brand:null};
  }

  function save(storage,brand,contexts,saved){
    if(!storage)return;
    const carts=Object.fromEntries([...saved].filter(([,state])=>!state.sample||state.ranges)
      .map(([id,{cart,ranges,allowOther}])=>[id,{cart,ranges,allowOther}]));
    try{storage.setItem(key,JSON.stringify({brand,contexts:Object.fromEntries(contexts),carts}))}
    catch{}
  }

  return {load,save};
})();
if(typeof module!=='undefined')module.exports=CartStorage;
