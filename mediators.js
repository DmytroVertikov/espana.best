(function(){
  'use strict';
  /* Вкладка «Комиссии посредникам» (лист из Excel), только для администратора.
     Сумма комиссии = сумма для расчёта × процент; вписанная вручную сумма главнее (как в Excel).
     Долг посреднику = сумма комиссии − выплачено. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};

  var rows=[],meds=[],clients=[],orig=null,seq=0,saving=false,listOpen=false;
  var flt={q:'',med:'',status:''};
  var NUM={base:1,pct:1,amount:1,paid:1};
  var COLS=['mediator_id','case_no','member_no','client_name','base','pct','amount','paid','paid_on','comment','note'];

  /* ---------- вычисления ---------- */
  function r2(n){return Math.round((n+Number.EPSILON)*100)/100}
  function isAuto(r){return r.amount==null&&r.base!=null&&r.pct!=null}
  function due(r){return r.amount!=null?r2(r.amount):(isAuto(r)?r2(r.base*r.pct/100):null)}
  function debt(r){return r2((due(r)||0)-(r.paid||0))}
  var ST={open:['Не выплачено','warn'],part:['Выплачено частично','info'],paid:['Выплачено','ok'],over:['Переплата','bad']};
  function status(r){
    var d=debt(r);
    if(d<0)return 'over';
    if(d>0)return r.paid?'part':'open';
    return r.paid?'paid':'open';
  }
  function money(v){return v==null?'':(+v).toLocaleString('ru-RU',{maximumFractionDigits:2})}
  function numStr(v){return v==null?'':String(+v)}
  // полный номер клиента, как на других вкладках: номер дела.номер человека в семье
  function fullNo(r){return r.case_no==null?'':r.case_no+'.'+(r.member_no||0)}
  function parseNum(s){
    s=String(s==null?'':s).replace(/[\s€%]/g,'').replace(',','.');
    if(s==='')return {v:null};
    var n=Number(s);return isFinite(n)?{v:n}:{err:1};
  }
  function med(id){return meds.filter(function(m){return m.id===id})[0]||null}

  /* ---------- загрузка и сохранение ---------- */
  function chk(r){if(r&&r.error)throw r.error;return r}
  function load(){
    return Promise.all([
      sb.from('mediator_commissions').select('*').order('id').then(chk),
      sb.from('mediators').select('*').order('name').then(chk),
      sb.from('clients').select('case_no,member_no,first_name,last_name').order('case_no').order('member_no').then(chk)
    ]).then(function(rs){
      rows=(rs[0].data||[]).map(function(r){['base','pct','amount','paid'].forEach(function(k){r[k]=r[k]==null?null:+r[k]});return r});
      meds=rs[1].data||[];clients=rs[2].data||[];
      orig=snap();
    });
  }
  function key(r){return r.id!=null?String(r.id):r._k}
  function snap(){
    var o={rows:{},meds:{}};
    rows.forEach(function(r){var x={};COLS.forEach(function(k){x[k]=r[k]==null?null:r[k]});o.rows[key(r)]=x});
    meds.forEach(function(m){o.meds[m.id]={name:m.name,phone:m.phone||null}});
    return JSON.parse(JSON.stringify(o));
  }
  function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
  function isDirty(){if(!orig)return false;var s=snap();return !same(s.rows,orig.rows)||!same(s.meds,orig.meds)}
  function updateBar(){var b=$('mdBar');if(b)b.hidden=!isDirty()}
  function saveAll(){
    if(saving||!isDirty())return;
    saving=true;$('mdSave').disabled=true;
    var s=snap(),o=orig,chain=Promise.resolve(),ins=[],gone=[];
    function then(f){chain=chain.then(f).then(chk)}
    Object.keys(s.meds).forEach(function(id){if(!same(s.meds[id],o.meds[id]))then(function(){return sb.from('mediators').update(s.meds[id]).eq('id',+id)})});
    Object.keys(s.rows).forEach(function(k){
      if(!o.rows[k])ins.push(s.rows[k]);
      else if(!same(s.rows[k],o.rows[k]))then(function(){return sb.from('mediator_commissions').update(s.rows[k]).eq('id',+k)});
    });
    Object.keys(o.rows).forEach(function(k){if(!s.rows[k])gone.push(+k)});
    if(ins.length)then(function(){return sb.from('mediator_commissions').insert(ins)});
    if(gone.length)then(function(){return sb.from('mediator_commissions').delete().in('id',gone)});
    chain.then(function(){return load().then(function(){render();toast('Сохранено')})})
      .catch(function(e){toast('Ошибка, часть изменений не сохранена: '+(e&&e.message||e))})
      .then(function(){saving=false;$('mdSave').disabled=false;updateBar()});
  }

  /* ---------- вывод ---------- */
  function matches(r,skipMed){
    if(r.id==null)return true;
    if(!skipMed&&flt.med&&String(r.mediator_id)!==flt.med)return false;
    if(flt.status==='debt'&&debt(r)<=0)return false;
    if(flt.status==='paid'&&status(r)!=='paid')return false;
    var q=flt.q.trim().toUpperCase();
    return !q||[r.client_name,fullNo(r),r.comment,r.note].join(' ').toUpperCase().indexOf(q)>=0;
  }
  function totals(list){
    var t={due:0,paid:0,debt:0};
    list.forEach(function(r){t.due+=due(r)||0;t.paid+=r.paid||0;t.debt+=Math.max(debt(r),0)});
    return {due:r2(t.due),paid:r2(t.paid),debt:r2(t.debt)};
  }
  function renderSummary(){
    var t=totals(rows.filter(function(r){return matches(r)}));
    $('mdSum').innerHTML='Комиссии: <b>'+money(t.due)+' €</b> · выплачено: <b>'+money(t.paid)+' €</b> · мы должны: <b class="crit">'+money(t.debt)+' €</b>';
    var base=rows.filter(function(r){return matches(r,true)});
    $('mdChips').innerHTML=meds.map(function(m){
      var l=base.filter(function(r){return r.mediator_id===m.id}),x=totals(l);
      return '<button type="button" class="cmchip" data-chip="'+m.id+'" aria-pressed="'+(flt.med===String(m.id))+'"><b>'+esc(m.name)+'</b>'
        +'<span>выплат: '+l.length+' · '+money(x.due)+' €</span><span class="'+(x.debt?'debt':'')+'">'+(x.debt?'должны '+money(x.debt)+' €':'долга нет')+'</span></button>';
    }).join('');
  }
  function inp(r,f,val,cls,extra){return '<input class="ce '+cls+'" type="text" autocomplete="off" data-k="'+key(r)+'" data-f="'+f+'" value="'+esc(val==null?'':val)+'" '+(extra||'')+'>'}
  function phoneCell(r){var m=med(r.mediator_id);return m&&m.phone?esc(m.phone):''}
  function selMed(r){
    return '<select class="ce" data-k="'+key(r)+'" data-f="mediator_id" aria-label="Посредник"><option value=""></option>'
      +meds.map(function(m){return '<option value="'+m.id+'"'+(r.mediator_id===m.id?' selected':'')+'>'+esc(m.name)+'</option>'}).join('')+'</select>';
  }
  function amountInp(r){return inp(r,'amount',numStr(due(r)),'mn'+(isAuto(r)?' auto':''),'inputmode="decimal" aria-label="Сумма комиссии"')}
  function debtCell(r){var d=debt(r);return d?'<span class="'+(d>0?'debt':'owe')+'">'+money(d)+'</span>':''}
  function stCell(r){var s=ST[status(r)];return '<span class="bdg '+s[1]+'">'+s[0]+'</span>'}
  var HEAD=['Посредник','Телефон','№ клиента','Клиент','Сумма для расчёта, €','Процент, %','Сумма комиссии, €','Выплачено, €','Дата выплаты','Долг, €','Статус','За что','Примечание',''];
  function tr(r){
    var cells=[
      ['mdmd',selMed(r)],
      ['mdph',phoneCell(r)],
      ['cmcn',inp(r,'case_no',fullNo(r),'','inputmode="decimal" aria-label="Номер клиента"')],
      ['cmcl',inp(r,'client_name',r.client_name,'','list="mdClients" aria-label="Клиент"')],
      ['cmbs',inp(r,'base',numStr(r.base),'mn','inputmode="decimal" aria-label="Сумма для расчёта"')],
      ['mdpc',inp(r,'pct',numStr(r.pct),'mn','inputmode="decimal" aria-label="Процент"')],
      ['cmbs mdam',amountInp(r)],
      ['cmbs',inp(r,'paid',numStr(r.paid),'mn','inputmode="decimal" aria-label="Выплачено"')],
      ['dt',inp(r,'paid_on',r.paid_on?isoToRu(r.paid_on):'','dt','inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" aria-label="Дата выплаты"')],
      ['mddb ro',debtCell(r)],
      ['cmst',stCell(r)],
      ['cmad',inp(r,'comment',r.comment,'','aria-label="За что"')],
      ['cmad',inp(r,'note',r.note,'','aria-label="Примечание"')],
      ['cmx','<button type="button" class="lnx" data-del="'+key(r)+'" title="Удалить строку" aria-label="Удалить строку">×</button>']
    ];
    return '<tr class="row" data-k="'+key(r)+'">'+cells.map(function(c){return '<td class="'+c[0]+'">'+c[1]+'</td>'}).join('')+'</tr>';
  }
  function render(){
    var list=rows.filter(function(r){return matches(r)});
    $('mdMed').innerHTML='<option value="">Все посредники</option>'+meds.map(function(m){return '<option value="'+m.id+'">'+esc(m.name)+'</option>'}).join('');
    $('mdMed').value=flt.med;
    $('mdClients').innerHTML=clients.map(function(c){return '<option value="'+esc(((c.first_name||'')+' '+(c.last_name||'')).trim())+'">'+c.case_no+'.'+c.member_no+'</option>'}).join('');
    var wrap=$('mdTbl').parentNode,st=wrap.scrollTop,sl=wrap.scrollLeft;
    $('mdTbl').innerHTML='<thead><tr>'+HEAD.map(function(h){return '<th>'+h+'</th>'}).join('')+'</tr></thead><tbody>'
      +(list.length?list.map(tr).join(''):'<tr><td colspan="'+HEAD.length+'" class="empty">'+(rows.length?'Ничего не найдено.':'Выплат пока нет.')+'</td></tr>')+'</tbody>';
    wrap.scrollTop=st;wrap.scrollLeft=sl;
    renderSummary();renderList();updateBar();
  }
  // после правки меняем только зависимые ячейки, чтобы не сбивать фокус
  function refresh(r){
    var t=$('mdTbl').querySelector('tr.row[data-k="'+key(r)+'"]');if(!t)return;
    t.querySelector('.mdph').innerHTML=phoneCell(r);
    t.querySelector('.mddb').innerHTML=debtCell(r);
    t.querySelector('.cmst').innerHTML=stCell(r);
    var a=t.querySelector('input[data-f="amount"]');
    if(a!==document.activeElement){a.value=numStr(due(r));a.classList.toggle('auto',isAuto(r))}
    var cl=t.querySelector('input[data-f="client_name"]');
    if(cl!==document.activeElement)cl.value=r.client_name||'';
    var no=t.querySelector('input[data-f="case_no"]');
    if(no!==document.activeElement&&!no.classList.contains('bad'))no.value=fullNo(r);
    renderSummary();updateBar();
  }

  /* ---------- список посредников ---------- */
  function renderList(){
    var box=$('mdList');box.hidden=!listOpen;
    $('mdListBtn').setAttribute('aria-expanded',listOpen?'true':'false');
    if(!listOpen)return;
    box.innerHTML='<table class="aptbl"><thead><tr><th>Имя посредника</th><th>Телефон</th></tr></thead><tbody>'
      +meds.map(function(m){return '<tr><td class="cmcl"><input class="ce" type="text" data-med="'+m.id+'" data-mf="name" value="'+esc(m.name)+'" aria-label="Имя посредника"></td><td class="cmcl"><input class="ce" type="tel" data-med="'+m.id+'" data-mf="phone" value="'+esc(m.phone||'')+'" aria-label="Телефон"></td></tr>'}).join('')
      +'</tbody></table><span class="mdadd"><input class="inl" type="text" id="mdNewName" placeholder="Имя нового посредника" autocomplete="off"><button type="button" class="btn small ghost" id="mdAddMed">+ Добавить</button></span>';
  }
  function addMed(){
    var name=$('mdNewName').value.trim();
    if(!name){toast('Введите имя посредника');return}
    if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
    sb.from('mediators').insert({name:name}).then(chk).then(load).then(render)
      .catch(function(e){toast('Не удалось добавить посредника: '+(e&&e.message||e))});
  }

  /* ---------- правки ---------- */
  function row(k){return rows.filter(function(r){return key(r)===k})[0]}
  function change(el){
    if(el.hasAttribute('data-med')){
      var m=med(+el.getAttribute('data-med')),mf=el.getAttribute('data-mf'),val=el.value.trim();
      if(mf==='name'&&!val){el.value=m.name;toast('Имя не может быть пустым');return}
      m[mf]=val||null;render();return;
    }
    var r=row(el.getAttribute('data-k')),f=el.getAttribute('data-f');if(!r||!f)return;
    var v=el.value.trim();
    if(f==='case_no'){
      var no=/^(\d{1,6})(?:[.,](\d{1,3}))?$/.exec(v);
      if(v&&!no){el.classList.add('bad');toast('Номер клиента: например 195 или 195.1');return}
      v=no?+no[1]:null;r.member_no=no&&no[2]?+no[2]:0;el.value=no?v+'.'+r.member_no:'';
    }else if(NUM[f]){
      var n=parseNum(v);
      if(n.err){el.classList.add('bad');toast('Введите число');return}
      v=n.v;el.value=numStr(v);
    }else if(f==='paid_on'){
      if(!v)v=null;else{v=ruToIso(v);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
    }else if(f==='mediator_id')v=v?+v:null;
    else v=v||null;
    el.classList.remove('bad');
    // сумма, совпавшая с расчётной, остаётся расчётной
    if(f==='amount'&&v!=null&&isAuto(r)&&v===due(r))return;
    r[f]=v;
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
  function addRow(){
    var r={id:null,_k:'n'+(++seq)};COLS.forEach(function(k){r[k]=null});r.member_no=0;
    if(flt.med)r.mediator_id=+flt.med;
    rows.push(r);render();
    var t=$('mdTbl').querySelector('tr.row[data-k="'+r._k+'"]');
    if(t){t.scrollIntoView({block:'nearest'});t.querySelector('select').focus()}
  }

  /* ---------- панель ---------- */
  function build(){
    $('medPane').innerHTML='<div class="apbar">'
      +'<button type="button" class="btn" id="mdNew">+ Новая выплата</button>'
      +'<input class="inl apq" type="search" id="mdQ" placeholder="Клиент, номер, комментарий" autocomplete="off">'
      +'<select class="inl cmsel" id="mdMed" aria-label="Посредник"></select>'
      +'<select class="inl cmsel" id="mdStatus" aria-label="Статус"><option value="">Любой статус</option><option value="debt">Есть долг</option><option value="paid">Выплачено</option></select>'
      +'<button type="button" class="btn small ghost" id="mdListBtn" aria-controls="mdList">Посредники</button>'
      +'<span class="apsum" id="mdSum"></span></div>'
      +'<div class="cmchips" id="mdChips"></div>'
      +'<div class="cmrates" id="mdList" hidden></div>'
      +'<div class="apwrap"><table class="aptbl cmtbl" id="mdTbl"></table></div>'
      +'<datalist id="mdClients"></datalist>'
      +'<div class="savebar" id="mdBar" role="region" aria-label="Сохранение выплат посредникам" hidden><span class="sbmsg">Есть несохранённые изменения</span>'
      +'<button class="btn ghost" type="button" id="mdCancel">Отмена</button><button class="btn" type="button" id="mdSave">Сохранить</button></div>';
    $('mdNew').addEventListener('click',addRow);
    $('mdQ').addEventListener('input',function(){flt.q=this.value;render()});
    $('mdMed').addEventListener('change',function(){flt.med=this.value;render()});
    $('mdStatus').addEventListener('change',function(){flt.status=this.value;render()});
    $('mdListBtn').addEventListener('click',function(){listOpen=!listOpen;renderList()});
    $('mdSave').addEventListener('click',saveAll);
    $('mdCancel').addEventListener('click',function(){load().then(function(){render();toast('Изменения отменены')})});
    var p=$('medPane');
    p.addEventListener('input',function(e){
      if(e.target.getAttribute('data-f')==='paid_on'){var v=maskDate(e.target.value);if(v!==e.target.value)e.target.value=v}
    });
    p.addEventListener('change',function(e){if(e.target.hasAttribute('data-f')||e.target.hasAttribute('data-med'))change(e.target)});
    p.addEventListener('keydown',function(e){
      if(e.key!=='Enter'||e.target.tagName!=='INPUT')return;
      e.preventDefault();
      if(e.target.id==='mdNewName')addMed();else e.target.blur();
    });
    p.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;
      if(b.id==='mdAddMed')addMed();
      else if(b.hasAttribute('data-chip')){var id=b.getAttribute('data-chip');flt.med=flt.med===id?'':id;render()}
      else if(b.hasAttribute('data-del')){
        var k=b.getAttribute('data-del');
        if(row(k).id!=null&&!window.confirm('Удалить строку? Она исчезнет из базы после сохранения.'))return;
        rows=rows.filter(function(r){return key(r)!==k});render();
      }
    });
  }
  build();

  /* вкладка видна только администратору (права проверяет и сама база) */
  function checkRole(session){
    if(!session){$('tabMed').hidden=true;return}
    sb.from('staff').select('role').maybeSingle().then(function(r){$('tabMed').hidden=!(r.data&&r.data.role==='admin')});
  }
  sb.auth.onAuthStateChange(function(ev,s){setTimeout(function(){checkRole(s)},0)});

  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});
  window.MED={
    show:function(){return load().then(render).catch(function(e){toast('Не удалось загрузить данные: '+(e&&e.message||e))})},
    reset:function(){rows=[];meds=[];clients=[];orig=null;listOpen=false;flt={q:'',med:'',status:''};['mdTbl','mdChips','mdList','mdSum'].forEach(function(id){$(id).innerHTML=''});$('mdQ').value='';$('mdStatus').value='';$('mdBar').hidden=true;$('tabMed').hidden=true},
    isDirty:isDirty
  };
})();
