(function(){
  'use strict';
  /* Вкладка «Комиссии» (лист «Комиссии» из Excel), только для администратора.
     В Excel под каждый вид услуги своя колонка (8 штук), а заполнена всегда одна. Здесь это две колонки: «Услуга» и «Сумма».
     Ставка бывает двух видов:
       pct — наша комиссия = сумма × процент;
       fix — фиксированная сумма в евро (электрокомпании), сумма договора не нужна.
     Ставки по паре «компания + услуга» лежат в справочнике commission_rates и подставляются в новую строку.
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

  var rows=[],comps=[],rates={},clients=[],orig=null,seq=0,saving=false,ratesOpen=false;
  var flt={q:'',company:'',group:'',status:''};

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
  function compLabel(c){return c.name||'Без названия (№'+c.number+')'}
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
      sb.from('clients').select('case_no,member_no,first_name,last_name').order('case_no').order('member_no').then(chk)
    ]).then(function(rs){
      rows=(rs[0].data||[]).map(function(r){r.base=r.base==null?null:+r.base;r.rate=r.rate==null?null:+r.rate;return r});
      comps=rs[1].data||[];
      rates={};(rs[2].data||[]).forEach(function(x){rates[x.company_id+':'+x.product]={rate_type:x.rate_type,rate:+x.rate}});
      clients=rs[3].data||[];
      orig=snap();
    });
  }

  /* ---------- черновик: в базу правки уходят по кнопке «Сохранить» ---------- */
  var COLS=['deal_date','company_id','product','case_no','member_no','client_name','address','base','rate_type','rate','invoice_no','invoiced_on','paid_on'];
  function key(r){return r.id!=null?String(r.id):r._k}
  function pick(r){var o={};COLS.forEach(function(k){o[k]=r[k]==null?null:r[k]});return o}
  function snap(){
    var o={rows:{},comps:{},rates:{}};
    rows.forEach(function(r){o.rows[key(r)]=pick(r)});
    comps.forEach(function(c){o.comps[c.id]={number:c.number,name:c.name||null}});
    Object.keys(rates).sort().forEach(function(k){o.rates[k]={rate_type:rates[k].rate_type,rate:rates[k].rate}});
    return JSON.parse(JSON.stringify(o));
  }
  function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
  function isDirty(){
    if(!orig)return false;
    var s=snap();
    return !same(s.rows,orig.rows)||!same(s.comps,orig.comps)||!same(s.rates,orig.rates);
  }
  function updateBar(){var b=$('cmBar');if(b)b.hidden=!isDirty()}
  function saveAll(){
    if(saving||!isDirty())return;
    saving=true;$('cmSave').disabled=true;
    var s=snap(),o=orig,chain=Promise.resolve();
    function then(f){chain=chain.then(f).then(chk)}
    // названия компаний и ставки
    Object.keys(s.comps).forEach(function(id){
      if(!same(s.comps[id],o.comps[id]))then(function(){return sb.from('commission_companies').update(s.comps[id]).eq('id',+id)});
    });
    var up=[];
    Object.keys(s.rates).forEach(function(k){
      if(!same(s.rates[k],o.rates[k])){var p=k.split(':');up.push({company_id:+p[0],product:p[1],rate_type:s.rates[k].rate_type,rate:s.rates[k].rate})}
    });
    if(up.length)then(function(){return sb.from('commission_rates').upsert(up)});
    Object.keys(o.rates).forEach(function(k){
      if(!s.rates[k]){var p=k.split(':');then(function(){return sb.from('commission_rates').delete().eq('company_id',+p[0]).eq('product',p[1])})}
    });
    // строки
    var ins=[],gone=[];
    Object.keys(s.rows).forEach(function(k){
      if(!o.rows[k])ins.push(s.rows[k]);
      else if(!same(s.rows[k],o.rows[k]))then(function(){return sb.from('commissions').update(s.rows[k]).eq('id',+k)});
    });
    Object.keys(o.rows).forEach(function(k){if(!s.rows[k])gone.push(+k)});
    if(ins.length)then(function(){return sb.from('commissions').insert(ins)});
    if(gone.length)then(function(){return sb.from('commissions').delete().in('id',gone)});
    chain.then(function(){return load().then(function(){render();toast('Сохранено')})})
      .catch(function(e){toast('Ошибка, часть изменений не сохранена: '+(e&&e.message||e))})
      .then(function(){saving=false;$('cmSave').disabled=false;updateBar()});
  }

  /* ---------- вывод ---------- */
  function matches(r,skipCompany){
    if(r.id==null)return true; // новая строка не должна прятаться фильтром
    if(!skipCompany&&flt.company&&String(r.company_id)!==flt.company)return false;
    if(flt.group&&(!PROD[r.product]||PROD[r.product].g!==flt.group))return false;
    if(flt.status&&status(r)!==flt.status)return false;
    var q=flt.q.trim().toUpperCase();
    if(!q)return true;
    var c=comp(r.company_id);
    return LK.has([c?compLabel(c):'',r.client_name,fullNo(r),r.invoice_no].join(' '),q);
  }
  function total(list){return r2(list.reduce(function(s,r){return s+(commission(r)||0)},0))}
  function renderSummary(){
    var list=rows.filter(function(r){return matches(r)});
    function by(s){return total(list.filter(function(r){return status(r)===s}))}
    $('cmSum').innerHTML='Наша комиссия: <b>'+money(total(list))+' €</b> · оплачено: <b>'+money(by('paid'))+' €</b> · ждём оплату: <b>'+money(by('wait'))+' €</b> · счёт не выставлен: <b class="crit">'+money(by('new'))+' €</b>';
    var base=rows.filter(function(r){return matches(r,true)});
    $('cmChips').innerHTML=byName().map(function(c){
      var l=base.filter(function(r){return r.company_id===c.id});
      var rt=ratesOf(c.id).map(function(p){var x=rateOf(c.id,p);return x.rate_type==='fix'?money(x.rate)+' € фикс.':money(x.rate)+' %'});
      return '<button type="button" class="cmchip" data-chip="'+c.id+'" aria-pressed="'+(flt.company===String(c.id))+'">'
        +'<b>'+esc(compLabel(c))+'</b><span>'+esc(rt.join(' / ')||'ставка не задана')+'</span><span>сделок: '+l.length+' · '+money(total(l))+' €</span></button>';
    }).join('');
  }
  function inp(r,f,val,cls,extra){
    return '<input class="ce '+cls+'" type="text" autocomplete="off" data-k="'+key(r)+'" data-f="'+f+'" value="'+esc(val==null?'':val)+'" '+(extra||'')+'>';
  }
  function dinp(r,f,label){return inp(r,f,r[f]?isoToRu(r[f]):'','dt','inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" aria-label="'+label+'"')}
  function coText(r){var c=comp(r.company_id);return c?esc(compLabel(c)):''}
  function selCo(r){
    return '<select class="ce" data-k="'+key(r)+'" data-f="company_id" aria-label="Компания"><option value=""></option>'
      +byName().map(function(c){return '<option value="'+c.id+'"'+(r.company_id===c.id?' selected':'')+'>'+esc(compLabel(c))+'</option>'}).join('')+'</select>';
  }
  function prodText(r){return PROD[r.product]?esc(PROD[r.product].l).replace(': ',':<br>'):''}
  function selProd(r){
    return '<select class="ce" data-k="'+key(r)+'" data-f="product" aria-label="Услуга"><option value=""></option>'
      +GROUPS.map(function(g){return '<optgroup label="'+g.l+'">'+g.p.map(function(p){return '<option value="'+p[0]+'"'+(r.product===p[0]?' selected':'')+'>'+esc(PROD[p[0]].l)+'</option>'}).join('')+'</optgroup>'}).join('')+'</select>';
  }
  function cNo(r){var c=comp(r.company_id);return c?String(c.number):''}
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
  var HEAD=['Дата','Компания','№ комп.','Услуга','Комиссия','№ клиента','Клиент','Адрес объекта','Сумма договора, €','Наша комиссия, €','Номер нашей фактуры','Счёт выставлен','Комиссия получена','Статус',''];
  function tr(r){
    var cells=[
      ['dt',dinp(r,'deal_date','Дата')],
      ['cmco','<span class="selw"><span class="selt">'+coText(r)+'</span>'+selCo(r)+'</span>'],
      ['cmno',cNo(r)],
      ['cmpr','<span class="selw"><span class="selt">'+prodText(r)+'</span>'+selProd(r)+'</span>'],
      ['cmrt',rateCell(r)],
      ['cmcn',inp(r,'case_no',fullNo(r),'','inputmode="decimal" aria-label="Номер клиента"')],
      ['cmcl',inp(r,'client_name',r.client_name,'','aria-label="Клиент"')],
      ['cmad','<textarea class="ce" rows="2" data-k="'+key(r)+'" data-f="address" aria-label="Адрес объекта">'+esc(r.address||'')+'</textarea>'],
      ['cmbs',baseCell(r)],
      ['cmres ro',resCell(r)],
      ['cmiv',inp(r,'invoice_no',r.invoice_no,'','aria-label="Номер фактуры"')],
      ['dt',dinp(r,'invoiced_on','Дата выставления счёта')],
      ['dt',dinp(r,'paid_on','Дата оплаты комиссии')],
      ['cmst',stCell(r)],
      ['cmx','<button type="button" class="lnx" data-del="'+key(r)+'" title="Удалить строку" aria-label="Удалить строку">×</button>']
    ];
    return '<tr class="row" data-k="'+key(r)+'">'+cells.map(function(c){return '<td class="'+c[0]+'">'+c[1]+'</td>'}).join('')+'</tr>';
  }
  function renderCompanyFilter(){
    $('cmCompany').innerHTML='<option value="">Все компании</option>'+byName().map(function(c){return '<option value="'+c.id+'">'+esc(compLabel(c))+'</option>'}).join('');
    $('cmCompany').value=flt.company;
  }
  function renderTable(){
    var list=rows.filter(function(r){return matches(r)});
    var wrap=$('cmTbl').parentNode,st=wrap.scrollTop,sl=wrap.scrollLeft;
    $('cmTbl').innerHTML='<thead><tr>'+HEAD.map(function(h){return '<th>'+h+'</th>'}).join('')+'</tr></thead><tbody>'
      +(list.length?list.map(tr).join(''):'<tr><td colspan="'+HEAD.length+'" class="empty">'+(rows.length?'Ничего не найдено.':'Комиссий пока нет.')+'</td></tr>')+'</tbody>';
    wrap.scrollTop=st;wrap.scrollLeft=sl;
  }
  function render(){
    renderCompanyFilter();
    renderTable();renderSummary();renderRates();updateBar();
  }
  // после правки перерисовываем только зависимые ячейки, чтобы не сбивать фокус
  function refresh(r){
    var t=$('cmTbl').querySelector('tr.row[data-k="'+key(r)+'"]');if(!t)return;
    t.querySelector('.cmco .selt').innerHTML=coText(r);
    t.querySelector('.cmno').innerHTML=cNo(r);
    t.querySelector('.cmres').innerHTML=resCell(r);
    t.querySelector('.cmpr .selt').innerHTML=prodText(r);
    t.querySelector('.cmst').innerHTML=stCell(r);
    var rt=t.querySelector('input[data-f="rate"]');
    if(rt!==document.activeElement)t.querySelector('.cmrt').innerHTML=rateCell(r);
    var bs=t.querySelector('input[data-f="base"]');
    if(!bs||bs!==document.activeElement)t.querySelector('.cmbs').innerHTML=baseCell(r);
    var cl=t.querySelector('input[data-f="client_name"]');
    if(cl!==document.activeElement)cl.value=r.client_name||'';
    var no=t.querySelector('input[data-f="case_no"]');
    if(no!==document.activeElement&&!no.classList.contains('bad'))no.value=fullNo(r);
    renderSummary();updateBar();
  }

  /* ---------- справочник «Компании и ставки» ---------- */
  function renderRates(){
    var box=$('cmRates');box.hidden=!ratesOpen;
    $('cmRatesBtn').setAttribute('aria-expanded',ratesOpen?'true':'false');
    $('cmRatesBtn').textContent=ratesOpen?'Скрыть ставки ▴':'Показать ставки ▾';
    if(!ratesOpen)return;
    var h='<p class="hint">Ставка подставляется в новую строку, когда выбраны компания и услуга. Старые строки не пересчитываются. Чтобы убрать ставку, сотрите число.</p><table class="aptbl cmrtbl"><thead><tr><th>№</th><th>Название компании</th>'
      +Object.keys(PROD).map(function(p){return '<th>'+esc(PROD[p].l)+'</th>'}).join('')+'</tr></thead><tbody>';
    comps.forEach(function(c){
      h+='<tr><td>'+c.number+'</td><td class="cmcl"><input class="ce" type="text" data-comp="'+c.id+'" value="'+esc(c.name||'')+'" placeholder="Название" aria-label="Название компании '+c.number+'"></td>'
        +Object.keys(PROD).map(function(p){
          var x=rateOf(c.id,p),fix=x?x.rate_type==='fix':p==='electricity';
          return '<td><span class="cmrate'+(fix?' fix':'')+'"><input class="ce rt" type="text" inputmode="decimal" data-rc="'+c.id+'" data-rp="'+p+'" value="'+(x?numStr(x.rate):'')+'" aria-label="'+esc(compLabel(c)+', '+PROD[p].l)+'"><span class="cmunit">'+(fix?'€':'%')+'</span></span></td>';
        }).join('')+'</tr>';
    });
    box.innerHTML=h+'</tbody></table><button type="button" class="btn small ghost" id="cmAddComp">+ Новая компания</button>';
  }
  function addCompany(){
    if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
    var n=comps.reduce(function(m,c){return Math.max(m,c.number)},0)+1;
    sb.from('commission_companies').insert({number:n}).then(chk).then(load).then(render)
      .catch(function(e){toast('Не удалось добавить компанию: '+(e&&e.message||e))});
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
    if(el.hasAttribute('data-comp')){
      comp(+el.getAttribute('data-comp')).name=el.value.trim()||null;
      renderSummary();renderCompanyFilter();renderTable();updateBar();
      return;
    }
    if(el.hasAttribute('data-rc')){
      var rk=el.getAttribute('data-rc')+':'+el.getAttribute('data-rp'),n=parseNum(el.value);
      if(n.err||n.v<0){el.classList.add('bad');toast('Введите число');return}
      el.classList.remove('bad');
      if(n.v==null)delete rates[rk];
      else rates[rk]={rate_type:rates[rk]?rates[rk].rate_type:(el.getAttribute('data-rp')==='electricity'?'fix':'pct'),rate:n.v};
      renderSummary();updateBar();return;
    }
    var r=row(el.getAttribute('data-k')),f=el.getAttribute('data-f');if(!r||!f)return;
    var v=el.value.trim();
    if(f==='case_no'){
      var no=/^(\d{1,6})(?:[.,](\d{1,3}))?$/.exec(v);
      if(v&&!no){el.classList.add('bad');toast('Номер клиента: например 195 или 195.1');return}
      v=no?+no[1]:null;r.member_no=no&&no[2]?+no[2]:0;el.value=no?v+'.'+r.member_no:'';
    }else if(f==='base'||f==='rate'){
      var m=parseNum(v);
      if(m.err){el.classList.add('bad');toast('Введите число');return}
      v=m.v;el.value=numStr(v);
    }else if(f==='deal_date'||f==='invoiced_on'||f==='paid_on'){
      if(!v)v=null;else{v=ruToIso(v);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
    }else if(f==='company_id')v=v?+v:null;
    else v=v.replace(/\s*\n\s*/g,' ')||null;
    el.classList.remove('bad');
    r[f]=v;
    if(f==='company_id'||f==='product')applyRate(r);
    if(f==='case_no'&&v!=null){
      var c=clients.filter(function(x){return x.case_no===v&&x.member_no===r.member_no})[0];
      if(c)r.client_name=((c.first_name||'')+' '+(c.last_name||'')).trim();
    }
    // номер клиента зависит от того, кто выбран в поле «Клиент»; имени нет в базе — номер пустой
    if(f==='client_name'){
      var nm=String(v||'').toUpperCase(),found=clients.filter(function(x){return ((x.first_name||'')+' '+(x.last_name||'')).trim().toUpperCase()===nm});
      // у тёзок оставляем уже указанный номер, если он подходит
      var hit=found.filter(function(x){return x.case_no===r.case_no&&x.member_no===r.member_no})[0]||found[0];
      r.case_no=hit?hit.case_no:null;r.member_no=hit?hit.member_no:0;
      if(found.length>1)toast('Клиентов с таким именем несколько, проверьте номер');
    }
    refresh(r);
  }
  function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
  function addRow(){
    var r={id:null,_k:'n'+(++seq),deal_date:today(),company_id:flt.company?+flt.company:null,product:null,case_no:null,member_no:0,client_name:null,address:null,base:null,rate_type:'pct',rate:null,invoice_no:null,invoiced_on:null,paid_on:null};
    applyRate(r);rows.push(r);render();
    var t=$('cmTbl').querySelector('tr.row[data-k="'+r._k+'"]');
    if(t){t.scrollIntoView({block:'nearest'});t.querySelector('select[data-f="company_id"]').focus()}
  }

  /* ---------- панель ---------- */
  function build(){
    $('comPane').innerHTML='<div class="apbar">'
      +'<button type="button" class="btn" id="cmNew">+ Новая комиссия</button>'
      +'<input class="inl apq" type="search" id="cmQ" placeholder="Компания, клиент, фактура" autocomplete="off">'
      +'<select class="inl cmsel" id="cmCompany" aria-label="Компания"></select>'
      +'<select class="inl cmsel" id="cmGroup" aria-label="Вид услуги"><option value="">Все услуги</option>'+GROUPS.map(function(g){return '<option value="'+g.k+'">'+g.l+'</option>'}).join('')+'</select>'
      +'<select class="inl cmsel" id="cmStatus" aria-label="Статус"><option value="">Любой статус</option>'+Object.keys(ST).map(function(k){return '<option value="'+k+'">'+ST[k][0]+'</option>'}).join('')+'</select>'
      +'<button type="button" class="btn small ghost" id="cmRatesBtn" aria-controls="cmRates" aria-expanded="false">Показать ставки ▾</button>'
      +'<span class="apsum" id="cmSum"></span></div>'
      +'<div class="cmchips" id="cmChips"></div>'
      +'<div class="cmrates" id="cmRates" hidden></div>'
      +'<div class="apwrap"><table class="aptbl cmtbl" id="cmTbl"></table></div>'
      +'<div class="savebar" id="cmBar" role="region" aria-label="Сохранение комиссий" hidden><span class="sbmsg">Есть несохранённые изменения</span>'
      +'<button class="btn ghost" type="button" id="cmCancel">Отмена</button><button class="btn" type="button" id="cmSave">Сохранить</button></div>';
    $('cmNew').addEventListener('click',addRow);
    $('cmQ').addEventListener('input',function(){flt.q=this.value;render()});
    [['cmCompany','company'],['cmGroup','group'],['cmStatus','status']].forEach(function(p){
      $(p[0]).addEventListener('change',function(){flt[p[1]]=this.value;render()});
    });
    $('cmRatesBtn').addEventListener('click',function(){ratesOpen=!ratesOpen;renderRates()});
    $('cmSave').addEventListener('click',saveAll);
    $('cmCancel').addEventListener('click',function(){load().then(function(){render();toast('Изменения отменены')})});
    var p=$('comPane');
    CLIENTPICK.attach(p,function(){return clients});
    p.addEventListener('input',function(e){
      var f=e.target.getAttribute('data-f');
      if(f==='deal_date'||f==='invoiced_on'||f==='paid_on'){var v=maskDate(e.target.value);if(v!==e.target.value)e.target.value=v}
    });
    p.addEventListener('change',function(e){
      if(e.target.hasAttribute('data-f')||e.target.hasAttribute('data-comp')||e.target.hasAttribute('data-rc'))change(e.target);
    });
    p.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')){e.preventDefault();e.target.blur()}});
    p.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;
      if(b.id==='cmAddComp')addCompany();
      else if(b.hasAttribute('data-chip')){var id=b.getAttribute('data-chip');flt.company=flt.company===id?'':id;render()}
      else if(b.hasAttribute('data-unit')){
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

  /* вкладка видна только администратору (права проверяет и сама база) */
  function checkRole(session){
    if(!session){$('tabCom').hidden=true;return}
    sb.from('staff').select('role').maybeSingle().then(function(r){$('tabCom').hidden=!(r.data&&r.data.role==='admin')});
  }
  // запрос роли откладываем: внутри onAuthStateChange обращаться к Supabase нельзя (взаимная блокировка)
  sb.auth.onAuthStateChange(function(ev,s){setTimeout(function(){checkRole(s)},0)});

  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});
  window.COMM={
    show:function(){ratesOpen=false;renderRates();return load().then(render).catch(function(e){toast('Не удалось загрузить данные: '+(e&&e.message||e))})},
    reset:function(){rows=[];comps=[];rates={};clients=[];orig=null;ratesOpen=false;flt={q:'',company:'',group:'',status:''};$('cmTbl').innerHTML='';$('cmChips').innerHTML='';$('cmRates').innerHTML='';$('cmSum').innerHTML='';$('cmQ').value='';$('cmGroup').value='';$('cmStatus').value='';$('cmBar').hidden=true;$('tabCom').hidden=true},
    isDirty:isDirty,
    _t:{commission:commission,status:status}
  };
})();
