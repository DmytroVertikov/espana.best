/* Вкладка «Доступ» (только администратор): сотрудники, группы и права, доступ к клиентам, согласование изменений.
   Сотрудник создаётся Edge Function staff-admin (вход по e-mail и паролю), всё остальное — функции базы
   role_save, role_delete, staff_update, staff_list, grants_list, review_list. */
(function(){
  'use strict';
  var C=window.CRM,sb=C.sb,esc=C.esc,toast=C.toast;
  var $=function(id){return document.getElementById(id)};
  var mode='acc',SEGS={acc:['staff','roles','xl'],todo:['tasks','grants']},seg='staff',rvCount=0,tkCount=0,roles=[],staff=[],grants=[],showOldGr=false,edits={},busy=false,loadSeq=0,grantSeq=0;
  
  function chk(r){if(r.error)throw r.error;return r.data}
  function fmt(ts){if(!ts)return '';var d=new Date(ts),p=function(n){return n<10?'0'+n:''+n};return p(d.getDate())+'.'+p(d.getMonth()+1)+'.'+d.getFullYear()+' '+p(d.getHours())+':'+p(d.getMinutes())}
  function admin(){return ACL.isAdmin()}

  function load(){
    if(!admin())return Promise.resolve();
    var seq=++loadSeq;
    return Promise.all([sb.from('roles').select('*').order('sort_order').order('id').then(chk),sb.rpc('staff_list').then(chk),sb.rpc('grants_list').then(chk)]).then(function(rs){
      if(seq!==loadSeq||!admin())return;
      roles=rs[0]||[];staff=rs[1]||[];grants=rs[2]||[];
      countOpen();
    });
  }
  // Цифра на вкладке «Доступ»: изменения сотрудников, ждущие согласования
  function countOpen(){
    var b=$('accBadge'),tot=(admin()?rvCount:0)+tkCount;if(b){b.textContent=tot?String(tot):'';b.hidden=!tot}
  }
  function refreshBadge(){
    if(!ACL.me()||!admin()||!window.REVIEW)return;
    REVIEW.refresh();
  }

  /* ---------- отрисовка ---------- */
  function render(){
    var p=$(mode==='acc'?'accPane':'todoPane');
    if(!admin()&&mode==='acc'){p.innerHTML='';return}
    var segs=admin()?SEGS[mode]:['tasks'];
    var h=mode==='acc'?'<h2 class="dh">Управление</h2><p class="dsub">'+(seg==='xl'?'Загрузка данных из файла «База услуг» и выгрузка в такой же файл.':'Кто входит в CRM и что ему разрешено. Права проверяет сама база: закрытые данные сотруднику даже не передаются.')+'</p>'
      :'<h2 class="dh">Список дел</h2><p class="dsub">'+(admin()?'Задачи сотрудникам со сроками и проверкой исполнения, доступ сотрудников к клиентам на время и проверка изменений, которые они внесли.':'Ваши задачи со сроками: возьмите в работу и сдайте на проверку с отчётом.')+'</p>';
    var B={
      tasks:'Задачи',
      staff:'Сотрудники <span class="dn">'+staff.length+'</span>',
      roles:'Группы и права <span class="dn">'+roles.length+'</span>',
      grants:'Доступ к клиентам <span class="dn">'+grants.filter(function(g){return g.active}).length+'</span>',
      xl:'Импорт и экспорт',
      review:'Согласование'+(rvCount?' <span class="acbadge">'+rvCount+'</span>':'')
    };
    // в «Списке дел» отдельного ряда разделов нет: кнопка «Доступ к клиентам» стоит справа в ряду фильтров (tasks.js)
    if(mode==='todo'&&seg==='grants')h+='<div class="tkbar tkback"><button type="button" class="dsb" data-seg="tasks">← К списку дел</button></div>';
    if(mode!=='todo'&&segs.length>1)h+='<div class="dseg" role="tablist">'+segs.map(function(k){return '<button type="button" class="dsb" role="tab" data-seg="'+k+'" aria-selected="'+(seg===k)+'">'+B[k]+'</button>'}).join('')+'</div>';
    h+=seg==='tasks'?'<div id="tkBox"></div>':seg==='staff'?staffHtml():seg==='roles'?rolesHtml():seg==='grants'?grantsHtml():seg==='xl'?xlHtml():'<div id="rvBox"></div>';
    p.innerHTML=h;
    if(seg==='tasks'&&window.TASKS)TASKS.mount($('tkBox'));
    if(seg==='review'&&window.REVIEW)REVIEW.mount($('rvBox'));
  }
  // клики по кнопкам обрабатывают import.js и export.js
  function xlHtml(){
    return '<div class="tkbar"><button class="btn" type="button" id="impBtn">Импорт из Excel</button> <button class="btn" type="button" id="expBtn">Экспорт в Excel</button></div>'
      +'<p class="dsub">Импорт сначала показывает, что запишется. В скачанном файле есть паспортные и банковские данные: храните его так же аккуратно, как саму базу.</p>';
  }
  function roleOpts(sel){return roles.map(function(r){return '<option value="'+r.id+'"'+(r.id===sel?' selected':'')+'>'+esc(r.name)+'</option>'}).join('')}
  function staffHtml(){
    var me=ACL.me();
    var h='<div class="acwrap"><table class="actbl"><thead><tr><th>Имя</th><th>E-mail (вход)</th><th>Группа</th><th>Вход разрешён</th><th>Последний вход</th><th></th></tr></thead><tbody>';
    // сначала администраторы, затем сотрудники, затем «только просмотр» (порядок групп); внутри группы по дате создания
    var ord={};roles.forEach(function(r,i){ord[r.id]=r.is_admin?-1:i});
    staff.map(function(s,i){return {s:s,i:i}}).sort(function(a,b){
      var x=(ord[a.s.role_id]==null?99:ord[a.s.role_id])-(ord[b.s.role_id]==null?99:ord[b.s.role_id]);return x||a.i-b.i;
    }).map(function(o){return o.s}).forEach(function(s){
      h+='<tr data-u="'+s.user_id+'"><td><input class="inl" data-sf="name" value="'+esc(s.name||'')+'" placeholder="Имя" aria-label="Имя"></td>'
        +'<td><input class="inl" type="email" data-sf="email" value="'+esc(s.email||'')+'" placeholder="name@example.com" autocomplete="off" aria-label="E-mail для входа"></td>'
        +'<td><select class="inl" data-sf="role_id" aria-label="Группа">'+roleOpts(s.role_id)+'</select></td>'
        +'<td class="c"><input type="checkbox" data-sf="active"'+(s.active?' checked':'')+' aria-label="Вход разрешён"></td>'
        +'<td class="mut">'+(s.last_sign_in?fmt(s.last_sign_in):'ещё не входил')+'</td>'
        +'<td><div class="acts"><button class="btn small" type="button" data-ssave="'+s.user_id+'" hidden>Сохранить</button>'
        +'<button class="btn small ghost" type="button" data-spass="'+s.user_id+'">Новый пароль</button></div></td></tr>';
    });
    h+='</tbody></table></div>';
    h+='<h3 class="ach">Новый сотрудник</h3><div class="acnew">'
      +'<label>Имя<input class="inl" id="nsName" placeholder="Например: Мария" autocomplete="off"></label>'
      +'<label>E-mail для входа<input class="inl" id="nsEmail" type="email" placeholder="name@example.com" autocomplete="off"></label>'
      +'<label>Пароль<span class="acpw"><input class="inl" id="nsPass" type="text" autocomplete="new-password" placeholder="не короче 8 символов"><button class="btn small ghost" type="button" id="nsGen">Придумать</button></span></label>'
      +'<label>Группа<select class="inl" id="nsRole">'+roleOpts(roles.filter(function(r){return !r.is_admin})[0]&&roles.filter(function(r){return !r.is_admin})[0].id)+'</select></label>'
      +'<button class="btn" type="button" id="nsAdd">Создать вход</button></div>'
      +'<p class="hint">Пароль передайте сотруднику лично. E-mail для входа можно изменить прямо в таблице (потом «Сохранить»): сотрудник входит с новым адресом и прежним паролем. Отключённый сотрудник («Вход разрешён» снят) не видит в CRM ничего. Себя администратор отключить или перевести в другую группу не может.'+(me&&me.name?'':'')+'</p>';
    return h;
  }
  function permsOf(r){var e=edits[r.id];return e?e.perms:(r.perms||{})}
  function nameOfRole(r){var e=edits[r.id];return e?e.name:r.name}
  function roleCard(r){
    var p=permsOf(r),ro=r.is_admin,dis=ro?' disabled':'',id=r.id==null?'new':r.id;
    var h='<section class="acrole" data-r="'+id+'"><div class="acrh"><input class="inl acrn" data-rn="'+id+'" value="'+esc(nameOfRole(r))+'"'+dis+' aria-label="Название группы">'
      +'<span class="mut">'+(ro?'Полный доступ ко всему, включая управление правами. Не меняется.':staff.filter(function(s){return s.role_id===r.id}).length+' сотр.')+'</span><span class="sp"></span>'
      +(ro?'':'<button class="btn small" type="button" data-rsave="'+id+'"'+(edits[id]?'':' hidden')+'>Сохранить</button>'
        +(edits[id]&&r.id!=null?'<button class="btn small ghost" type="button" data-rundo="'+id+'">Отменить</button>':'')
        +'<button class="btn small danger" type="button" data-rdelr="'+id+'">'+(r.id==null?'Убрать':'Удалить группу')+'</button>')+'</div>';
    h+='<table class="actbl acm"><thead><tr><th>Вкладка</th>'+ACL.ACTS.map(function(a){return '<th>'+a[1]+'</th>'}).join('')+'</tr></thead><tbody>';
    ACL.SECS.forEach(function(s){
      h+='<tr><td>'+esc(s[1])+'</td>'+ACL.ACTS.map(function(a){
        var on=ro||!!(p[s[0]]&&p[s[0]][a[0]]);
        return '<td class="c"><input type="checkbox" data-pr="'+id+'" data-ps="'+s[0]+'" data-pa="'+a[0]+'"'+(on?' checked':'')+dis+' aria-label="'+esc(s[1]+': '+a[1])+'"></td>';
      }).join('')+'</tr>';
    });
    h+='</tbody></table><label class="accat acscope"><input type="checkbox" data-pr="'+id+'" data-preview="1"'+(ro||p.review!=='required'?'':' checked')+dis+'> <span><b>Изменения требуют согласования администратора</b><span class="mut">Правки сотрудника сохраняются сразу, но попадают в «Согласование»: администратор видит, что изменено (было → стало), и подтверждает или отклоняет. При отклонении данные возвращаются.</span></span></label>'
      +'<label class="accat acscope"><input type="checkbox" data-pr="'+id+'" data-pscope="1"'+(ro||p.scope!=='granted'?'':' checked')+dis+'> <span><b>Только клиенты с выданным доступом</b><span class="mut">Сотрудник видит и меняет во всех вкладках только тех клиентов, к которым администратор выдал доступ на время (кнопка «Доступ сотрудникам» в карточке клиента). Когда срок истёк, клиент пропадает.</span></span></label>'
      +'<div class="accats"><b>Данные клиента, которые видит группа</b> <span class="mut">(имя, фамилия и номер дела видны всем, кому открыты «Данные клиентов»)</span>';
    ACL.CATS.forEach(function(c){
      var on=ro||!!(p.cat&&p.cat[c[0]]);
      h+='<label class="accat"><input type="checkbox" data-pr="'+id+'" data-pc="'+c[0]+'"'+(on?' checked':'')+dis+'> <span><b>'+esc(c[1])+'</b><span class="mut">'+esc(c[2])+'</span></span></label>';
    });
    return h+'</div></section>';
  }
  function rolesHtml(){
    var h='<p class="hint">«Просмотр» открывает вкладку; «Добавление», «Изменение» и «Удаление» включают просмотр автоматически. Сотрудник без права удаления вместо кнопки «Удалить» видит «Запросить удаление».</p>';
    roles.forEach(function(r){h+=roleCard(r)});
    if(edits.new)h+=roleCard({id:null,name:edits.new.name,perms:edits.new.perms});
    else h+='<button class="btn" type="button" id="rAdd">+ Новая группа</button>';
    return h;
  }
  function left(ts){
    var ms=new Date(ts).getTime()-Date.now();if(ms<=0)return 'истёк';
    var m=Math.ceil(ms/60000),h=Math.floor(m/60),d=Math.floor(h/24);
    if(d>=1)return 'ещё '+d+' дн. '+(h%24)+' ч';
    return h>0?'ещё '+h+' ч '+(m%60)+' мин':'ещё '+m+' мин';
  }
  function grantsHtml(){
    var list=grants.filter(function(g){return showOldGr||g.active});
    var h='<p class="hint">Доступы действуют только для сотрудников из групп с флагом «Только клиенты с выданным доступом» («Управление → Группы и права»). Выдать доступ можно в форме новой задачи или в карточке клиента кнопкой «Доступ сотрудникам».</p>'
      +'<div class="gfright"><h4 class="grh">Кому выдан доступ</h4>'
      +'<div class="acbar"><label class="chk2"><input type="checkbox" id="grOld"'+(showOldGr?' checked':'')+'> Показать и закончившиеся (за 30 дней)</label></div>';
    if(!list.length)return h+'<p class="empty">'+(showOldGr?'Доступов пока нет.':'Действующих доступов нет.')+'</p></div>';
    h+='<div class="acwrap"><table class="actbl"><thead><tr><th>Сотрудник</th><th>Клиент</th><th>Действует до</th><th>Статус</th><th></th></tr></thead><tbody>';
    list.forEach(function(g){
      var st=g.active?left(g.expires_at):(g.revoked_at?'Отозван '+fmt(g.revoked_at):'Срок истёк');
      h+='<tr class="'+(g.active?'':'acdone')+'"><td>'+esc(g.staff_name||'—')+(g.note?'<div class="mut">'+esc(g.note)+'</div>':'')+'</td>'
        +'<td><button class="lnkb" type="button" data-gopen="'+g.case_no+'">'+esc(g.client_name||('Дело №'+g.case_no))+'</button></td>'
        +'<td>'+fmt(g.expires_at)+'</td><td>'+esc(st)+'</td>'
        +'<td>'+(g.active?'<button class="btn small ghost" type="button" data-grrev="'+g.id+'">Отозвать</button>':'')+'</td></tr>';
    });
    return h+'</tbody></table></div></div>';
  }
  /* ---------- действия ---------- */
  function dirty(){return Object.keys(edits).length>0||!!document.querySelector('#accPane [data-ssave]:not([hidden])')}
  function err(e){toast('Ошибка: '+(e&&e.message||e))}
  function show(m){
    mode=m||'acc';if(SEGS[mode].indexOf(seg)<0||(!admin()&&mode==='todo'))seg=SEGS[mode][0];
    var pn=$(mode==='acc'?'accPane':'todoPane');
    // список задач сам загружает свои данные: показываем его сразу, не дожидаясь групп, сотрудников и доступов
    if(mode==='todo'&&seg==='tasks'){render();load().then(function(){if(mode==='todo'&&seg!=='tasks'&&!dirty())render()},err);return}
    pn.innerHTML='<p class="empty">Загрузка…</p>';
    load().then(render,function(e){pn.innerHTML='<p class="empty">Не удалось загрузить: '+esc(e.message||e)+'</p>'});
  }
  function editRole(id){
    if(edits[id])return edits[id];
    var r=id==='new'?{name:'Новая группа',perms:{}}:roles.filter(function(x){return String(x.id)===String(id)})[0];
    edits[id]={name:r.name,perms:JSON.parse(JSON.stringify(r.perms||{}))};
    return edits[id];
  }
  function genPass(){
    var a='abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789',b=new Uint32Array(12),s='';
    crypto.getRandomValues(b);for(var i=0;i<12;i++)s+=a.charAt(b[i]%a.length);return s;
  }
  function callFn(body){
    return sb.functions.invoke('staff-admin',{body:body}).then(function(r){
      if(r.error){
        var ctx=r.error.context;
        if(ctx&&ctx.json)return ctx.json().then(function(j){throw new Error(j&&j.error||r.error.message)},function(){throw r.error});
        throw r.error;
      }
      if(r.data&&r.data.error)throw new Error(r.data.error);
      return r.data;
    });
  }

  /* ---------- окно «Новый пароль»: сначала подтверждение, потом пароль для передачи ---------- */
  var passUser=null,passBack=null;
  function ensurePass(){
    if($('passModal'))return;
    var d=document.createElement('div');
    d.className='modal';d.id='passModal';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','passT');
    d.innerHTML='<div class="mbox"><h3 id="passT">Создать новый пароль?</h3>'
      +'<div id="passAsk"><p id="passWho"></p><p class="hint">Старый пароль перестанет работать сразу. Сотрудник сможет войти только с новым паролем, который вы ему передадите.</p>'
      +'<label class="reql">Новый пароль<span class="acpw"><input class="inl" id="passVal" type="text" autocomplete="new-password" spellcheck="false"><button class="btn small ghost" type="button" id="passGen">Другой</button></span></label>'
      +'<div class="mbtns"><button class="btn ghost" type="button" id="passNo">Отмена</button><button class="btn dangerfill" type="button" id="passYes">Да, сменить пароль</button></div></div>'
      +'<div id="passDone" hidden><p>Передайте его сотруднику лично:</p><p class="passout" id="passOut"></p>'
      +'<div class="mbtns"><button class="btn ghost" type="button" id="passCopy">Скопировать</button><button class="btn" type="button" id="passClose">Готово</button></div></div></div>';
    document.body.appendChild(d);
    $('passNo').addEventListener('click',closePass);$('passClose').addEventListener('click',closePass);
    $('passGen').addEventListener('click',function(){$('passVal').value=genPass();$('passVal').focus()});
    d.addEventListener('click',function(e){if(e.target===d&&!busy)closePass()});
    d.addEventListener('keydown',function(e){if(e.key==='Escape'&&!busy)closePass()});
    $('passCopy').addEventListener('click',function(){
      var t=$('passOut').textContent;
      (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){toast('Пароль скопирован')},function(){toast('Скопируйте пароль вручную')});
    });
    $('passYes').addEventListener('click',function(){
      var pw=$('passVal').value;
      if(pw.length<8){toast('Пароль не короче 8 символов');$('passVal').focus();return}
      busy=true;$('passYes').disabled=true;$('passNo').disabled=true;
      callFn({action:'password',user_id:passUser.user_id,password:pw}).then(function(){
        $('passAsk').hidden=true;$('passDone').hidden=false;$('passT').textContent='Пароль изменён';$('passOut').textContent=pw;$('passClose').focus();
      },err).then(function(){busy=false;$('passYes').disabled=false;$('passNo').disabled=false});
    });
  }
  function openPass(st,back){
    if(!st)return;
    ensurePass();passUser=st;passBack=back;
    $('passT').textContent='Создать новый пароль?';$('passAsk').hidden=false;$('passDone').hidden=true;
    $('passWho').innerHTML='Сотрудник: <b>'+esc(st.name||'без имени')+'</b>, '+esc(st.email||'');
    $('passVal').value=genPass();$('passModal').hidden=false;$('passNo').focus();
  }
  function closePass(){
    var m=$('passModal');if(m)m.hidden=true;$('passOut')&&($('passOut').textContent='');
    passUser=null;if(passBack&&document.body.contains(passBack))passBack.focus();passBack=null;
  }

  var pane=$('accPane'),pane2=$('todoPane');
  function cur(){return mode==='acc'?pane:pane2}
  [pane,pane2].forEach(function(pn){pn.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button');if(!b||busy)return;
    var sg=b.getAttribute('data-seg');
    if(sg){if(dirty()&&sg!==seg){toast('Сначала сохраните или отмените изменения');return}seg=sg;render();return}
    if(b.hasAttribute('data-gopen')){
      var gc=+b.getAttribute('data-gopen'),gcl=(C.getClients()||[]).filter(function(x){return x.case_no===gc})[0];
      if(!gcl){toast('Клиент не найден (возможно, удалён)');return}
      C.openClient(gc,0);return;
    }
    if(b.hasAttribute('data-grrev')){
      busy=true;
      sb.rpc('grant_revoke',{p_id:+b.getAttribute('data-grrev')}).then(chk).then(function(){toast('Доступ отозван');return load()}).then(render,err).then(function(){busy=false});
      return;
    }
    if(b.id==='nsGen'){$('nsPass').value=genPass();return}
    if(b.id==='nsAdd'){
      var body={action:'create',name:$('nsName').value.trim(),email:$('nsEmail').value.trim(),password:$('nsPass').value,role_id:+$('nsRole').value};
      if(!body.email){toast('Укажите e-mail');return}
      if(body.password.length<8){toast('Пароль не короче 8 символов');return}
      busy=true;b.disabled=true;
      callFn(body).then(function(){toast('Вход создан: '+body.email);return load()}).then(render,err).then(function(){busy=false;b.disabled=false});
      return;
    }
    if(b.hasAttribute('data-ssave')){
      var u=b.getAttribute('data-ssave'),tr=b.closest('tr');
      var em=tr.querySelector('[data-sf="email"]').value.trim().toLowerCase(),cur=staff.filter(function(x){return x.user_id===u})[0];
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)){toast('Неверный e-mail');return}
      var mailChanged=!!cur&&em!==String(cur.email||'').toLowerCase();
      busy=true;
      (mailChanged?callFn({action:'email',user_id:u,email:em}):Promise.resolve())
        .then(function(){return sb.rpc('staff_update',{p_user:u,p_role:+tr.querySelector('[data-sf="role_id"]').value,p_name:tr.querySelector('[data-sf="name"]').value,p_active:tr.querySelector('[data-sf="active"]').checked}).then(chk)})
        .then(function(){toast(mailChanged?'Сохранено. Вход теперь по e-mail '+em:'Сохранено');return load()}).then(render,function(e){err(e);return load().then(render)}).then(function(){busy=false});
      return;
    }
    if(b.hasAttribute('data-spass')){
      var su=b.getAttribute('data-spass');
      openPass(staff.filter(function(x){return x.user_id===su})[0],b);
      return;
    }
    if(b.id==='rAdd'){editRole('new');render();var n=cur().querySelector('[data-rn="new"]');if(n){n.focus();n.select()}return}
    if(b.hasAttribute('data-rundo')){delete edits[b.getAttribute('data-rundo')];render();return}
    if(b.hasAttribute('data-rsave')){
      var rid=b.getAttribute('data-rsave'),ed=edits[rid];if(!ed)return;
      busy=true;
      sb.rpc('role_save',{p_id:rid==='new'?null:+rid,p_name:ed.name,p_perms:ed.perms}).then(chk)
        .then(function(){delete edits[rid];toast('Группа сохранена');return load()}).then(render,err).then(function(){busy=false});
      return;
    }
    if(b.hasAttribute('data-rdelr')){
      var did=b.getAttribute('data-rdelr');
      if(did==='new'){delete edits.new;render();return}
      var rr=roles.filter(function(x){return String(x.id)===did})[0];
      if(!window.confirm('Удалить группу «'+(rr&&rr.name)+'»?'))return;
      busy=true;
      sb.rpc('role_delete',{p_id:+did}).then(chk).then(function(){delete edits[did];toast('Группа удалена');return load()}).then(render,err).then(function(){busy=false});
    }
  })});
  [pane,pane2].forEach(function(pn){pn.addEventListener('change',function(e){
    var el=e.target;
    if(el.id==='grOld'){showOldGr=el.checked;render();return}
    var tr=el.closest&&el.closest('tr[data-u]');
    if(tr&&el.hasAttribute('data-sf')){var sb2=tr.querySelector('[data-ssave]');if(sb2)sb2.hidden=false;return}
    var rid=el.getAttribute('data-pr');if(!rid)return;
    var ed=editRole(rid),p=ed.perms;
    var sec=el.getAttribute('data-ps'),act=el.getAttribute('data-pa'),c=el.getAttribute('data-pc');
    if(el.hasAttribute('data-pscope')){if(el.checked)p.scope='granted';else delete p.scope}
    else if(el.hasAttribute('data-preview')){if(el.checked)p.review='required';else delete p.review}
    else if(c){p.cat=p.cat||{};p.cat[c]=el.checked}
    else{
      p[sec]=p[sec]||{};p[sec][act]=el.checked;
      if(act!=='view'&&el.checked)p[sec].view=true;          // любое действие включает просмотр
      if(act==='view'&&!el.checked)p[sec]={view:false,add:false,edit:false,del:false}; // без просмотра ничего
    }
    render();
  })});
  [pane,pane2].forEach(function(pn){pn.addEventListener('input',function(e){
    var el=e.target;
    var tr=el.closest&&el.closest('tr[data-u]');
    if(tr&&el.hasAttribute('data-sf')){var s2=tr.querySelector('[data-ssave]');if(s2)s2.hidden=false;return}
    var rid=el.getAttribute('data-rn');if(!rid)return;
    editRole(rid).name=el.value;
    var sv=cur().querySelector('[data-rsave="'+rid+'"]');if(sv)sv.hidden=false;
  })});

  window.ACCESS={
    show:show,refreshBadge:refreshBadge,isDirty:dirty,
    setReviewCount:function(n){rvCount=n;countOpen();if(seg==='review')return;var s=document.querySelector('[data-seg="review"]');if(s){var bd=s.querySelector('.acbadge');if(n){if(!bd){bd=document.createElement('span');bd.className='acbadge';s.appendChild(document.createTextNode(' '));s.appendChild(bd)}bd.textContent=n}else if(bd)bd.remove()}},
    setTaskCount:function(n){tkCount=n||0;countOpen()},
    refreshGrants:function(){if(!admin()||mode!=='todo')return;var seq=++grantSeq;sb.rpc('grants_list').then(function(r){if(seq===grantSeq&&admin()&&!r.error){grants=r.data||[];if(seg==='grants'&&!dirty())render()}})},
    reset:function(){loadSeq++;grantSeq++;rvCount=0;tkCount=0;roles=[];staff=[];grants=[];showOldGr=false;edits={};seg='staff';$('accPane').innerHTML='';$('todoPane').innerHTML='';mode='acc';var b=$('accBadge');if(b)b.hidden=true}
  };
})();
