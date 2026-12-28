// All choices of a limited offer consume the same allowance.
function allowances(menu) {
  const limits=[], groups=new Map();
  const slots=menu.map(([, , ,rule])=>{
    if(!rule?.maxPerOrder)return -1;
    if(!groups.has(rule.id)){
      groups.set(rule.id,limits.length);
      limits.push(rule.maxPerOrder);
    }
    return groups.get(rule.id);
  });
  return {slots,limits};
}

// Exact DP on remaining demand. With budget=Infinity, surplus is unrestricted.
function optimizer(menu, maxStates=100000) {
  const memo = new Map();
  const {slots,limits}=allowances(menu);
  function solve(need, budget=0, left=limits) {
    const key = need.join(",") + "|" + budget + "|" + left.join(",");
    if (memo.has(key)) return memo.get(key);
    const pivot = need.findIndex(q => q > 0);
    if (pivot < 0) return {cost:0, extra:0, order:[]};
    if (memo.size >= maxStates) throw new RangeError("Giỏ quá lớn. Hãy giảm số món để tính lại.");
    let best = null;
    for (const [id, [,price,qty]] of menu.entries()) {
      // Reorder a feasible solution to start with one offer covering this unit.
      const slot=slots[id];
      if (!qty[pivot] || left[slot]===0) continue;
      const next = need.map((q,i) => Math.max(0,q-qty[i]));
      const added = qty.reduce((sum,q,i) => sum + Math.max(0,q-need[i]),0);
      if (added > budget) continue;
      const remaining=slot<0?left:left.slice();
      if(slot>=0)remaining[slot]--;
      const tail = solve(next, budget-added,remaining);
      if (!tail) continue;
      const cost = tail.cost + price, extra = tail.extra + added;
      if (!best || cost < best.cost || (cost === best.cost &&
          (extra < best.extra || (extra === best.extra && tail.order.length+1 < best.order.length)))) {
        best = {cost, extra, order:[id,...tail.order]};
      }
    }
    memo.set(key,best);
    return best;
  }
  return solve;
}

// Only the specified item varies. Other coordinates remain exact.
function quantities(solve, need, index, min, max) {
  if (![index,min,max].every(Number.isSafeInteger) || index<0 || index>=need.length ||
      min<0 || min>need[index] || max<need[index] || max>100) {
    throw new RangeError("Khoảng số lượng không hợp lệ.");
  }
  const rows = [];
  for(let n=min;n<=max;n++) {
    const target=need.slice();
    target[index]=n;
    const plan=target.some(Boolean)?solve(target):null;
    rows.push({n,plan,delta:n-need[index]});
  }
  return rows;
}

function choices(offer){
  const {variants,...base}=offer;
  return variants?[base,...variants.map(({name,price,qty})=>({...base,name,price,qty}))]:[offer];
}

function available(snapshot, date, promos=false) {
  if(date<snapshot.observed || date>snapshot.reviewBy) return [];
  return snapshot.offers.filter(o=>
    (o.kind==="fixed" || (promos && o.kind==="promo")) &&
    (!o.starts || o.starts<=date) && (!o.ends || o.ends>=date)).flatMap(choices);
}

// Normal menu pricing by SKU. Keep packs whole, exclude promotions and mixed meals.
function packOptions(lines) {
  const options=Object.create(null);
  for(const line of lines) {
    const ids=Object.keys(line.qty);
    if(line.kind!=="fixed" || ids.length!==1)continue;
    const key=ids[0];
    const pack={size:line.qty[key],price:line.price};
    if(line.maxPerOrder)pack.rule=line;
    (options[key]??=[]).push(pack);
  }
  for(const group of Object.values(options))group.sort((a,b)=>a.size-b.size||a.price-b.price);
  return options;
}

function unitPrices(lines) {
  const prices=Object.create(null);
  for(const [key,group] of Object.entries(packOptions(lines))) {
    if(group[0].size===1)prices[key]=group[0].price;
  }
  return prices;
}

// One-dimensional exact optimization per item. A 3-pack is not three unit prices.
// If no collection of packs fills this quantity, the comparison is unavailable.
function priceItem(group,quantity) {
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100)throw new RangeError("Số lượng không hợp lệ.");
  if(!group?.length)return null;
  const solve=optimizer(group.map(p=>[null,p.price,[p.size],p.rule]));
  const plan=solve([quantity]);
  return plan && {cost:plan.cost,packs:plan.order.map(i=>group[i]).sort((a,b)=>b.size-a.size)};
}

