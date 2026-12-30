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
      const budget=value.budget;
      const validBudget=object(budget)&&object(budget.base)&&Array.isArray(budget.favorites)&&
        Number.isSafeInteger(budget.amount)&&budget.amount>0&&budget.amount<=999999999&&
        (budget.extra===undefined?[0,5,10].includes(budget.percent):
          Number.isSafeInteger(budget.extra)&&budget.extra>=0&&budget.extra<=999999999)&&
        (budget.people===undefined||(Number.isInteger(budget.people)&&budget.people>=1&&budget.people<=12))&&
        (budget.drinks===undefined||typeof budget.drinks==='boolean')&&
        (budget.excluded===undefined||(Array.isArray(budget.excluded)&&budget.excluded.every(k=>
          typeof k==='string'&&Object.hasOwn(menu.items,k)&&!Object.hasOwn(cart,k))))&&
        Object.entries(budget.base).every(([k,n])=>Object.hasOwn(cart,k)&&Number.isSafeInteger(n)&&n>=1&&n<=cart[k])&&
        Object.keys(ranges).every(k=>budget.base[k]>=ranges[k].min)&&
        budget.favorites.every(k=>typeof k==='string'&&Object.hasOwn(cart,k));
      saved.set(id,{
        ...(validBudget?{budget}:{}),
        cart,sample:false,promo:false,choice:null,ranges:hasRanges?ranges:null,
        allowOther:!hasRanges||value.allowOther!==false,preview:false
      });
    }
    for(const [family,id] of Object.entries(object(stored.contexts)?stored.contexts:{})){
      if(isBrand(family)&&byId.get(id)?.context?.family===family)contexts.set(family,id);
    }
    // Older versions saved some menu IDs as standalone restaurants.
    const family=byId.get(stored.brand)?.context?.family;
    if(family&&family!==stored.brand&&isBrand(family)){
      contexts.set(family,stored.brand);
      return {saved,contexts,brand:family};
    }
    return {saved,contexts,brand:isBrand(stored.brand)?stored.brand:null};
  }

  function save(storage,brand,contexts,saved){
    if(!storage)return;
    const carts=Object.fromEntries([...saved].filter(([,state])=>!state.sample||state.ranges)
      .map(([id,{cart,ranges,allowOther,budget}])=>[id,{cart,ranges,allowOther,budget}]));
    try{storage.setItem(key,JSON.stringify({brand,contexts:Object.fromEntries(contexts),carts}))}
    catch{}
  }

  // Stable menu and item IDs only. Prices always come from the receiving device.
  function orderHash(id,cart){
    return '#order='+[id,...Object.entries(cart).map(([k,n])=>k+'.'+n)].join(',');
  }
  function readOrder(hash,menus){
    if(!hash.startsWith('#order=')||hash.length>16384)return null;
    const [id,...parts]=hash.slice(7).split(',');
    const menu=menus.find(m=>m.id===id);
    if(!menu||!parts.length||parts.length>100)return null;
    const cart={};
    let total=0;
    for(const part of parts){
      const match=/^([a-z][a-z0-9_-]*)[.]([1-9][0-9]{0,2})$/.exec(part);
      if(!match||!Object.hasOwn(menu.items,match[1])||Object.hasOwn(cart,match[1]))return null;
      const n=Number(match[2]);
      total+=n;
      if(total>100)return null;
      cart[match[1]]=n;
    }
    return {menu,cart};
  }
  return {load,save,orderHash,readOrder};
})();
if(typeof module!=='undefined')module.exports=CartStorage;
