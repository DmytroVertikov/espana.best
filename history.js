(function(){
  'use strict';
  /* История обращений клиента: тема, один текст (что обсудили и о чём договорились), напоминание.
     Старые подробные темы (res:renew…) и поля comment/prices/next_steps показываются как прежде.
     Записи привязаны к номеру дела (вся семья), хранятся в таблице client_history.
     Автор и время ставятся в базе. Доступ: категория прав «История обращений» (acl.js). */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate;
  var KINDS=[['inquiry','Обращение'],['call','Звонок'],['message','Переписка'],['meeting','Встреча'],['offer','Предложение'],['service','Оказана услуга'],['task','Задача'],['note','Заметка']];
  var KNAME={};KINDS.forEach(function(k){KNAME[k[0]]=k[1]});
  var GROUPS=[
    ['ВНЖ',[['res:first','первичное оформление'],['res:renew','продление'],['res:mod','модификация'],['res:type','смена типа резиденции']]],
    ['Страхование',[['ins:car','автомобильное'],['ins:med','медицинское'],['ins:home','недвижимости'],['ins:other','другие виды']]],
    ['Недвижимость',[['re:buy','покупка'],['re:sell','продажа'],['re:rent','аренда'],['re:inv','инвестиции']]],
    ['Другое',[['legal','юридические услуги'],['other','другие вопросы']]]
  ];
  var TNAME={};GROUPS.forEach(function(g){g[1].forEach(function(t){TNAME[t[0]]=(t[0].indexOf(':')>0?g[0]+': ':'')+t[1]})});
  // в форме только четыре темы; подробные из старых записей относятся к своей группе
  var TOPICS=[['res','ВНЖ'],['ins','Страхование'],['re','Недвижимость'],['other','Другое']];
  TOPICS.forEach(function(t){if(!TNAME[t[0]]||t[0]==='other')TNAME[t[0]]=t[1]});
  function grp(k){return k==='legal'?'other':k.split(':')[0]}
  // при правке старой записи все тексты собираются в одно поле, ничего не теряется
  function fullText(e){
    return [e.summary,e.comment,e.prices&&'Цены: '+e.prices,e.next_steps&&'Договорённости: '+e.next_steps].filter(Boolean).join('\n');
  }
  var cn=null,list=[],box=null,form=null,loading=false,loadSeq=0;
  var $=function(id){return document.getElementById(id)};
  function can(a){var A=window.ACL;return !A||A.can('clients',a)}
  function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
  function chips(t){return (t||[]).map(function(k){return '<span class="hchip">'+esc(TNAME[k]||k)+'</span>'}).join('')}
  function para(label,v){return v?'<div class="hrow"><b>'+label+'</b> '+esc(v).replace(/\n/g,'<br>')+'</div>':''}

  function load(){
    if(cn==null)return Promise.resolve();
    var my=cn,seq=++loadSeq;loading=true;
    return sb.from('client_history').select('*').eq('case_no',my).order('happened_on',{ascending:false}).order('id',{ascending:false}).then(function(r){
      if(seq!==loadSeq||my!==cn)return;
      loading=false;
      if(r.error){toast('Не удалось загрузить историю: '+r.error.message);list=[];return}
      list=r.data||[];
    },function(e){
      if(seq===loadSeq){loading=false;toast('Не удалось загрузить историю: '+(e&&e.message||e))}
    });
  }
  function formHtml(e){
    var on=(e.topics||[]).map(grp);
    return '<div class="hform">'
      +'<div class="hf1"><label>Тип записи<select id="hKind">'+KINDS.map(function(k){return '<option value="'+k[0]+'"'+(e.kind===k[0]?' selected':'')+'>'+k[1]+'</option>'}).join('')+'</select></label>'
      +'<label>Дата<input id="hDate" type="text" inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" value="'+esc(isoToRu(e.happened_on))+'"></label>'
      +'<label>Напомнить (необязательно)<input id="hFollow" type="text" inputmode="numeric" maxlength="10" placeholder="ДД.ММ.ГГГГ" value="'+esc(e.follow_up_on?isoToRu(e.follow_up_on):'')+'"></label></div>'
      +'<div class="htops" role="group" aria-label="Тема">'+TOPICS.map(function(x){return '<label><input type="checkbox" data-t="'+x[0]+'"'+(on.indexOf(x[0])>=0?' checked':'')+'><span>'+x[1]+'</span></label>'}).join('')+'</div>'
      +'<label>Что обсудили и о чём договорились<textarea id="hSummary" rows="4">'+esc(fullText(e))+'</textarea></label>'
      +'<div class="hbtns"><button class="btn small" type="button" data-h="save">Сохранить запись</button><button class="btn small ghost" type="button" data-h="cancel">Отмена</button></div>'
      +'</div>';
  }
  function entryHtml(e){
    var task=!!e.follow_up_on,overdue=task&&!e.done&&e.follow_up_on<today();
    return '<article class="hent'+(e.done?' done':'')+'" data-id="'+e.id+'">'
      +'<header><b>'+isoToRu(e.happened_on)+'</b> <span class="hk">'+esc(KNAME[e.kind]||e.kind)+'</span>'
      +(e.source==='auto'?' <span class="hk">авто</span>':'')
      +'<span class="hau">'+esc(e.author_name||'')+'</span>'
      +(can('edit')?'<button type="button" class="lnkb" data-h="edit" data-id="'+e.id+'">изменить</button>':'')
      +(can('del')?'<button type="button" class="lnkb" data-h="del" data-id="'+e.id+'">удалить</button>':'')+'</header>'
      +(e.topics&&e.topics.length?'<div class="hchips">'+chips(e.topics)+'</div>':'')
      +(e.summary?'<div class="hrow">'+esc(e.summary).replace(/\n/g,'<br>')+'</div>':'')+para('Комментарий:',e.comment)+para('Цены:',e.prices)+para('Договорённости:',e.next_steps)
      +(task?'<label class="chk2 hfu'+(overdue?' over':'')+'"><input type="checkbox" data-h="done" data-id="'+e.id+'"'+(e.done?' checked':'')+(can('edit')?'':' disabled')+'> Сделать до '+isoToRu(e.follow_up_on)+(e.done?' — выполнено':(overdue?' — просрочено':''))+'</label>':'')
      +'</article>';
  }
  function paint(){
    if(!box)return;
    var all={};list.forEach(function(e){(e.topics||[]).forEach(function(k){all[k]=1})});
    var open=list.filter(function(e){return e.follow_up_on&&!e.done}).length;
    box.innerHTML='<div class="hhead"><h2>История обращений</h2>'
      +(can('add')||can('edit')?'<button class="btn small" type="button" data-h="new">+ Новая запись</button>':'')+'</div>'
      +(Object.keys(all).length?'<div class="hchips hall" title="Все вопросы, по которым клиент обращался">'+chips(Object.keys(all))+'</div>':'')
      +(open?'<div class="hopen">Невыполненных задач: '+open+'</div>':'')
      +(form?'<div id="hFormBox">'+formHtml(form)+'</div>':'')
      +(list.length?list.map(entryHtml).join(''):'<div class="hempty">'+(loading?'Загрузка…':'Записей пока нет. Добавьте первую: по какому вопросу обратился клиент и о чём договорились.')+'</div>');
  }
  function collect(){
    var d=ruToIso($('hDate').value.trim());
    if(!d){toast('Дата в формате ДД.ММ.ГГГГ');return null}
    var f=$('hFollow').value.trim(),fi=null;
    if(f){fi=ruToIso(f);if(!fi){toast('Срок действия в формате ДД.ММ.ГГГГ');return null}}
    var old=form.topics||[],topics=[];
    [].forEach.call(box.querySelectorAll('input[data-t]:checked'),function(i){
      var g=i.getAttribute('data-t'),kept=old.filter(function(k){return grp(k)===g});
      topics=topics.concat(kept.length?kept:g);
    });
    var text=$('hSummary').value.trim()||null;
    var row={kind:$('hKind').value,happened_on:d,topics:topics,comment:null,summary:text,prices:null,next_steps:null,follow_up_on:fi};
    if(!text&&!topics.length){toast('Выберите тему или напишите, что обсудили');return null}
    return row;
  }
  function save(){
    var row=collect();if(!row)return;
    var q;
    if(form.id){q=sb.from('client_history').update(row).eq('id',form.id)}
    else{row.case_no=cn;q=sb.from('client_history').insert(row)}
    q.then(function(r){
      if(r.error){toast('Не удалось сохранить: '+r.error.message);return}
      form=null;return load().then(paint);
    });
  }
  function onClick(ev){
    var b=ev.target.closest('[data-h]');if(!b||!box.contains(b))return;
    var a=b.getAttribute('data-h'),id=+b.getAttribute('data-id');
    if(a==='new'){form={kind:'inquiry',happened_on:today(),topics:[]};paint();var f=$('hSummary');if(f)f.focus()}
    else if(a==='cancel'){form=null;paint()}
    else if(a==='save')save();
    else if(a==='edit'){form=list.filter(function(e){return e.id===id})[0];if(form){form=Object.assign({},form);paint();box.scrollIntoView({block:'start'})}}
    else if(a==='del'){
      if(!confirm('Удалить эту запись из истории?'))return;
      sb.from('client_history').delete().eq('id',id).then(function(r){if(r.error){toast('Не удалось удалить: '+r.error.message);return}load().then(paint)});
    }else if(a==='done'){
      sb.from('client_history').update({done:b.checked}).eq('id',id).then(function(r){if(r.error)toast('Не удалось сохранить: '+r.error.message);load().then(paint)});
    }
  }
  function onInput(ev){
    var t=ev.target;
    if(t.id==='hDate'||t.id==='hFollow'){var v=maskDate(t.value);if(v!==t.value)t.value=v}
  }
  window.HIST={
    // нарисовать историю дела cn в контейнере el
    paint:function(el,caseNo){
      if(!el)return;
      if(box!==el){box=el;el._h=0}
      if(!el._h){el._h=1;el.addEventListener('click',onClick);el.addEventListener('input',onInput);el.addEventListener('change',function(e){if(e.target.getAttribute&&e.target.getAttribute('data-h')==='done')onClick(e)})}
      if(cn!==caseNo){cn=caseNo;form=null;list=[]}
      paint();load().then(paint);
    },
    reset:function(){loadSeq++;cn=null;list=[];form=null;box=null;loading=false}
  };
})();
