(function(){
  'use strict';
  /* Вкладка «Подачи в процессе»: таблица всех подач со стадией и сроком ответа на дозапрос.
     Строка = один человек = одна подача. Дозапросов у подачи может быть сколько угодно.
     Стадия считается сама по заполненным датам. Срок = 10 рабочих дней от даты дозапроса
     без суббот, воскресений и праздников из справочника (Аликанте). */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso,nameOf=C.nameOf;
  var $=function(id){return document.getElementById(id)};

  var RESP_DAYS=10;
  var ISO=/^(\d{4})-(\d{2})-(\d{2})$/;

  var apps=[],hol={},holYears={},holList=[],svcList=[],isAdmin=false,loaded=false,loading=false,loadP=null,loadSeq=0;
  var showDone=true,hideResult=true,showDates=true,openReqs={},query='',newSeq=0;
  var cur=null,askCb=null;

  /* ---------- даты и рабочие дни ---------- */
  function p2(n){return n<10?'0'+n:''+n}
  function utcOf(iso){var r=ISO.exec(iso);return Date.UTC(+r[1],+r[2]-1,+r[3])}
  function isoOf(t){var d=new Date(t);return d.getUTCFullYear()+'-'+p2(d.getUTCMonth()+1)+'-'+p2(d.getUTCDate())}
  function todayIso(){var t=new Date();return t.getFullYear()+'-'+p2(t.getMonth()+1)+'-'+p2(t.getDate())}
  function diffDays(a,b){return Math.round((utcOf(b)-utcOf(a))/864e5)}
  // n-й рабочий день после даты (сама дата не считается; суббота, воскресенье и праздники пропускаются)
  function addWorkdays(iso,n){
    var t=utcOf(iso);
    while(n>0){
      t+=864e5;
      var w=new Date(t).getUTCDay();
      if(w===0||w===6||hol[isoOf(t)])continue;
      n--;
    }
    return isoOf(t);
  }
  function reqDue(r){
    if(!r||!r.requested_on||!validIso(r.requested_on))return null;
    var due=addWorkdays(r.requested_on,RESP_DAYS);
    // если праздники нужного года не внесены, срок может быть неточным
    var approx=!holYears[r.requested_on.slice(0,4)]||!holYears[due.slice(0,4)];
    return {date:due,approx:approx};
  }
  function dueInfo(due,today){
    var left=diffDays(today,due.date),txt,cls='';
    if(left<0){txt='просрочено на '+(-left)+' дн.';cls='crit'}
    else if(left===0){txt='сегодня последний день';cls='crit'}
    else{txt='осталось '+left+' дн.';cls=left<=3?'crit':(left<=7?'warn':'')}
    return {left:left,txt:txt,cls:cls};
  }

  /* ---------- стадия ---------- */
  function sortReqs(a){
    return (a.application_requests||[]).slice().sort(function(x,y){
      var dx=x.requested_on||'9999',dy=y.requested_on||'9999';
      return dx<dy?-1:dx>dy?1:(x.id||0)-(y.id||0);
    });
  }
  function stageOf(a){
    var rs=sortReqs(a).filter(function(q){return q.requested_on&&validIso(q.requested_on)}),n=rs.length,last=rs[n-1];
    if(a.decision)return {txt:'Решение: '+a.decision,cls:a.decision==='positivo'?'ok':(a.decision==='cambiado'?'warn':'bad'),done:true};
    if(last&&!last.answered_on)return {txt:'Дозапрос '+n+': нужно ответить',cls:'warn',wait:last};
    if(last)return {txt:'Ответ на дозапрос '+n+' подан, ждём решения',cls:'info'};
    if(a.filed_on)return {txt:'Подано, ждём решения',cls:'info'};
    return {txt:'Подготовка (ещё не подано)',cls:'mute'};
  }
  function analyse(a,today){
    var st=stageOf(a),due=null,di=null,prio,sub;
    if(st.wait){due=reqDue(st.wait);if(due)di=dueInfo(due,today)}
    // порядок стадий — такой же, как в фильтре «Стадия»: 0 дозапрос: нужно ответить, 1 ответ подан, 2 подано,
    // 3 подготовка, 4 cambiado, 5 negativo, 6 positivo
    var decided=a.decided_on&&validIso(a.decided_on)?-utcOf(a.decided_on)/864e5:0;
    var filed=a.filed_on&&validIso(a.filed_on)?utcOf(a.filed_on)/864e5:1e9;
    if(st.done){prio=a.decision==='cambiado'?4:(a.decision==='negativo'?5:6);sub=decided}
    else if(st.wait){prio=0;sub=due?utcOf(due.date)/864e5:1e9}
    else if(st.cls==='mute'){prio=3;sub=filed}
    else{prio=sortReqs(a).some(function(q){return q.requested_on&&validIso(q.requested_on)})?1:2;sub=filed}
    var c=a.clients||{};
    return {a:a,st:st,due:due,di:di,prio:prio,sub:sub,cn:c.case_no,mn:c.member_no,name:nameOf(c),reqs:sortReqs(a)};
  }
  function lessKey(x,y){return x.prio!==y.prio?x.prio<y.prio:x.sub<y.sub}

  /* ---------- загрузка ---------- */
  function load(){
    if(loading)return loadP||Promise.resolve();
    loading=true;var seq=++loadSeq;
    loadP=Promise.all([
      sb.from('applications').select('*,clients(id,case_no,member_no,first_name,last_name),application_requests(id,requested_on,answered_on)'),
      sb.from('holidays').select('day,name,scope').order('day'),
      Promise.resolve({}),
      sb.from('services').select('id,name,sort_order,docs').order('sort_order').order('name')
    ]).then(function(rs){
      if(seq!==loadSeq)return false;
      var err=rs[0].error||rs[1].error||rs[3].error;
      if(err)throw err;
      apps=rs[0].data||[];
      apps.forEach(function(a){(a.application_requests||[]).forEach(function(q){q._k=String(q.id)})});
      holList=rs[1].data||[];hol={};holYears={};
      holList.forEach(function(h){hol[h.day]=h;holYears[h.day.slice(0,4)]=1});
      svcList=rs[3].data||[];
      isAdmin=!!(window.ACL&&ACL.isAdmin());
    }).then(function(ok){if(ok!==false&&seq===loadSeq){takeOrig();loaded=true}},function(e){if(seq===loadSeq){loaded=false;toast('Не удалось загрузить подачи: '+(e&&e.message||e))}}).then(function(){if(seq===loadSeq){loading=false;loadP=null}});
    return loadP;
  }

  /* ---------- таблица ---------- */
  function money(v){
    if(v==null||v==='')return '';
    return (+v).toLocaleString('ru-RU',{minimumFractionDigits:0,maximumFractionDigits:2});
  }
  // Дозапросов может быть сколько угодно: они идут построчно внутри ячейки (1, 2, 3...),
  // поэтому ширина таблицы не растёт, а строка клиента становится выше только у тех, у кого их много.
  // Колонки «Дозапросы» и «Ответы» выровнены построчно: строка N слева и справа относится к одному дозапросу.
  // Все поля, кроме вычисляемых (стадия, срок, долг), правятся прямо в ячейках и сохраняются сразу.
  function cell(a,k,cls,extra){
    return '<input class="ce '+(cls||'')+'" type="text" autocomplete="off" data-k="'+k+'" '+(extra||'')+' value="'+esc(a[k]==null?'':a[k])+'">';
  }
  function dcell(a,k){
    return '<input class="ce dt" type="text" inputmode="numeric" placeholder="ДД.ММ.ГГГГ" maxlength="10" autocomplete="off" data-k="'+k+'" value="'+esc(a[k]?isoToRu(a[k]):'')+'">';
  }
  // «Получен результат»: галочка; строка с галочкой подсвечивается жёлтым
  function rescell(a){
    return '<label class="resck" title="Получен результат"><input type="checkbox" class="ce" data-k="result_received"'+(a.result_received?' checked':'')+(isResult(a.decision)?' disabled':'')+' aria-label="Получен результат"></label>';
  }
  // Услуга: можно выбрать из справочника (стрелка) или ввести своё значение
  function svcSel(a){
    var v=a.service||'',o='<option value="">▾</option>';
    svcList.forEach(function(x){o+='<option>'+esc(x.name)+'</option>'});
    o+='<option value="__own">✎ Ввести своё значение</option>';
    return '<div class="svcw"><textarea class="ce" rows="1" data-k="service" placeholder="Выбрать услугу" spellcheck="false">'+esc(v)+'</textarea>'
      +'<select class="svcpick" tabindex="-1" aria-label="Выбрать из справочника">'+o+'</select></div>';
  }
  function decSel(a){
    return '<div class="selw"><span class="selt">'+esc(a.decision||'')+'</span><select class="ce" data-k="decision"><option value="">нет решения</option><option'+(a.decision==='positivo'?' selected':'')+'>positivo</option><option'+(a.decision==='negativo'?' selected':'')+'>negativo</option><option'+(a.decision==='cambiado'?' selected':'')+'>cambiado</option></select></div>';
  }
  function reqLines(r,key){
    var h=r.reqs.map(function(q,i){
      var v=q[key]?isoToRu(q[key]):'';
      var inp='<input class="ce dt" type="text" inputmode="numeric" placeholder="ДД.ММ.ГГГГ" maxlength="10" autocomplete="off" data-rq="'+q._k+'" data-rf="'+key+'" value="'+esc(v)+'">';
      var x=key==='answered_on'?'<button type="button" class="lnx" data-delreq="'+q._k+'" title="Удалить дозапрос" aria-label="Удалить дозапрос '+(i+1)+'">×</button>':'';
      return '<div class="ln"><span class="ln-n">'+(i+1)+'</span>'+inp+x+'</div>';
    }).join('');
    if(key==='requested_on')h+='<button type="button" class="lnadd" data-addreq="'+r.a.id+'">+ дозапрос</button>';
    return h;
  }
  function stageCell(r){return '<span class="bdg '+r.st.cls+'">'+esc(r.st.txt)+'</span>'}
  function dueCell(r){
    if(!r.due)return r.st.wait?'<span class="hint">нет даты дозапроса</span>':'';
    return '<div class="due '+r.di.cls+'">'+(r.due.approx?'≈ ':'')+'до '+isoToRu(r.due.date)+'</div><div class="hint '+(r.di.cls==='crit'?'bad':'')+'">'+r.di.txt+(r.due.approx?' (праздники этого года не внесены)':'')+'</div>';
  }
  /* ---------- номера дел (Expediente) ---------- */
  // Номеров может быть несколько: в базе они лежат одной строкой через запятую, в таблице — по одному в строке.
  function expList(v){return String(v||'').split(/\s*[,;\n]\s*/).map(function(x){return x.trim()}).filter(Boolean)}
  function expInput(v){return '<input class="ce expn" type="text" autocomplete="off" data-exp="1" aria-label="Expediente" value="'+esc(v)+'">'}
  function expCell(r){
    var l=expList(r.a.expediente);
    return (l.length?l:['']).map(expInput).join('');
  }
  function saveExp(a,el){
    var td=el.closest('td');
    var list=[];Array.prototype.forEach.call(td.querySelectorAll('[data-exp]'),function(i){list=list.concat(expList(i.value))});
    a.expediente=list.join(', ')||null;
    // пустую или составную (несколько номеров через запятую) строку раскладываем заново
    var n=expList(el.value).length;
    if(n!==1)refreshRow(a.id,['exp']);else el.value=el.value.trim();
    updateBar();
  }

  /* ---------- документы для подачи ---------- */
  // Список берётся из справочника по названию услуги. Непредоставленные видны сразу, предоставленные свёрнуты.
  var docsOpen={};
  function docsOfSvc(name){
    var n=String(name||'').trim().toLowerCase(),list=[];
    if(n)svcList.forEach(function(x){if(x.name.trim().toLowerCase()===n)list=x.docs||[]});
    return list;
  }
  // own — документ вписан прямо в этой подаче (в справочнике его нет), его можно убрать крестиком
  function docLine(d,on){
    var l='<label class="doc'+(on?' got':(d.extra?' extra':' main'))+'"><input type="checkbox" data-doc="'+esc(d.id)+'"'+(on?' checked':'')+'><span>'+esc(d.name)+'</span></label>';
    return d.own?'<div class="docrow">'+l+'<button type="button" class="lnx" data-docdel="'+esc(d.id)+'" title="Убрать документ из этой подачи" aria-label="Убрать документ '+esc(d.name)+'">×</button></div>':l;
  }
  function docAddBtns(){
    return '<div class="docadd"><button type="button" class="lnadd" data-docadd="0">+ документ</button><button type="button" class="lnadd" data-docadd="1">+ дополнительный</button></div>';
  }
  function docInput(td,extra){
    var box=td.querySelector('.docadd');if(!box)return;
    box.innerHTML='<input class="ce docnew" type="text" autocomplete="off" data-extra="'+extra+'" placeholder="'+(extra?'Дополнительный документ':'Название документа')+', Enter" aria-label="Новый документ">';
    box.firstChild.focus();
  }
  // Добавляет вписанный документ; again — оставить поле открытым для следующего
  function docCommit(el,again){
    if(el._done)return;el._done=true;
    var tr=el.closest('tr.row'),a=tr&&findApp(+tr.getAttribute('data-id'));if(!a)return;
    var name=el.value.trim().replace(/\s+/g,' '),extra=el.getAttribute('data-extra')==='1';
    if(name){
      var all=docsOfSvc(a.service).concat(a.docs_own||[]);
      if(all.some(function(d){return d.name.toLowerCase()===name.toLowerCase()}))toast('Такой документ уже есть в списке');
      else a.docs_own=(a.docs_own||[]).concat([{id:'o'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:name,extra:extra}]);
    }
    refreshRow(a.id,['docs']);updateBar();
    if(again&&name)docInput(trOf(a.id).querySelector('td[data-col="docs"]'),extra?1:0);
  }
  function docDel(a,id){
    a.docs_own=(a.docs_own||[]).filter(function(d){return d.id!==id});
    a.docs_provided=(a.docs_provided||[]).filter(function(x){return x!==id});
    refreshRow(a.id);updateBar();
  }
  function docsCell(r){
    var list=docsOfSvc(r.a.service).concat((r.a.docs_own||[]).map(function(d){return {id:d.id,name:d.name,extra:d.extra,own:true}}));
    if(!list.length)return (r.a.service?'<span class="hint">список не задан в справочнике</span>':'')+docAddBtns();
    var has={};(r.a.docs_provided||[]).forEach(function(id){has[id]=1});
    var h='';
    [[false,'Основные'],[true,'Дополнительные']].forEach(function(g){
      var miss=list.filter(function(d){return !!d.extra===g[0]&&!has[d.id]});
      if(miss.length)h+='<div class="docg'+(g[0]?' extra':'')+'">'+g[1]+': не хватает '+miss.length+'</div>'+miss.map(function(d){return docLine(d,false)}).join('');
    });
    if(!h)h='<div class="docok">✓ Все документы есть</div>';
    var got=list.filter(function(d){return has[d.id]});
    if(got.length)h+='<details class="docgot"'+(docsOpen[r.a.id]?' open':'')+'><summary>Предоставлено: '+got.length+'</summary>'+got.map(function(d){return docLine(d,true)}).join('')+'</details>';
    return h+docAddBtns();
  }
  function toggleDoc(a,el){
    var id=el.getAttribute('data-doc'),list=(a.docs_provided||[]).filter(function(x){return x!==id});
    if(el.checked)list.push(id);
    a.docs_provided=list.sort();
    refreshRow(a.id);updateBar();
  }
  function anyOpen(o){for(var k in o)return true;return false}
  function pruneOpen(rows){
    [openReqs].forEach(function(o){Object.keys(o).forEach(function(k){if(!rows.some(function(r){return String(r.a.id)===k}))delete o[k]})});
  }
  function columns(){
    var cols=[
      {id:'no',h:'№',c:'c-no',f:function(r){return r.a._new?'<button type="button" class="lnx" data-delnew="'+r.a.id+'" title="Убрать новую строку" aria-label="Убрать новую строку">×</button>':r.cn+'.'+r.mn}},
      {id:'nm',h:'Имя и фамилия',c:'c-nm',f:function(r){return r.a._new?newCli(r.a):'<button type="button" class="nmb" data-open="'+r.a.id+'" title="Действия с подачей">'+esc(r.name)+'</button>'}},
      {id:'svc',h:'Услуга',c:'svc',f:function(r){return svcSel(r.a)}},
      {id:'exp',h:'Expediente',c:'exp',f:expCell},
      {id:'docs',h:'Документы для подачи',c:'docl',f:docsCell}
    ];
    if(showDates)cols.push(
      {id:'arr',h:'Дата приезда',c:'dt',f:function(r){return dcell(r.a,'arrival_on')}},
      {id:'visa',h:'Виза до',c:'dt',f:function(r){return dcell(r.a,'visa_until')}}
    );
    cols.push({id:'filed',h:'Дата подачи',c:'dt',f:function(r){return dcell(r.a,'filed_on')}});
    if(showDates||anyOpen(openReqs))cols.push(
      {id:'rq',g:'r',h:'Дозапросы (дата)',c:'dt rl',f:function(r){return reqLines(r,'requested_on')}},
      {id:'ra',g:'r',h:'Ответы на дозапросы',c:'dt rl',f:function(r){return reqLines(r,'answered_on')}}
    );
    cols.push(
      {id:'stg',h:'Стадия',c:'stg',f:stageCell},
      {id:'due',h:'Срок ответа на дозапрос',c:'due-c',f:dueCell}
    );
    if(showDates)cols.push(
      {id:'dec',h:'Решение',c:'dec',f:function(r){return decSel(r.a)}},
      {id:'decd',h:'Дата решения',c:'dt',f:function(r){return dcell(r.a,'decided_on')}}
    );
    cols.push({id:'cmt',h:'Комментарий',c:'cmt',f:function(r){return '<textarea class="ce" rows="1" data-k="comment">'+esc(r.a.comment||'')+'</textarea>'}});
    cols.push({id:'res',h:'Получен\nрезультат',c:'resc',f:function(r){return rescell(r.a)}});
    return cols;
  }
  // новая подача: клиент выбирается прямо в строке (поиск по номеру или имени)
  function cliLabel(c){return c.case_no+'.'+c.member_no+' '+nameOf(c)}
  function newCli(a){
    var c=a.clients;
    return '<input class="ce newcli'+(c?'':' need')+'" type="text" list="apCliList" autocomplete="off" data-newcli="1" placeholder="Клиент: номер или имя" value="'+esc(c?cliLabel(c):'')+'">';
  }
  function cliDatalist(){
    var dl=$('apCliList');
    if(!dl){dl=document.createElement('datalist');dl.id='apCliList';document.body.appendChild(dl)}
    dl.innerHTML=C.getClients().map(function(c){return '<option value="'+esc(cliLabel(c))+'">'}).join('');
  }
  function addNew(preset){
    var a={id:-(++newSeq),_new:true,client_id:null,clients:null,service:null,expediente:null,arrival_on:null,visa_until:null,filed_on:null,
      decision:null,decided_on:null,result_received:false,comment:null,application_requests:[]};
    if(preset)Object.keys(preset).forEach(function(k){a[k]=preset[k]});
    apps.push(a);cliDatalist();render();updateBar();
    var tr=trOf(a.id);
    if(tr){tr.scrollIntoView({block:'nearest'});var i=tr.querySelector('[data-newcli]');if(i)i.focus()}
    return a;
  }
  function pickNewCli(a,el){
    var v=el.value.trim(),hit=null;
    C.getClients().forEach(function(c){if(cliLabel(c)===v)hit=c});
    if(!hit&&v){
      // введён только номер «5.0» или «5» — берём точное совпадение номера
      var m=/^(\d+)(?:\.(\d+))?$/.exec(v);
      if(m)C.getClients().forEach(function(c){if(String(c.case_no)===m[1]&&String(c.member_no)===(m[2]||'0'))hit=c});
    }
    if(v&&!hit){el.classList.add('bad');toast('Выберите клиента из списка');return}
    el.classList.remove('bad');
    a.client_id=hit?hit.id:null;a.clients=hit?{id:hit.id,case_no:hit.case_no,member_no:hit.member_no,first_name:hit.first_name,last_name:hit.last_name}:null;
    el.value=hit?cliLabel(hit):'';el.classList.toggle('need',!hit);
    syncFamily(a,hit);
    updateBar();
  }
  // Если у клиента есть семья (несколько человек в одном деле), для остальных членов семьи сразу появляются свои новые строки.
  // Строки, добавленные автоматически при прошлом выборе в этой же строке, заменяются; вручную добавленные не трогаем.
  function syncFamily(a,hit){
    var gone=a._auto||[];
    apps=apps.filter(function(x){return !(x._new&&gone.indexOf(x.id)>=0)});
    a._auto=[];
    if(!hit){render();return}
    var taken={};
    apps.forEach(function(x){if(x._new&&x.client_id)taken[x.client_id]=1});
    var fam=C.getClients().filter(function(c){return c.case_no===hit.case_no&&c.id!==hit.id&&!taken[c.id]})
      .sort(function(x,y){return x.member_no-y.member_no});
    var at=apps.indexOf(a)+1;
    fam.forEach(function(c){
      var n={id:-(++newSeq),_new:true,client_id:c.id,clients:{id:c.id,case_no:c.case_no,member_no:c.member_no,first_name:c.first_name,last_name:c.last_name},
        service:null,expediente:null,arrival_on:null,visa_until:null,filed_on:null,decision:null,decided_on:null,result_received:false,comment:null,application_requests:[]};
      apps.splice(at++,0,n);a._auto.push(n.id);
    });
    render();
    if(fam.length)toast('Добавлены подачи для семьи: '+fam.length);
  }
  // сортировка по «Дате подачи» щелчком по заголовку: '' — обычная (по срочности), 'desc', 'asc'
  var filedDir='';
  function lessRow(x,y){
    if(!filedDir)return lessKey(x,y);
    var a=x.a.filed_on||'',b=y.a.filed_on||'';
    if(!a||!b)return a&&!b?true:(!a&&b?false:lessKey(x,y)); // без даты — в конце
    if(a===b)return lessKey(x,y);
    return filedDir==='asc'?a<b:a>b;
  }
  $('apTbl').addEventListener('click',function(e){
    if(!e.target.closest||!e.target.closest('button[data-sortfiled]'))return;
    filedDir=filedDir===''?'desc':(filedDir==='desc'?'asc':'');
    render();
  });
  // фильтры в шапке таблицы. '' — все; NONE — услуга не указана
  var fltSvc='',fltStg='',fltCli='',NONE='__none';
  function svcKeyOf(a){return String(a.service||'').trim()||NONE}
  function stgKeyOf(st){return st.txt.replace(/ \d+/,'')} // «Дозапрос 2: …» и «Дозапрос 1: …» — одна стадия
  function passFlt(r){return (!fltCli||!!fltCli[r.cn])&&(!fltSvc||svcKeyOf(r.a)===fltSvc)&&(!fltStg||stgKeyOf(r.st)===fltStg)}
  function fltHtml(id){
    var today=todayIso(),seen={};
    var cur=id==='svc'?fltSvc:fltStg;
    apps.forEach(function(a){
      var key,label;
      // выбранный пункт остаётся в списке, даже если его подачи сейчас скрыты
      if(a._new)return;
      if(id==='svc'){key=svcKeyOf(a);label=key===NONE?'Не указана':key}
      else if(id==='svc'){key=svcKeyOf(a);label=key===NONE?'Не указана':key}
      else{key=stgKeyOf(stageOf(a));label=key}
      if(key===cur||!(hideResult&&a.result_received))seen[key]=label;
    });
    var all=id==='stg'?'Любая':'Все',what=id==='svc'?'услуга':'стадия';
    return '<select class="inl cmsel hflt" data-apflt="'+id+'" aria-label="Фильтр: '+what+'"><option value="">'+all+'</option>'
      +Object.keys(seen).sort(function(a,b){return (a===NONE)-(b===NONE)||seen[a].localeCompare(seen[b],'ru')}).map(function(k){
        return '<option value="'+esc(k)+'"'+(k===cur?' selected':'')+'>'+esc(seen[k])+'</option>';
      }).join('')+'</select>';
  }
  $('apTbl').addEventListener('change',function(e){
    var id=e.target.getAttribute&&e.target.getAttribute('data-apflt');if(!id)return;
    if(id==='svc')fltSvc=e.target.value;else fltStg=e.target.value;
    render();
  });
  /* ---------- фильтр по клиентам, как в «Услугах»: семья выбирается целиком, применяется кнопкой «Показать» ---------- */
  // fltCli: '' — все, иначе {номер дела: true}. pick — отметки в открытом списке, ещё не применённые
  var pick={},cliQ='',none=false; // none — все галочки сняты, чтобы отметить нужных
  var TR={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'iu','я':'ia'};
  // разные написания латиницей (Iuliia / Yulia, Dmitrii / Dmitry) приводим к одному виду
  function canon(s){return s.toLowerCase().replace(/[yj]/g,'i').replace(/i+/g,'i').replace(/kh/g,'h').replace(/x/g,'ks')}
  // имя совпало: как набрано, в другой раскладке или русскими буквами (в том числе набранными латинской раскладкой)
  function nameHit(name,q){
    return q.trim().split(/\s+/).every(function(t){
      if(LK.has(name,t))return true;
      return LK.variants(t).some(function(v,i){
        if(!/^[а-яё-]+$/.test(v)||(i&&v.length<3))return false;
        var l=canon(v.replace(/[а-яё]/g,function(c){return TR[c]}));
        return !!l&&canon(name).indexOf(l)>=0;
      });
    });
  }
  function cliAll(){
    var today=todayIso(),seen={},out=[];
    apps.forEach(function(a){
      if(a._new)return;
      var r=analyse(a,today);
      if(seen[a.client_id]||(hideResult&&a.result_received)||(!showDone&&r.st.done))return; // те же условия, что у строк таблицы
      seen[a.client_id]=1;out.push(r);
    });
    return out.sort(function(x,y){return x.cn-y.cn||x.mn-y.mn});
  }
  function cliFound(){
    var all=cliAll(),q=cliQ.trim();
    if(!q)return all;
    var cases={};
    all.forEach(function(r){
      var no=r.cn+'.'+r.mn;
      if(/^[\d.,]+$/.test(q)?no.indexOf(q.replace(',','.'))===0:nameHit(r.name,q))cases[r.cn]=1;
    });
    return all.filter(function(r){return cases[r.cn]});
  }
  function syncCli(){
    var n=fltCli?cliAll().filter(function(r){return fltCli[r.cn]}).length:0;
    var h=document.querySelector('#apTbl [data-clibtn]');
    if(h)h.textContent=(n?'Выбрано: '+n:'Все')+' ▾';
    $('apCliM').textContent='Клиенты: '+(n?n:'все')+' ▾';
  }
  function drawCli(){
    var box=$('apCliList'),top=box.scrollTop,list=cliFound(),head={},every=!none&&!Object.keys(pick).length;
    list.forEach(function(r){if(!r.mn)head[r.cn]=1});
    box.innerHTML=(cliQ.trim()?'':'<label class="fltrow"><input type="checkbox" data-cc="all"'+(every?' checked':'')+'><span class="fn">Все</span></label>')
      // отступ только там, где над членом семьи стоит его .0
      +(list.map(function(r){return '<label class="fltrow'+(r.mn>0&&head[r.cn]?' fam':'')+'"><input type="checkbox" data-cc="'+r.cn+'"'+(every&&!cliQ.trim()||pick[r.cn]?' checked':'')+'><span class="fn"><i class="cn">'+r.cn+'.'+r.mn+'</i> '+esc(r.name)+'</span></label>'}).join('')||'<div class="hint">Никого не найдено</div>');
    box.scrollTop=top;
    var n=cliAll().filter(function(r){return pick[r.cn]}).length;
    $('apCliShow').disabled=none&&!cliQ.trim();
    $('apCliShow').textContent=none&&!cliQ.trim()?'Отметьте клиента':n?'Показать: '+n:(cliQ.trim()?'Показать найденных: '+list.length:'Показать всех');
  }
  function openCli(btn){
    none=false;pick=Object.assign({},fltCli||{});cliQ=$('apCliQ').value='';
    var p=$('apCli'),b=btn.getBoundingClientRect();
    p.hidden=false;drawCli();$('apCliList').scrollTop=0;
    p.style.left=Math.max(8,Math.min(b.left,window.innerWidth-p.offsetWidth-8))+'px';
    p.style.top=(b.bottom+4)+'px';
    $('apCliList').style.maxHeight=Math.max(120,Math.min(240,window.innerHeight-b.bottom-100))+'px';
    if(window.innerWidth>760)$('apCliQ').focus();
  }
  function closeCli(){$('apCli').hidden=true}
  // «Показать»: отмеченные семьи; если ничего не отмечено, но набран текст — все найденные
  function showCli(){
    if(!Object.keys(pick).length&&cliQ.trim()){
      cliFound().forEach(function(r){pick[r.cn]=true});
      if(!Object.keys(pick).length)return;
    }
    fltCli=Object.keys(pick).length?Object.assign({},pick):'';
    closeCli();render();
  }
  $('apCliQ').addEventListener('input',function(){cliQ=this.value;drawCli()});
  $('apCliQ').addEventListener('keydown',function(e){if(e.key==='Enter'&&!$('apCli').hidden){e.preventDefault();showCli()}});
  $('apCliShow').addEventListener('click',showCli);
  $('apCli').addEventListener('change',function(e){
    var k=e.target.getAttribute('data-cc');if(k==null)return;
    // пока выбраны все, нажатие на человека оставляет только его семью; дальше отметки добавляются и снимаются
    if(k==='all'){pick={};none=!e.target.checked}
    else if(!Object.keys(pick).length){pick={};pick[k]=true}
    else if(e.target.checked)pick[k]=true;
    else delete pick[k];
    if(k!=='all')none=!Object.keys(pick).length;
    // таблица меняется сразу, список остаётся открытым
    fltCli=Object.keys(pick).length?Object.assign({},pick):'';
    render();drawCli();
  });
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-clibtn]');
    if(b){if($('apCli').hidden)openCli(b);else closeCli();return}
    if(e.target.isConnected&&!$('apCli').contains(e.target))closeCli();
  });
  // список висит поверх страницы: при прокрутке колесом вне списка закрываем
  window.addEventListener('wheel',function(e){if(!$('apCli').hidden&&!$('apCli').contains(e.target))closeCli()},{capture:true,passive:true});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeCli()});

  function visibleRows(){
    var today=todayIso(),q=query.trim().toUpperCase(),all=apps.map(function(a){return analyse(a,today)});
    // новые (ещё не сохранённые) строки всегда внизу таблицы
    var fresh=all.filter(function(r){return r.a._new}),rows=all.filter(function(r){return !r.a._new});
    var total=rows.length;
    rows=rows.filter(function(r){
      if(!showDone&&r.st.done)return false;
      if(hideResult&&r.a.result_received)return false; // показываются только с галочкой «Показать клиентов, по которым получен результат»
      if(!passFlt(r))return false;
      if(q&&(!nameHit(r.name,q)&&!LK.has(r.a.expediente||'',q)&&!LK.has(r.a.service||'',q)))return false;
      return true;
    });
    // Вместе остаются только члены одной семьи (в деле несколько людей); их место определяет самая срочная подача.
    // Две подачи одного человека сортируются каждая сама по себе.
    var mem={};
    rows.forEach(function(r){(mem[r.cn]=mem[r.cn]||{})[r.mn]=1});
    var best={};
    rows.forEach(function(r){
      r.gk=Object.keys(mem[r.cn]).length>1?'c'+r.cn:'r'+r.a.id;
      if(!best[r.gk]||lessRow(r,best[r.gk]))best[r.gk]=r;
    });
    rows.sort(function(x,y){
      if(x.gk!==y.gk){
        var bx=best[x.gk],by=best[y.gk];
        if(lessRow(bx,by))return -1;if(lessRow(by,bx))return 1;
        if(x.cn!==y.cn)return x.cn-y.cn;
        return x.gk<y.gk?-1:1;
      }
      // внутри семьи — тот же порядок стадий (при сортировке по дате подачи — по номеру)
      if(!filedDir&&x.prio!==y.prio)return x.prio-y.prio;
      if(x.mn!==y.mn)return x.mn-y.mn;
      return lessRow(x,y)?-1:(lessRow(y,x)?1:0);
    });
    return {rows:rows.concat(fresh),total:total};
  }
  // «Показать всех клиентов» видна, только пока что-то отфильтровано: введён поиск или скрыты клиенты с полученным результатом
  function filtered(){return !!(query.trim()||fltCli||fltSvc||fltStg)}
  function syncFilters(){
    var c=$('apShowRes'),b=$('apAll');
    if(c)c.checked=!hideResult;
    if(b)b.hidden=!filtered();
    syncCli();
  }
  function resetFilters(){query='';fltCli='';fltSvc='';fltStg='';var q=$('apQ');if(q)q.value='';render()}
  // телефон: какие карточки развёрнуты
  var openCards={};
  $('apTbl').addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button[data-card]');if(!b)return;
    var id=b.getAttribute('data-card'),tr=b.closest('tr');
    openCards[id]=tr.classList.toggle('open');
    b.textContent=openCards[id]?'Свернуть':'Все поля';
    autosize(tr);
  });
  function render(){
    var pane=$('appsPane');if(!pane)return;
    var vr=visibleRows(),rows=vr.rows,cnt={};
    pruneOpen(rows);
    var cols=columns();
    var mems={};
    // семья = в деле несколько разных людей; две подачи одного человека семьёй не считаются
    rows.forEach(function(r){(mems[r.cn]=mems[r.cn]||{})[r.mn]=1;cnt[r.cn]=Object.keys(mems[r.cn]).length});
    var urgent=rows.filter(function(r){return r.di&&r.di.cls==='crit'}).length;
    $('apSum').innerHTML='В работе: <b>'+apps.filter(function(a){return !a.decision}).length+'</b>'+(urgent?' · срочных: <b class="crit">'+urgent+'</b>':'');
    var h='<thead><tr>'+cols.map(function(c){var t=esc(c.h).replace(/\n/g,'<br>');
      if(c.id==='filed')t='<button type="button" class="cmsort" data-sortfiled title="Сортировать по дате подачи">'+t+' '+(filedDir==='asc'?'▲':filedDir==='desc'?'▼':'↕')+'</button>';
      if(c.id==='nm')t+='<br><button type="button" class="inl cmsel hflt cliflt" data-clibtn aria-label="Фильтр: имя и фамилия">Все ▾</button>';
      if(c.id==='svc'||c.id==='stg')t+='<br>'+fltHtml(c.id);
      return '<th class="'+(c.c||'')+(c.n?' num':'')+'">'+t+'</th>'}).join('')+'</tr></thead><tbody>';
    if(!rows.length){
      h+='<tr><td colspan="'+cols.length+'" class="empty">'+(vr.total?(filtered()?'Ничего не найдено. Нажмите «Показать всех клиентов».':'Нет подач в работе. Клиенты с полученным результатом скрыты.'):'Подач пока нет. Нажмите «+ Новая подача».')+'</td></tr>';
    }
    rows.forEach(function(r){
      h+='<tr class="row'+(r.a._new?' newrow':'')+(cnt[r.cn]>1&&!r.a._new?' fam':'')+(r.a.result_received?' res':'')+(cur&&cur.id===r.a.id?' on':'')+(openCards[r.a.id]?' open':'')+'" data-id="'+r.a.id+'">'+cols.map(function(c){return '<td class="'+(c.c||'')+(c.n?' num':'')+'" data-col="'+c.id+'">'+c.f(r)+'</td>'}).join('')
        +'<td class="mo"><button type="button" class="lnadd" data-card="'+r.a.id+'">'+(openCards[r.a.id]?'Свернуть':'Все поля')+'</button></td></tr>';
    });
    $('apTbl').innerHTML=h+'</tbody>';
    syncFilters();
    autosize($('apTbl'));
  }
  function autosize(root){
    Array.prototype.forEach.call(root.querySelectorAll('textarea.ce'),function(t){t.style.height='auto';t.style.height=Math.max(26,t.scrollHeight+2)+'px'});
  }
  function findApp(id){for(var i=0;i<apps.length;i++)if(apps[i].id===id)return apps[i];return null}
  function trOf(id){return document.querySelector('#apTbl tr.row[data-id="'+id+'"]')}
  // после правки одной ячейки пересчитываем стадию, срок и долг только в этой строке: порядок строк не прыгает под руками
  var CALC={stg:stageCell,due:dueCell,docs:docsCell};
  function refreshRow(id,also){
    var a=findApp(id),tr=trOf(id);if(!a||!tr)return;
    var r=analyse(a,todayIso()),cols=columns(),by={};
    cols.forEach(function(c){by[c.id]=c});
    Object.keys(CALC).concat(also||[]).forEach(function(k){
      var td=tr.querySelector('td[data-col="'+k+'"]');
      if(td&&by[k])td.innerHTML=(CALC[k]||by[k].f)(r);
    });
    tr.classList.toggle('res',!!a.result_received);
    autosize(tr);
    var urgent=0;
    $('apSum').innerHTML='В работе: <b>'+apps.filter(function(x){return !x.decision}).length+'</b>'+(function(){apps.forEach(function(x){var q=analyse(x,todayIso());if(q.di&&q.di.cls==='crit')urgent++});return urgent?' · срочных: <b class="crit">'+urgent+'</b>':''})();
  }

  /* ---------- боковая карточка подачи ---------- */
  function numStr(v){return v==null?'':String(+v)}
  function parseMoney(s){
    s=String(s==null?'':s).trim().replace(/\s/g,'').replace(',','.');
    if(s==='')return {v:null};
    var n=Number(s);
    return isNaN(n)?{err:1}:{v:n};
  }
  function draftFrom(a){
    return {
      id:a?a.id:null,
      d:{
        client_id:a?a.client_id:'',
        service:a&&a.service||'',expediente:a&&a.expediente||'',
        arrival_on:a&&a.arrival_on||'',visa_until:a&&a.visa_until||'',filed_on:a&&a.filed_on||'',
        decision:a&&a.decision||'',decided_on:a&&a.decided_on||'',
        result_received:!!(a&&a.result_received),
        comment:a&&a.comment||''
      },
      reqs:a?sortReqs(a).map(function(r){return {id:r.id,requested_on:r.requested_on||'',answered_on:r.answered_on||''}}):[],
      delReqs:[],
      a:a
    };
  }
  function snap(){return JSON.stringify({d:cur.d,reqs:cur.reqs,del:cur.delReqs})}
  function formDirty(){return !!cur&&snap()!==cur.orig}
  function isDirty(){return formDirty()||tableDirty()}
  function dateInp(k,v,extra){
    return '<input class="inl" type="text" inputmode="numeric" placeholder="ДД.ММ.ГГГГ" maxlength="10" autocomplete="off" '+(extra||'')+' value="'+esc(isoToRu(v))+'">';
  }
  function txtInp(k,v,extra){return '<input class="inl" type="text" autocomplete="off" '+(extra||'')+' value="'+esc(v)+'">'}
  function reqsHtml(){
    var h='';
    cur.reqs.forEach(function(r,i){
      h+='<div class="rq" data-ri="'+i+'"><div class="rqh"><b>Дозапрос '+(i+1)+'</b><span class="rdue" data-rdue="'+i+'"></span><span class="sp"></span><button class="btn small danger" type="button" data-rdel="'+i+'">Удалить</button></div>'
        +'<div class="dgrid"><label>Дата дозапроса'+dateInp('',r.requested_on,'data-ri="'+i+'" data-rf="requested_on"')+'</label>'
        +'<label>Дата ответа на дозапрос'+dateInp('',r.answered_on,'data-ri="'+i+'" data-rf="answered_on"')+'</label></div></div>';
    });
    return h||'<div class="hint">Дозапросов нет.</div>';
  }
  function refreshReqs(){
    $('dReqs').innerHTML=reqsHtml();
    cur.reqs.forEach(function(r,i){refreshReqDue(i)});
  }
  function refreshReqDue(i){
    var r=cur.reqs[i],el=document.querySelector('[data-rdue="'+i+'"]');if(!el)return;
    var txt='',cls='',dd=reqDue(r);
    if(dd){
      if(!r.answered_on){var di=dueInfo(dd,todayIso());txt=(dd.approx?'≈ ':'')+'ответить до '+isoToRu(dd.date)+' ('+di.txt+')';cls=di.cls}
      else if(validIso(r.answered_on)){var ok=r.answered_on<=dd.date;txt=ok?'ответ вовремя':'ответ после срока ('+isoToRu(dd.date)+')';cls=ok?'':'warn'}
    }
    el.textContent=txt;el.className='rdue '+cls;
    var warn=$('dWarn');
    if(warn){
      var f=cur.d.filed_on,bad=cur.reqs.some(function(x){return f&&validIso(f)&&x.requested_on&&validIso(x.requested_on)&&x.requested_on<f});
      warn.textContent=bad?'Дата дозапроса раньше даты подачи: проверьте даты.':'';
    }
  }
  /* ---------- выбор клиента: поиск по имени или номеру, варианты видны уже после первой цифры или буквы ---------- */
  var cbItems=[],cbIdx=-1;
  function clientLabel(c){return c.case_no+'.'+c.member_no+'  '+nameOf(c)}
  function clientMatches(q){
    q=q.trim().toUpperCase();
    var all=C.getClients();
    if(!q)return all.slice(0,50);
    var toks=q.split(/\s+/);
    return all.filter(function(c){
      var no=c.case_no+'.'+c.member_no,nm=nameOf(c).toUpperCase();
      return toks.every(function(t){
        if(/^\d/.test(t))return no.indexOf(t)===0; // цифры: номер дела начинается с введённого (5 → 5.0, 5.1, 50.0)
        return LK.has(nm,t);
      });
    }).slice(0,50);
  }
  function showClientList(){
    var list=$('dCliList'),inp=$('dCliQ');if(!list||!inp)return;
    cbItems=clientMatches(cur.d.client_id?'':inp.value);cbIdx=cbItems.length?0:-1;
    if(!cbItems.length){list.innerHTML='<div class="cbnone">Ничего не найдено</div>'}
    else list.innerHTML=cbItems.map(function(c,i){return '<div class="cbopt'+(i===cbIdx?' on':'')+'" role="option" data-cb="'+i+'"><span class="cbno">'+c.case_no+'.'+c.member_no+'</span> '+esc(nameOf(c))+'</div>'}).join('');
    list.hidden=false;inp.setAttribute('aria-expanded','true');
  }
  function hideClientList(){var l=$('dCliList'),i=$('dCliQ');if(l)l.hidden=true;if(i)i.setAttribute('aria-expanded','false')}
  function markClient(i){
    var els=document.querySelectorAll('#dCliList .cbopt');if(!els.length)return;
    cbIdx=(i+els.length)%els.length;
    Array.prototype.forEach.call(els,function(e,k){e.classList.toggle('on',k===cbIdx)});
    els[cbIdx].scrollIntoView({block:'nearest'});
  }
  function pickClient(c){
    cur.d.client_id=c.id;
    $('dCliQ').value=clientLabel(c).replace(/\s+/g,' ');$('dCliQ').classList.remove('bad');
    $('dCliSel').textContent='';hideClientList();
  }
  // Список «Вид услуги» берётся из справочника; если у подачи значение, которого в справочнике нет, оно остаётся выбранным
  function serviceSelect(){
    var o=svcList.map(function(x){return '<option value="'+esc(x.name)+'">'}).join('');
    return '<input class="inl" data-k="service" list="dSvcList" autocomplete="off" value="'+esc(cur.d.service||'')+'" placeholder="Выберите из списка или введите своё">'
      +'<datalist id="dSvcList">'+o+'</datalist>';
  }
  function dockPad(){
    var dr=$('apDrawer'),pane=$('appsPane');if(!pane)return;
    pane.style.paddingBottom=dr.hidden?'':(dr.offsetHeight+8)+'px';
  }
  if(window.ResizeObserver)new ResizeObserver(dockPad).observe($('apDrawer'));
  function openDrawer(id){
    var a=null;
    if(formDirty()){toast('Сначала сохраните или закройте открытую подачу');return}
    if(tableDirty()){toast('Сначала сохраните или отмените изменения в таблице');return}
    if(id!=null){a=findApp(id);if(!a)return}
    cur=draftFrom(a);
    var cl=a&&a.clients,dr=$('apDrawer');
    var h='<div class="dh"><div><div class="dt">'+(a?esc(nameOf(cl)):'Новая подача')+'</div>'+(a?'<div class="hint">№ '+cl.case_no+'.'+cl.member_no+'</div>':'')+'</div><span class="sp"></span>'
      +(a?(!window.ACL||ACL.can('clients','view')?'<button class="btn small ghost" type="button" id="dOpen">Карточка клиента</button>':'')+'<button class="btn small danger" type="button" id="dDel">Удалить подачу</button>':'')
      +'<button class="btn small ghost" type="button" id="dX" aria-label="Закрыть">✕</button></div>';
    h+='<div class="db"><div class="dcols"><div class="dsec">'
      +(a?'':'<label class="clq">Клиент (поиск по имени или номеру)<span class="cbx"><input class="inl" type="text" id="dCliQ" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="dCliList" placeholder="Номер или имя: например 5 или IVANOV"><div class="cblist" id="dCliList" role="listbox" hidden></div></span><span class="hint" id="dCliSel"></span></label>')
      +'<div class="dgrid">'
      +'<label>Вид услуги'+serviceSelect()+'</label>'
      +'<label>Expediente'+txtInp('',cur.d.expediente,'data-k="expediente"')+'</label>'
      +'<label>Дата приезда'+dateInp('',cur.d.arrival_on,'data-k="arrival_on"')+'</label>'
      +'<label>Виза до'+dateInp('',cur.d.visa_until,'data-k="visa_until"')+'</label>'
      +'<label>Дата подачи'+dateInp('',cur.d.filed_on,'data-k="filed_on"')+'</label><span></span></div>'
      +'<h4>Решение</h4><div class="dgrid"><label>Ответ<select class="inl" data-k="decision"><option value="">— ещё нет —</option>'
      +'<option value="positivo">positivo</option><option value="negativo">negativo</option><option value="cambiado">cambiado</option></select></label>'
      +'<label>Дата ответа'+dateInp('',cur.d.decided_on,'data-k="decided_on"')+'</label></div>'
      +'<label class="chk2 resd"><input type="checkbox" data-k="result_received"'+(cur.d.result_received?' checked':'')+'> Получен результат</label></div>'
      +'<div class="dsec"><h4>Дозапросы</h4><div id="dReqs"></div><div class="hint bad" id="dWarn"></div>'
      +'<div><button class="btn small ghost" type="button" id="dAddReq">+ Добавить дозапрос</button></div></div>'
      +'<div class="dpair">';
    h+='<div class="dcm"><h4>Комментарий</h4><label><textarea class="inl" rows="1" data-k="comment"></textarea></label></div></div></div></div>'
      +'<div class="df"><span class="sp"></span><button class="btn ghost" type="button" id="dCancel">Отмена</button><button class="btn" type="button" id="dSave">Сохранить</button></div>';
    dr.innerHTML=h;dr.hidden=false;
    // поля, значения которых не задаются в разметке
    var dsel=dr.querySelector('select[data-k="decision"]');if(dsel)dsel.value=cur.d.decision||'';
    var cta=dr.querySelector('textarea[data-k="comment"]');if(cta)cta.value=cur.d.comment||'';
    Array.prototype.forEach.call(document.querySelectorAll('#apTbl tr.on'),function(t){t.classList.remove('on')});
    if(a){var tr=trOf(id);if(tr)tr.classList.add('on')}
    cur.orig=snap();
    refreshReqs();
    dockPad();
    if(!a)$('dCliQ').focus();
  }
  function closeDrawer(force){
    if(!cur)return;
    if(!force&&formDirty()){
      ask('Закрыть без сохранения?','Внесённые изменения будут потеряны.','Закрыть без сохранения',function(){closeDrawer(true)});
      return;
    }
    cur=null;$('apDrawer').hidden=true;$('apDrawer').innerHTML='';dockPad();
    Array.prototype.forEach.call(document.querySelectorAll('#apTbl tr.on'),function(t){t.classList.remove('on')});
  }

  /* ---------- ввод в боковой карточке ---------- */
  function readDate(el){
    var mv=maskDate(el.value);
    if(mv!==el.value){el.value=mv;try{el.setSelectionRange(mv.length,mv.length)}catch(_){}}
    return ruToIso(mv)||mv;
  }
  $('apDrawer').addEventListener('input',function(e){
    var el=e.target;if(!cur)return;
    var k=el.getAttribute('data-k'),ri=el.getAttribute('data-ri');
    if(el.id==='dCliQ'){cur.d.client_id='';$('dCliSel').textContent='';showClientList();return}
    if(ri!=null&&el.getAttribute('data-rf')){
      cur.reqs[+ri][el.getAttribute('data-rf')]=readDate(el);refreshReqDue(+ri);return;
    }
    if(!k||k==='result_received')return;
    cur.d[k]=(k==='arrival_on'||k==='visa_until'||k==='filed_on'||k==='decided_on')?readDate(el):el.value;
    if(k==='filed_on')cur.reqs.forEach(function(r,i){refreshReqDue(i)});
  });
  $('apDrawer').addEventListener('focusin',function(e){if(cur&&e.target.id==='dCliQ')showClientList()});
  $('apDrawer').addEventListener('focusout',function(e){
    if(!cur||e.target.id!=='dCliQ')return;
    hideClientList();
    // если выбрали не из списка, а текст остался, подсказываем
    if(!cur.d.client_id&&$('dCliQ').value.trim())$('dCliSel').textContent='Выберите клиента из списка';
  });
  // mousedown, а не click: иначе поле теряет фокус и список закрывается раньше выбора
  $('apDrawer').addEventListener('mousedown',function(e){
    var o=e.target.closest&&e.target.closest('.cbopt');
    if(!o||!cur)return;
    e.preventDefault();pickClient(cbItems[+o.getAttribute('data-cb')]);
  });
  $('apDrawer').addEventListener('keydown',function(e){
    if(!cur||e.target.id!=='dCliQ')return;
    var open=!$('dCliList').hidden;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!open)showClientList();else markClient(cbIdx+(e.key==='ArrowDown'?1:-1))}
    else if(e.key==='Enter'&&open&&cbIdx>=0){e.preventDefault();pickClient(cbItems[cbIdx])}
    else if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();hideClientList()}
  });
  $('apDrawer').addEventListener('change',function(e){
    var el=e.target;if(!cur)return;
    var kk=el.getAttribute('data-k');
    if(kk==='decision'||kk==='service')cur.d[kk]=el.value;
    if(kk==='result_received')cur.d.result_received=el.checked;
  });
  $('apDrawer').addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b||!cur)return;
    if(b.id==='dX'||b.id==='dCancel'){closeDrawer(false);return}
    if(b.id==='dAddReq'){cur.reqs.push({id:null,requested_on:'',answered_on:''});refreshReqs();var l=document.querySelectorAll('#dReqs [data-rf="requested_on"]');if(l.length)l[l.length-1].focus();return}
    if(b.hasAttribute('data-rdel')){
      var i=+b.getAttribute('data-rdel'),r=cur.reqs[i];
      if(r.id!=null)cur.delReqs.push(r.id);
      cur.reqs.splice(i,1);refreshReqs();return;
    }
    if(b.id==='dOpen'){
      var a=cur.a,cl=a&&a.clients;
      if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
      closeDrawer(true);C.openClient(cl.case_no,cl.member_no);return;
    }
    if(b.id==='dDel'){
      ask('Удалить подачу?','Подача '+nameOf(cur.a.clients)+' будет удалена вместе с дозапросами. Это действие нельзя будет отменить.','Удалить подачу',function(){
        sb.from('applications').delete().eq('id',cur.id).then(function(r){
          if(r.error){toast('Ошибка: '+r.error.message);return}
          closeDrawer(true);toast('Подача удалена');refresh();
        });
      });
      return;
    }
    if(b.id==='dSave')save();
  });

  /* ---------- сохранение ---------- */
  function save(){
    var d=cur.d,bad='';
    if(tableDirty()){toast('Сначала сохраните или отмените изменения в таблице');return}
    if(!cur.id&&!d.client_id){toast('Выберите клиента из списка');var q=$('dCliQ');if(q)q.focus();return}
    ['arrival_on','visa_until','filed_on','decided_on'].forEach(function(k){if(d[k]&&!validIso(d[k]))bad='Дата в формате ДД.ММ.ГГГГ'});
    var reqs=cur.reqs.filter(function(r){return r.requested_on||r.answered_on});
    reqs.forEach(function(r){
      if(!r.requested_on)bad='У каждого дозапроса должна быть дата';
      if((r.requested_on&&!validIso(r.requested_on))||(r.answered_on&&!validIso(r.answered_on)))bad='Дата в формате ДД.ММ.ГГГГ';
    });
    if(bad){toast(bad);return}
    var payload={
      service:d.service.trim()||null,expediente:d.expediente.trim()||null,
      arrival_on:d.arrival_on||null,visa_until:d.visa_until||null,filed_on:d.filed_on||null,
      decision:d.decision||null,decided_on:d.decided_on||null,
      result_received:!!d.result_received,
      comment:d.comment.trim()||null
    };
    var btn=$('dSave'),savedId=null,note='';btn.disabled=true;
    var q=cur.id?sb.from('applications').update(payload).eq('id',cur.id).select().single()
                :sb.from('applications').insert(Object.assign({client_id:Number(d.client_id)},payload)).select().single();
    q.then(function(r){
      if(r.error)throw r.error;
      var id=r.data.id,chain=Promise.resolve();savedId=id;
      if(cur.delReqs.length)chain=chain.then(function(){return sb.from('application_requests').delete().in('id',cur.delReqs).then(chk)});
      reqs.forEach(function(x){
        var row={requested_on:x.requested_on,answered_on:x.answered_on||null};
        if(x.id!=null)chain=chain.then(function(){return sb.from('application_requests').update(row).eq('id',x.id).then(chk)});
        else chain=chain.then(function(){return sb.from('application_requests').insert(Object.assign({application_id:id},row)).then(chk)});
      });
      return chain;
    }).then(function(){
      closeDrawer(true);
      return refresh().then(function(){
        // сохранённая подача не должна «пропадать»: если фильтры её скрывают, показываем
        var vis=function(){return visibleRows().rows.some(function(r){return r.a.id===savedId})};
        if(!vis()&&filtered()){query='';fltCli='';fltSvc='';fltStg='';$('apQ').value='';note+=' Поиск и фильтры очищены.'}
        render();
        var tr=trOf(savedId);
        if(tr){tr.scrollIntoView({block:'center'});tr.classList.add('flash')}
        toast('Сохранено.'+note);
      });
    },function(err){
      btn.disabled=false;toast('Ошибка: '+(err&&err.message||'не удалось сохранить'));
    });
    function chk(r){if(r&&r.error)throw r.error}
  }

  /* ---------- редактирование прямо в таблице ---------- */
  var DATEK={arrival_on:1,visa_until:1,filed_on:1,decided_on:1,requested_on:1,answered_on:1};
  var MONEYK={};
  var seq=0;
  function mark(el,cls){el.classList.add(cls);setTimeout(function(){el.classList.remove(cls)},1200)}
  function parseCell(k,el){
    if(DATEK[k]){
      var mv=maskDate(el.value);if(!mv)return {v:null};
      var iso=ruToIso(mv);return iso&&validIso(iso)?{v:iso}:{err:'Дата в формате ДД.ММ.ГГГГ'};
    }
    if(MONEYK[k]){var m=parseMoney(el.value);return m.err?{err:'Суммы вводятся числом'}:m}
    return {v:el.value.trim()||null};
  }
  function shown(k,v){return DATEK[k]?(v?isoToRu(v):''):(MONEYK[k]?numStr(v):(v==null?'':v))}
  // Правки в таблице копятся как черновик; в базу они уходят только по кнопке «Сохранить» внизу, «Отмена» возвращает всё как было.
  var FKEYS=['service','expediente','arrival_on','visa_until','filed_on','decision','decided_on','result_received','comment','docs_provided','docs_own'];
  var orig={};
  function stateOf(a){
    var f={};FKEYS.forEach(function(k){f[k]=k==='result_received'?!!a[k]:k==='docs_provided'?(a[k]||[]).slice().sort():k==='docs_own'?(a[k]||[]).slice():(a[k]==null?null:a[k])});
    var r=(a.application_requests||[]).map(function(q){return {id:q.id,k:q._k,requested_on:q.requested_on||'',answered_on:q.answered_on||''}});
    return {f:f,r:r};
  }
  function takeOrig(){
    orig={};apps.forEach(function(a){orig[a.id]=JSON.parse(JSON.stringify(stateOf(a)))});
  }
  function changedIds(){
    return apps.filter(function(a){return a._new||orig[a.id]&&JSON.stringify(stateOf(a))!==JSON.stringify(orig[a.id])}).map(function(a){return a.id});
  }
  function tableDirty(){return changedIds().length>0}
  function updateBar(){
    var n=changedIds().length,bar=$('apBar');if(!bar)return;
    bar.hidden=!n;
    $('apBarMsg').textContent=n?('Несохранённые изменения: '+n+' '+(n%10===1&&n%100!==11?'подача':(n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)?'подачи':'подач'))):'';
    dockPad();
  }
  function saveField(a,k,el){
    if(k==='result_received'){a.result_received=el.checked;refreshRow(a.id);updateBar();return}
    var was=a[k];
    var p=parseCell(k,el);
    if(p.err){el.classList.add('bad');toast(p.err);return}
    el.classList.remove('bad');
    el.value=shown(k,p.v);
    a[k]=p.v;
    if(k==='decision')a.result_received=autoResult(was,p.v,a.result_received);
    var st=el.parentNode&&el.parentNode.querySelector&&el.parentNode.querySelector('.selt');if(st)st.textContent=p.v||'';
    refreshRow(a.id,k==='decision'?['res']:[]);updateBar();
    if(k==='decision'&&p.v==='cambiado'&&was!=='cambiado')offerNew(a);
  }
  // при positivo/negativo результат получен; если такое решение сняли — отметка снимается (то же делает база)
  function isResult(d){return d==='positivo'||d==='negativo'}
  function autoResult(was,now,cur){return isResult(now)?true:(isResult(was)&&was!==now?false:!!cur)}
  // cambiado: миграционная служба поменяла номер дела — предлагаем новую подачу для того же клиента
  function offerNew(a){
    var c=a.clients;if(!c||!a.client_id)return;
    ask('Создать новую подачу?','Миграционная служба поменяла номер дела. Создать новую подачу для клиента '+nameOf(c)+'? Услуга, даты и документы перенесутся, номер Expediente нужно вписать новый.','Создать подачу',function(){
      var n=addNew({client_id:a.client_id,clients:c,service:a.service,arrival_on:a.arrival_on,visa_until:a.visa_until,filed_on:a.filed_on,
        docs_provided:(a.docs_provided||[]).slice(),docs_own:JSON.parse(JSON.stringify(a.docs_own||[]))});
      var tr=trOf(n.id),i=tr&&tr.querySelector('[data-exp]');if(i)i.focus();
    });
  }
  function reqOf(a,key){var l=a.application_requests||[];for(var i=0;i<l.length;i++)if(l[i]._k===key)return l[i];return null}
  function saveReqField(a,key,field,el){
    var q=reqOf(a,key);if(!q)return;
    var p=parseCell(field,el);
    if(p.err){el.classList.add('bad');toast(p.err);return}
    el.classList.remove('bad');
    var v=p.v||'';
    if(field==='requested_on'&&!v&&q.id!=null){toast('Дата дозапроса не может быть пустой. Чтобы убрать дозапрос, нажмите ×.');el.value=shown(field,q[field]);return}
    if(field==='answered_on'&&v&&!q.requested_on){toast('Сначала укажите дату дозапроса');el.value='';return}
    q[field]=v;el.value=shown(field,v);
    refreshRow(a.id);updateBar();
  }
  function addReq(id){
    var a=findApp(id);if(!a)return;
    (a.application_requests=a.application_requests||[]).push({id:null,_k:'n'+(++seq),requested_on:'',answered_on:''});
    refreshRow(id,['rq','ra']);
    var l=trOf(id).querySelectorAll('[data-rf="requested_on"]');if(l.length)l[l.length-1].focus();
  }
  function delReq(id,key){
    var a=findApp(id),q=a&&reqOf(a,key);if(!q)return;
    a.application_requests=a.application_requests.filter(function(x){return x!==q});
    refreshRow(id,['rq','ra']);updateBar();
  }
  function chk(r){if(r&&r.error)throw r.error}
  // запись одной подачи: только то, что отличается от исходного состояния
  function persistNew(a){
    var c=stateOf(a),row=Object.assign({client_id:a.client_id},c.f);
    return sb.from('applications').insert(row).select('id').single().then(function(r){
      chk(r);var id=r.data.id;
      var reqs=(a.application_requests||[]).filter(function(q){return q.requested_on}).map(function(q){return {application_id:id,requested_on:q.requested_on,answered_on:q.answered_on||null}});
      return reqs.length?sb.from('application_requests').insert(reqs).then(chk):null;
    });
  }
  function persist(a){
    if(a._new)return persistNew(a);
    var o=orig[a.id],c=stateOf(a),chain=Promise.resolve(),id=a.id;
    var patch={},has=false;
    FKEYS.forEach(function(k){if(JSON.stringify(c.f[k])!==JSON.stringify(o.f[k])){patch[k]=c.f[k];has=true}});
    if(has)chain=chain.then(function(){return sb.from('applications').update(patch).eq('id',id).then(chk)});
    var gone=o.r.filter(function(x){return !c.r.some(function(y){return y.id===x.id})}).map(function(x){return x.id});
    if(gone.length)chain=chain.then(function(){return sb.from('application_requests').delete().in('id',gone).then(chk)});
    (a.application_requests||[]).forEach(function(q){
      if(!q.requested_on)return;
      var row={requested_on:q.requested_on,answered_on:q.answered_on||null};
      if(q.id==null)chain=chain.then(function(){return sb.from('application_requests').insert(Object.assign({application_id:id},row)).then(chk)});
      else{var ox=o.r.filter(function(x){return x.id===q.id})[0];
        if(ox&&(ox.requested_on!==(q.requested_on||'')||ox.answered_on!==(q.answered_on||'')))chain=chain.then(function(){return sb.from('application_requests').update(row).eq('id',q.id).then(chk)});}
    });
    return chain;
  }
  function tableSave(){
    var ids=changedIds();if(!ids.length)return;
    var noCli=apps.filter(function(a){return a._new&&!a.client_id})[0];
    if(noCli){toast('В новой подаче выберите клиента');var t=trOf(noCli.id),i=t&&t.querySelector('[data-newcli]');if(i)i.focus();return}
    var badDate=document.querySelector('#apTbl .ce.bad');
    if(badDate){toast('Исправьте поле, выделенное красным');badDate.focus();return}
    // дозапрос без даты в базу не попадёт
    var btn=$('apBarSave');btn.disabled=true;
    var chain=Promise.resolve(),done=0;
    ids.forEach(function(id){
      chain=chain.then(function(){var a=findApp(id);return persist(a)}).then(function(){done++});
    });
    chain.then(function(){
      return refresh().then(function(){toast('Сохранено: '+done)});
    },function(err){
      // то, что уже записано, перечитываем из базы, чтобы новая строка не сохранилась второй раз
      toast('Ошибка, часть изменений не сохранена: '+(err&&err.message||err));
      if(done)return refresh();
    }).then(function(){btn.disabled=false;updateBar()});
  }
  function tableCancel(){
    if(!tableDirty())return;
    refresh().then(function(){toast('Изменения отменены')});
  }
  $('apBarSave').addEventListener('click',tableSave);
  $('apBarCancel').addEventListener('click',tableCancel);
  function rowId(el){var tr=el.closest('tr.row');return tr?+tr.getAttribute('data-id'):null}
  $('apTbl').addEventListener('input',function(e){
    var el=e.target;if(!el.classList||!el.classList.contains('ce'))return;
    var k=el.getAttribute('data-k')||el.getAttribute('data-rf');
    if(DATEK[k]){
      var mv=maskDate(el.value);if(mv!==el.value){el.value=mv;try{el.setSelectionRange(mv.length,mv.length)}catch(_){}}
      el.classList.toggle('bad',mv.length===10&&!(ruToIso(mv)&&validIso(ruToIso(mv))));
    }
    if(el.tagName==='TEXTAREA'){el.style.height='auto';el.style.height=Math.max(26,el.scrollHeight+2)+'px'}
  });
  $('apTbl').addEventListener('change',function(e){
    var el=e.target;
    if(el.classList&&el.classList.contains('svcpick')){
      var ta=el.parentNode.querySelector('textarea');
      if(el.value==='__own'){el.parentNode.classList.add('manual');el.selectedIndex=0;if(ta)ta.focus();return}
      if(el.value&&ta){ta.value=el.value;ta.dispatchEvent(new Event('input',{bubbles:true}));ta.dispatchEvent(new Event('change',{bubbles:true}))}
      el.selectedIndex=0;return;
    }
    var id=rowId(el),a=id!=null&&findApp(id);if(!a)return;
    if(el.hasAttribute('data-doc')){toggleDoc(a,el);return}
    if(el.hasAttribute('data-exp')){saveExp(a,el);return}
    var k=el.getAttribute('data-k'),rq=el.getAttribute('data-rq');
    if(el.hasAttribute('data-newcli')){pickNewCli(a,el);return}
    if(rq)saveReqField(a,rq,el.getAttribute('data-rf'),el);
    else if(k)saveField(a,k,el);
  });
  /* Автоподстановка в колонке «Услуга»: при вводе (и при входе в пустое поле) под полем появляется список подходящих
     видов услуг из справочника. Стрелки ↑↓ выбирают, Enter/Tab/клик подставляют, Esc закрывает; своё значение вводить можно. */
  var svcPop=null,svcTa=null,svcIdx=-1,svcNames=[];
  function svcHide(){if(svcPop&&svcPop.parentNode)svcPop.parentNode.removeChild(svcPop);svcPop=null;svcTa=null;svcIdx=-1;svcNames=[]}
  function svcMark(){
    if(!svcPop)return;
    Array.prototype.forEach.call(svcPop.children,function(d,i){d.classList.toggle('on',i===svcIdx)});
    if(svcIdx>=0&&svcPop.children[svcIdx])svcPop.children[svcIdx].scrollIntoView({block:'nearest'});
  }
  function svcShow(ta){
    var q=ta.value.trim().toLowerCase();
    var m=svcList.map(function(x){return x.name}).filter(function(n){return !q||LK.has(n,q)});
    m.sort(function(a,b){return (LK.starts(a,q)?0:1)-(LK.starts(b,q)?0:1)});
    if(!m.length||(m.length===1&&LK.variants(q).indexOf(m[0].toLowerCase())>=0)){svcHide();return}
    svcNames=m;svcTa=ta;
    svcIdx=q&&LK.starts(m[0],q)?0:-1; // подсказка, с которой совпадает начало, выбрана сразу
    if(!svcPop){svcPop=document.createElement('div');svcPop.className='svcac';svcPop.setAttribute('role','listbox');document.body.appendChild(svcPop)}
    svcPop.innerHTML=m.map(function(n,i){return '<div role="option" data-i="'+i+'">'+esc(n)+'</div>'}).join('');
    var r=ta.getBoundingClientRect(),w=Math.max(r.width,260);
    svcPop.style.width=w+'px';
    svcPop.style.left=Math.max(4,Math.min(r.left,window.innerWidth-w-4))+'px';
    var below=window.innerHeight-r.bottom;
    if(below<200&&r.top>below){svcPop.style.top='';svcPop.style.bottom=(window.innerHeight-r.top+2)+'px'}
    else{svcPop.style.bottom='';svcPop.style.top=(r.bottom+2)+'px'}
    svcMark();
  }
  function svcPick(name){
    var ta=svcTa;svcHide();
    if(!ta)return;
    ta.value=name;
    ta.dispatchEvent(new Event('input',{bubbles:true}));ta.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function svcKey(e){
    if(!svcPop||e.target!==svcTa)return false;
    if(e.key==='ArrowDown'){e.preventDefault();svcIdx=(svcIdx+1)%svcNames.length;svcMark();return true}
    if(e.key==='ArrowUp'){e.preventDefault();svcIdx=svcIdx<=0?svcNames.length-1:svcIdx-1;svcMark();return true}
    if(e.key==='Escape'){e.preventDefault();svcHide();return true}
    if((e.key==='Enter'||e.key==='Tab')&&svcIdx>=0){
      if(e.key==='Enter')e.preventDefault();
      var ta=e.target;svcPick(svcNames[svcIdx]);
      if(e.key==='Enter')ta.blur();
      return true;
    }
    return false;
  }
  function isSvcTa(el){return el&&el.tagName==='TEXTAREA'&&el.getAttribute&&el.getAttribute('data-k')==='service'}
  $('apTbl').addEventListener('input',function(e){if(isSvcTa(e.target)&&document.activeElement===e.target)svcShow(e.target)});
  $('apTbl').addEventListener('focusin',function(e){if(isSvcTa(e.target))svcShow(e.target)});
  $('apTbl').addEventListener('focusout',function(e){if(isSvcTa(e.target))svcHide()});
  document.addEventListener('mousedown',function(e){
    var d=e.target.closest&&e.target.closest('.svcac>div');
    if(d){e.preventDefault();svcPick(svcNames[+d.getAttribute('data-i')])}
  });
  window.addEventListener('resize',svcHide);
  window.addEventListener('scroll',function(e){if(svcPop&&e.target&&(e.target===svcPop||(svcPop.contains&&svcPop.contains(e.target))))return;svcHide()},true);
  // ушли из поля нового документа: введённое не теряется
  $('apTbl').addEventListener('focusout',function(e){
    var el=e.target;if(el.classList&&el.classList.contains('docnew'))setTimeout(function(){docCommit(el)},0);
  });
  $('apTbl').addEventListener('toggle',function(e){
    if(e.target.classList&&e.target.classList.contains('docgot')){var id=rowId(e.target);if(id!=null)docsOpen[id]=e.target.open}
  },true);
  $('apTbl').addEventListener('keydown',function(e){
    var el=e.target;
    if(el.classList.contains('docnew')){
      if(e.key==='Enter'){e.preventDefault();docCommit(el,true)}
      else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();el.value='';docCommit(el)}
      return;
    }
    if(svcKey(e))return;
    if(e.key==='Enter'&&el.classList.contains('ce')&&(el.tagName==='INPUT'||el.getAttribute('data-k')==='service')){e.preventDefault();el.blur()}
  });
  $('apTbl').addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-open'))showMenu(b,+b.getAttribute('data-open'));
    else if(b.hasAttribute('data-addreq'))addReq(+b.getAttribute('data-addreq'));
    else if(b.hasAttribute('data-delnew')){var nid=+b.getAttribute('data-delnew');apps=apps.filter(function(x){return x.id!==nid});render();updateBar()}
    else if(b.hasAttribute('data-docadd'))docInput(b.closest('td'),+b.getAttribute('data-docadd'));
    else if(b.hasAttribute('data-docdel'))docDel(findApp(rowId(b)),b.getAttribute('data-docdel'));
    else if(b.hasAttribute('data-delreq'))delReq(rowId(b),b.getAttribute('data-delreq'));
  });
  // клик по «Стадии» или «Сроку» открывает рядом колонки дозапросов и ответов (вместе получаются все 4 поля); повторный клик скрывает
  $('apTbl').addEventListener('click',function(e){
    var t=e.target.closest&&e.target.closest('td.stg,td.due-c');
    if(!t||e.target.closest('button,input,select,textarea'))return;
    var tr=t.closest('tr.row'),rid=tr?+tr.getAttribute('data-id'):null;
    if(rid==null)return;
    function flip(o){if(o[rid])delete o[rid];else o[rid]=1}
    return;
    render();
  });

  /* ---------- меню по клику на имя клиента ---------- */
  var menuEl=null,menuId=null;
  function hideMenu(){if(menuEl&&menuEl.parentNode)menuEl.parentNode.removeChild(menuEl);menuEl=null;menuId=null;Array.prototype.forEach.call(document.querySelectorAll('#apTbl tr.on'),function(t){t.classList.remove('on')})}
  function showMenu(btn,id){
    var same=menuEl&&menuId===id;hideMenu();if(same)return;
    var a=findApp(id);if(!a||!a.clients)return;
    menuEl=document.createElement('div');menuEl.className='apmenu';menuEl.setAttribute('role','menu');menuId=id;
    var A=window.ACL;
    menuEl.innerHTML=(!A||A.can('clients','view')?'<button type=\"button\" role=\"menuitem\" data-act=\"card\">Карточка клиента</button>':'')
      +(!A||(A.can('clients','view')&&A.can('services','view'))?'<button type=\"button\" role=\"menuitem\" data-act=\"svc\">Услуги клиента</button>':'')
      +(!window.ACL||ACL.can('apps','del')?'<button type=\"button\" role=\"menuitem\" class=\"danger\" data-act=\"del\">Удалить подачу</button>':'');
    document.body.appendChild(menuEl);
    var r=btn.getBoundingClientRect(),w=menuEl.offsetWidth,h=menuEl.offsetHeight;
    var left=Math.max(8,Math.min(r.left,window.innerWidth-w-8));
    var top=r.bottom+4;if(top+h>window.innerHeight-8)top=Math.max(8,r.top-h-4);
    menuEl.style.left=left+'px';menuEl.style.top=top+'px';
    var tr=trOf(id);if(tr)tr.classList.add('on');
    var f=menuEl.querySelector('button');if(f)f.focus();
  }
  document.addEventListener('mousedown',function(e){
    if(!menuEl||menuEl.contains(e.target))return;
    if(e.target.closest&&e.target.closest('button.nmb'))return;
    hideMenu();
  });
  window.addEventListener('resize',hideMenu);
  window.addEventListener('scroll',function(e){if(menuEl&&!(menuEl.contains&&menuEl.contains(e.target)))hideMenu()},true);
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('.apmenu button');if(!b||!menuEl)return;
    var act=b.getAttribute('data-act'),a=findApp(menuId);hideMenu();
    if(!a||!a.clients)return;
    var cl=a.clients;
    if(act==='del'){
      ask('Удалить подачу?','Подача '+nameOf(cl)+' будет удалена вместе с дозапросами. Это действие нельзя будет отменить.','Удалить подачу',function(){
        sb.from('applications').delete().eq('id',a.id).then(function(r){
          if(r.error){toast('Ошибка: '+r.error.message);return}
          toast('Подача удалена');refresh();
        });
      });
      return;
    }
    if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
    C.openClient(cl.case_no,cl.member_no);
    if(act==='svc'){
      // в карточке клиента ссылка «Показать все услуги» открывает его услуги; она рисуется чуть позже — ждём
      var n=0,t=setInterval(function(){
        var l=document.querySelectorAll('#billBox .lnkb'),hit=null;
        Array.prototype.forEach.call(l,function(x){if(!hit&&/Показать все услуги/.test(x.textContent))hit=x});
        if(hit){clearInterval(t);hit.click()}else if(++n>20)clearInterval(t);
      },100);
    }
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&menuEl){hideMenu();e.stopPropagation()}},true);

  /* ---------- окно подтверждения ---------- */
  function ask(title,text,yes,cb){
    $('apCfT').textContent=title;$('apCfX').textContent=text;$('apCfYes').textContent=yes;
    askCb=cb;$('apConfirm').hidden=false;$('apCfNo').focus();
  }
  function closeAsk(){$('apConfirm').hidden=true;askCb=null}
  $('apCfNo').addEventListener('click',closeAsk);
  $('apConfirm').addEventListener('click',function(e){if(e.target.id==='apConfirm')closeAsk()});
  $('apCfYes').addEventListener('click',function(){var cb=askCb;closeAsk();if(cb)cb()});

  /* ---------- панель над таблицей ---------- */
  $('apNew').addEventListener('click',function(){addNew()});
  $('apQ').addEventListener('input',function(){query=this.value;render()});
  $('apShowRes').addEventListener('change',function(){hideResult=!this.checked;render()});
  $('apAll').addEventListener('click',resetFilters);

  document.addEventListener('keydown',function(e){
    if(e.key!=='Escape')return;
    if(!$('apConfirm').hidden){closeAsk();return}
    if(cur&&$('appsPane')&&!$('appsPane').hidden)closeDrawer(false);
  });
  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});

  function refresh(){
    return load().then(function(){
      render();updateBar();
    });
  }
  window.APPS={
    show:function(){refresh()},
    // показать только подачи одного клиента: подставляем его имя в строку поиска
    filter:function(q){query=q||'';fltCli='';fltSvc='';fltStg='';hideResult=false;var i=$('apQ');if(i)i.value=query;if(loaded)render()},
    reset:function(){loadSeq++;hideResult=true;fltCli='';fltSvc='';fltStg='';filedDir='';openReqs={};apps=[];loaded=false;loading=false;loadP=null;isAdmin=false;cur=null;$('apDrawer').hidden=true;$('apDrawer').innerHTML='';$('apTbl').innerHTML='';orig={};$('apBar').hidden=true;dockPad();
      $('apConfirm').hidden=true},
    isDirty:isDirty,
    // для справочника: данные, роль и перезагрузка справочных таблиц
    ensure:function(){return loaded?Promise.resolve():refresh()},
    refs:function(){return {apps:apps,services:svcList,holidays:holList,isAdmin:isAdmin}},
    refreshRefs:function(){return refresh()},
    _t:{addWorkdays:addWorkdays,reqDue:reqDue,dueInfo:dueInfo,stageOf:stageOf,analyse:analyse,
        setHolidays:function(list){hol={};holYears={};list.forEach(function(d){hol[d]={day:d};holYears[d.slice(0,4)]=1})},
        visibleRows:visibleRows,setApps:function(a){apps=a},setShowDone:function(v){showDone=v}}
  };
})();