// Search whole offers directly. Do not enumerate the Cartesian product of
// quantities. Negative remaining demand records extras and enforces each cap.
function boundedPlans(menu, keys, need, ranges, allowOther, exact, maxStates=50000) {
  const invalid=()=>{throw new RangeError("Giới hạn phải bao gồm số lượng đã chọn, từ 0 đến 100 phần.")};
  if(!ranges||typeof ranges!=='object'||Array.isArray(ranges))invalid();
  for(const [k,r] of Object.entries(ranges)){
    const q=need[keys.indexOf(k)];
    if(!q||!r||!Number.isSafeInteger(r.min)||!Number.isSafeInteger(r.max)||
       r.min<0||r.min>q||r.max<q||r.max>100)invalid();
  }
  const ids=keys.map((_,i)=>i).filter(i=>need[i]);
  const target=ids.map(i=>need[i]);
  // Unconfigured items must still be supplied, but have no upper bound.
  const drops=ids.map(i=>need[i]-(ranges[keys[i]]?.min??need[i]));
  const raises=ids.map(i=>(ranges[keys[i]]?.max??Infinity)-need[i]);
  const {limits,slots}=allowances(menu);
  const offers=menu.map(([,price,qty],id)=>{
    const units=ids.map(i=>qty[i]);
    const other=qty.reduce((sum,v,i)=>sum+(need[i]?0:v),0);
    return {id,price,units,other,slot:slots[id]};
  }).filter(o=>(!o.other||allowOther)&&o.units.every((q,i)=>q<=target[i]+raises[i]));
  const byItem=ids.map((_,i)=>offers.filter(o=>o.units[i]));
  const zero=target.map(()=>0);
  function better(a,b){
    return !b || a.cost<b.cost || (a.cost===b.cost && (a.dropped<b.dropped ||
      (a.dropped===b.dropped && (a.extra<b.extra ||
      (a.extra===b.extra && a.order.length<b.order.length)))));
  }
  let recommendationStates=0;
  function search(requireExtra,explicitOnly=false,reduction=null){
    const memo=new Map();
    const allowedDrops=reduction||(requireExtra?zero:drops);
    function visit(left,caps,hasExtra=false){
      const key=left.join(',')+'|'+caps.join(',')+'|'+hasExtra;
      if(memo.has(key))return memo.get(key);
      if(memo.size>=maxStates||(reduction&&++recommendationStates>maxStates))throw new RangeError("Có quá nhiều cách kết hợp. Hãy thu hẹp giới hạn số lượng.");
      const pivot=left.findIndex((v,i)=>v>allowedDrops[i]);
      const received=left.some((v,i)=>v<target[i]);
      if(pivot<0&&received){
        // Positive prices make further purchases unnecessary. For the more
        // group only, an exact fill still needs one offer to cross the target.
        if(!requireExtra||hasExtra){
          return {cost:0,extra:0,dropped:left.reduce((sum,v)=>sum+Math.max(0,v),0),order:[]};
        }
      }
      let best=null;
      // A covering plan must use an offer supplying the first unmet minimum.
      // If every minimum is zero, require at least one requested portion.
      for(const {id,price,units,other,slot} of pivot<0?offers:byItem[pivot]){
        if(caps[slot]===0||(!received&&!units.some(Boolean)))continue;
        if(units.some((q,i)=>q>left[i]+(reduction?.[i]?-reduction[i]:raises[i])))continue;
        if(best&&price>best.cost)continue;
        // Only capped items need signed balances in the memo. For uncapped
        // items, surplus affects tie-breaking but never future feasibility.
        let added=other;
        const next=left.map((v,i)=>{
          added+=Math.max(0,units[i]-Math.max(v,0));
          return raises[i]===Infinity?Math.max(0,v-units[i]):v-units[i];
        });
        const qualifies=explicitOnly?next.some(v=>v<0):added>0;
        if(pivot<0&&requireExtra&&!qualifies)continue;
        const remaining=slot<0?caps:caps.slice();
        if(slot>=0)remaining[slot]--;
        const tail=visit(next,remaining,hasExtra||qualifies);
        if(!tail)continue;
        const plan={...tail,cost:price+tail.cost,extra:added+tail.extra,order:[id,...tail.order]};
        if(better(plan,best))best=plan;
      }
      memo.set(key,best);
      return best;
    }
    return visit(target,limits);
  }
  const more=allowOther||raises.some(Boolean)?search(true):null;
  // If extras cannot save money, only quote the cost of increasing an item
  // the shopper explicitly allowed to grow. Avoid padding with a cheap drink.
  const quote=exact&&more&&more.cost>=exact.cost&&raises.some(v=>v>0&&Number.isFinite(v))
    ?search(true,true):null;
  const flexible=drops.some(Boolean)?search(false):null;
  // Keep the raw minimum for the explicit quantity table. Recommendations
  // search nearest first, retaining every requested product. A lower bill
  // alone does not establish a deal for the food that remains.
  function suggest(best,options){
    const maxDrop=drops.map((q,i)=>Math.min(q,target[i]-1));
    const maxDistance=maxDrop.reduce((sum,q)=>sum+q,0);
    if(!maxDistance)return null;
    const reduction=zero.slice();
    const prices=ids.map(()=>new Map());
    let candidate=null;
    const originalCounts=new Map();
    for(const id of (exact||best)?.order||[])originalCounts.set(id,(originalCounts.get(id)||0)+1);
    function consider(){
      const p=search(false,false,reduction);
      if(!p||p.cost>=(best?.cost??Infinity)||!better(p,candidate))return;
      const remaining=new Map(originalCounts);
      const newDeal=p.order.some(id=>{
        const old=remaining.get(id)||0;
        if(old)remaining.set(id,old-1);
        return !old&&(menu[id][3].kind==='promo'||Object.keys(menu[id][3].qty).length>1);
      });
      if(!newDeal)return;
      let separateCost=0;
      for(const [i,id] of ids.entries()){
        const n=target[i]-reduction[i];
        if(!prices[i].has(n))prices[i].set(n,priceItem(options[keys[id]],n)?.cost??null);
        const cost=prices[i].get(n);
        if(cost===null)return;
        separateCost+=cost;
      }
      if(p.cost<separateCost)candidate={...p,retainedCost:separateCost,dealSaving:separateCost-p.cost};
    }
    function distribute(start,left){
      if(!left)return consider();
      for(let i=start;i<ids.length;i++){
        for(let n=1;n<=Math.min(left,maxDrop[i]);n++){
          reduction[i]=n;
          distribute(i+1,left-n);
          reduction[i]=0;
        }
      }
    }
    for(let distance=1;distance<=maxDistance&&!candidate;distance++)distribute(0,distance);
    return candidate;
  }
  return {more,quote,flexible,suggest};
}

