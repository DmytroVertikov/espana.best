/* Согласование изменений сотрудников администратором («Список дел → Согласование»).
   У группы с флагом «Изменения требуют согласования» правки сохраняются сразу и попадают в журнал change_log со статусом
   «на проверке» (триггеры базы). Администратор видит их по сотруднику, дню и клиенту: было → стало,
   подтверждает (запись остаётся) или отклоняет (в данных возвращается прежнее значение).
   Сотруднику в шапке показывается, сколько его изменений ещё на проверке. */
(function(){
  'use strict';
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast;
  var $=function(id){return document.getElementById(id)};
  function chk(r){if(r.error)throw r.error;return r.data}
  function p2(n){return n<10?'0'+n:''+n}
  function dayOf(ts){var d=new Date(ts);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())}
  function dayRu(k){var a=k.split('-');return a[2]+'.'+a[1]+'.'+a[0]}
  function hm(ts){var d=new Date(ts);return p2(d.getHours())+':'+p2(d.getMinutes())}
  function plural(n,a,b,c){var m=n%100,k=n%10;return (m>10&&m<20)?c:k===1?a:(k>=2&&k<=4)?b:c}
  function cnt(n){return n+' '+plural(n,'изменение','изменения','изменений')}

  var TBL={clients:'Данные клиента',client_history:'История обращений',client_amounts:'Услуга клиента',client_billing:'Расчёты клиента',
    client_payments:'Платёж клиента',client_insurances:'Страховка',applications:'Подача',application_requests:'Дозапрос по подаче',
    commissions:'Комиссия компании',mediator_commissions:'Комиссия посреднику',
    mediators:'Справочник: посредник',commission_companies:'Справочник: компания',commission_rates:'Справочник: ставка комиссии',
    price_items:'Справочник: прайс',services:'Справочник: услуга',residence_types:'Справочник: резиденция'};
  // Общие подписи столбцов и особые для таблицы
  var GEN={comment:'Комментарий',note:'Примечание',name:'Название',amount:'Сумма',paid:'Оплачено',paid_on:'Дата оплаты',result_received:'Получен результат',
    phone:'Телефон',kind:'Вид',base:'Основа',rate:'Ставка',rate_type:'Тип ставки',client_name:'Клиент',address:'Адрес',product:'Услуга'};
  var COL={
    clients:{first_name:'Имя',last_name:'Фамилия',second_last_name:'Вторая фамилия',phone_more:'Ещё телефоны',phone_es_more:'Ещё испанские телефоны',addr_more:'Ещё адреса',addr_home_more:'Ещё адреса в своей стране',phone_wa:'WhatsApp (тел.)',phone_es:'Испанский телефон',phone_es_wa:'WhatsApp (исп.)',
      passport_no:'Паспорт №',passport_expires:'Срок паспорта',birth_date:'Дата рождения',nie:'NIE',email:'E-mail',country:'Страна',
      people_count:'Кол-во чел',children_count:'Детей',bank_account:'Номер счёта',bank_name:'Банк',more_accounts:'Ещё счета',mother:'Мама',father:'Папа',
      birth_place:'Место рождения',tax_id:'Налоговый номер',snils:'СНИЛС',residence_type:'Резиденция',residence_until:'Срок резиденции',
      residence_notify_stop:'Уведомления прекращены на срок',addr_type:'Tipo de vía',addr_street:'Nombre de la vía',addr_no:'Número',addr_stair:'Escalera',
      addr_floor:'Piso',addr_door:'Puerta',addr_city:'Municipio',addr_province:'Provincia',addr_zip:'Código postal',addr_home:'Адрес в своей стране',
      sex:'Пол',marital_status:'Семейное положение',member_no:'Номер в семье'},
    client_history:{happened_on:'Дата',topics:'Темы',summary:'Кратко',prices:'Цены',next_steps:'Следующие шаги',follow_up_on:'Напомнить',done:'Выполнено',source:'Источник',kind:'Тип'},
    applications:{service:'Услуга',expediente:'Expediente',arrival_on:'Дата прибытия',visa_until:'Виза до',filed_on:'Дата подачи',decision:'Решение',decided_on:'Дата решения',
      docs_provided:'Документы (предоставлены)',docs_own:'Документы (свои)'},
    application_requests:{requested_on:'Дата дозапроса',answered_on:'Дата ответа'},
    client_amounts:{item_id:'Позиция прайса',qty:'Количество',amount:'Сумма',vat:'IVA',name:'Название',tarifa:'Тариф'},
    client_billing:{notary_note:'Заметка к переводам'},
    client_payments:{kind:'Вид',paid_on:'Дата',note:'Примечание',method:'Способ'},
    client_insurances:{until:'Срок страховки',notify_stop:'Уведомления прекращены на срок'},
    commissions:{deal_date:'Дата сделки',company_id:'Компания',invoice_no:'Фактура №',invoiced_on:'Дата фактуры',paid_on:'Дата оплаты'},
    mediator_commissions:{mediator_id:'Посредник',pct:'Процент',paid:'Выплачено',paid_on:'Дата выплаты'},
    commission_companies:{number:'Номер'},commission_rates:{company_id:'Компания'},
    price_items:{section:'Раздел',code:'Код',price:'Цена',qty_label:'Подпись количества'},
    services:{docs:'Списки документов'},residence_types:{notify_months:'Уведомлять за (мес.)'}
  };
  var SKIP={id:1,client_id:1,application_id:1,commission_id:1,case_no:1,author_id:1,author_name:1,created_at:1,updated_at:1,sort_order:1};
  function colName(t,c){return (COL[t]&&COL[t][c])||GEN[c]||c}

  /* ---------- журнал для администратора ---------- */
  var st={status:'pending',user:'',list:[],look:{company:{},mediator:{},item:{}},busy:false,pending:0};
  var box=null;
  var lookPromise=null;

  function loadLook(){
    if(lookPromise)return lookPromise;
    lookPromise=Promise.all([
      sb.from('commission_companies').select('id,number,name').then(function(r){return r.data||[]},function(){return []}),
      sb.from('mediators').select('id,name').then(function(r){return r.data||[]},function(){return []}),
      C.getPriceItems().then(function(r){return r.map(function(x){return {id:x.id,name:x.name}})},function(){return []})
    ]).then(function(a){
      st.look.company={};a[0].forEach(function(x){st.look.company[x.id]=x.name||('№'+x.number)});
      st.look.mediator={};a[1].forEach(function(x){st.look.mediator[x.id]=x.name});
      st.look.item={};a[2].forEach(function(x){st.look.item[x.id]=x.name});
    }).catch(function(e){lookPromise=null;throw e});
    return lookPromise;
  }
  function refreshLook(){
    lookPromise=null;
    return loadLook();
  }
  function val(t,c,v){
    if(v===null||v===undefined||v==='')return '—';
    if(c==='company_id'&&st.look.company[v])return st.look.company[v];
    if(c==='mediator_id'&&st.look.mediator[v])return st.look.mediator[v];
    if(c==='item_id'&&st.look.item[v])return st.look.item[v];
    if((c==='phone_more'||c==='phone_es_more')&&Array.isArray(v))return v.map(function(p){return p.no+(p.wa?' (WhatsApp)':'')}).join('; ')||'—';
    if(c==='addr_more'&&Array.isArray(v))return v.map(function(a){return ['type','street','no','stair','floor','door','zip','city','province'].map(function(k){return a[k]}).filter(Boolean).join(' ')}).join('; ')||'—';
    if(c==='addr_home_more'&&Array.isArray(v))return v.join('; ')||'—';
    if(typeof v==='boolean')return v?'да':'нет';
    if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v))return dayRu(v);
    if(typeof v==='object'){var s=JSON.stringify(v);return s.length>90?s.slice(0,87)+'…':s}
    var s2=String(v);return s2.length>120?s2.slice(0,117)+'…':s2;
  }
  function brief(t,row){
    var out=[];
    Object.keys(row||{}).forEach(function(c){
      if(SKIP[c]||row[c]===null||row[c]===''||row[c]===false)return;
      out.push(esc(colName(t,c))+': '+esc(val(t,c,row[c])));
    });
    return out.slice(0,8).join('; ')+(out.length>8?'; …':'');
  }
  function rowRef(g){return g.tbl!=='clients'&&g.pk&&g.pk.id!=null?' №'+esc(g.pk.id):''}
  // пустое прежнее значение не зачёркиваем: «— → 5» читалось как удаление
  function oldHtml(t,c,v){
    return v===null||v===undefined||v===''?'<span class="mut">пусто</span>':'<span class="rvold">'+esc(val(t,c,v))+'</span>';
  }
  function changeHtml(g){
    var h='<div class="rvc" data-g="'+g.id+'"><span class="rvtime mut">'+hm(g.updated_at)+'</span><div class="rvct">';
    if(g.op==='I')h+='<b class="rvadd">Добавлено</b> · '+esc(TBL[g.tbl]||g.tbl)+'<div class="rvv">'+(brief(g.tbl,g.new)||'—')+'</div>';
    else if(g.op==='D')h+='<b class="rvdel">Удалено</b> · '+esc(TBL[g.tbl]||g.tbl)+'<div class="rvv">'+(brief(g.tbl,g.old)||'—')+'</div>';
    else{
      h+='<b>Изменено</b> · '+esc(TBL[g.tbl]||g.tbl)+rowRef(g);
      Object.keys(g.new||{}).forEach(function(c){
        if(SKIP[c])return;
        h+='<div class="rvv">'+esc(colName(g.tbl,c))+': '+oldHtml(g.tbl,c,(g.old||{})[c])+' → <b>'+esc(val(g.tbl,c,g.new[c]))+'</b></div>';
      });
    }
    h+='</div>';
    if(g.status==='pending')h+='<div class="rvb"><button class="btn small" type="button" data-rv="ok" data-ids="'+g.id+'">Подтвердить</button>'
      +'<button class="btn small ghost" type="button" data-rv="no" data-ids="'+g.id+'">Отклонить</button></div>';
    if(g.status==='rejected')h+='<div class="rvb"><button class="btn small" type="button" data-rv="re-ok" data-ids="'+g.id+'">Подтвердить</button>'
      +'<button class="btn small ghost" type="button" data-rv="re-pend" data-ids="'+g.id+'">Вернуть на проверку</button></div>';
    return h+'</div>';
  }
  // Групповые кнопки нужны, только если в группе несколько изменений и она меньше вышестоящей (иначе это дубль)
  function bulk(list,parent,label){
    if(st.status!=='pending'||list.length<2||list.length===parent)return '';
    var ids=list.map(function(g){return g.id});
    return '<span class="rvbulk"><button class="btn small" type="button" data-rv="ok" data-ids="'+ids.join(',')+'">Подтвердить'+label+'</button>'
      +'<button class="btn small ghost" type="button" data-rv="no" data-ids="'+ids.join(',')+'">Отклонить'+label+'</button></span>';
  }
  function render(){
    if(!box)return;
    var users={};st.list.forEach(function(g){users[g.user_id||'']=g.user_name||'—'});
    var h='<details class="rvhelp"><summary>Как работает согласование</summary><p class="hint">Изменения сотрудников из групп с флагом «Изменения требуют согласования» (вкладка «Группы и права») сохраняются сразу и ждут вашего решения. «Подтвердить» оставляет запись как есть, «Отклонить» возвращает прежние значения.</p></details>'
      +'<div class="acbar"><label class="chk2">Показать <select class="inl" id="rvSt"><option value="pending"'+(st.status==='pending'?' selected':'')+'>на проверке</option>'
      +'<option value="approved"'+(st.status==='approved'?' selected':'')+'>подтверждённые (30 дней)</option><option value="rejected"'+(st.status==='rejected'?' selected':'')+'>отклонённые (30 дней)</option></select></label>'
      +'<label class="chk2">Сотрудник <select class="inl" id="rvUs"><option value="">все</option>'
      +Object.keys(users).map(function(u){return '<option value="'+esc(u)+'"'+(st.user===u?' selected':'')+'>'+esc(users[u])+'</option>'}).join('')+'</select></label></div>';
    var list=st.list.filter(function(g){return !st.user||(g.user_id||'')===st.user});
    if(!list.length){box.innerHTML=h+'<p class="empty">'+(st.status==='pending'?'Изменений на проверке нет.':'Записей нет.')+'</p>';return}
    // сотрудник → день → клиент
    var bu={};list.forEach(function(g){var u=g.user_id||'';(bu[u]=bu[u]||[]).push(g)});
    Object.keys(bu).forEach(function(u){
      var items=bu[u];
      h+='<section class="rvs"><h3>'+esc(items[0].user_name||'—')+' <span class="mut">'+cnt(items.length)+'</span> '+bulk(items,0,' всё')+'</h3>';
      var bd={},days=[];items.forEach(function(g){var d=dayOf(g.updated_at);if(!bd[d]){bd[d]=[];days.push(d)}bd[d].push(g)});
      days.sort().reverse().forEach(function(d){
        var di=bd[d];
        h+='<div class="rvd"><h4>'+dayRu(d)+' <span class="mut">'+cnt(di.length)+'</span> '+bulk(di,items.length,' за день')+'</h4>';
        var bc={},cs=[];di.forEach(function(g){var k=g.case_no==null?'':String(g.case_no);if(!bc[k]){bc[k]=[];cs.push(k)}bc[k].push(g)});
        cs.forEach(function(k){
          var ci=bc[k];
          h+='<div class="rvcase"><div class="rvch">'+(k===''?'<b>Справочники</b>':'<button class="rvcl" type="button" data-rvopen="'+esc(k)+'" title="Открыть карточку клиента">'+esc(ci[0].client_name||('Дело №'+k))+'</button> <span class="mut">дело №'+esc(k)+'</span>')
            +' '+bulk(ci,di.length,' по клиенту')+'</div>'+ci.map(changeHtml).join('')+'</div>';
        });
        h+='</div>';
      });
      h+='</section>';
    });
    box.innerHTML=h;
  }
  function load(){
    return Promise.all([sb.rpc('review_list',{p_status:st.status,p_days:30}).then(chk),loadLook()]).then(function(r){
      st.list=r[0]||[];render();
    });
  }
  function decide(kind,ids){
    if(st.busy||!ids.length)return;
    if(kind==='no'&&!window.confirm('Отклонить '+cnt(ids.length)+'?\n\nВ данных вернутся прежние значения: изменённое станет прежним, добавленное удалится, удалённое восстановится.'))return;
    if(kind==='re-ok'&&!window.confirm('Подтвердить '+cnt(ids.length)+', ранее отклонённых?\n\nИзменения сотрудника снова применятся в данных и сразу станут подтверждёнными.'))return;
    if(kind==='re-pend'&&!window.confirm('Вернуть на проверку '+cnt(ids.length)+'?\n\nИзменения сотрудника снова применятся в данных и будут ждать вашего решения в списке «на проверке».'))return;
    st.busy=true;
    var p=kind==='re-ok'||kind==='re-pend'?sb.rpc('review_reapply',{p_ids:ids,p_to:kind==='re-ok'?'approved':'pending'}).then(chk).then(function(r){
        toast((kind==='re-ok'?'Подтверждено, данные применены: ':'Возвращено на проверку, данные применены: ')+r.done+(r.failed&&r.failed.length?'. Не удалось: '+r.failed.length+' ('+(r.failed[0].error||'')+')':''));
        if(C.reloadClients)C.reloadClients();
      })
      :kind==='ok'?sb.rpc('review_approve',{p_ids:ids}).then(chk).then(function(n){toast('Подтверждено: '+n)})
      :sb.rpc('review_reject',{p_ids:ids}).then(chk).then(function(r){
        toast('Отклонено, данные возвращены: '+r.done+(r.failed&&r.failed.length?'. Не удалось: '+r.failed.length+' ('+(r.failed[0].error||'')+')':''));
        if(C.reloadClients)C.reloadClients();
      });
    p.then(load).then(refreshCount).then(null,function(e){toast('Ошибка: '+(e&&e.message||e))}).then(function(){st.busy=false});
  }
  function onClick(e){
    var o=e.target.closest&&e.target.closest('[data-rvopen]');
    if(o){
      var n=+o.getAttribute('data-rvopen');
      if((C.getClients()||[]).some(function(x){return x.case_no===n}))C.openClient(n,0);else toast('Клиент недоступен или не найден');
      return;
    }
    var b=e.target.closest&&e.target.closest('[data-rv]');if(!b||!box||!box.contains(b))return;
    decide(b.getAttribute('data-rv'),b.getAttribute('data-ids').split(',').map(Number));
  }
  function onChange(e){
    var el=e.target;if(!box||!box.contains(el))return;
    if(el.id==='rvSt'){st.status=el.value;load().then(null,function(x){toast('Ошибка: '+(x&&x.message||x))})}
    else if(el.id==='rvUs'){st.user=el.value;render()}
  }
  function mount(el){
    box=el;
    box.addEventListener('click',onClick);box.addEventListener('change',onChange);
    box.innerHTML='<p class="hint">Загрузка…</p>';
    load().then(null,function(e){box.innerHTML='<p class="empty">Не удалось загрузить: '+esc(e&&e.message||e)+'</p>'});
  }

  /* ---------- счётчик «на проверке» ---------- */
  var poll=null,countSeq=0;
  function refreshCount(){
    var seq=++countSeq;
    return sb.rpc('review_count').then(function(r){
      if(seq!==countSeq||!ACL.me())return;
      if(r.error)return;
      st.pending=r.data||0;
      if(window.ACCESS&&ACCESS.setReviewCount)ACCESS.setReviewCount(st.pending);
      if(!ACL.isAdmin()&&ACL.review())ACL.setExtra('review',st.pending?'ваших изменений на проверке: '+st.pending:'');
    });
  }
  window.REVIEW={
    mount:mount,refresh:refreshCount,itemHtml:changeHtml,
    // изменения на проверке для карточек задач
    // отклонённые изменения за 30 дней (их можно подтвердить или вернуть на проверку)
    rejected:function(){return Promise.all([sb.rpc('review_list',{p_status:'rejected',p_days:30}).then(chk),loadLook()]).then(function(r){return r[0]||[]})},
    approved:function(){return Promise.all([sb.rpc('review_list',{p_status:'approved',p_days:30}).then(chk),loadLook()]).then(function(r){return r[0]||[]})},
    pending:function(){return Promise.all([sb.rpc('review_list',{p_status:'pending',p_days:30}).then(chk),loadLook()]).then(function(r){return r[0]||[]})},
    refreshLook:refreshLook,
    start:function(){
      if(!ACL.me())return;
      if(!ACL.isAdmin()&&!ACL.review())return;
      refreshCount();clearInterval(poll);poll=setInterval(refreshCount,60000);
    },
    stop:function(){countSeq++;clearInterval(poll);poll=null;st.pending=0;box=null}
  };
})();
