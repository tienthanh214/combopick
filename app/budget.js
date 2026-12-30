'use strict';

const BudgetSearch=(()=>{
  const math=typeof module==='undefined'?window.ComboMath:require('./optimizer.js');

  // Portions are estimates for comparing orders. The cart always uses real SKU counts.
  function profile(name){
    const s=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
    const beverage=/^(lon nuoc|chai 1,5 lit|pepsi|7 *up|lipton|tra |milo|aquafina|nuoc|mirinda|cacao|dasani|coke|coca|fanta|sprite|sua |ca phe|latte|americano|cappucino|matcha|mocha|so co la|caramen|tac muoi|chanh day)/.test(s);
    if(beverage)return {main:0,drink:1,side:0};
    let main=0;
    if(s.startsWith('pizza '))main=(s.includes('12″')||s.endsWith(' lon'))?3:s.includes('nho')?1:2;
    else if(s.startsWith('melts '))main=1;
    else if(/^(ga vien vui ve|ga tender|ga khong xuong|ga gion khong xuong|ga chat|canh ga|khuyu canh)/.test(s)&&s.includes('(mieng)'))main=1/3;
    else if(!s.startsWith('com trang')&&/^(?:combo )?(com |mi |my |burger|cheese burger|muffin|ga |phi-le ga|dui ga|banh cuon)/.test(s))main=1;
    const side=!main&&!/^(com trang|xot |sot |cu cai|kimchi)/.test(s)?1:0;
    return {main,drink:Number(s.includes('kem nuoc')),side};
  }

  function portions(qty,profiles){
    let mains=0,drinks=0,sides=0,types=0;
    for(const k in qty){
      const {main,drink,side}=profiles[k];
      mains+=main*qty[k];
      drinks+=drink*qty[k];
      sides+=side*qty[k];
      if(main||side)types++;
    }
    return {mains:Math.round(mains*3)/3,drinks,sides,types};
  }

  // Complete a partial group order with affordable mains and drinks. Keep a
  // few different fillings per state so caps and limited offers have alternatives.
  function groupFillers(lines,profiles,people,requiredDrinks){
    const offers=lines.map(line=>({line,...portions(line.qty,profiles)}));
    const memo=new Map();
    function fill(mains,drinks){
      if(mains<=0&&drinks<=0)return [{qty:{},cost:0}];
      const key=mains+':'+drinks;
      if(memo.has(key))return memo.get(key);
      const choices=[];
      for(const offer of offers){
        if(mains>0?!offer.mains:!offer.drinks)continue;
        const next=Math.max(0,mains-Math.round(offer.mains*3));
        const remaining=Math.max(0,drinks-offer.drinks);
        for(const tail of fill(next,remaining)){
          const qty={...tail.qty};
          for(const k in offer.line.qty)qty[k]=(qty[k]||0)+offer.line.qty[k];
          choices.push({qty,cost:tail.cost+offer.line.price});
        }
      }
      choices.sort((a,b)=>a.cost-b.cost);
      const best=[],seen=new Set();
      for(const candidate of choices){
        const id=JSON.stringify(Object.entries(candidate.qty).sort());
        if(seen.has(id))continue;
        best.push(candidate);
        seen.add(id);
        if(best.length===4)break;
      }
      memo.set(key,best);
      return best;
    }
    return stats=>fill(Math.max(0,Math.round((people-stats.mains)*3)),Math.max(0,requiredDrinks-stats.drinks));
  }

  function recommendations(priced,target,people,profiles){
    const proximity=(a,b)=>Math.abs(a.cost-target)-Math.abs(b.cost-target)||a.cost-b.cost;
    const choices=[];
    // In a tie, show a different meal before offering a soda swap.
    const meals=new Set();
    const mealKey=r=>JSON.stringify(Object.keys(r.qty).sort()
      .filter(k=>!profiles[k].drink||profiles[k].main).map(k=>[k,r.qty[k]]));
    const seen=new Set();
    function pick(label,compare,pool=priced){
      const sorted=pool.slice().sort(compare);
      const first=sorted.find(r=>!seen.has(r));
      if(!first)return;
      const row=sorted.find(r=>!seen.has(r)&&compare(first,r)===0&&!meals.has(mealKey(r)))||first;
      meals.add(mealKey(row));
      if(choices.length>=5)return;
      seen.add(row);
      choices.push({...row,label});
    }
    const balance=r=>Math.abs(r.mains-people)*2+Math.abs(r.drinks-people)+
      Math.abs(r.sides-people)*0.5;
    const balanced=(a,b)=>balance(a)-balance(b)||(b.savings||0)-(a.savings||0)||proximity(a,b);
    const food=r=>r.mains+Math.min(r.sides,people)*0.5;
    const variety=(a,b)=>b.types-a.types||balanced(a,b);
    const cheapest=(a,b)=>a.cost-b.cost||balanced(a,b);
    const filling=(a,b)=>food(b)-food(a)||balanced(a,b);
    const within=priced.filter(r=>r.cost<=target);
    if(within.length){
      const best=within.slice().sort(people===1?proximity:balanced)[0];
      priced=priced.filter(r=>r.cost<=target||food(r)>food(best)||r.types>best.types||
        Math.min(r.drinks,people)>best.drinks||(r.savings||0)>(best.savings||0));
    }
    if(people===1){
      for(const sign of [0,-1,1]){
        const pool=priced.filter(row=>Math.sign(row.cost-target)===sign);
        pick(sign===0?'Vừa ngân sách':sign<0?'Dưới ngân sách':'Trên ngân sách',proximity,pool);
      }
    }else{
      pick('Cân bằng',balanced,within.length?within:priced);
      pick('Sát ngân sách',proximity);
    }
    pick('Tiết kiệm',cheapest);
    pick('Nhiều phần ăn',filling);
    pick('Đa dạng',variety);
    while(choices.length<Math.min(5,priced.length))pick('Gợi ý khác',proximity);
    return choices.sort((a,b)=>Number(a.cost>target)-Number(b.cost>target));
  }

  // Generate manageable meal ideas, then price their exact contents with the
  // same pack, variant and shared purchase limits as the cart.
  function quickExtras(target){
    const step=target>=10000000?100000:target>=1000000?10000:1000;
    const first=Math.max(step,Math.round(target/(20*step))*step);
    return [first,first*2];
  }

  function suggest(shop,date,target,allowance=0,options={}){
    // Numeric percentages remain supported for older callers.
    const extra=[0,5,10].includes(allowance)?Math.floor(target*allowance/100):allowance?.extra;
    if(!Number.isSafeInteger(extra)||extra<0||extra>999999999)throw new RangeError('Số tiền chi thêm không hợp lệ.');
    if(!Number.isSafeInteger(target)||target<1||target>999999999){
      throw new RangeError('Nhập ngân sách từ 1 đến 999.999.999 ₫.');
    }
    const {cart={},ranges,allowOther=true,promos=false,category=()=>''}=options;
    const {people=1,drinks=false,excluded=[]}=options;
    if(!Number.isInteger(people)||people<1||people>12)throw new RangeError('Chọn từ 1 đến 12 người.');
    const blocked=new Set(excluded);
    if(Object.keys(cart).some(k=>blocked.has(k)))throw new RangeError('Có món vừa được yêu cầu vừa bị loại. Hãy kiểm tra lại lựa chọn.');
    const ceiling=target+extra;
    const available=math.available(shop,date,promos);
    const lines=available.filter(o=>Object.keys(o.qty).every(k=>
      !blocked.has(k)&&(allowOther||cart[k])&&o.qty[k]<=(ranges?.[k]?.max??100)));
    if(!lines.length)return [];
    const keys=Object.keys(shop.items);
    const menu=lines.map(o=>[o.name,o.price,keys.map(k=>o.qty[k]||0),o]);
    const selected=Object.keys(cart);
    const groups=Object.fromEntries(keys.map(k=>[k,category(shop.items[k])]));
    const profiles=Object.fromEntries(keys.map(k=>[k,profile(shop.items[k])]));
    const hasMains=available.some(o=>Object.keys(o.qty).some(k=>profiles[k].main));
    const group=people>1||drinks;
    const requiredMains=hasMains&&group?people:0;
    const requiredDrinks=drinks?people:0;
    const fillers=groupFillers(lines,profiles,requiredMains,requiredDrinks);
    const candidates=new Map();
    function consider(qty,cost,complete=false){
      if(cost>ceiling||selected.some(k=>!(qty[k]>=cart[k])))return;
      const ids=Object.keys(qty).sort();
      if(ids.some(k=>qty[k]>(ranges?.[k]?.max??100)||(!allowOther&&!cart[k])))return;
      const units=ids.reduce((sum,k)=>sum+qty[k],0);
      if(units>100)return;
      const stats=portions(qty,profiles);
      if(stats.mains<requiredMains||stats.drinks<requiredDrinks){
        if(complete){
          for(const fill of fillers(stats)){
            if(cost+fill.cost<=ceiling)consider(add(qty,fill.qty),cost+fill.cost);
          }
        }
        return;
      }
      if(group&&!hasMains&&stats.drinks+stats.sides<people)return;
      const key=JSON.stringify(ids.map(k=>[k,qty[k]]));
      if(cost>=(candidates.get(key)?.cost??Infinity))return;
      const food=ids.some(k=>!['drink','fries'].includes(groups[k]))?2:
        Number(ids.some(k=>groups[k]!=='drink'));
      candidates.set(key,{qty,cost,food,units,varied:ids.length>1,...stats});
    }
    function add(qty,extra,n=1){
      const next={...qty};
      for(const k in extra)next[k]=(next[k]||0)+n*extra[k];
      return next;
    }
    const byPrice=[...lines].sort((a,b)=>a.price-b.price);
    const bases=[{qty:{},cost:0}];
    if(selected.length){
      const scoped=blocked.size?{...shop,offers:lines.map(o=>({...o,variants:undefined}))}:shop;
      const current=math.priceBasket(scoped,cart,date,options);
      if(!current.best||current.best.cost>ceiling)return [];
      for(const plan of new Set([current.exact,current.best])){
        if(!plan||plan.cost>ceiling)continue;
        const qty=plan.order.reduce((q,i)=>add(q,current.lines[i].qty),{});
        consider(qty,plan.cost,true);
        bases.push({qty,cost:plan.cost});
      }
    }
    // Also try meals that pack existing selections into a different combo.
    if(group&&!selected.length){
      for(const fill of fillers(portions({},profiles)))consider(fill.qty,fill.cost);
    }
    for(const base of bases){
      for(const [i,line] of lines.entries()){
        const price=base.cost+line.price;
        if(price>ceiling)continue;
        const qty=add(base.qty,line.qty);
        consider(qty,price,true);
        for(let j=i;j<lines.length;j++){
          const other=lines[j];
          const pairPrice=price+other.price;
          if(pairPrice>ceiling)continue;
          const pair=add(qty,other.qty);
          consider(pair,pairPrice,group);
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
        const kind=groups[Object.keys(line.qty)[0]];
        if(hasMains&&size===1&&(kind==='fries'||kind==='drink'))continue;
        const max=Math.min(100/size,(ceiling-base.cost)/line.price,line.maxPerOrder??100);
        for(let n=3;n<=max;n++)consider(add(base.qty,line.qty,n),base.cost+n*line.price,n<=people);
      }
    }

    const distance=row=>Math.abs(row.cost-target);
    const rank=(a,b)=>b.food-a.food||distance(a)-distance(b)||
      a.cost-b.cost||Number(b.varied)-Number(a.varied)||a.units-b.units;
    const ranked=[...candidates.values()].sort(rank);
    const shortlist=new Set();
    if(options.people||group){
      const eligible=ranked.filter(r=>!hasMains||r.mains>=people);
      const pool=eligible.length?eligible:ranked;
      const scores=[
        r=>r.cost,
        r=>Math.abs(r.mains-people)*4+Math.abs(r.drinks-people)*2+Math.abs(r.sides-people),
        r=>-r.types,
        r=>-r.mains-Math.min(r.sides,people)*0.5
      ];
      for(const score of scores){
        const top=pool.slice().sort((a,b)=>score(a)-score(b)).slice(0,10);
        for(const row of top)shortlist.add(row);
      }
    }
    const priced=[];
    // Bound work for large menus. Search both sides even when dozens of
    // variants have exactly the same price.
    for(const sign of [0,-1,1]){
      let accepted=0;
      for(const row of ranked){
        if(Math.sign(row.cost-target)!==sign)continue;
        shortlist.add(row);
        if(++accepted===24)break;
      }
    }
    const packs=math.packOptions(lines);
    const prices=new Map();
    function separatePrice(qty){
      let total=0;
      for(const [k,n] of Object.entries(qty)){
        const key=k+':'+n;
        if(!prices.has(key))prices.set(key,math.priceItem(packs[k],n)?.cost??null);
        const cost=prices.get(key);
        if(cost===null)return null;
        total+=cost;
      }
      return total;
    }
    for(const row of shortlist){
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
      const separate=separatePrice(row.qty);
      priced.push({...row,cost:plan.cost,order,savings:separate===null?null:separate-plan.cost});
    }
    if(options.people||group){
      const meals=priced.filter(r=>r.mains>=people);
      return recommendations(meals.length?meals:priced,target,people,profiles);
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
  // Each result belongs to a single price list. Yield between restaurants so
  // a new search or closing the sheet can cancel the remaining work.
  async function across(menus,date,target,allowance,options,active=()=>true){
    const ideas=[];
    const seen=new Set();
    for(const menu of menus){
      const family=menu.context?.family||menu.id;
      if(seen.has(family)||!math.available(menu,date).length)continue;
      seen.add(family);
      await new Promise(resolve=>setTimeout(resolve,0));
      if(!active())return [];
      const [idea]=suggest(menu,date,target,allowance,options);
      if(idea)ideas.push({...idea,menu});
    }
    const score=r=>Math.abs(r.cost-target);
    return ideas.sort((a,b)=>Number(a.cost>target)-Number(b.cost>target)||Number(b.mains>=options.people)-Number(a.mains>=options.people)||
      score(a)-score(b)||a.cost-b.cost||(b.savings||0)-(a.savings||0)).slice(0,5);
  }
  return {suggest,profile,across,quickExtras};
})();
if(typeof module!=='undefined')module.exports=BudgetSearch;
