'use strict';

const BudgetSearch=(()=>{
  const math=typeof module==='undefined'?window.ComboMath:require('./optimizer.js');

  // Generate manageable meal ideas, then price their exact contents with the
  // same pack, variant and shared purchase limits as the cart.
  function suggest(shop,date,target,overPercent=0,options={}){
    if(!Number.isSafeInteger(target)||target<1||target>999999999||![0,5,10].includes(overPercent)){
      throw new RangeError('Nhập ngân sách từ 1 đến 999.999.999 ₫.');
    }
    const {cart={},ranges,allowOther=true,promos=false,category=()=>''}=options;
    const ceiling=Math.floor(target*(100+overPercent)/100);
    const lines=math.available(shop,date,promos);
    const keys=Object.keys(shop.items);
    const menu=lines.map(o=>[o.name,o.price,keys.map(k=>o.qty[k]||0),o]);
    const selected=Object.keys(cart);
    const groups=Object.fromEntries(keys.map(k=>[k,category(shop.items[k])]));
    const candidates=new Map();
    function consider(qty,cost){
      if(cost>ceiling||selected.some(k=>!(qty[k]>=cart[k])))return;
      const ids=Object.keys(qty).sort();
      if(ids.some(k=>qty[k]>(ranges?.[k]?.max??100)||(!allowOther&&!cart[k])))return;
      const units=ids.reduce((sum,k)=>sum+qty[k],0);
      if(units>100)return;
      const key=JSON.stringify(ids.map(k=>[k,qty[k]]));
      if(cost>=(candidates.get(key)?.cost??Infinity))return;
      const food=ids.some(k=>!['drink','fries'].includes(groups[k]))?2:
        Number(ids.some(k=>groups[k]!=='drink'));
      candidates.set(key,{qty,cost,food,units,varied:ids.length>1});
    }
    function add(qty,extra,n=1){
      const next={...qty};
      for(const k in extra)next[k]=(next[k]||0)+n*extra[k];
      return next;
    }
    const byPrice=[...lines].sort((a,b)=>a.price-b.price);
    const bases=[{qty:{},cost:0}];
    if(selected.length){
      const current=math.priceBasket(shop,cart,date,options);
      if(!current.best||current.best.cost>ceiling)return [];
      for(const plan of new Set([current.exact,current.best])){
        if(!plan||plan.cost>ceiling)continue;
        const qty=plan.order.reduce((q,i)=>add(q,lines[i].qty),{});
        consider(qty,plan.cost);
        bases.push({qty,cost:plan.cost});
      }
    }
    // Also try meals that pack existing selections into a different combo.
    for(const base of bases){
      for(const [i,line] of lines.entries()){
        const price=base.cost+line.price;
        if(price>ceiling)continue;
        const qty=add(base.qty,line.qty);
        consider(qty,price);
        for(let j=i;j<lines.length;j++){
          const other=lines[j];
          const pairPrice=price+other.price;
          if(pairPrice>ceiling)continue;
          const pair=add(qty,other.qty);
          consider(pair,pairPrice);
          // Try a third offer on either side of the remaining budget.
          if(pairPrice+byPrice[0].price>ceiling)continue;
          const remaining=target-pairPrice;
          const above=byPrice.findIndex(o=>o.price>=remaining);
          const split=above<0?byPrice.length:above;
          for(const third of [byPrice[split-1],byPrice[split]]){
            if(third&&pairPrice+third.price<=ceiling)consider(add(pair,third.qty),pairPrice+third.price);
          }
        }
        // Larger group orders can repeat a whole meal or pack.
        const size=Object.values(line.qty).reduce((a,b)=>a+b,0);
        const group=groups[Object.keys(line.qty)[0]];
        if(size===1&&(group==='fries'||group==='drink'))continue;
        const max=Math.min(100/size,(ceiling-base.cost)/line.price,line.maxPerOrder??100);
        for(let n=3;n<=max;n++)consider(add(base.qty,line.qty,n),base.cost+n*line.price);
      }
    }

    const distance=row=>Math.abs(row.cost-target);
    const rank=(a,b)=>b.food-a.food||distance(a)-distance(b)||
      a.cost-b.cost||Number(b.varied)-Number(a.varied)||a.units-b.units;
    const ranked=[...candidates.values()].sort(rank);
    const priced=[];
    // Bound work for large menus. Search both sides even when dozens of
    // variants have exactly the same price.
    for(const sign of [0,-1,1]){
      let accepted=0;
      for(const row of ranked){
        if(Math.sign(row.cost-target)!==sign)continue;
        const need=keys.map(k=>row.qty[k]||0);
        const relevant=menu.filter(([, ,qty])=>qty.every((q,i)=>q<=need[i]));
        let plan;
        try{plan=math.optimizer(relevant,5000)(need)}
        catch(error){
          if(error instanceof RangeError)continue;
          throw error;
        }
        if(!plan||plan.cost>ceiling)continue;
        const order=plan.order.map(i=>relevant[i][3]);
        priced.push({...row,cost:plan.cost,order});
        if(++accepted===24)break;
      }
    }
    priced.sort(rank);
    // Show one of each price comparison before filling the remaining slots.
    const picks=new Set();
    for(const sign of [0,-1,1]){
      const closest=priced.find(row=>Math.sign(row.cost-target)===sign);
      if(closest)picks.add(closest);
    }
    for(const row of priced){
      if(picks.size===5)break;
      if(row.food===priced[0].food)picks.add(row);
    }
    return [...picks];
  }
  return {suggest};
})();
if(typeof module!=='undefined')module.exports=BudgetSearch;