function priceBasket(snapshot, basket, date, {promos=false,flex=null,ranges=null,allowOther=true,maxExtra=Infinity}={}) {
  const keys=Object.keys(snapshot.items);
  if(Object.entries(basket).some(([k,q])=>!keys.includes(k)||!Number.isSafeInteger(q)||q<0||q>100))
    throw new RangeError("Món hoặc số lượng không hợp lệ.");
  const need=keys.map(k=>basket[k]??0);
  const total=need.reduce((a,b)=>a+b,0);
  if(!total || total>100) throw new RangeError("Chọn từ 1 đến 100 phần.");
  const lines=available(snapshot,date,promos);
  const menu=lines.map(o=>[o.name,o.price,keys.map(k=>o.qty[k]??0),o]);
  const solve=optimizer(menu);
  const exact=solve(need);
  const bounded=ranges!==null?boundedPlans(menu,keys,need,ranges,allowOther,exact):null;
  if(bounded&&flex&&ranges[flex.key]){
    const limit=ranges[flex.key];
    if(flex.min<limit.min||flex.max>limit.max)throw new RangeError("Ngoài giới hạn đã đặt.");
  }
  const cover=bounded||flex?exact:solve(need,maxExtra);
  const rows=flex?quantities(solve,need,keys.indexOf(flex.key),flex.min,flex.max):[];
  // The cheapest smaller order never displaces the full order.
  const full=rows.filter(r=>r.plan && r.delta>=0).sort((a,b)=>a.plan.cost-b.plan.cost||a.n-b.n)[0];
  const scanned=full && (!cover || full.plan.cost<cover.cost)?{...full.plan,extra:full.delta}:cover;
  const more=bounded?bounded.more:scanned?.extra?scanned:null;
  const best=more&&(!exact||more.cost<exact.cost)?more:exact;
  // Never promote an order with missing portions to the default, even after
  // the user set a lower minimum. Omit trades dominated by a full order.
  const trade=bounded?.flexible?.dropped&&(!best||bounded.flexible.cost<best.cost)?bounded.flexible:null;
  function changes(plan){
    return keys.map((key,i)=>({key,delta:plan.order.reduce((n,id)=>n+menu[id][2][i],0)-need[i]})).filter(d=>d.delta);
  }
  const options=packOptions(lines);
  const separate=Object.create(null);
  const requested=keys.filter(k=>basket[k]>0);
  for(const k of requested)separate[k]=priceItem(options[k],basket[k]);
  const missing=requested.filter(k=>!separate[k]);
  const singles=missing.length?null:requested.reduce((sum,k)=>sum+separate[k].cost,0);
  let suggestedTrade=null, suggestionLimited=false;
  if(trade){
    try{suggestedTrade=bounded.suggest(best,options)}
    catch(error){
      if(!(error instanceof RangeError))throw error;
      suggestionLimited=true;
    }
  }
  return {lines,exact,more,quote:bounded?.quote,trade,suggestedTrade,suggestionLimited,best,cheapest:trade||best,changes,rows,prices:unitPrices(lines),separate,missing,singles,
    savings:best && singles!==null?singles-best.cost:null};
}
const comboApi={optimizer,quantities,choices,available,unitPrices,packOptions,priceItem,priceBasket};
if(typeof module!=="undefined") module.exports=comboApi;
else window.ComboMath=comboApi;
