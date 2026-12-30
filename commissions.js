(function(){
  'use strict';
  /* Вкладка «Комиссии компаний» (лист «Комиссии компаний» из Excel), только для администратора.
     В Excel под каждый вид услуги своя колонка (8 штук), а заполнена всегда одна. Здесь это две колонки: «Услуга» и «Сумма».
     Ставка бывает двух видов:
       pct — наша комиссия = сумма × процент;
       fix — фиксированная сумма в евро (электрокомпании), сумма договора не нужна.
     Ставки по паре «компания + услуга» лежат в таблице commission_rates; правятся они во вкладке «Справочник» → «Ставки комиссий»
     (dict.js), здесь только читаются и подставляются в новую строку.
     В самой строке ставка хранится своя: изменение справочника не пересчитывает старые сделки. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};

  var GROUPS=[
    {k:'ins',l:'Страховка',p:[['health','Здоровья'],['home','Жилья'],['life','Смерти'],['car','Автомобиль']]},
    {k:'edu',l:'Обучение',p:[['edu_20h','20 часов'],['edu_stay','Проживание'],['edu_camp','Лагерь']]},
    {k:'el',l:'Электрокомпании',p:[['electricity','Электричество']]}
  ];
  var PROD={};
  GROUPS.forEach(function(g){g.p.forEach(function(p){PROD[p[0]]={g:g.k,l:g.k==='el'?g.l:g.l+': '+p[1].toLowerCase()}})});

  var rows=[],comps=[],rates={},clients=[],orig=null,seq=0,saving=false;
  var dateDir=''; // сортировка по дате: '' — как загружено, 'asc', 'desc'
  var flt={company:'',policy:'',product:'',client:'',invoice:'',status:''};

  /* ---------- вычисления ---------- */
  function r2(n){return Math.round((n+Number.EPSILON)*100)/100}
  function commission(r){
    if(r.rate==null)return null;
    if(r.rate_type==='fix')return r2(+r.rate);
    return r.base==null?null:r2(r.base*r.rate/100);
  }
  function status(r){return r.paid_on?'paid':(r.invoiced_on||r.invoice_no?'wait':'new')}
  var ST={new:['Счёт не выставлен','warn'],wait:['Ждём оплату','info'],paid:['Оплачено','ok']};
  function money(v){return v==null?'':(+v).toLocaleString('ru-RU',{maximumFractionDigits:2})}
  function numStr(v){return v==null?'':String(+v)}
  // полный номер клиента, как на других вкладках: номер дела.номер человека в семье
  function fullNo(r){return r.case_no==null?'':r.case_no+'.'+(r.member_no||0)}
  function parseNum(s){
    s=String(s==null?'':s).replace(/[\s€%]/g,'').replace(',','.');
    if(s==='')return {v:null};
    var n=Number(s);return isFinite(n)?{v:n}:{err:1};
  }
  function comp(id){return comps.filter(function(c){return c.id===id})[0]||null}
  function compLabel(c){return c.name||'Без названия'}
  function byName(){return comps.slice().sort(function(a,b){return compLabel(a).localeCompare(compLabel(b),'ru',{numeric:true})})}
  function rateOf(cid,prod){return rates[cid+':'+prod]||null}
  function ratesOf(cid){return Object.keys(PROD).filter(function(p){return rateOf(cid,p)})}

  /* ---------- загрузка ---------- */
  function chk(r){if(r&&r.error)throw r.error;return r}
  function load(){
    return Promise.all([
      sb.from('commissions').select('*').order('deal_date').order('id').then(chk),
      sb.from('commission_companies').select('*').order('number').then(chk),
      sb.from('commission_rates').select('*').then(chk),
      sb.from('client_insurances').select('commission_id,until,notify_stop').then(chk),
      C.getClientLabels().then(function(a){return {data:a}})
    ]).then(function(rs){
      var ins={};(rs[3].data||[]).forEach(function(x){ins[x.commission_id]=x});
      rows=(rs[0].data||[]).map(function(r){var i=ins[r.id]||{};r.until=i.until||null;r.notify_stop=i.notify_stop||null;r.base=r.base==null?null:+r.base;r.rate=r.rate==null?null:+r.rate;return r});
      comps=rs[1].data||[];
      rates={};(rs[2].data||[]).forEach(function(x){rates[x.company_id+':'+x.product]={rate_type:x.rate_type,rate:+x.rate}});
      clients=rs[4].data||[];
      orig=snap();
    });
  }

  var want=null;
  function one(k){var o={};o[k]=true;return o}
  function applyWant(){
    if(!want)return;
    var w=want;want=null;
    var hit=rows.filter(function(r){return r.case_no===w.cn&&(r.member_no||0)===w.mn&&(!w.product||r.product===w.product)})[0];
    flt={company:'',policy:'',invoice:'',product:hit&&w.product?one(w.product):'',client:hit&&hit.client_name?one(clKey(hit)):'',status:''};
  }

  /* ---------- черновик: в базу правки уходят по кнопке «Сохранить» ---------- */
  var COLS=['deal_date','company_id','product','case_no','member_no','client_name','address','base','rate_type','rate','invoice_no','invoiced_on','paid_on','policy_number','insurance_company','until','notify_stop'];
  function key(r){return r.id!=null?String(r.id):r._k}
  function pick(r){var o={};COLS.forEach(function(k){o[k]=r[k]==null?null:r[k]});return o}
  function snap(){
    var o={rows:{}};
    rows.forEach(function(r){o.rows[key(r)]=pick(r)});
    return JSON.parse(JSON.stringify(o));
  }
  function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
  function isDirty(){
    if(!orig)return false;
    var s=snap();
    return !same(s.rows,orig.rows);
  }
  function updateBar(){var b=$('cmBar');if(b)b.hidden=!isDirty()}
  function saveAll(){
    if(saving||!isDirty())return;
    if(rows.some(function(r){return r.until&&r.case_no==null})){toast('Для уведомлений выберите клиента у каждого полиса со сроком окончания');return}
    saving=true;$('cmSave').disabled=true;
    var s=snap(),o=orig,chain=Promise.resolve(),changed=[],gone=[];
    Object.keys(s.rows).forEach(function(k){if(!o.rows[k]||!same(s.rows[k],o.rows[k]))changed.push({k:k,r:rows.filter(function(x){return key(x)===k})[0],fresh:!o.rows[k]})});
    Object.keys(o.rows).forEach(function(k){if(!s.rows[k])gone.push(+k)});
    changed.forEach(function(x){chain=chain.then(function(){
      var payload=Object.assign({},s.rows[x.k]);delete payload.until;delete payload.notify_stop;
      var q=x.fresh?sb.from('commissions').insert(payload).select('id').single():sb.from('commissions').update(payload).eq('id',+x.k).select('id').single();
      return q.then(function(r){chk(r);if(x.fresh)x.r.id=r.data.id;return sb.from('client_insurances').upsert({commission_id:x.r.id,until:x.r.until||null,
        notify_stop:x.r.notify_stop&&x.r.notify_stop===x.r.until?x.r.notify_stop:null},{onConflict:'commission_id'}).then(chk)});
    })});
    if(gone.length)chain=chain.then(function(){return sb.from('client_insurances').delete().in('commission_id',gone).then(chk)})
      .then(function(){return sb.from('commissions').delete().in('id',gone).then(chk)});
    chain.then(function(){return load().then(function(){render();toast('Сохранено')})})
      .catch(function(e){toast('Ошибка, часть изменений не сохранена: '+(e&&e.message||e))})
      .then(function(){saving=false;$('cmSave').disabled=false;updateBar()});
  }

  /* ---------- вывод ---------- */
  function matches(r,skipCompany){
    if(r.id==null)return true; // новая строка не должна прятаться фильтром
    if(!skipCompany&&flt.company&&!flt.company[r.company_id])return false;
    if(flt.product&&!flt.product[r.product])return false;
    if(flt.client&&!flt.client[clKey(r)])return false;
    if(flt.status&&!flt.status[status(r)])return false;
    if(flt.policy&&!flt.policy[numKey(r.policy_number)])return false;
    if(flt.invoice&&!flt.invoice[numKey(r.invoice_no)])return false;
    return true;
  }
  function total(list){return r2(list.reduce(function(s,r){return s+(commission(r)||0)},0))}
  function renderSummary(){
    var list=rows.filter(function(r){return matches(r)});
    function by(s){return total(list.filter(function(r){return status(r)===s}))}
    $('cmSum').innerHTML='Наша комиссия: <b>'+money(total(list))+' €</b> · оплачено: <b>'+money(by('paid'))+' €</b> · ждём оплату: <b>'+money(by('wait'))+' €</b> · счёт не выставлен: <b class="crit">'+money(by('new'))+' €</b>';
  }
  function inp(r,f,val,cls,extra){
    return '<input class="ce '+cls+'" type="text" autocomplete="off" data-k="'+key(r)+'" data-f="'+f+'" value="'+esc(val==null?'':val)+'" '+(extra||'')+'>';
  }
  function dinp(r,f,label){return inp(r,f,r[f]?isoToRu(r[f]):'','dt','inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" aria-label="'+label+'"')}
  function coText(r){var c=comp(r.company_id);return c?esc(compLabel(c)):''}
  function selCo(r){
    return '<select class="ce" data-k="'+key(r)+'" data-f="company_id" aria-label="Компания по сотрудничеству"><option value=""></option>'
      +byName().map(function(c){return '<option value="'+c.id+'"'+(r.company_id===c.id?' selected':'')+'>'+esc(compLabel(c))+'</option>'}).join('')+'</select>';
  }
  function prodText(r){return PROD[r.product]?esc(PROD[r.product].l).replace(': ',': <br>').replace('Электрокомпании','Электро&shy;компании'):''}
  function selProd(r){
    return '<select class="ce" data-k="'+key(r)+'" data-f="product" aria-label="Услуга"><option value=""></option>'
      +GROUPS.map(function(g){return '<optgroup label="'+g.l+'">'+g.p.map(function(p){return '<option value="'+p[0]+'"'+(r.product===p[0]?' selected':'')+'>'+esc(PROD[p[0]].l)+'</option>'}).join('')+'</optgroup>'}).join('')+'</select>';
  }
  function rateCell(r){
    var fix=r.rate_type==='fix';
    return '<span class="cmrate'+(fix?' fix':'')+'">'+inp(r,'rate',numStr(r.rate),'rt','inputmode="decimal" aria-label="Ставка"')
      +'<button type="button" class="cmunit" data-unit="'+key(r)+'" title="'+(fix?'Фиксированная сумма. Нажмите, чтобы считать процентом':'Процент. Нажмите, чтобы указать фиксированную сумму')+'">'+(fix?'€ фикс.':'%')+'</button></span>';
  }
  function baseCell(r){
    // при фиксированной комиссии сумма договора не участвует в расчёте
    if(r.rate_type==='fix'&&r.base==null)return '<span class="hint">не нужна</span>';
    return inp(r,'base',numStr(r.base),'mn','inputmode="decimal" aria-label="Сумма договора"');
  }
  function resCell(r){var v=commission(r);return v==null?'':'<b>'+money(v)+'</b>'}
  function stCell(r){var s=ST[status(r)];return '<span class="bdg '+s[1]+'">'+s[0]+'</span>'}
  var HEAD=['Дата','Компания по сотрудничеству','Номер полиса','Компания страхового полиса','Дата окончания страхового полиса','Услуга','Комиссия','Клиент','Адрес объекта','Сумма договора, €','Наша комиссия, €','Номер нашей фактуры','Счёт выставлен','Комиссия получена','Статус',''];
  var openCards={}; // телефон: какие карточки развёрнуты
  // клиент в таблице в две строки: фамилия (последнее слово) переносится вниз
  function clText(r){return esc(CLIENTPICK.label(r)||'').replace(/^(.*\S) +(\S+)$/,'$1<br>$2')}
  function tr(r){
    var cells=[
      ['dt',dinp(r,'deal_date','Дата')],
      ['cmco','<span class="selw"><span class="selt">'+coText(r)+'</span>'+selCo(r)+'</span>'],
      ['cmpn',inp(r,'policy_number',r.policy_number,'','aria-label="Номер полиса"')],
      ['',inp(r,'insurance_company',r.insurance_company,'','aria-label="Компания страхового полиса"')],
      ['dt',dinp(r,'until','Дата окончания страхового полиса')],
      ['cmpr','<span class="selw"><span class="selt">'+prodText(r)+'</span>'+selProd(r)+'</span>'],
      ['cmrt',rateCell(r)],
      ['cmcl','<span class="clw"><span class="clt">'+clText(r)+'</span>'+inp(r,'client_name',CLIENTPICK.label(r),'','placeholder="Номер или имя" aria-label="Клиент"')+'</span>'],
      ['cmad','<textarea class="ce" rows="2" data-k="'+key(r)+'" data-f="address" aria-label="Адрес объекта">'+esc(r.address||'')+'</textarea>'],
      ['cmbs',baseCell(r)],
      ['cmres ro',resCell(r)],
      ['cmiv',inp(r,'invoice_no',r.invoice_no,'','aria-label="Номер фактуры"')],
      ['dt',dinp(r,'invoiced_on','Дата выставления счёта')],
      ['dt',dinp(r,'paid_on','Дата оплаты комиссии')],
      ['cmst',stCell(r)],
      ['cmx','<button type="button" class="lnx" data-del="'+key(r)+'" title="Удалить строку" aria-label="Удалить строку">×</button>']
    ];
    var open=r.id==null||openCards[key(r)];
    return '<tr class="row'+(open?' open':'')+'" data-k="'+key(r)+'">'+cells.map(function(c,i){return '<td class="'+c[0]+'" data-l="'+HEAD[i]+'">'+c[1]+'</td>'}).join('')
      +'<td class="mo"><button type="button" class="lnadd" data-card="'+key(r)+'">'+(open?'Свернуть':'Все поля')+'</button></td></tr>';
  }
  // фильтры стоят прямо в шапке таблицы, под названием колонки
  var SCOPE='cm:';
  // клиенты: ключ — номер дела, поэтому семья выбирается целиком
  function clKey(r){return r.case_no!=null?'c'+r.case_no:CLIENTPICK.label(r)}
  function clItems(){
    var seen={},out=[];
    rows.forEach(function(r){
      var l=CLIENTPICK.label(r);
      if(!r.client_name||seen[l])return;
      seen[l]=1;
      out.push(r.case_no!=null?{k:clKey(r),label:r.client_name,no:r.case_no+'.'+(r.member_no||0),sub:r.member_no||0,c:r.case_no}:{k:clKey(r),label:r.client_name,c:1e9});
    });
    return out.sort(function(a,b){return a.c-b.c||(a.sub||0)-(b.sub||0)||a.label.localeCompare(b.label,'ru')});
  }
  function cf(f,title,items){return COLFLT.button(SCOPE+f,title,{items:items,get:function(){return flt[f]},set:function(v){flt[f]=v;render()}})}
  // номера полисов и фактур: пустые собраны в пункт «Не указан»
  function numKey(v){return String(v||'').trim()||'__none'}
  function numItems(field){
    var seen={};
    rows.forEach(function(r){if(r.id!=null)seen[numKey(r[field])]=1});
    return Object.keys(seen).sort(function(a,b){return (a==='__none')-(b==='__none')||a.localeCompare(b,'ru',{numeric:true})}).map(function(k){return {k:k,label:k==='__none'?'Не указан':k}});
  }
  function headCell(i,h){
    var sel='';
    if(i===0)return '<th aria-sort="'+(dateDir==='asc'?'ascending':dateDir==='desc'?'descending':'none')+'"><button type="button" class="cmsort" data-sortdate title="Сортировать по дате">'+h+' '+(dateDir==='asc'?'▲':dateDir==='desc'?'▼':'↕')+'</button></th>';
    if(i===1)sel=cf('company','компания',function(){return byName().map(function(c){return {k:String(c.id),label:compLabel(c)}})});
    else if(i===2)sel=cf('policy','номер полиса',function(){return numItems('policy_number')});
    else if(i===11)sel=cf('invoice','номер фактуры',function(){return numItems('invoice_no')});
    else if(i===5)sel=cf('product','услуга',function(){var o=[];GROUPS.forEach(function(g){g.p.forEach(function(p){o.push({k:p[0],label:PROD[p[0]].l})})});return o});
    else if(i===7)sel=cf('client','клиент',clItems);
    else if(i===14)sel=cf('status','статус',function(){return Object.keys(ST).map(function(k){return {k:k,label:ST[k][0]}})});
    return '<th>'+h.replace('Сумма договора, €','Сумма договора,<br>€')+(sel?'<br>'+sel:'')+'</th>';
  }
  function renderTable(){
    var list=rows.filter(function(r){return matches(r)});
    // новые несохранённые строки остаются внизу, строки без даты — после датированных
    if(dateDir)list.sort(function(a,b){
      if((a.id==null)!==(b.id==null))return a.id==null?1:-1;
      if(a.id==null)return 0;
      if(!a.deal_date||!b.deal_date)return (a.deal_date?0:1)-(b.deal_date?0:1);
      return a.deal_date.localeCompare(b.deal_date)*(dateDir==='asc'?1:-1);
    });
    var wrap=$('cmTbl').parentNode,st=wrap.scrollTop,sl=wrap.scrollLeft;
    $('cmTbl').innerHTML='<thead><tr>'+HEAD.map(function(h,i){return headCell(i,h)}).join('')+'</tr></thead><tbody>'
      +(list.length?list.map(tr).join(''):'<tr><td colspan="'+HEAD.length+'" class="empty">'+(rows.length?'Ничего не найдено.':'Комиссий пока нет.')+'</td></tr>')+'</tbody>';
    wrap.scrollTop=st;wrap.scrollLeft=sl;
  }
  function render(){
    renderTable();renderSummary();updateBar();
  }
  // после правки перерисовываем только зависимые ячейки, чтобы не сбивать фокус
  function refresh(r){
    var t=$('cmTbl').querySelector('tr.row[data-k="'+key(r)+'"]');if(!t)return;
    t.querySelector('.cmco .selt').innerHTML=coText(r);
    t.querySelector('.cmres').innerHTML=resCell(r);
    t.querySelector('.cmpr .selt').innerHTML=prodText(r);
    t.querySelector('.cmst').innerHTML=stCell(r);
    var rt=t.querySelector('input[data-f="rate"]');
    if(rt!==document.activeElement)t.querySelector('.cmrt').innerHTML=rateCell(r);
    var bs=t.querySelector('input[data-f="base"]');
    if(!bs||bs!==document.activeElement)t.querySelector('.cmbs').innerHTML=baseCell(r);
    var cl=t.querySelector('input[data-f="client_name"]');
    if(cl!==document.activeElement)cl.value=CLIENTPICK.label(r);
    t.querySelector('.cmcl .clt').innerHTML=clText(r);
    renderSummary();updateBar();
  }

  /* ---------- правки ---------- */
  function row(k){return rows.filter(function(r){return key(r)===k})[0]}
  function applyRate(r){
    if(r.company_id==null)return;
    // у компании одна услуга: подставляем и её
    var only=ratesOf(r.company_id);
    if(!r.product&&only.length===1){
      r.product=only[0];
      var s=$('cmTbl').querySelector('select[data-k="'+key(r)+'"][data-f="product"]');if(s)s.value=r.product;
    }
    var x=r.product&&rateOf(r.company_id,r.product);
    if(x){r.rate_type=x.rate_type;r.rate=x.rate}
    else{r.rate_type=r.product==='electricity'?'fix':'pct';r.rate=null}
  }
  function change(el){
    var r=row(el.getAttribute('data-k')),f=el.getAttribute('data-f');if(!r||!f)return;
    var v=el.value.trim();
    if(f==='base'||f==='rate'){
      var m=parseNum(v);
      if(m.err){el.classList.add('bad');toast('Введите число');return}
      v=m.v;el.value=numStr(v);
    }else if(f==='deal_date'||f==='invoiced_on'||f==='paid_on'||f==='until'){
      if(!v)v=null;else{v=ruToIso(v);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
    }else if(f==='company_id')v=v?+v:null;
    else v=v.replace(/\s*\n\s*/g,' ')||null;
    el.classList.remove('bad');
    r[f]=v;
    if(f==='company_id'||f==='product')applyRate(r);
    if(f==='client_name'){
      var p=CLIENTPICK.parse(el.value,clients,r);
      r.case_no=p.case_no;r.member_no=p.member_no;r.client_name=p.client_name;
      el.value=CLIENTPICK.label(r);
      if(p.same)toast('Клиентов с таким именем несколько, проверьте номер');
    }
    refresh(r);
  }
  function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
  function addRow(){
    var r={id:null,_k:'n'+(++seq),deal_date:today(),company_id:Object.keys(flt.company||{}).length===1?+Object.keys(flt.company)[0]:null,product:null,case_no:null,member_no:0,client_name:null,address:null,base:null,rate_type:'pct',rate:null,invoice_no:null,invoiced_on:null,paid_on:null,policy_number:null,insurance_company:null,until:null,notify_stop:null};
    applyRate(r);rows.push(r);render();
    var t=$('cmTbl').querySelector('tr.row[data-k="'+r._k+'"]');
    if(t){t.scrollIntoView({block:'nearest'});t.querySelector('select[data-f="company_id"]').focus()}
  }

  /* ---------- панель ---------- */
  function build(){
    $('comPane').innerHTML='<div class="apbar">'
      +'<button type="button" class="btn" id="cmNew">+ Новая комиссия</button>'
      +'<button type="button" class="btn small ghost" id="cmRatesBtn" title="Компании, услуги и проценты правятся в Справочнике">Ставки — в Справочнике</button>'
      +'<span class="apsum" id="cmSum"></span></div>'
      +'<div class="apwrap"><table class="aptbl cmtbl" id="cmTbl"></table></div>'
      +'<div class="savebar" id="cmBar" role="region" aria-label="Сохранение комиссий" hidden><span class="sbmsg">Есть несохранённые изменения</span>'
      +'<button class="btn ghost" type="button" id="cmCancel">Отмена</button><button class="btn" type="button" id="cmSave">Сохранить</button></div>';
    $('cmNew').addEventListener('click',addRow);
    $('cmRatesBtn').addEventListener('click',function(){
      if(window.ACL&&!ACL.can('dict','view')){toast('Нет доступа к Справочнику');return}
      if(window.DICT)DICT.goRates();
      $('dictBtn').click();
    });
    $('cmSave').addEventListener('click',saveAll);
    $('cmCancel').addEventListener('click',function(){load().then(function(){render();toast('Изменения отменены')})});
    var p=$('comPane');
    CLIENTPICK.attach(p,function(){return clients});
    p.addEventListener('input',function(e){
      var f=e.target.getAttribute('data-f');
      if(f==='deal_date'||f==='invoiced_on'||f==='paid_on'||f==='until'){var v=maskDate(e.target.value);if(v!==e.target.value)e.target.value=v}
    });
    p.addEventListener('change',function(e){
      if(e.target.hasAttribute('data-f'))change(e.target);
    });
    p.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')){e.preventDefault();e.target.blur()}});
    p.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-card')){
        var k=b.getAttribute('data-card'),card=b.closest('tr');
        openCards[k]=card.classList.toggle('open');
        b.textContent=openCards[k]?'Свернуть':'Все поля';
        return;
      }
      if(b.hasAttribute('data-sortdate')){
        dateDir=dateDir==='desc'?'asc':'desc';render();
        return;
      }
      if(b.hasAttribute('data-unit')){
        var r=row(b.getAttribute('data-unit'));
        r.rate_type=r.rate_type==='fix'?'pct':'fix';r.rate=null;
        refresh(r);
      }else if(b.hasAttribute('data-del')){
        var k=b.getAttribute('data-del'),x=row(k);
        if(x.id!=null&&!window.confirm('Удалить строку? Она исчезнет из базы после сохранения.'))return;
        rows=rows.filter(function(r){return key(r)!==k});render();
      }
    });
  }
  build();

  /* видимость вкладки и кнопок задаёт acl.js по правам группы (права проверяет и сама база) */

  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});
  window.COMM={
    // из «Списка дел»: при следующем открытии показать строки только этого клиента (фильтры в шапке таблицы)
    filter:function(cn,mn,product){want={cn:cn,mn:mn,product:product||''}},
    show:function(){return load().then(applyWant).then(render).catch(function(e){toast('Не удалось загрузить данные: '+(e&&e.message||e))})},
    reset:function(){rows=[];comps=[];rates={};clients=[];orig=null;flt={company:'',policy:'',product:'',client:'',invoice:'',status:''};$('cmTbl').innerHTML='';$('cmSum').innerHTML='';$('cmBar').hidden=true;$('tabCom').hidden=true},
    isDirty:isDirty,
    GROUPS:GROUPS,PROD:PROD,
    _t:{commission:commission,status:status}
  };
})();
