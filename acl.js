/* Права текущего пользователя (группа из вкладки «Доступ»).
   Настоящая защита в базе (RLS, функция clients_list, триггер clients_guard), здесь интерфейс прячет то,
   что недоступно: вкладки, кнопки добавления и удаления, поля закрытых категорий, а изменение запрещает.
   Здесь же окно «Запрос администратору» (удалить или исправить запись). */
(function(){
  'use strict';
  var SECS=[
    ['clients','Данные клиентов'],['apps','Подачи в процессе'],['services','Услуги'],['notary','Нотариальные переводы'],
    ['commissions','Комиссии компаниям'],['mediators','Комиссии посредникам'],['dict','Справочник']
  ];
  var ACTS=[['view','Просмотр'],['add','Добавление'],['edit','Изменение'],['del','Удаление']];
  var CATS=[
    ['contacts','Контакты','телефоны, WhatsApp, e-mail, адрес, страна'],
    ['personal','Паспорт и личные данные','паспорт и срок, NIE, дата и место рождения, пол, семейное положение, мама и папа, налоговый номер, СНИЛС'],
    ['bank','Банковские данные','номер счёта'],
    ['residence','Резиденция','вид и срок действия резиденции'],
    ['notices','Страховки и уведомления','сроки страховок, тексты об уведомлениях в Telegram, ссылка на Справочник'],
    ['docs','Документы','папка документов клиента, скан паспорта'],
    ['history','История обращений','вопросы обращений, записи звонков и переписки, цены, договорённости, задачи']
  ];
  var SEC_NAME={};SECS.forEach(function(s){SEC_NAME[s[0]]=s[1]});
  var me=null,sb=null;
  var $=function(id){return document.getElementById(id)};
  function toast(m){if(window.CRM)CRM.toast(m)}

  function can(sec,act){if(!me)return false;if(me.admin)return true;var p=me.perms&&me.perms[sec];return !!(p&&p[act])}
  function scoped(){return !!(me&&me.scoped)}
  function cat(c){if(!me)return false;if(me.admin)return true;var p=me.perms&&me.perms.cat;return !!(p&&p[c])}

  function load(client){
    sb=client;
    return sb.rpc('my_access').then(function(r){
      if(r.error)throw r.error;
      me=r.data||null;
      document.body.classList.toggle('is-admin',!!(me&&me.admin));
      return me;
    });
  }

  // Строка в шапке: имя · группа и пометки от других модулей (доступы к клиентам, изменения на проверке)
  var extras={};
  function paintWho(){
    var who=$('whoAmI');if(!who)return;
    var t=me?((me.name||'')+(me.role?' · '+me.role:'')):'';
    if(me)Object.keys(extras).forEach(function(k){if(extras[k])t+=' · '+extras[k]});
    who.textContent=t;
  }
  function setExtra(k,text){extras[k]=text||'';paintWho()}

  /* ---------- вкладки ---------- */
  var TAB_SEC={tabData:'clients',tabApps:'apps',tabSvc:'services',tabNot:'notary',tabCom:'commissions',tabMed:'mediators'};
  var TAB_KEY={clients:'data',apps:'apps',services:'svc',notary:'not',commissions:'com',mediators:'med'};
  function applyTabs(){
    Object.keys(TAB_SEC).forEach(function(id){var b=$(id);if(b)b.hidden=!can(TAB_SEC[id],'view')});
    var d=$('dictBtn');if(d)d.hidden=!can('dict','view');
    var a=$('tabAcc');if(a){a.hidden=!me;a.firstChild.nodeValue=me&&me.admin?'Доступ':'Мои запросы'}
    paintWho();
    document.body.classList.toggle('no-clients',!can('clients','view'));
  }
  // Первая вкладка, которую можно открыть (если «Данные клиентов» закрыты)
  function firstTab(){
    for(var i=0;i<SECS.length;i++){var k=TAB_KEY[SECS[i][0]];if(k&&can(SECS[i][0],'view'))return k}
    return 'acc';
  }

  /* ---------- ограничения внутри вкладок ---------- */
  // edit: что нельзя менять без права «Изменение»; editHide: кнопки, которые без него убираются;
  // add/del: кнопки добавления и удаления.
  var GUARD={
    apps:{pane:'appsPane',edit:'#apTbl .ce,#apDrawer input,#apDrawer select,#apDrawer textarea',editHide:'[data-addreq],[data-delreq],[data-rdel],#dAddReq,#dSave',add:'#apNew',del:'#dDel'},
    services:{pane:'svcPane',edit:'.ce:not(.hd),[data-vat]',editHide:'[data-addpay]',del:'[data-delpay]'},
    notary:{pane:'notPane',edit:'.ce:not(.hd),[data-vat]',editHide:'[data-addpay]',del:'[data-delpay]'},
    commissions:{pane:'comPane',edit:'.ce',add:'#cmNew',del:'[data-del]'},
    mediators:{pane:'medPane',edit:'.ce',add:'#mdNew',del:'[data-del]'},
    dict:{pane:'dictPane',add:'[data-act="addS"],[data-act="addR"],[data-act="addH"]',del:'[data-del],[data-rdel],[data-hdel]'}
  };
  function each(root,sel,fn){if(sel)Array.prototype.forEach.call(root.querySelectorAll(sel),fn)}
  function hide(el){el.style.display='none'}
  // Новая (ещё не сохранённая) строка заполняется по праву «Добавление»
  function inNewRow(el){var tr=el.closest&&el.closest('tr');return !!(tr&&tr.querySelector('[data-delnew]'))}
  function guard(sec){
    var g=GUARD[sec],root=g&&$(g.pane);if(!root||!me)return;
    if(!can(sec,'edit')){
      each(root,g.edit,function(el){if(!(can(sec,'add')&&inNewRow(el))&&!el.disabled){el.disabled=true;el.classList.add('acl-ro')}});
      each(root,g.editHide,function(el){if(!(can(sec,'add')&&inNewRow(el)))hide(el)});
    }
    if(!can(sec,'add'))each(root,g.add,hide);
    if(!can(sec,'del'))each(root,g.del,function(el){if(!inNewRow(el))hide(el)});
  }
  var observers=[];
  function watch(){
    observers.forEach(function(o){o.disconnect()});observers=[];
    if(!me||me.admin)return;
    Object.keys(GUARD).forEach(function(sec){
      var root=$(GUARD[sec].pane);if(!root)return;
      var busy=false,o=new MutationObserver(function(){if(busy)return;busy=true;try{guard(sec)}finally{busy=false}});
      o.observe(root,{childList:true,subtree:true});observers.push(o);guard(sec);
    });
  }

  /* ---------- запрос администратору ---------- */
  var reqCtx=null;
  function ensureModal(){
    if($('reqModal'))return;
    var d=document.createElement('div');
    d.className='modal';d.id='reqModal';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','reqT');
    d.innerHTML='<div class="mbox"><h3 id="reqT">Запрос администратору</h3><p class="hint" id="reqWhat"></p>'
      +'<div class="reqk" role="radiogroup" aria-label="Что нужно сделать"><label><input type="radio" name="reqKind" value="fix" checked> Исправить</label><label><input type="radio" name="reqKind" value="delete"> Удалить</label></div>'
      +'<label class="reql">Что именно и почему<textarea class="inl" id="reqNote" rows="4" placeholder="Например: дата рождения указана неверно, правильно 12.03.1985"></textarea></label>'
      +'<div class="mbtns"><button class="btn ghost" type="button" id="reqNo">Отмена</button><button class="btn" type="button" id="reqYes">Отправить</button></div></div>';
    document.body.appendChild(d);
    $('reqNo').addEventListener('click',closeReq);
    d.addEventListener('click',function(e){if(e.target===d)closeReq()});
    d.addEventListener('keydown',function(e){if(e.key==='Escape')closeReq()});
    $('reqYes').addEventListener('click',sendReq);
  }
  function openReq(o){
    ensureModal();reqCtx=o;
    $('reqWhat').textContent=(SEC_NAME[o.section]||o.section)+': '+(o.label||'');
    var k=o.kind||'fix';Array.prototype.forEach.call(document.getElementsByName('reqKind'),function(r){r.checked=r.value===k});
    $('reqNote').value='';$('reqYes').disabled=false;$('reqModal').hidden=false;$('reqNote').focus();
  }
  function closeReq(){var m=$('reqModal');if(m)m.hidden=true;reqCtx=null}
  function sendReq(){
    if(!reqCtx)return;
    var note=$('reqNote').value.trim(),kind='fix';
    Array.prototype.forEach.call(document.getElementsByName('reqKind'),function(r){if(r.checked)kind=r.value});
    if(!note){toast('Опишите, что нужно сделать');$('reqNote').focus();return}
    $('reqYes').disabled=true;
    sb.from('change_requests').insert({kind:kind,section:reqCtx.section,record_id:reqCtx.id||null,record_label:reqCtx.label||null,note:note}).then(function(r){
      $('reqYes').disabled=false;
      if(r.error){toast('Не удалось отправить: '+r.error.message);return}
      closeReq();toast('Запрос отправлен администратору');
      if(window.ACCESS)ACCESS.refreshBadge();
    });
  }

  window.ACL={
    SECS:SECS,ACTS:ACTS,CATS:CATS,SEC_NAME:SEC_NAME,
    load:load,can:can,cat:cat,scoped:scoped,review:function(){return !!(me&&me.review)},setExtra:setExtra,applyTabs:applyTabs,firstTab:firstTab,watch:watch,guard:guard,
    me:function(){return me},isAdmin:function(){return !!(me&&me.admin)},
    request:openReq,
    reset:function(){me=null;extras={};if(window.GRANTS)GRANTS.stop();if(window.REVIEW)REVIEW.stop();observers.forEach(function(o){o.disconnect()});observers=[];document.body.classList.remove('is-admin','no-clients')}
  };
})();
