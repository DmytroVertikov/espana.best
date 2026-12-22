/* Временный доступ сотрудников к конкретным клиентам.
   Администратор: кнопка «Доступ сотрудникам» в карточке клиента открывает окно выдачи (сотрудник + срок, например «до 23:59 сегодня»)
   и список доступов этого клиента с отзывом. Сотрудник из группы с флагом «только выданные клиенты»: следим за сроками
   (шапка показывает, сколько клиентов доступно и когда закончится ближайший доступ), по истечении страница обновляется.
   Сама проверка срока выполняется в базе (client_grants, can_case, сужающие политики RLS). */
(function(){
  'use strict';
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast;
  var $=function(id){return document.getElementById(id)};
  function p2(n){return n<10?'0'+n:''+n}
  function fmt(ts){var d=new Date(ts);return p2(d.getDate())+'.'+p2(d.getMonth()+1)+'.'+d.getFullYear()+' '+p2(d.getHours())+':'+p2(d.getMinutes())}
  function hm(ts){var d=new Date(ts);return p2(d.getHours())+':'+p2(d.getMinutes())}
  function left(ts){
    var ms=new Date(ts).getTime()-Date.now();if(ms<=0)return 'истёк';
    var m=Math.ceil(ms/60000),h=Math.floor(m/60),d=Math.floor(h/24);
    if(d>=1)return 'ещё '+d+' дн. '+(h%24)+' ч';
    return h>0?'ещё '+h+' ч '+(m%60)+' мин':'ещё '+m+' мин';
  }
  function chk(r){if(r.error)throw r.error;return r.data}
  function err(e){toast('Ошибка: '+(e&&e.message||e))}
  function localInput(d){return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+'T'+p2(d.getHours())+':'+p2(d.getMinutes())}

  /* ---------- окно администратора ---------- */
  var ctx=null,staff=[],roles=[],busy=false,visibilityHandler=null;
  // «Свой срок»: дата ДД.ММ.ГГГГ и время в 24-часовом формате
  function custHtml(id,date,time){
    return '<div class="dtrow">'+DATEF.html(id,date)+'<input class="inl dttm" id="'+id+'T" type="text" inputmode="numeric" maxlength="5" placeholder="23:59" aria-label="Время окончания" value="'+esc(time)+'"></div>';
  }
  function hhmm(d){return localInput(d).slice(11)}
  function ensure(){
    if($('grModal'))return;
    var d=document.createElement('div');
    d.className='modal';d.id='grModal';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','grT');
    d.innerHTML='<div class="mbox grbox"><h3 id="grT">Доступ сотрудникам</h3><p class="hint" id="grWho"></p>'
      +'<div id="grList"></div>'
      +'<h4 class="grh">Выдать доступ</h4>'
      +'<label class="reql">Сотрудник<select class="inl" id="grUser"></select></label>'
      +'<p class="hint grwarn" id="grWarn" hidden></p>'
      +'<div class="reql">До какого времени<div class="grdur" id="grDur" role="radiogroup" aria-label="Срок доступа"></div></div>'
      +'<div class="reql" id="grCustW" hidden>Дата и время окончания'+custHtml('grCust','','')+'</div>'
      +'<label class="reql">Комментарий (необязательно)<textarea class="inl" id="grNote" rows="2"></textarea></label>'
      +'<div class="mbtns"><button class="btn ghost" type="button" id="grClose">Закрыть</button><button class="btn" type="button" id="grGo">Выдать доступ</button></div></div>';
    document.body.appendChild(d);
    $('grClose').addEventListener('click',close);
    d.addEventListener('click',function(e){if(e.target===d&&!busy)close()});
    d.addEventListener('keydown',function(e){if(e.key==='Escape'&&!busy)close()});
    $('grGo').addEventListener('click',give);
    $('grUser').addEventListener('change',warn);
    $('grDur').addEventListener('change',function(){$('grCustW').hidden=durVal()!=='custom'});
    $('grList').addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('[data-grrev]');if(!b||busy)return;
      busy=true;b.disabled=true;
      sb.rpc('grant_revoke',{p_id:+b.getAttribute('data-grrev')}).then(chk).then(function(){toast('Доступ отозван');return loadList()}).then(null,err).then(function(){busy=false});
    });
  }
  function durOpts(){
    var now=new Date(),t=new Date(now),tm=new Date(now);
    t.setHours(23,59,59,0);tm.setDate(tm.getDate()+1);tm.setHours(23,59,59,0);
    var o=[['today','Сегодня до 23:59',t],['tom','Завтра до 23:59',tm],['custom','Свой срок…',null]];
    // если до 23:59 осталось меньше пяти минут, «сегодня» не предлагаем
    if(t.getTime()-now.getTime()<5*60e3)o.shift();
    return o;
  }
  var opts=[];
  function durVal(){var r=document.querySelector('#grDur input:checked');return r?r.value:''}
  function paintDur(){
    opts=durOpts();
    $('grDur').innerHTML=opts.map(function(o,i){return '<label class="grd"><input type="radio" name="grDur" value="'+o[0]+'"'+(i===0?' checked':'')+'> '+esc(o[1])+'</label>'}).join('');
    $('grCustW').hidden=true;
    var c=new Date(Date.now()+86400e3);$('grCust').value=C.isoToRu(localInput(c).slice(0,10));$('grCustT').value=hhmm(c);
  }
  function expiry(){
    var v=durVal();
    if(v==='custom')return DATEF.at(DATEF.read($('grCust').value),$('grCustT').value);
    var o=opts.filter(function(x){return x[0]===v})[0];return o?o[2]:null;
  }
  function warn(){
    var u=$('grUser').value,s=staff.filter(function(x){return x.user_id===u})[0],r=s&&roles.filter(function(x){return x.id===s.role_id})[0],w=$('grWarn');
    var scoped=r&&r.perms&&r.perms.scope==='granted';
    w.hidden=!s||scoped;
    if(s&&!scoped)w.textContent='Группа «'+r.name+'» и так видит всех клиентов, поэтому доступ ничего не ограничит. Чтобы сотрудник видел только выданных клиентов, включите это в «Доступ сотрудников → Группы и права» (флаг «Только клиенты с выданным доступом»).';
  }
  function loadList(){
    return sb.rpc('grants_list',{p_case:ctx.cn}).then(chk).then(function(list){
      var act=list.filter(function(g){return g.active});
      $('grList').innerHTML=act.length
        ?'<h4 class="grh">Сейчас есть доступ</h4><div class="acwrap"><table class="actbl"><tbody>'+act.map(function(g){
          return '<tr><td>'+esc(g.staff_name||'—')+(g.note?'<div class="mut">'+esc(g.note)+'</div>':'')+'</td><td>до '+fmt(g.expires_at)+'<div class="mut">'+left(g.expires_at)+'</div></td>'
            +'<td><button class="btn small ghost" type="button" data-grrev="'+g.id+'">Отозвать</button></td></tr>'}).join('')+'</tbody></table></div>'
        :'<p class="hint">Сейчас временного доступа к этому клиенту ни у кого нет.</p>';
    },err);
  }
  function close(){var m=$('grModal');if(m)m.hidden=true;ctx=null}
  function give(){
    if(!ctx||busy)return;
    var u=$('grUser').value,e=expiry();
    if(!u){toast('Выберите сотрудника');return}
    if(!e||isNaN(e.getTime())||e.getTime()<=Date.now()){toast('Срок доступа должен быть в будущем');return}
    busy=true;$('grGo').disabled=true;
    sb.rpc('grant_clients',{p_user:u,p_cases:[ctx.cn],p_expires:e.toISOString(),p_note:$('grNote').value}).then(chk).then(function(){
      var s=staff.filter(function(x){return x.user_id===u})[0];
      toast('Доступ выдан: '+(s&&(s.name||s.email)||'')+' до '+fmt(e));
      $('grNote').value='';return loadList();
    }).then(null,err).then(function(){busy=false;$('grGo').disabled=false;if(window.ACCESS&&ACCESS.refreshGrants)ACCESS.refreshGrants()});
  }
  function open(cn,label){
    if(!ACL.isAdmin()||cn==null)return;
    ensure();ctx={cn:cn};
    $('grWho').textContent=label+'. Доступ действует на всю семью этого дела.';
    $('grUser').innerHTML='<option value="">Загрузка…</option>';$('grList').innerHTML='';$('grWarn').hidden=true;
    paintDur();$('grModal').hidden=false;
    Promise.all([sb.rpc('staff_list').then(chk),sb.from('roles').select('id,name,is_admin,perms,sort_order').order('sort_order').order('id').then(chk)]).then(function(rs){
      roles=rs[1]||[];
      var adm={};roles.forEach(function(r){if(r.is_admin)adm[r.id]=1});
      var ord={},rname={};roles.forEach(function(r,i){ord[r.id]=i;rname[r.id]=r.name});
      // сначала группа «Сотрудник», затем «Только просмотр» (порядок групп), внутри группы по дате создания
      staff=(rs[0]||[]).filter(function(s){return s.active&&!adm[s.role_id]}).map(function(s,i){return {s:s,i:i}})
        .sort(function(a,b){return (ord[a.s.role_id]-ord[b.s.role_id])||a.i-b.i}).map(function(o){return o.s});
      $('grUser').innerHTML=staff.length?staff.map(function(s){return '<option value="'+s.user_id+'">'+esc(s.name||s.email||'')+' · '+esc(rname[s.role_id]||'')+'</option>'}).join('')
        :'<option value="">Нет сотрудников — создайте их в «Доступ сотрудников»</option>';
      warn();return loadList();
    }).then(null,err);
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-grant]');if(!b)return;
    var cs=C.getCase(),cn=cs&&cs.cn;
    open(cn,C.nameOf(cs.rows[0])||('Дело №'+cn));
  });


  /* ---------- форма во вкладке «Список дел → Доступ к клиентам»: несколько клиентов сразу ---------- */
  var F={sel:{},q:'',user:'',dur:'',cust:'',custT:'',note:'',busy:false};
  function fCases(){
    var map={},arr=[];
    (C.getClients()||[]).forEach(function(c){
      var m=map[c.case_no];
      if(!m){m=map[c.case_no]={cn:c.case_no,names:[],rows:[]};arr.push(m)}
      m.names.push(C.nameOf(c)||'');m.rows.push({no:c.member_no,nm:C.nameOf(c)||''});
    });
    arr.forEach(function(m){m.label='№'+m.cn+' '+(m.names[0]||'');m.hay=(m.cn+' '+m.names.join(' ')).toLowerCase()});
    return arr;
  }
  function fMatch(arr){var q=F.q.trim().toLowerCase();return q?arr.filter(function(m){return m.hay.indexOf(q)>=0}):arr}
  function mountForm(el,staffArr,rolesArr,onDone){
    if(!el)return;
    var ord={},rname={},rr={};
    rolesArr.forEach(function(r,i){ord[r.id]=i;rname[r.id]=r.name;rr[r.id]=r});
    var st=staffArr.filter(function(s){return s.active&&!(rr[s.role_id]&&rr[s.role_id].is_admin)}).map(function(s,i){return {s:s,i:i}})
      .sort(function(a,b){return (ord[a.s.role_id]-ord[b.s.role_id])||a.i-b.i}).map(function(o){return o.s});
    if(!st.some(function(s){return s.user_id===F.user}))F.user=st.length?st[0].user_id:'';
    var all=fCases();
    var o=durOpts();
    if(!o.some(function(x){return x[0]===F.dur}))F.dur=o[0][0];
    if(!F.cust){var c=new Date(Date.now()+86400e3);F.cust=localInput(c).slice(0,10);F.custT=hhmm(c)}
    el.innerHTML='<div class="gfm"><h4 class="grh">Дать сотруднику доступ к клиентам</h4>'
      +'<div class="gfg"><label class="reql">Сотрудник<select class="inl" id="gfUser">'+(st.length?st.map(function(s){return '<option value="'+s.user_id+'"'+(s.user_id===F.user?' selected':'')+'>'+esc(s.name||s.email||'')+' · '+esc(rname[s.role_id]||'')+'</option>'}).join(''):'<option value="">Нет сотрудников</option>')+'</select></label>'
      +'<div class="reql">До какого времени<div class="grdur" id="gfDur">'+o.map(function(x){return '<label class="grd"><input type="radio" name="gfDur" value="'+x[0]+'"'+(x[0]===F.dur?' checked':'')+'> '+esc(x[1])+'</label>'}).join('')+'</div></div></div>'
      +'<p class="hint grwarn" id="gfWarn" hidden></p>'
      +'<div class="reql" id="gfCustW"'+(F.dur==='custom'?'':' hidden')+'>Дата и время окончания'+custHtml('gfCust',F.cust,F.custT)+'</div>'
      +'<label class="reql">Комментарий (необязательно, виден сотруднику в карточке каждого клиента)<textarea class="inl" id="gfNote" rows="2">'+esc(F.note)+'</textarea></label>'
      +'<div class="reql">Клиенты<div class="gfbar"><input class="inl" id="gfQ" type="search" placeholder="Поиск по имени или номеру" value="'+esc(F.q)+'">'
      +'<button class="btn small ghost" type="button" id="gfAll">Выбрать найденных</button><button class="btn small ghost" type="button" id="gfNone">Снять выбор</button></div>'
      +'<p class="hint">Выбор одного члена семьи выбирает всю семью.</p><div class="gflist" id="gfList"></div></div>'
      +'<div class="gfgo"><span class="mut" id="gfCnt"></span><button class="btn" type="button" id="gfGo">Дать доступ к выбранным клиентам</button></div></div>';
    function warn2(){
      var s=st.filter(function(x){return x.user_id===F.user})[0],r=s&&rr[s.role_id],w=el.querySelector('#gfWarn');
      var sc=r&&r.perms&&r.perms.scope==='granted';w.hidden=!s||sc;
      if(s&&!sc)w.textContent='Группа «'+r.name+'» и так видит всех клиентов, поэтому доступ ничего не ограничит. Чтобы сотрудник видел только выданных клиентов, включите флаг «Только клиенты с выданным доступом» в «Доступ сотрудников → Группы и права».';
    }
    function paintList(){
      var f=fMatch(all);
      el.querySelector('#gfList').innerHTML=f.length?f.map(function(m){
        return m.rows.map(function(r,k){return '<label class="gfi'+(k?' gfs':'')+'"><input type="checkbox" data-gc="'+m.cn+'"'+(F.sel[m.cn]?' checked':'')+'> <span class="gfn">'+m.cn+'.'+r.no+'</span> '+esc(r.nm)+'</label>'}).join('')
      }).join(''):'<p class="hint">Никого не найдено.</p>';
      cnt();
    }
    function cnt(){var n=Object.keys(F.sel).length;el.querySelector('#gfCnt').textContent='Выбрано клиентов: '+n}
    paintList();warn2();
    el.querySelector('#gfUser').addEventListener('change',function(e){F.user=e.target.value;warn2()});
    el.querySelector('#gfDur').addEventListener('change',function(){var r=el.querySelector('#gfDur input:checked');F.dur=r?r.value:'';el.querySelector('#gfCustW').hidden=F.dur!=='custom'});
    el.querySelector('#gfCust').addEventListener('input',function(e){F.cust=DATEF.read(e.target.value)});
    el.querySelector('#gfCustT').addEventListener('input',function(e){F.custT=e.target.value});
    el.querySelector('#gfNote').addEventListener('input',function(e){F.note=e.target.value});
    el.querySelector('#gfQ').addEventListener('input',function(e){F.q=e.target.value;paintList()});
    el.querySelector('#gfList').addEventListener('change',function(e){
      var c=e.target.getAttribute&&e.target.getAttribute('data-gc');if(c==null)return;
      if(e.target.checked)F.sel[c]=1;else delete F.sel[c];Array.prototype.forEach.call(el.querySelectorAll('#gfList [data-gc="'+c+'"]'),function(x){x.checked=e.target.checked});cnt();
    });
    el.querySelector('#gfAll').addEventListener('click',function(){fMatch(all).forEach(function(m){F.sel[m.cn]=1});paintList()});
    el.querySelector('#gfNone').addEventListener('click',function(){F.sel={};paintList()});
    el.querySelector('#gfGo').addEventListener('click',function(){
      if(F.busy)return;
      var cases=Object.keys(F.sel).map(Number),e;
      if(!F.user){toast('Выберите сотрудника');return}
      if(!cases.length){toast('Выберите хотя бы одного клиента');return}
      if(F.dur==='custom')e=DATEF.at(F.cust,F.custT);else{var x=durOpts().filter(function(z){return z[0]===F.dur})[0];e=x?x[2]:null}
      if(!e||isNaN(e.getTime())||e.getTime()<=Date.now()){toast('Срок доступа должен быть в будущем');return}
      F.busy=true;this.disabled=true;
      sb.rpc('grant_clients',{p_user:F.user,p_cases:cases,p_expires:e.toISOString(),p_note:F.note}).then(chk).then(function(){
        toast('Доступ выдан: клиентов '+cases.length+', до '+fmt(e));
        F.sel={};F.note='';
        if(onDone)onDone();
      }).then(null,err).then(function(){F.busy=false;var b=el.querySelector('#gfGo');if(b)b.disabled=false});
    });
  }

  /* ---------- сотрудник с ограничением по клиентам ---------- */
  var mine=null,timer=null,poll=null,checkSeq=0;
  function key(list){return list.map(function(g){return g.case_no}).sort().join(',')}
  function paintHead(list){
    if(!ACL.scoped())return;
    if(!list.length){ACL.setExtra('grants','нет доступа к клиентам');return}
    var first=list.reduce(function(a,g){return !a||new Date(g.expires_at)<new Date(a)?g.expires_at:a},null);
    ACL.setExtra('grants','клиентов с доступом: '+list.length+', ближайший срок до '+hm(first));
  }
  function check(){
    var seq=++checkSeq;
    return sb.rpc('my_grants').then(chk).then(function(list){
      if(seq!==checkSeq||!ACL.me()||!ACL.scoped())return;
      list=list||[];
      var firstTime=mine===null,before=mine||[];
      var removed=before.some(function(g){return list.every(function(n){return n.case_no!==g.case_no})});
      var added=list.some(function(n){return before.every(function(g){return g.case_no!==n.case_no})});
      mine=list;paintHead(list);paintBanner();schedule();
      if(firstTime)return;
      if(removed){toast('Срок доступа к клиенту истёк или доступ отозван. Страница обновится.');setTimeout(function(){location.reload()},1500)}
      else if(added){toast('Вам выдан доступ к клиенту');if(C.reloadClients)C.reloadClients()}
    },function(){});
  }
  // Плашка над карточкой клиента: до когда доступ и что просил сделать администратор
  function paintBanner(){
    var el=$('grBanner');if(!el)return;
    var cs=C.getCase(),g=ACL.scoped()&&mine&&cs?mine.filter(function(x){return x.case_no===cs.cn})[0]:null;
    if(!g){el.innerHTML='';el.className='';return}
    el.className='grbanner';
    el.innerHTML='<div class="grbt">Временный доступ к этому клиенту до '+esc(fmt(g.expires_at))+' ('+esc(left(g.expires_at))+')</div>'
      +(g.note?'<div class="grbn"><b>Задание:</b> '+esc(g.note)+'</div>':'');
  }
  function schedule(){
    clearTimeout(timer);
    if(!mine||!mine.length)return;
    var next=Math.min.apply(null,mine.map(function(g){return new Date(g.expires_at).getTime()}))-Date.now()+1500;
    timer=setTimeout(check,Math.max(1000,Math.min(next,2147483000)));
  }
  window.GRANTS={
    open:open,paintBanner:paintBanner,mountForm:mountForm,
    start:function(){
      if(!ACL.scoped())return;
      mine=null;check();clearInterval(poll);poll=setInterval(check,30000);
      if(!visibilityHandler)visibilityHandler=function(){if(!document.hidden)check()};
      document.removeEventListener('visibilitychange',visibilityHandler);
      document.addEventListener('visibilitychange',visibilityHandler);
    },
    stop:function(){checkSeq++;clearTimeout(timer);clearInterval(poll);if(visibilityHandler)document.removeEventListener('visibilitychange',visibilityHandler);mine=null}
  };
})();
