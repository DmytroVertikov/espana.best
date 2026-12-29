(function(){
  'use strict';
  /* Реестр страховых полисов. Дата окончания хранится в client_insurances,
     чтобы карточки клиентов и напоминания продолжали использовать те же данные. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};
  var rows=[],comps=[],clients=[],orig=null,seq=0,saving=false;
  var flt={q:'',company:'',client:''},want=null;

  function chk(r){if(r&&r.error)throw r.error;return r}
  function key(r){return r.id!=null?String(r.id):r._k}
  function pick(r){return {deal_date:r.deal_date||null,policy_number:r.policy_number||null,company_id:r.company_id||null,
    insurance_company:r.insurance_company||null,case_no:r.case_no==null?null:r.case_no,member_no:r.member_no||0,
    client_name:r.client_name||null,until:r.until||null,notify_stop:r.notify_stop||null}}
  function snap(){var o={};rows.forEach(function(r){o[key(r)]=pick(r)});return JSON.parse(JSON.stringify(o))}
  function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
  function dirty(){return !!orig&&!same(snap(),orig)}
  function updateBar(){var b=$('cmBar');if(b)b.hidden=!dirty()}
  function comp(id){return comps.filter(function(c){return c.id===id})[0]||null}
  function compName(c){return c&&c.name||''}
  function compOpts(r){return '<option value=""></option>'+comps.slice().sort(function(a,b){return compName(a).localeCompare(compName(b),'ru')}).map(function(c){return '<option value="'+c.id+'"'+(r.company_id===c.id?' selected':'')+'>'+esc(compName(c))+'</option>'}).join('')}
  function clientLabel(r){return CLIENTPICK.label(r)}

  function load(){
    return Promise.all([
      sb.from('commissions').select('*').order('deal_date').order('id').then(chk),
      sb.from('commission_companies').select('id,name').order('name').then(chk),
      sb.from('client_insurances').select('commission_id,until,notify_stop').then(chk),
      C.getClientLabels().then(function(a){return {data:a}})
    ]).then(function(rs){
      var ins={};(rs[2].data||[]).forEach(function(x){ins[x.commission_id]=x});
      rows=(rs[0].data||[]).filter(function(r){return ['health','home','life','car'].indexOf(r.product)>=0||ins[r.id]}).map(function(r){
        var i=ins[r.id]||{};r.until=i.until||null;r.notify_stop=i.notify_stop||null;return r;
      });
      comps=rs[1].data||[];clients=rs[3].data||[];orig=snap();
    });
  }
  function applyWant(){
    if(!want)return;var w=want;want=null;
    var hit=rows.filter(function(r){return r.case_no===w.cn&&(r.member_no||0)===w.mn})[0];
    flt={q:'',company:'',client:hit&&hit.client_name?clientLabel(hit):''};$('cmQ').value='';
  }
  function dateInput(r,field,label){return '<input class="ce dt" type="text" inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" aria-label="'+label+'" data-k="'+key(r)+'" data-f="'+field+'" value="'+esc(r[field]?isoToRu(r[field]):'')+'">'}
  function textInput(r,field,label,placeholder){return '<input class="ce" type="text" autocomplete="off" aria-label="'+label+'" placeholder="'+placeholder+'" data-k="'+key(r)+'" data-f="'+field+'" value="'+esc(r[field]||'')+'">'}
  function matches(r){
    if(flt.company&&String(r.company_id)!==flt.company)return false;
    if(flt.client&&clientLabel(r)!==flt.client)return false;
    var q=flt.q.trim().toUpperCase();if(!q)return true;
    var c=comp(r.company_id);return [r.policy_number,r.insurance_company,c&&c.name,clientLabel(r)].join(' ').toUpperCase().indexOf(q)>=0;
  }
  function render(){
    var list=rows.filter(matches),h=['Дата','Номер полиса','Компания по сотрудничеству','Компания страхового полиса','Клиент','Дата окончания страхового полиса',''];
    var companyFilter='<select class="inl cmsel hflt" data-flt="company" aria-label="Фильтр компании"><option value="">Все компании</option>'+comps.map(function(c){return '<option value="'+c.id+'"'+(flt.company===String(c.id)?' selected':'')+'>'+esc(c.name||'')+'</option>'}).join('')+'</select>';
    var clientSet={};rows.forEach(function(r){if(r.client_name)clientSet[clientLabel(r)]=1});
    var clientFilter='<select class="inl cmsel hflt" data-flt="client" aria-label="Фильтр клиента"><option value="">Все клиенты</option>'+Object.keys(clientSet).sort().map(function(n){return '<option'+(flt.client===n?' selected':'')+'>'+esc(n)+'</option>'}).join('')+'</select>';
    $('cmTbl').innerHTML='<thead><tr>'+h.map(function(x,i){return '<th>'+x+(i===2?'<br>'+companyFilter:i===4?'<br>'+clientFilter:'')+'</th>'}).join('')+'</tr></thead><tbody>'+
      (list.length?list.map(function(r){return '<tr class="row" data-k="'+key(r)+'">'+
        '<td class="dt" data-l="Дата">'+dateInput(r,'deal_date','Дата')+'</td>'+
        '<td data-l="Номер полиса">'+textInput(r,'policy_number','Номер полиса','Номер полиса')+'</td>'+
        '<td data-l="Компания по сотрудничеству"><select class="ce" data-k="'+key(r)+'" data-f="company_id" aria-label="Компания по сотрудничеству">'+compOpts(r)+'</select></td>'+
        '<td data-l="Компания страхового полиса">'+textInput(r,'insurance_company','Компания страхового полиса','Страховая компания')+'</td>'+
        '<td class="cmcl" data-l="Клиент">'+textInput(r,'client_name','Клиент','Номер или имя')+'</td>'+
        '<td class="dt" data-l="Дата окончания страхового полиса">'+dateInput(r,'until','Дата окончания страхового полиса')+'</td>'+
        '<td><button type="button" class="lnx" data-del="'+key(r)+'" aria-label="Удалить полис">×</button></td></tr>'}).join(''):'<tr><td colspan="'+h.length+'" class="empty">Полисов пока нет.</td></tr>')+'</tbody>';
    updateBar();
  }
  function dbRow(r){return {deal_date:r.deal_date,policy_number:r.policy_number||null,company_id:r.company_id||null,
    insurance_company:r.insurance_company||null,case_no:r.case_no,member_no:r.member_no||0,client_name:r.client_name||null,
    product:'health',rate_type:'pct'};}
  function save(){
    if(saving||!dirty())return;
    var s=snap(),old=orig,changes=[],gone=[];
    rows.forEach(function(r){var k=key(r);if(!old[k]||!same(s[k],old[k]))changes.push({r:r,fresh:!old[k]})});
    Object.keys(old).forEach(function(k){if(!s[k])gone.push(+k)});
    if(rows.some(function(r){return r.until&&r.case_no==null})){toast('Для уведомлений выберите клиента у каждого полиса со сроком окончания');return}
    saving=true;$('cmSave').disabled=true;var chain=Promise.resolve();
    changes.forEach(function(x){chain=chain.then(function(){
      var q=x.fresh?sb.from('commissions').insert(dbRow(x.r)).select('id').single():sb.from('commissions').update(dbRow(x.r)).eq('id',x.r.id).select('id').single();
      return q.then(function(res){chk(res);x.r.id=res.data.id;return sb.from('client_insurances').upsert({commission_id:x.r.id,until:x.r.until||null,
        notify_stop:x.r.notify_stop&&x.r.notify_stop===x.r.until?x.r.notify_stop:null},{onConflict:'commission_id'}).then(chk)});
    })});
    if(gone.length)chain=chain.then(function(){return sb.from('client_insurances').delete().in('commission_id',gone).then(chk)})
      .then(function(){return sb.from('commissions').delete().in('id',gone).then(chk)});
    chain.then(function(){return load().then(function(){render();toast('Сохранено')})}).catch(function(e){toast('Ошибка сохранения: '+(e&&e.message||e))})
      .then(function(){saving=false;$('cmSave').disabled=false;updateBar()});
  }
  function update(el){
    var r=rows.filter(function(x){return key(x)===el.dataset.k})[0];if(!r)return;
    var f=el.dataset.f,v=el.value.trim();
    if(f==='deal_date'||f==='until'){
      if(v){v=ruToIso(v);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
      else v=null;
    }else if(f==='company_id')v=v?+v:null;
    else v=v.replace(/\s*\n\s*/g,' ')||null;
    el.classList.remove('bad');r[f]=v;
    if(f==='client_name'){
      var p=CLIENTPICK.parse(el.value,clients,r);r.case_no=p.case_no;r.member_no=p.member_no;r.client_name=p.client_name;
      el.value=clientLabel(r);if(p.same)toast('Клиентов с таким именем несколько, проверьте номер');
    }
    updateBar();
  }
  function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
  function add(){var r={id:null,_k:'n'+(++seq),deal_date:today(),policy_number:null,company_id:flt.company?+flt.company:null,
    insurance_company:null,case_no:null,member_no:0,client_name:null,until:null,notify_stop:null,product:'health'};rows.unshift(r);render();
    var x=$('cmTbl').querySelector('tr[data-k="'+r._k+'"]');if(x)x.querySelector('input[data-f="policy_number"]').focus();}

  function build(){
    $('comPane').innerHTML='<div class="apbar"><button type="button" class="btn" id="cmNew">+ Новый полис</button>'+
      '<input class="inl apq" type="search" id="cmQ" placeholder="Полис, компания, клиент" autocomplete="off"></div>'+
      '<div class="apwrap"><table class="aptbl cmtbl" id="cmTbl"></table></div>'+
      '<div class="savebar" id="cmBar" role="region" aria-label="Сохранение полисов" hidden><span class="sbmsg">Есть несохранённые изменения</span>'+
      '<button class="btn ghost" type="button" id="cmCancel">Отмена</button><button class="btn" type="button" id="cmSave">Сохранить</button></div>';
    $('cmNew').addEventListener('click',add);$('cmSave').addEventListener('click',save);
    $('cmCancel').addEventListener('click',function(){load().then(function(){render();toast('Изменения отменены')})});
    $('cmQ').addEventListener('input',function(){flt.q=this.value;render()});
    CLIENTPICK.attach($('comPane'),function(){return clients});
    $('comPane').addEventListener('input',function(e){if(e.target.dataset.f==='deal_date'||e.target.dataset.f==='until')e.target.value=maskDate(e.target.value)});
    $('comPane').addEventListener('change',function(e){if(e.target.dataset.f)update(e.target);else if(e.target.dataset.flt){flt[e.target.dataset.flt]=e.target.value;render()}});
    $('comPane').addEventListener('click',function(e){var b=e.target.closest('[data-del]');if(!b)return;var k=b.dataset.del,r=rows.filter(function(x){return key(x)===k})[0];
      if(r&&r.id!=null&&!window.confirm('Удалить полис?'))return;rows=rows.filter(function(x){return key(x)!==k});render()});
  }
  build();
  window.addEventListener('beforeunload',function(e){if(dirty()){e.preventDefault();e.returnValue=''}});
  window.COMM={filter:function(cn,mn){want={cn:cn,mn:mn}},show:function(){return load().then(applyWant).then(render).catch(function(e){toast('Не удалось загрузить данные: '+(e&&e.message||e))})},
    reset:function(){rows=[];comps=[];clients=[];orig=null;flt={q:'',company:'',client:''};$('cmTbl').innerHTML='';$('cmBar').hidden=true;$('tabCom').hidden=true},isDirty:dirty,
    GROUPS:[],PROD:{}};
})();
