'use strict';
const el=id=>document.getElementById(id);
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=n=>n.toLocaleString('vi-VN')+' ₫';
const option=(k,v)=>'<option value="'+safe(k)+'">'+safe(v)+'</option>';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
const day=s=>s.split('-').reverse().join('/');
const link=(url,title)=>'<a href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">'+safe(title)+'</a>';
const pair=(label,price,cls='')=>`<div class="line ${cls}"><span>${label}</span><strong>${price}</strong></div>`;
const plain=name=>name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
const groups={all:'Tất cả',chicken:'Gà',burger:'Burger',bowl:'Cơm & mì',fries:'Ăn kèm',drink:'Đồ uống'};
function category(name){
  const s=plain(name);
  if(/^(burger|muffin)/.test(s))return 'burger';
  if(/^(?:combo )?(com |mi |my )/.test(s))return 'bowl';
  if(/^(ga |canh ga|phi-le ga)/.test(s))return 'chicken';
  if(/^(pepsi|7 *up|lipton|tra |milo|aquafina|nuoc|mirinda|cacao|dasani|coke|coca|fanta|sprite|sua |ca phe|latte|americano|cappucino|matcha|mocha|so co la|caramen|tac muoi)/.test(s))return 'drink';
  return 'fries';
}
function symbol(name){
  const group=category(name);
  const s=plain(name);
  if(/^(mi |my )/.test(s))return 'pasta';
  if(group!=='fries'||s.startsWith('khoai tay chi'))return group;
  if(/^(sup |soup |khoai tay nghien|salad|bap cai)/.test(s))return 'bowl';
  return /^(banh |pho mai|khoai |muc )/.test(s)?'side':'other';
}
let menuStorage;
try{menuStorage=window.localStorage}catch{}
const menuSync=MenuSync.create(window.foodMenus,{url:window.foodMenuFeed,storage:menuStorage});
// The rice meals have published totals. Treat each as one complete serving
// so an unspecified drink cannot satisfy a separate drink request.
const riceMeals=new Set(['mc_com_ga_ran_1_mieng_kem_nuoc','mc_combo_com_ga_mam_toi_1_mieng_kem_nuoc']);
function withRiceMeals(menu){
  const items={...menu.items};
  const offers=menu.offers.map(offer=>{
    if(!riceMeals.has(offer.id)||offer.kind!=='unresolved'||offer.condition||offer.variants)return offer;
    items[offer.id]=offer.name;
    return {...offer,kind:'fixed',qty:{[offer.id]:1}};
  });
  return {...menu,items,offers};
}
// Keep published IDs and sync scopes stable for existing installs and carts.
function displayMenus(snapshots){
  const groupBonchon=snapshots.some(m=>m.id==='bonchon-web')&&snapshots.some(m=>m.id==='bonchon');
  return snapshots.map(menu=>{
    if(menu.context?.family==='mcdonalds'&&menu.context.period==='Menu chính')return withRiceMeals(menu);
    if(!groupBonchon||(menu.id!=='bonchon'&&menu.id!=='bonchon-web'))return menu;
    const tier=menu.id==='bonchon-web'?'Web Bonchon':'AEON Mall Tân Phú';
    return {...menu,brand:'Bonchon',context:{family:'bonchon',period:'Thực đơn',tier},
      sources:{...menu.sources,stores:'https://bonchon.com.vn/tin-tuc/danh-sach-nha-hang-bonchon-vietnam'}};
  });
}
let menus=displayMenus(menuSync.menus);
let pendingMenus=null;
const restored=CartStorage.load(menuStorage,menus);
const {saved,contexts:lastMenu}=restored;
function persistCart(){
  CartStorage.save(menuStorage,el('shop').value,lastMenu,saved);
}
const sheet=el('sheet');
const mobile=matchMedia('(max-width: 850px)');
const drawer=setupBasketSheet(sheet);
const count=()=>Object.values(state.cart).reduce((a,b)=>a+b,0);
const name=k=>safe(shop.items[k]);
const cartKeys=()=>Object.keys(state.cart);
const dateUsed=()=>state.preview?shop.observed:today();
const stale=()=>today()<shop.observed||today()>shop.reviewBy;
let shop,state,packMap,items,filter,result,plan,view,flex,orderText;
document.querySelectorAll('[data-icon]').forEach(span=>span.innerHTML=icon(span.dataset.icon));
function renderShopOptions(){
  const picker=el('shop');
  const current=picker.value||restored.brand||'kfc';
  picker.innerHTML=menus.filter(m=>!m.context||m.id===m.context.family)
    .map(m=>option(m.id,m.brand+(m.example?'':' · Tham khảo'))).join('');
  if([...picker.options].some(o=>o.value===current))picker.value=current;
}
renderShopOptions();
const contextName=()=>menuContext(shop);
const menuContext=m=>m.scopeLabel||(m.context?[m.context.period,m.context.tier].join(' · '):'');
function preferredMenu(brandId){
  const defaultId=brandId==='bonchon'&&!saved.has(brandId)&&menus.some(m=>m.id==='bonchon-web')?'bonchon-web':brandId;
  return menus.find(m=>m.id===(lastMenu.get(brandId)||defaultId))||menus.find(m=>m.id===brandId);
}
function choose(changeContext=false){
  const brandId=el('shop').value;
  shop=preferredMenu(brandId);
  el('priceContext').hidden=!shop.context;
  if(shop.context){
    const family=menus.filter(m=>m.context?.family===brandId);
    if(changeContext)shop=family.find(m=>m.context.period===el('period').value&&m.context.tier===el('tier').value);
    lastMenu.set(brandId,shop.id);
    for(const [key,other] of [['period','tier'],['tier','period']]){
      const values=new Set(family.map(m=>m.context[key]));
      el(key).parentElement.hidden=values.size===1;
      el(key).innerHTML=[...values].map(v=>family.some(m=>m.context[key]===v&&m.context[other]===shop.context[other])
        ?option(v,v):'<option disabled>'+safe(v)+' · Chưa có giá</option>').join('');
      el(key).value=shop.context[key];
    }
    const note=brandId==='bonchon'
      ?'Số miếng trong mỗi gói có thể khác nhau.'
      :'Combo chưa rõ thành phần chỉ hiện trong Bảng giá.';
    el('contextNote').innerHTML=link(shop.sources.stores,'Tra cửa hàng')+' · Mỗi bảng giá có giỏ riêng.<br>'+note;
  }
  el('menuScope').hidden=!!shop.context||!shop.scopeLabel;
  el('menuScope').textContent=shop.scopeLabel||'';
  if(!saved.has(shop.id)){
    saved.set(shop.id,{cart:{},sample:false,promo:false,choice:null,ranges:null,allowOther:true,preview:false});
  }
  state=saved.get(shop.id);
  persistCart();
  el('brand').innerHTML=`<b class="monogram">${safe(shop.id==='kfc'?'KFC':shop.brand[0])}</b><strong>${safe(shop.brand)}</strong>`;
  el('search').value='';
  filter='all';
  Pickers.sync();
  const usable=ComboMath.available(shop,dateUsed(),true);
  const active=usable.some(o=>o.kind==='fixed');
  el('notice').hidden=!stale();
  el('notice').innerHTML=stale()?`Giá lưu ngày ${day(shop.observed)} cần được kiểm tra lại. ${state.preview?'Đang dùng giá cũ, không áp dụng ưu đãi.':shop.offers.some(o=>o.kind==='fixed')?'<button data-do="preview">Thử với giá đã lưu</button>':''}`:'';
  el('order').hidden=!active;
  el('reference').hidden=active;
  el('info').innerHTML=source()+(menuSync.enabled
    ?'<br><button class="refreshMenus" data-do="syncMenus">Kiểm tra giá mới</button><small id="syncMessage" role="status"></small>':'');
  if(!active){
    el('reference').innerHTML=`<h1>${safe(shop.brand)}</h1><p>Chỉ xem giá tham khảo. Chưa đủ dữ liệu để tính combo.</p>${catalog()}`;
    return;
  }
  state.eligible=!state.preview&&usable.some(o=>o.kind==='promo');
  if(!state.eligible)state.promo=false;
  packMap=ComboMath.packOptions(usable);
  // Keep the first few examples varied. Every other SKU retains menu order.
  const featured=['mc_burger_big_mac','chicken',...riceMeals,'mc_khoai_tay_chien_size_vua','mc_coca_cola_150_kcal','nuggets','wings','fries','soda','tender','pepsi','zinger','burger','rice','pasta','tart'];
  const activeItems=new Set(usable.flatMap(o=>Object.keys(o.qty)));
  items=[...new Set([...featured,...Object.keys(shop.items)])].filter(k=>activeItems.has(k));
  el('filters').innerHTML=Object.entries(groups).filter(([k])=>k==='all'||items.some(id=>category(shop.items[id])===k)).map(([k,label])=>
    `<button data-filter="${k}">${icon(k)}${label}</button>`).join('');
  el('filters').scrollLeft=0;
  refresh();
  el('receipt').scrollTop=0;
}
function source(){
  return `${link(shop.sources.main,'Nguồn giá '+shop.brand)} · ${contextName()?safe(contextName()):shop.scope==='VN-public'?(shop.channel==='delivery'?'Web giao hàng · Chưa chọn địa chỉ':'Web Việt Nam · Chưa chọn chi nhánh'):'Hà Nội'} · ${day(shop.observed)}<br>Giá tham khảo, chưa gồm phí giao hàng. Kiểm tra giá tại chi nhánh trước khi gọi.`;
}
function catalog(){
  const labels={promo:'Ưu đãi',fixed:'Niêm yết',from:'Giá từ',unresolved:'Chưa rõ thành phần','per-person':'Mỗi người'};
  return `<p>${source()}</p><p>${safe(shop.note)}</p>`+shop.offers.flatMap(ComboMath.choices).map(o=>{
    const desc=Object.entries(o.qty).map(([id,n])=>n+' × '+name(id)).join(', ');
    const detail=[labels[o.kind],desc,o.condition&&safe(o.condition),o.maxPerOrder&&'Tối đa '+o.maxPerOrder,o.starts&&'Từ '+day(o.starts),o.ends&&'Đến '+day(o.ends)].filter(Boolean);
    return `<div class="entry">${pair(link(shop.sources[o.source],o.name),money(o.price))}<small>${detail.join(' · ')}</small></div>`;
  }).join('');
}
function row(k){
  const q=state.cart[k]||0, label=name(k), packs=packMap[k], first=packs?.[0];
  const deal=packs?.find(p=>p.size>first.size&&p.price*first.size<p.size*first.price);
  let detail=first?money(first.price)+(first.size>1?' / gói '+first.size:''):'Chỉ có trong combo';
  if(deal)detail+=`<span class="bulk">Gói ${deal.size} · ${money(deal.price)}</span>`;
  const toggle=(n,txt,sym)=>`<button class="${sym}" data-key="${k}" data-step="${n}" aria-label="${txt} ${label}" ${n>0&&count()>=100?'disabled':''}>${icon(sym)}</button>`;
  return `<div class="dish" id="dish-${k}">${food(symbol(shop.items[k]))}
    <div class="description"><div class="dishName">${label}</div><div class="price">${detail}</div></div>
    <div class="step ${q?'selected':''}">${q?toggle(-1,'Bớt','minus')+'<b>'+q+'</b>':''}${toggle(1,'Thêm','plus')}</div></div>`;
}
function list(){
  const query=plain(el('search').value.trim());
  el('filters').querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.filter===filter));
  const found=items.filter(k=>(filter==='all'||category(shop.items[k])===filter)&&plain(shop.items[k]).includes(query));
  el('list').innerHTML=found.map(row).join('')||'<div class="empty">Không tìm thấy món phù hợp.<br><button data-do="all">Xem tất cả món</button></div>';
}
function qtyBreakdown(k){
  const separate=result?.separate[k];
  if(!separate||separate.packs[0].size===1)return '';
  const amounts=new Map();
  separate.packs.forEach(p=>amounts.set(p.size,(amounts.get(p.size)||0)+1));
  return '<small>'+[...amounts].map(([q,n])=>q===1?n+' lẻ':(n===1?'':n+' × ')+'gói '+q).join(' + ').replace(/^g/,'G')+'</small>';
}
function orderLines(){
  const totals=new Map();
  for(const id of plan.order)totals.set(id,(totals.get(id)||0)+1);
  return [...totals].map(([i,n])=>({n,o:result.lines[i]}));
}
function allowed(k){
  const q=state.cart[k];
  return state.ranges?.[k]??{min:q,max:q};
}
const limitsLabel=r=>r.min===r.max?'Đúng '+r.min:r.min+'–'+r.max;
function cartPackGuide(k,quantity,exactPrice){
  const packs=packMap[k]||[];
  const packOnly=packs[0]?.size>1;
  const missing=result&&!exactPrice;
  if(!packOnly&&!missing)return '';
  const unit=shop.items[k].match(/\((miếng|cái|phần|ly|lon|chai)\)$/u)?.[1]||'phần';
  const labels=packOnly?[...new Set(packs.map(({size,price})=>
    'Gói '+size+' '+unit+' · '+money(price)))]:[];
  const packList=labels.length?`<p class="cartPackTitle">Gói bán riêng</p>
    <ul class="cartPackList" role="list">${labels.map(label=>'<li>'+label+'</li>').join('')}</ul>`:'';
  const note=missing
    ?(packs.length
      ?'Các gói bán riêng không ghép được đúng '+quantity+' '+unit+'. Vẫn có thể tìm combo hoặc mua thêm.'
      :'Menu chưa có giá bán riêng cho món này. Vẫn có thể tìm combo.')
    :'';
  return `<div class="cartPackGuide">${packList}${note?'<p class="cartPackNote">'+note+'</p>':''}</div>`;
}
function quantityRows(withPrices){
  return cartKeys().map(k=>{
    const q=state.cart[k], p=result?.separate[k];
    const control=(step,sym,action)=>`<button data-edit="${k}" data-step="${step}" aria-label="${action} ${name(k)} trong giỏ" ${step>0&&count()>=100?'disabled':''}>${icon(sym)}</button>`;
    return `<div class="cartItem">
      <div><span>${name(k)}</span>${withPrices?qtyBreakdown(k):''}
      ${state.ranges?.[k]?'<button class="limitTag" data-limit="'+k+'">'+limitsLabel(allowed(k))+' phần</button>':''}</div>
      <div class="miniStep">${control(-1,'minus','Bớt')}<b>${q}</b>${control(1,'plus','Thêm')}</div>
      ${withPrices?'<strong>'+(p?money(p.cost):'—')+'</strong>':''}
      ${withPrices?cartPackGuide(k,q,p):''}
    </div>`;
  }).join('');
}
function differences(p){
  return result.changes(p).map(({key,delta})=>delta<0
    ?shop.items[key]+' '+state.cart[key]+' → '+(state.cart[key]+delta)
    :'+'+delta+' '+shop.items[key]).join(' · ');
}
function alternatives(){
  const {exact,more,quote,suggestedTrade:trade,best}=result||{};
  const empty=!count();
  const canDrop=cartKeys().some(k=>allowed(k).min<state.cart[k]);
  const canAdd=state.allowOther||cartKeys().some(k=>!state.ranges?.[k]||allowed(k).max>state.cart[k]);
  const useMore=more&&best===more;
  const extra=useMore?more:quote;
  function choice(mode,title,p,hint=''){
    const changed=p&&differences(p);
    const lines=[changed,hint].filter(Boolean).map(s=>'<small>'+safe(s)+'</small>').join('');
    const contents=`<span>${title}${p&&p===best?' <em>Rẻ nhất đủ món</em>':''}${lines}</span>`;
    if(!p)return `<div class="way unavailable">${contents}</div>`;
    return `<button class="way" data-plan="${mode}" aria-pressed="${plan===p}">
      ${contents}<b>${money(p.cost)}</b></button>`;
  }
  let exactHint='',moreHint='',flexHint='';
  if(empty){
    exactHint='Giữ đúng món và số lượng bạn chọn.';
    moreHint='Tìm combo có thêm món với giá thấp hơn.';
    flexHint='Thêm món vào giỏ để đặt mức tối thiểu và tối đa.';
  }else if(!result){
    exactHint=moreHint='Chưa tính được giá cho giỏ này.';
    flexHint='Thử thu hẹp khoảng số lượng.';
  }else{
    if(!exact)exactHint='Không có cách ghép đúng số lượng này.';
    if(!extra){
      if(!canAdd)moreHint='Giới hạn hiện tại không cho phép thêm món.';
      else if(!exact)moreHint='Không có combo nào đủ món trong giới hạn.';
      else if(state.ranges&&!more)moreHint='Không có cách mua thêm trong giới hạn.';
      else moreHint='Thêm món không rẻ hơn gọi đúng số lượng.';
    }else if(exact&&quote&&!useMore){
      const diff=extra.cost-exact.cost;
      moreHint=diff?'Tốn thêm '+money(diff)+'.':'Bằng giá gọi đúng số lượng.';
    }
    if(!state.ranges)flexHint='Điều chỉnh số lượng';
    else if(!canDrop)flexHint='Mức tối thiểu đang giữ đủ mọi món.';
    else if(result.suggestionLimited)flexHint='Hãy thu hẹp giới hạn để so sánh.';
    else if(!trade&&result.trade)flexHint='Chưa có combo lợi hơn mà vẫn giữ từng loại món.';
    else if(!trade)flexHint=best?'Bớt món trong giới hạn này không giảm giá.':'Không có cách ghép nào trong giới hạn này.';
    else if(best)flexHint='Mua riêng phần còn lại · '+money(trade.retainedCost);
    else flexHint='Cần bớt món. Chọn nếu bạn đồng ý.';
  }
  const flex=trade||empty?choice('suggestedTrade','Linh hoạt',trade,flexHint):
    `<button class="way configure" data-do="limits" aria-expanded="false"><span>Linh hoạt<small>${flexHint}</small></span>${icon('down')}</button>`;
  return `<div class="alternatives" role="group" aria-label="Ba cách gọi món">
    ${choice('exact','Đúng nhu cầu',exact,exactHint)}
    ${choice(useMore?'more':'quote','Mua thêm',extra,moreHint)}
    ${flex}
    ${trade?'<button class="limitsBtn" data-do="limits" aria-expanded="false">'+icon('sliders')+'Sửa giới hạn số lượng</button>':''}
  </div>`;
}
function resetControl(){
  if(count())return icon('trash')+'Xóa giỏ';
  if(state.undo)return icon('undo')+'Hoàn tác';
  return '';
}
function resetCart(){
  if(state.undo){
    Object.assign(state,state.undo);
    delete state.undo;
  }else if(count()){
    const {cart,sample,choice,ranges,promo,allowOther}=state;
    state.undo={cart,sample,choice,ranges,promo,allowOther,budget:state.budget};
    delete state.budget;
    Object.assign(state,{cart:{},sample:false,choice:null,ranges:null,promo:false,allowOther:true});
  }
  refresh();
  el('receipt').scrollTop=0;
  if(!sheet.open)(mobile.matches?el('dockReset'):el('receipt').querySelector('[data-do="reset"]'))?.focus({preventScroll:true});
  if(sheet.open){
    sheet.scrollTop=0;
    sheet.querySelector('[data-do="reset"]')?.focus({preventScroll:true});
  }
}
function planSaving(){
  if(!plan)return null;
  if(plan.dropped)return plan.dealSaving;
  return result.singles===null?null:result.singles-plan.cost;
}
function switchToMenu(menu){
  if(shop.id===menu.id)return;
  el('shop').value=menu.context?.family||menu.id;
  if(menu.context)lastMenu.set(menu.context.family,menu.id);
  choose();
}
function shareButton(){
  return '<button type="button" data-do="share" class="shareOrder" title="Chia sẻ giỏ" aria-label="Chia sẻ giỏ">'+icon('share')+'</button>';
}
async function shareOrder(button){
  if(!count())return;
  // Share the selected order, including any accepted extras or reductions.
  const qty=Object.create(null);
  if(plan)for(const {n,o} of orderLines()){
    for(const [k,q] of Object.entries(o.qty))qty[k]=(qty[k]||0)+q*n;
  }
  const actual=plan&&Object.values(qty).reduce((a,b)=>a+b,0)<=100;
  const link=new URL(location.pathname,location.href);
  link.hash=CartStorage.orderHash(shop.id,actual?qty:state.cart);
  const title='ComboPick · '+shop.brand;
  const text=[title,contextName(),actual&&money(plan.cost),actual&&planSaving()>0&&'Tiết kiệm '+money(planSaving()),
    state.promo&&'Cần xác nhận ưu đãi tại quán',state.preview&&'Giá đã lưu'].filter(Boolean).join(' · ');
  if(navigator.share){
    try{await navigator.share({title,text,url:link.href});return}
    catch(error){if(error.name==='AbortError')return}
  }
  try{
    await navigator.clipboard.writeText(link.href);
    button.innerHTML=icon('check')+'<span role="status">Đã sao chép liên kết</span>';
    setTimeout(()=>button.innerHTML=icon('share'),2200);
  }catch{
    openView('link','Chia sẻ giỏ','<label> Sao chép liên kết<input id="orderLink" readonly></label>');
    el('orderLink').value=link.href;
    el('orderLink').select();
  }
}
function previewOrder(){
  if(!location.hash.startsWith('#order='))return;
  const order=CartStorage.readOrder(location.hash,menus);
  // Consume the link once so refreshing after editing doesn't reopen the preview.
  try{history.replaceState(history.state,'',location.href.split('#')[0])}catch{}
  if(!order){
    openView('shared','Giỏ được chia sẻ','<p>Liên kết không hợp lệ hoặc món không còn trong thực đơn.</p>');
    return;
  }
  const {menu,cart}=order;
  const date=today();
  const eligible=new Set(ComboMath.available(menu,date).flatMap(o=>Object.keys(o.qty)));
  const active=Object.keys(cart).every(k=>eligible.has(k));
  let price;
  if(active){
    try{price=ComboMath.priceBasket(menu,cart,date).exact?.cost}catch{}
  }
  const replace=Object.keys(saved.get(menu.id)?.cart||{}).length>0;
  openView('shared','Giỏ được chia sẻ',`
    <h3>${safe(menu.brand)}</h3><small>${safe(menuContext(menu))}</small>
    ${Object.entries(cart).map(([k,n])=>pair(safe(menu.items[k]),'× '+n)).join('')}
    ${price?pair('Giá hiện tại',money(price),'total'):''}
    <p>${!active?'Một số món chưa có giá hiện hành. Kiểm tra lại thực đơn trước khi mở giỏ.':
      price?'Giá có thể thay đổi theo chi nhánh. Chưa tính ưu đãi tại quán.':'Chưa có giá cho đúng số lượng này. Bạn có thể chỉnh món trong giỏ.'}</p>
    ${active?'<button class="primary" id="acceptOrder">'+(replace?'Thay giỏ '+safe(menu.brand)+' hiện tại':'Mở giỏ này')+'</button>':''}`);
  if(active)el('acceptOrder').onclick=()=>{
    switchToMenu(menu);
    delete state.undo;
    delete state.budget;
    Object.assign(state,{cart,choice:'exact',sample:false,ranges:null,allowOther:true,promo:false,preview:false});
    showSelectedCart();
  };
}
function receipt(){
  const title=`<div class="head"><h2>${icon('bag')}Giỏ của bạn</h2>${state.sample?'<span class="sample">Giỏ mẫu</span>':''}
    ${count()?shareButton():''}
    ${resetControl()?'<button data-do="reset" class="clearCart">'+resetControl()+'</button>':''}</div>${shop.context?'<small class="cartContext">'+safe(contextName())+'</small>':''}`;
  if(!count())return title+`<div class="emptyCart">${state.undo?'Đã xóa giỏ.':'Chọn món để so sánh giá.'}
    ${shop.example?'<button data-do="sample">Dùng giỏ mẫu</button>':''}</div>${alternatives()}`;
  const promo=state.eligible?`<label class="promo"><input type="checkbox" data-promo ${state.promo?'checked':''}>Ưu đãi tại quán</label>`:'';
  const tools=`<div class="basketTools">
    <button class="compare" data-do="compare">${icon('sliders')}So sánh số lượng</button>${promo}</div>
    ${state.promo?'<small>Chỉ bật khi quán xác nhận còn ưu đãi và cho phép dùng chung hoặc lặp lại.</small>':''}`;
  let html=title+quantityRows(true)+tools+'<div class="tear"></div>';
  if(!result)return html+'<p>'+safe(state.error)+'</p>'+alternatives();
  const {singles}=result;
  const saving=planSaving();
  html+=pair(plan?.dropped?'Mua riêng giỏ ban đầu':'Giá riêng của giỏ',singles===null?'Chưa có giá':money(singles),'separate');
  if(singles===null&&!plan?.dropped)html+='<small>Chưa thể so sánh tiền tiết kiệm vì có món thiếu giá riêng cho đúng số lượng.</small>';
  html+=alternatives();
  if(!plan)html+='<p>'+(result.suggestedTrade?'Chỉ có phương án bớt món. Chọn Linh hoạt nếu bạn đồng ý.':'Thử đổi số lượng hoặc giới hạn để tìm cách gọi phù hợp.')+'</p>';
  else {
    html+=pair('Tổng đề xuất',money(plan.cost),'total');
    if(saving>0)html+=pair(icon('ticket')+(plan.dropped?'Tiết kiệm từ combo':'Tiết kiệm'),money(saving),'saved');
    else if(saving===0)html+='<p class="same">Bằng giá mua riêng giỏ gốc.</p>';
    else if(saving<0)html+='<p class="same">Cao hơn mua riêng giỏ gốc '+money(-saving)+'.</p>';
    const order=orderLines();
    html+=`<div class="summary" role="group" aria-label="Cách gọi">${order.map(({n,o})=>pair(n+' × '+safe(o.name),money(o.price*n))).join('')}</div>`;
  }
  html+='<p class="source">'+source()+'</p>';
  if(plan)html+=`<div class="openSlip">
    <div class="slipAmount"><b>${money(plan.cost)}</b>
    <small>${saving>0?'Tiết kiệm '+money(saving):'Tổng đề xuất'}</small></div>
    <button data-do="show" aria-label="Xem phiếu gọi món" class="primary">${icon('receipt')}<span>Xem phiếu<span class="fullLabel"> gọi món</span></span></button></div>`;
  return html;
}
function pricing(){
  return {promos:state.promo,ranges:state.ranges,allowOther:state.allowOther};
}
function refresh(focusKey,step){
  persistCart();
  result=plan=null;
  if(count()){
    try{
      result=ComboMath.priceBasket(shop,state.cart,dateUsed(),pricing());
      plan=result[state.choice]||result.best;
    }catch(err){state.error=err.message}
  }
  if(focusKey){
    // Only the edited row changes, except at the basket limit.
    el('dish-'+focusKey).outerHTML=row(focusKey);
    if(count()>=99)el('list').querySelectorAll('.plus').forEach(button=>button.disabled=count()>=100);
  }else list();
  const saving=planSaving();
  const total=plan?money(plan.cost):count()?'Chưa có giá':'0 ₫';
  const note=plan?.dropped?(plan.extra?'Đổi món':'Bớt '+plan.dropped+' phần'):plan?.extra?'+'+plan.extra+' phần':'';
  const message=saving>0?'Tiết kiệm '+money(saving):count()?'Tổng đề xuất':'Thêm món để bắt đầu';
  const removed=state.undo&&Object.values(state.undo.cart).reduce((sum,n)=>sum+n,0);
  const cleared=removed?'Đã xóa '+removed+' phần':'';
  el('cartCount').hidden=!state.sample;
  el('dockTotal').innerHTML=removed?cleared:
    `<b>${total}</b>${note?'<em>'+note+'</em>':''}<small>${message}</small>`;
  const reset=el('dockReset');
  reset.hidden=!count()&&!removed;
  reset.classList.toggle('undo',!!removed);
  reset.innerHTML=removed?resetControl():icon('trash');
  reset.setAttribute('aria-label',removed?'Hoàn tác':'Xóa giỏ');
  el('openCart').hidden=!!removed;
  el('openCart').innerHTML=icon('bag')+'Xem giỏ'+(count()?' · '+count():'');
  el('status').textContent=removed?cleared+'. Có thể hoàn tác.':count()+' phần. '+total+'. '+message+(note?'. '+note:'');
  el('receipt').innerHTML=receipt();
  if(sheet.open&&view==='basket')basketView();
  if(focusKey){
    const dish=el('dish-'+focusKey);
    (dish?.querySelector('[data-step="'+step+'"]:enabled')||dish?.querySelector('button:enabled'))?.focus({preventScroll:true});
  }
}
let stopBudgetEditing=()=>{};
function openView(key,title,html){
  stopBudgetEditing();
  if(!sheet.open)leaveLimits(false);
  const oldPosition=sheet.open&&view===key?sheet.scrollTop:0;
  view=key;
  drawer.setView(key,mobile.matches);
  el('sheetTitle').textContent=title;
  sheet.querySelector('.sheetTop .shareOrder')?.remove();
  if(key==='basket'&&count())el('sheetTitle').insertAdjacentHTML('afterend',shareButton());
  el('body').innerHTML=html;
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=oldPosition;
  sheet.querySelector('[autofocus]').focus({preventScroll:true});
}
function basketView(){
  openView('basket',state.sample?'Giỏ mẫu':'Giỏ của bạn',receipt());
}
function showOrder(){
  const orders=orderLines();
  const details=({n,o})=>{
    const parts=Object.entries(o.qty).map(([k,q])=>q*n+' × '+shop.items[k]);
    if(parts[0]===n+' × '+o.name&&parts.length===1)parts.pop();
    if(o.kind==='promo')parts.push('Ưu đãi');
    return parts.join(' · ');
  };
  const changes=differences(plan);
  orderText=[shop.brand,contextName(),...orders.flatMap(line=>[line.n+' × '+line.o.name+' — '+money(line.n*line.o.price),details(line)]),
    changes&&'So với giỏ gốc · '+changes,'Tổng đề xuất '+money(plan.cost),'Giá tham khảo ngày '+day(shop.observed)].filter(Boolean).join('\n');
  openView('show','Phiếu gọi món',`<div class="paper"><h3>${safe(shop.brand)} · Cách gọi</h3>${contextName()?'<small>'+safe(contextName())+'</small>':''}
    ${orders.map(({n,o})=>`<div class="entry">${pair(n+' × '+safe(o.name),money(n*o.price))}
    <small>${safe(details({n,o}))}</small></div>`).join('')}
    ${pair('Tổng đề xuất',money(plan.cost),'total')}
    ${changes?'<p>So với giỏ gốc · '+safe(changes)+'</p>':''}
    ${planSaving()>0?pair(plan.dropped?'Tiết kiệm từ combo':'Tiết kiệm',money(planSaving()),'saved'):''}
    ${state.preview?'<p>Đang dùng giá cũ.</p>':''}
    <button class="primary" data-do="copy">${icon('copy')}Sao chép phiếu</button></div>
    <div class="slipEdit"><h3>Chỉnh số lượng mong muốn</h3>${quantityRows(false)}</div>
    ${alternatives()}<p class="source">${source()}</p>`);
}
function choicesBetween(min,max,value){
  return Array.from({length:max-min+1},(_,i)=>'<option'+(i+min===value?' selected':'')+'>'+(i+min)+'</option>').join('');
}
// Only the active receipt owns an editor. Keep the other two plans in view.
function editLimits(k,blocked=false){
  if(!sheet.open&&mobile.matches)basketView();
  const root=sheet.open?sheet:el('receipt');
  const toggle=root.querySelector('[data-do="limits"]');
  if(!toggle)return;
  const current=el('limitEditor');
  if(current&&toggle.getAttribute('aria-expanded')==='true'&&!k){
    leaveLimits();
    return;
  }
  if(!current){
    toggle.setAttribute('aria-expanded','true');
    toggle.setAttribute('aria-controls','limitEditor');
    toggle.insertAdjacentHTML('afterend',`<section id="limitEditor" aria-label="Giới hạn số lượng">
      <p class="boundary" hidden></p>
      <p>Chỉ đặt giới hạn cho món cần chỉnh. Đặt 0 để xem giá khi bỏ món trong “So sánh số lượng”. Gợi ý luôn giữ ít nhất 1 phần mỗi món. Chọn — để bỏ giới hạn.</p>
      <div class="limitGrid"><b>Món đã chọn</b><b>Tối thiểu</b><b>Tối đa</b>
      ${cartKeys().map(id=>{
        const q=state.cart[id],limits=state.ranges?.[id];
        const blank='<option value="">—</option>';
        return `<span>${name(id)}<small>Muốn ${q} phần</small></span>
          <select data-bound="${id}" aria-label="Tối thiểu ${name(id)}" id="low-${id}">${blank}${choicesBetween(0,q,limits?.min)}</select>
          <select data-bound="${id}" aria-label="Tối đa ${name(id)}" id="high-${id}">${blank}${choicesBetween(q,100,limits?.max)}</select>`;
      }).join('')}</div>
      <label class="promo"><input type="checkbox" id="outside" ${state.allowOther?'checked':''}>Cho phép combo có thêm món ngoài giỏ</label>
      <div class="limitActions">
        <button data-do="cancelLimits">Hủy</button>
        ${state.ranges?'<button data-do="auto">Xóa giới hạn</button>':''}
        <button class="primary" data-do="apply">Áp dụng</button>
      </div></section>`);
    updateOutside();
  }
  const editor=el('limitEditor');
  if(blocked){
    const notice=editor.querySelector('.boundary');
    notice.hidden=false;
    notice.textContent=shop.items[k]+' đang giới hạn ở '+limitsLabel(allowed(k))+' phần. Hãy đổi giới hạn trước khi chỉnh số lượng.';
  }
  if(k)Pickers.field(el('low-'+k)).focus({preventScroll:true});
  const scroller=sheet.open?sheet:el('receipt');
  const anchor=k&&editor.offsetHeight>scroller.clientHeight-170?Pickers.field(el('low-'+k)):toggle;
  const top=sheet.open?sheet.querySelector('.sheetTop').offsetHeight+8:10;
  scroller.scrollTop+=anchor.getBoundingClientRect().top-scroller.getBoundingClientRect().top-top;
}
function updateOutside(){
  Pickers.sync();
  el('outside').parentElement.hidden=!cartKeys().some(k=>el('low-'+k).value!=='');
}
function leaveLimits(restoreFocus=true){
  const editor=el('limitEditor');
  if(!editor)return;
  const toggle=editor.previousElementSibling;
  toggle.setAttribute('aria-expanded','false');
  toggle.removeAttribute('aria-controls');
  editor.remove();
  if(!restoreFocus)return;
  toggle.focus({preventScroll:true});
  toggle.scrollIntoView({block:'nearest'});
}
function saveLimits(auto){
  const marked=auto?[]:cartKeys().filter(k=>el('low-'+k).value!=='');
  delete state.budget;
  state.ranges=marked.length?Object.fromEntries(marked.map(k=>[k,{min:+el('low-'+k).value,max:+el('high-'+k).value}])):null;
  state.allowOther=!state.ranges||el('outside').checked;
  state.choice=null;
  refresh();
  if(view==='show'){
    if(plan)showOrder();
    else if(mobile.matches)basketView();
    else sheet.close();
  }
  const root=sheet.open?sheet:el('receipt');
  const control=root.querySelector('[data-do="limits"]');
  control?.focus({preventScroll:true});
  const group=root.querySelector('.alternatives');
  if(group)root.scrollTop+=group.getBoundingClientRect().top-root.getBoundingClientRect().top-
    (sheet.open?sheet.querySelector('.sheetTop').offsetHeight+12:16);
}
function changeQuantity(k,step,inline){
  const next=(state.cart[k]||0)+step;
  if(step>0&&count()>=100)return;
  if(state.ranges?.[k]&&state.cart[k]&&(next<allowed(k).min||next>allowed(k).max)){
    editLimits(k,true);
    return;
  }
  delete state.undo;
  delete state.budget;
  if(next===0){
    delete state.cart[k];
    if(state.ranges)delete state.ranges[k];
    if(!Object.keys(state.ranges||{}).length){state.ranges=null;state.allowOther=true}
  }else state.cart[k]=next;
  state.sample=false;
  state.choice=null;
  refresh(inline?null:k,step);
  if(inline){
    if(view==='show'){
      if(plan)showOrder();
      else if(mobile.matches)basketView();
      else sheet.close();
    }
    const root=sheet.open?sheet:el('receipt');
    const first=root.querySelector('[data-edit]:enabled, [data-do="sample"]');
    (root.querySelector('[data-edit="'+k+'"][data-step="'+step+'"]:enabled')||first)?.focus({preventScroll:true});
  }
}
let budgetIdeas=[], budgetRequest;
function setupBudgetPreferences(onChange){
  const picker=el('budgetFavorites');
  const query=el('favoriteQuery');
  const list=el('favoriteOptions');
  const eligible=new Set(ComboMath.available(shop,dateUsed()).flatMap(o=>Object.keys(o.qty)));
  const choices=items.filter(k=>eligible.has(k));
  const selected={};
  for(const mode of ['favorites','excluded']){
    selected[mode]=new Set((state.budget?.[mode]||[]).filter(k=>eligible.has(k)));
  }
  let mode='favorites';
  picker.hidden=!choices.length;
  function renderList(){
    const term=plain(query.value.trim());
    const found=choices.filter(k=>plain(shop.items[k]).includes(term));
    list.innerHTML=found.map(k=>`<label><input type="checkbox" value="${k}" ${selected[mode].has(k)?'checked':''}>
      ${name(k)}</label>`).join('')||'<small>Không tìm thấy món.</small>';
    for(const button of picker.querySelectorAll('[data-pref]')){
      button.setAttribute('aria-pressed',button.dataset.pref===mode);
    }
    el('prefHint').textContent=mode==='favorites'?'Mỗi món đã chọn sẽ có ít nhất một phần.':
      'Bỏ cả combo có món này. Chọn từng cỡ hoặc loại muốn bỏ.';
  }
  function renderChoices(){
    const chips=[];
    for(const key of ['favorites','excluded']){
      const prefix=key==='favorites'?'Có':'Bỏ';
      for(const k of selected[key]){
        chips.push(`<button type="button" data-favorite="${k}" data-mode="${key}" aria-label="Xóa lựa chọn ${prefix} ${name(k)}">${prefix} · ${name(k)} ${icon('close')}</button>`);
      }
    }
    el('chosenFavorites').innerHTML=chips.join('');
    onChange();
  }
  picker.querySelectorAll('[data-pref]').forEach(button=>{
    button.onclick=()=>{
      mode=button.dataset.pref;
      query.value='';
      renderList();
      list.scrollTop=0;
    };
  });
  query.oninput=renderList;
  query.onkeydown=e=>{
    if(e.key==='Enter')e.preventDefault();
  };
  list.onchange=e=>{
    const k=e.target.value;
    selected.favorites.delete(k);
    selected.excluded.delete(k);
    if(e.target.checked)selected[mode].add(k);
    renderChoices();
  };
  el('chosenFavorites').onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    selected[button.dataset.mode].delete(button.dataset.favorite);
    renderList();
    renderChoices();
    picker.querySelector('summary').focus({preventScroll:true});
  };
  renderList();
  renderChoices();
  return selected;
}
// Mobile keyboards can pan the visible area without resizing the layout.
function setupAmountFocus(input){
  const viewport=window.visualViewport;
  input.onfocus=()=>{
    if(!mobile.matches)return;
    stopBudgetEditing();
    const previous=sheet.scrollTop;
    const initialHeight=viewport?.height;
    let shrunk=false;
    sheet.classList.add('editingAmount');
    const extra=input.id==='extraInput';
    sheet.classList.toggle('editingExtra',extra);
    sheet.scrollTop=0;
    function fit(){
      if(!viewport)return;
      if(viewport.height<initialHeight-100)shrunk=true;
      // Android Back can dismiss the keyboard while leaving the field focused.
      if(shrunk&&viewport.height>=initialHeight-20){
        input.blur();
        return;
      }
      sheet.style.setProperty('--visibleHeight',viewport.height+'px');
      sheet.style.setProperty('--visibleTop',viewport.offsetTop+'px');
    }
    function finish(){
      viewport?.removeEventListener('resize',fit);
      viewport?.removeEventListener('scroll',fit);
      sheet.removeEventListener('click',dismiss);
      sheet.classList.remove('editingAmount','editingExtra');
      sheet.style.removeProperty('--visibleHeight');
      sheet.style.removeProperty('--visibleTop');
      sheet.scrollTop=previous;
      stopBudgetEditing=()=>{};
    }
    function dismiss(event){
      if(event.target.closest('.budgetAmount,label[for="budgetInput"]'))return;
      input.blur();
      finish();
    }
    stopBudgetEditing=finish;
    fit();
    if(extra)el('extraPanel').scrollIntoView({block:'start'});
    viewport?.addEventListener('resize',fit);
    viewport?.addEventListener('scroll',fit);
    sheet.addEventListener('click',dismiss);
    // Avoid moving the tapped preset between pointer-down and click.
    input.onblur=()=>requestAnimationFrame(()=>{
      if(stopBudgetEditing===finish)finish();
    });
  };
}
function readMoney(input){
  const digits=input.value.replace(/[.,\s]/g,'');
  const valid=/^[0-9]{1,9}$/.test(digits)&&Number(digits)>0;
  input.setCustomValidity(valid?'':'Nhập số tiền từ 1 đến 999.999.999 ₫.');
  if(!valid)return 0;
  const formatted=Number(digits).toLocaleString('vi-VN');
  if(input.value!==formatted){
    let remaining=input.value.slice(input.selectionStart).replace(/\D/g,'').length;
    input.value=formatted;
    let pos=formatted.length;
    while(remaining&&pos)if(formatted[--pos]!=='.')remaining--;
    input.setSelectionRange(pos,pos);
  }
  return Number(digits);
}
function budgetView(){
  let people=state.budget?.people??1;
  const perPerson=total=>(total%people?'≈ ':'')+money(Math.round(total/people))+'/người';
  let budgetAmount=state.budget?.amount??0;
  let extra=state.budget?.extra??Math.floor(budgetAmount*(state.budget?.percent??0)/100);
  const quick=BudgetSearch.quickExtras(budgetAmount);
  const mode=extra===0?'none':extra===quick[0]?'low':extra===quick[1]?'high':'custom';
  const context=[contextName(),state.preview?'Giá đã lưu':''].filter(Boolean).map(safe).join(' · ');
  openView('budget','Gợi ý theo ngân sách',`
    <form id="budgetForm">
      <div class="amountPanel">
        <label for="budgetInput">Tổng ngân sách<small id="budgetBrand"> · ${safe(shop.brand)}</small></label>
        <button id="doneAmount" type="button">Xong</button>
        <div class="budgetAmount"><input id="budgetInput" inputmode="numeric" enterkeyhint="done" autocomplete="off"
          placeholder="100.000" required value="${budgetAmount?budgetAmount.toLocaleString('vi-VN'):''}" aria-label="Ngân sách (đồng)"><b>₫</b></div>
        <div class="budgetPresets">${[50000,100000,200000].map(n=>
          '<button type="button" data-amount="'+n+'">'+money(n)+'</button>').join('')}</div>
      </div>
      <div class="peopleRow">
        <div><b>Số người</b><small id="personShare" aria-live="polite"></small></div>
        <div class="miniStep">
          <button type="button" data-people="-1" aria-label="Bớt người">${icon('minus')}</button>
          <b id="personCount" aria-live="polite"></b>
          <button type="button" data-people="1" aria-label="Thêm người">${icon('plus')}</button>
        </div>
      </div>
      <label class="budgetCart">Mỗi người ít nhất 1 đồ uống
        <input type="checkbox" id="groupDrinks" role="switch" ${state.budget?.drinks?'checked':''}></label>
      <div id="extraPanel">
        <fieldset><legend>Có thể chi thêm <output id="budgetCap" aria-live="polite"></output></legend>
          ${['none','low','high','custom'].map((key,i)=>`<label><input type="radio" name="over" value="${key}" ${mode===key?'checked':''}>
            <span>${['Không','','','Khác'][i]}</span></label>`).join('')}
        </fieldset>
        <div id="customExtra" class="budgetAmount" hidden>
          <input type="text" id="extraInput" inputmode="numeric" autocomplete="off" enterkeyhint="done"
            aria-label="Số tiền chi thêm (đồng)" placeholder="Nhập số tiền chi thêm" required disabled
            value="${mode==='custom'?extra.toLocaleString('vi-VN'):''}"><b>₫</b>
          <button type="button" id="doneExtra">Xong</button>
        </div>
      </div>
      <label class="budgetScope">
        <input id="budgetScope" type="checkbox" autocomplete="off">
        Tìm ở tất cả nhà hàng
      </label>
      <small id="budgetContext">${context}</small>
      ${count()?`<label class="budgetCart">Giữ các món trong giỏ (${count()} phần)
        <input type="checkbox" id="keepBudgetCart" role="switch" autocomplete="off"></label>`:''}
      <details id="budgetFavorites">
        <summary>Món yêu thích &amp; món cần tránh${icon('down')}</summary>
        <div class="prefModes">
          <button type="button" data-pref="favorites">Phải có</button>
          <button type="button" data-pref="excluded">Loại trừ</button>
        </div>
        <small id="prefHint"></small>
        <input type="search" id="favoriteQuery" placeholder="Tìm món…" aria-label="Tìm món" autocomplete="off">
        <div id="favoriteOptions"></div>
      </details>
      <div id="chosenFavorites"></div>
      <small id="budgetHint"></small>
      <button class="primary">Tìm gợi ý</button>
    </form>
    <div id="budgetResults" aria-live="polite"></div>`);
  const form=el('budgetForm'), input=el('budgetInput'), output=el('budgetResults');
  const scope=el('budgetScope');
  const allBrands=()=>scope.checked;
  let revision=0;
  const extraInput=el('extraInput');
  const over=form.elements.over;
  setupAmountFocus(input);
  setupAmountFocus(extraInput);
  el('doneExtra').onclick=()=>extraInput.blur();
  const keepCart=el('keepBudgetCart');
  const drinksInput=el('groupDrinks');
  const hasDrinks=ComboMath.available(shop,dateUsed()).some(o=>
    Object.keys(o.qty).some(k=>BudgetSearch.profile(shop.items[k]).drink));
  if(!hasDrinks){
    drinksInput.checked=false;
    drinksInput.closest('label').hidden=true;
  }
  const {favorites,excluded}=setupBudgetPreferences(update);
  function update(){
    revision++;
    budgetIdeas=[];
    output.replaceChildren();
    budgetAmount=readMoney(input);
    const [low,high]=BudgetSearch.quickExtras(budgetAmount||100000);
    for(const [i,amount] of [[1,low],[2,high]]){
      over[i].nextElementSibling.textContent='+'+(amount>=1000000?(amount/1000000).toLocaleString('vi-VN')+' tr':amount/1000+'k');
    }
    const custom=over.value==='custom';
    el('customExtra').hidden=extraInput.disabled=!custom;
    extra=custom?readMoney(extraInput):over.value==='low'?low:over.value==='high'?high:0;
    el('budgetCap').textContent=budgetAmount?'Tối đa '+money(budgetAmount+extra):'';
    el('personCount').textContent=people;
    el('personShare').textContent=budgetAmount&&people>1?perPerson(budgetAmount):'';
    form.querySelector('[data-people="-1"]').disabled=people===1;
    form.querySelector('[data-people="1"]').disabled=people===12;
    const hint=allBrands()
      ?(keepCart?.checked||el('chosenFavorites').childElementCount
        ?'Không áp dụng món đã chọn hoặc loại trừ tại '+shop.brand+'.'
        :'Mỗi gợi ý từ một quán.')
      :keepCart?.checked
      ?'Giữ '+cartKeys().map(k=>state.cart[k]+' × '+shop.items[k]).join(', ')+'.'
      :count()?'Chọn gợi ý sẽ thay giỏ hiện tại.':'Tìm tối đa 5 cách gọi gần ngân sách.';
    el('budgetHint').textContent=hint;
  }
  async function search(scroll=true){
    if(!scroll&&!form.checkValidity())return;
    if(!form.reportValidity())return;
    if(scroll)el('budgetFavorites').open=false;
    input.blur();
    extraInput.blur();
    stopBudgetEditing();
    const request=++revision;
    const all=allBrands();
    const keep=!all&&keepCart?.checked;
    const base=keep?{...state.cart}:{};
    const cart={...base};
    if(!all)for(const k of favorites)cart[k]??=1;
    const target=budgetAmount;
    try{
      const drinks=drinksInput.checked;
      budgetRequest={base,favorites:all?[]:[...favorites],excluded:all?[]:[...excluded],amount:target,extra,people,drinks};
      if(keep&&!state.allowOther&&[...favorites].some(k=>!base[k])){
        output.textContent='Giới hạn giỏ không cho thêm món mới. Bỏ chọn món yêu thích ngoài giỏ hoặc tắt giữ món.';
        return;
      }
      const options={...(keep?pricing():{}),cart,category,people,drinks,excluded:budgetRequest.excluded};
      if([...excluded].some(k=>cart[k])){
        output.textContent='Có món trong giỏ bị loại trừ. Bỏ loại trừ món đó hoặc tắt giữ món trong giỏ.';
        return;
      }
      if(all){
        budgetIdeas=[];
        output.textContent='Đang so sánh các nhà hàng…';
        const active=()=>request===revision&&form.isConnected&&sheet.open;
        const candidates=Array.from(el('shop').options,o=>preferredMenu(o.value));
        const rows=await BudgetSearch.across(candidates,today(),target,{extra},options,active);
        if(!active())return;
        budgetIdeas=rows;
        output.replaceChildren();
      }else budgetIdeas=BudgetSearch.suggest(shop,dateUsed(),target,{extra},options);
      if(!budgetIdeas.length&&(all||people>1||drinks||excluded.size)){
        output.textContent='Chưa tìm được cách gọi cho '+people+' người'+(drinks?' với đủ '+people+' đồ uống':'')+'. Thử tăng ngân sách hoặc đổi lựa chọn.';
        return;
      }
      if(!budgetIdeas.length&&Object.keys(cart).length){
        const minimum=ComboMath.priceBasket(shop,cart,dateUsed(),options).best;
        output.textContent=minimum&&minimum.cost>target+extra
          ?'Cần ít nhất '+money(minimum.cost)+' để gọi đủ món. Thử tăng ngân sách hoặc bớt món.'
          :'Chưa tìm được cách gọi đủ món. Thử đổi món hoặc chỉnh giới hạn.';
        return;
      }
    }catch(error){
      if(request!==revision)return;
      output.textContent=error.message;
      return;
    }finally{
      if(request===revision&&scroll&&output.textContent)output.scrollIntoView({block:'nearest'});
    }
    if(!budgetIdeas.length){
      output.textContent='Chưa tìm được món phù hợp. Thử tăng ngân sách.';
      return;
    }
    output.innerHTML=`<div class="ideaHeading"><h3>${budgetIdeas.length} gợi ý · ${people} người</h3>
      <button type="button" id="editBudget">Chỉnh sửa</button></div>
      <small>Ngân sách ${money(target)}${extra?' · Tối đa '+money(target+extra):''}${people>1?' · Khẩu phần ước tính':''}</small>`+budgetIdeas.map((idea,i)=>{
      const menu=idea.menu||shop;
      const existing=saved.get(menu.id)?.cart||{};
      const selected=Object.keys(existing).length===Object.keys(idea.qty).length&&Object.keys(existing).every(k=>existing[k]===idea.qty[k]);
      const action=selected?'Đang trong giỏ':keep?'Cập nhật giỏ':Object.keys(existing).length?'Thay giỏ '+(all?safe(menu.brand):'hiện tại'):'Chọn vào giỏ';
      const diff=idea.cost-target;
      const delta=diff===0?'Vừa đủ':(diff>0?'Vượt ':'Còn ')+money(Math.abs(diff));
      const lines=new Map();
      for(const offer of idea.order)lines.set(offer,(lines.get(offer)||0)+1);
      const names=[...lines].map(([offer,n])=>(n>1?n+' × ':'')+safe(offer.name)).join(' + ');
      const parts=Object.entries(idea.qty).map(([k,n])=>n+' × '+safe(menu.items[k])).join(' · ');
      return `<button class="budgetIdea" data-idea="${i}">
        ${all?'<span class="ideaBrand"><b class="monogram" aria-hidden="true">'+safe(menu.id==='kfc'?'KFC':menu.brand[0])+'</b>'+safe(menu.brand)+'</span>'+(menuContext(menu)?'<small>'+safe(menuContext(menu))+'</small>':''):''}
        <span class="ideaLabel">${idea.label}${people>1?' · '+perPerson(idea.cost):''}</span>
        <span class="budgetPrice"><b>${money(idea.cost)}</b><em class="${diff>0?'over':''}">${delta}</em></span>
        <span>${names}</span>
        ${idea.order.some(o=>Object.keys(o.qty).length>1)?'<small>'+parts+'</small>':''}
        ${idea.savings>0?'<small class="ideaSavings">Tiết kiệm '+money(idea.savings)+' so với gọi riêng</small>':''}
        <span class="budgetChoose">${action} ${icon(selected?'check':'right')}</span>
      </button>`;
    }).join('');
    el('editBudget').onclick=()=>{
      sheet.scrollTop=0;
      if(!mobile.matches)input.focus({preventScroll:true});
    };
    if(scroll)sheet.scrollTop=output.offsetTop-sheet.querySelector('.sheetTop').offsetHeight-12;
  }
  scope.onchange=()=>{
    const all=allBrands();
    form.querySelector('.primary').textContent=all?'So sánh nhà hàng':'Tìm gợi ý';
    el('budgetContext').hidden=all;
    el('budgetBrand').hidden=all;
    el('budgetFavorites').hidden=all;
    el('chosenFavorites').hidden=all;
    if(keepCart)keepCart.closest('label').hidden=all;
    drinksInput.closest('label').hidden=!all&&!hasDrinks;
    if(!all&&!hasDrinks)drinksInput.checked=false;
    update();
    if(budgetAmount)search(false);
  };
  input.oninput=extraInput.oninput=update;
  form.onchange=e=>{
    if(e.target.name==='over'||e.target===keepCart||e.target===drinksInput){
      update();
      if(e.target.name==='over'&&over.value==='custom'){
        extraInput.focus({preventScroll:true});
        return;
      }
      if(budgetAmount)search(false);
    }
  };
  form.onclick=e=>{
    const step=e.target.closest('[data-people]');
    if(step){
      people=Math.min(12,Math.max(1,people+Number(step.dataset.people)));
      update();
      return;
    }
    if(!e.target.dataset.amount)return;
    input.value=e.target.dataset.amount;
    update();
    search(false);
  };
  form.onsubmit=e=>{e.preventDefault();search()};
  update();
  if(budgetAmount)search(false);
  else if(!mobile.matches)input.focus({preventScroll:true});
}
function chooseBudgetIdea(index){
  const idea=budgetIdeas[index];
  if(!idea)return;
  if(idea.menu){
    switchToMenu(idea.menu);
    state.preview=false;
  }
  delete state.undo;
  if(!Object.keys(budgetRequest.base).length){
    state.ranges=null;
    state.allowOther=true;
    state.promo=false;
  }
  state.budget=budgetRequest;
  state.cart={...idea.qty};
  state.sample=false;
  state.choice='exact';
  showSelectedCart();
}
function showSelectedCart(){
  resetFilter();
  refresh();
  if(mobile.matches)basketView();
  else {
    sheet.close();
    el('receipt').scrollTop=0;
    el('receipt').scrollIntoView({block:'nearest'});
  }
}
function compare(){
  openView('compare','So sánh số lượng',`<p>Chỉ thay đổi món đã chọn. Các món khác giữ nguyên. Giá bên dưới tính đúng số lượng từng dòng.</p>
  <label>Món cần thử<select id="flex">${cartKeys().map(k=>option(k,shop.items[k])).join('')}</select></label>
  <div class="range"><label>Từ<select id="min"></select></label><label>Đến<select id="max"></select></label></div>
  <button data-do="lower">Xem cả từ 1 phần</button><div id="comparison"></div>`);
  el('flex').value=state.cart.pepsi?'pepsi':cartKeys()[0];
  range();
}
function range(){
  flex=el('flex').value;
  const q=state.cart[flex], max=100-count()+q;
  const r=state.ranges?.[flex]||{min:1,max};
  el('min').innerHTML=choicesBetween(r.min,q,state.ranges?.[flex]?r.min:q);
  el('max').innerHTML=choicesBetween(q,r.max,state.ranges?.[flex]?r.max:Math.min(max,Math.max(8,q+3)));
  comparison();
}
function comparison(){
  Pickers.sync();
  const min=+el('min').value,max=+el('max').value;
  sheet.querySelector('[data-do="lower"]').hidden=!!state.ranges?.[flex]||min===1;
  try{
    const {rows,exact}=ComboMath.priceBasket(shop,state.cart,dateUsed(),{...pricing(),flex:{key:flex,min,max}});
    const lowest=Math.min(...rows.filter(r=>r.delta>=0&&r.plan).map(r=>r.plan.cost));
    el('comparison').innerHTML=`<table><thead><tr><th>Số phần</th><th>Tổng tiền</th><th>So với ${state.cart[flex]}</th></tr></thead>
      <tbody>${rows.map(({n,plan:p,delta})=>{
        const diff=p&&exact?p.cost-exact.cost:null;
        const change=diff===null?'—':diff===0?'0 ₫':(diff>0?'+':'−')+money(Math.abs(diff));
        return `<tr class="${delta>=0&&p?.cost===lowest?'low':''}"><td>${n}${delta<0?' · Bớt':delta===0?' · Đã chọn':''}</td><td>${p?money(p.cost):'—'}</td><td>${change}</td></tr>`;
      }).join('')}</tbody></table><p>Giỏ vẫn giữ nguyên. Màu xanh đánh dấu giá thấp nhất khi lấy đủ hoặc nhiều hơn.</p>`;
  }catch(err){el('comparison').textContent=err.message}
}
function resetFilter(){
  el('search').value='';
  filter='all';
  el('filters').scrollLeft=0;
  list();
}
el('search').oninput=list;
el('tier').onchange=el('period').onchange=()=>choose(true);
el('shop').onchange=()=>{choose();window.scrollTo(0,0)};
document.addEventListener('change',e=>{
  const input=e.target;
  if(input.dataset.bound){
    const k=input.dataset.bound;
    const other=el((input.id.startsWith('low-')?'high-':'low-')+k);
    if(!input.value)other.value='';
    else if(!other.value)other.value=state.cart[k];
    updateOutside();
  }else if(input.matches('[data-promo]')){
    state.promo=input.checked;
    state.choice=null;
    refresh();
    (sheet.open?sheet:el('side')).querySelector('[data-promo]')?.focus({preventScroll:true});
  }else if(input.id==='flex')range();
  else if(['min','max'].includes(input.id))comparison();
});
document.addEventListener('click',async e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  const {key,step,filter:f,do:action,plan:mode,edit,limit}=btn.dataset;
  if(btn.dataset.idea!==undefined)chooseBudgetIdea(Number(btn.dataset.idea));
  else if(f){
    filter=f;
    list();
    btn.scrollIntoView({inline:'nearest',block:'nearest'});
  }else if(key||edit){
    const keepPosition=edit&&view==='show';
    const top=btn.getBoundingClientRect().top;
    changeQuantity(key||edit,Number(step),!!edit);
    if(keepPosition&&view==='show'&&document.activeElement?.dataset.edit===edit&&!el('limitEditor'))
      sheet.scrollTop+=document.activeElement.getBoundingClientRect().top-top;
  }else if(mode){
    state.choice=mode;
    refresh();
    if(view==='show')showOrder();
    (sheet.open?sheet:el('side')).querySelector('[data-plan="'+mode+'"]')?.focus({preventScroll:true});
  }else if(limit)editLimits(limit);
  else switch(action){
    case 'expand':drawer.toggle();break;
    case 'back':basketView();break;
    case 'limits':editLimits();break;
    case 'cancelLimits':leaveLimits();break;
    case 'apply':saveLimits(false);break;
    case 'auto':saveLimits(true);break;
    case 'reset':resetCart();break;
    case 'sample':
      delete state.undo;
      delete state.budget;
      state.sample=true;
      state.cart={...shop.example};
      state.choice=state.ranges=null;
      state.promo=false;
      state.allowOther=true;
      resetFilter();
      refresh();
      if(!sheet.open)el('receipt').querySelector('button')?.focus({preventScroll:true});
      break;
    case 'budget':budgetView();break;
    case 'basket':basketView();break;
    case 'compare':compare();break;
    case 'share':await shareOrder(btn);break;
    case 'show':showOrder();break;
    case 'copy':
      try{
        await navigator.clipboard.writeText(orderText);
        btn.innerHTML=icon('check')+'Đã sao chép';
      }catch{
        const area=document.createElement('textarea');
        area.value=orderText;
        area.setAttribute('aria-label','Sao chép thủ công');
        btn.replaceWith(area);
        area.select();
      }
      break;
    case 'preview':state.preview=true;choose();break;
    case 'catalog':openView('catalog','Bảng giá · '+shop.brand,catalog());break;
    case 'all':resetFilter();el('search').focus();break;
    case 'lower':el('min').value=1;comparison();Pickers.field(el('min')).focus();break;
    case 'install':
      if(!await GoigonInstall.request())openView('install','Cài ComboPick',GoigonInstall.instructions());
      break;
    case 'applyMenus':applyMenus();break;
    case 'syncMenus':syncMenus(true);break;
    case 'close':sheet.close();break;
    case 'help':openView('help','Cách dùng',`<h3>1. Chọn quán và món</h3>
      <p>Chọn món để bắt đầu. Để thử nhanh, mở giỏ trống và nhấn “Dùng giỏ mẫu”. Nhấn biểu tượng thùng rác để xóa giỏ. Chọn “Hoàn tác” để lấy lại giỏ trước khi thêm món mới. Dùng + và − để chọn tối đa 100 phần. Bạn cũng có thể chỉnh số lượng trong giỏ và trên phiếu gọi món. Trên điện thoại, kéo thanh đầu giỏ lên để mở rộng hoặc kéo xuống để đóng.</p>
      <h3>2. Xem số tiền tiết kiệm</h3><p>Giá mua riêng đã tính gói cùng món rẻ nhất. Ví dụ, 3 miếng gà KFC có giá 105.000 ₫ theo gói thay vì 111.000 ₫ khi mua từng miếng.</p>
      <p>Mặc định, ComboPick tìm cách gọi đủ món với giá thấp nhất, kể cả combo có thêm món. Chọn “Linh hoạt” rồi đặt mức tối thiểu và tối đa cho từng món. Ví dụ, chọn 2 đến 3 miếng gà để loại các phương án có 1 hoặc 4 miếng. “Linh hoạt” ưu tiên bớt ít nhất và giữ lại mỗi loại ít nhất một phần. Chỉ gợi ý khi có combo hoặc ưu đãi mới giúp giảm giá. Muốn thử bỏ hẳn một món, hãy chọn mức 0 trong bảng so sánh. Mở “So sánh số lượng” để xem từng mức giá.</p>
      <h3>3. Mở phiếu gọi món</h3><p>Đưa phiếu cho nhân viên và hỏi lại giá tại chi nhánh. Giá chỉ tính các món trong bảng giá đã lưu. Ứng dụng không đặt hàng hay thu tiền.</p>`);break;
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&el('limitEditor')?.contains(document.activeElement)){
    event.preventDefault();
    leaveLimits();
  }
});
sheet.addEventListener('click',event=>{
  if(event.target!==sheet)return;
  const rect=sheet.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)sheet.close();
});
sheet.onclose=()=>{
  if(sheet.open)return;
  stopBudgetEditing();
  drawer.reset();
  el('body').replaceChildren();
  view=null;
};
mobile.onchange=()=>{
  stopBudgetEditing();
  if(!sheet.open){leaveLimits(false);return}
  if(view==='basket'&&!mobile.matches)sheet.close();
  else drawer.setView(view,mobile.matches);
};
function applyMenus(){
  if(!pendingMenus)return;
  if(sheet.open)sheet.close();
  const previous=new Map(menus.map(menu=>[menu.id,menu.version]));
  menus=displayMenus(pendingMenus);
  pendingMenus=null;
  let removed=0;
  for(const menu of menus){
    if(previous.get(menu.id)===menu.version)continue;
    const cartState=saved.get(menu.id);
    if(!cartState)continue;
    for(const id of Object.keys(cartState.cart)){
      if(Object.hasOwn(menu.items,id))continue;
      removed+=cartState.cart[id];
      delete cartState.cart[id];
      cartState.sample=false;
      if(cartState.ranges)delete cartState.ranges[id];
    }
    if(cartState.ranges&&!Object.keys(cartState.ranges).length){
      cartState.ranges=null;
      cartState.allowOther=true;
    }
    delete cartState.undo;
    delete cartState.budget;
    cartState.choice=null;
    cartState.preview=false;
  }
  renderShopOptions();
  choose();
  const message=el('syncMessage');
  if(message)message.textContent=removed?'Đã bỏ '+removed+' phần không còn trong thực đơn.':'Đã cập nhật thực đơn.';
  el('menuUpdate').hidden=true;
  el('status').textContent=removed?'Đã cập nhật thực đơn. '+removed+' phần không còn trong thực đơn.':'Đã cập nhật thực đơn.';
}
async function syncMenus(force=false){
  if(!menuSync.enabled)return;
  if(force&&el('syncMessage'))el('syncMessage').textContent='Đang kiểm tra…';
  try{
    const result=await menuSync.refresh(force);
    if(result.updated&&result.menus!==menus&&result.menus!==pendingMenus){
      pendingMenus=result.menus;
      const hasCart=[...saved.values()].some(s=>Object.keys(s.cart).length||s.undo||s.preview);
      if(!hasCart&&!sheet.open&&!el('search').value)applyMenus();
      else{
        el('menuUpdateText').textContent='Có thực đơn mới.';
        el('menuUpdate').hidden=false;
        if(el('syncMessage'))el('syncMessage').textContent='';
      }
    }else if(force&&el('syncMessage')){
      el('syncMessage').textContent=pendingMenus?'Có thực đơn mới.':'Bạn đang dùng bản mới nhất.';
    }
  }catch{
    if(force&&el('syncMessage'))el('syncMessage').textContent='Chưa kiểm tra được. Đang dùng giá đã lưu.';
  }
}
choose();
previewOrder();
window.addEventListener('hashchange',previewOrder);
syncMenus();
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible')syncMenus();
});
window.addEventListener('online',()=>syncMenus());
