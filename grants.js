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
  var ctx=null,staff=[],roles=[],busy=false;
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
      +'<label class="reql" id="grCustW" hidden>Дата и время окончания<input class="inl" id="grCust" type="datetime-local"></label>'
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
    var c=new Date(Date.now()+86400e3);$('grCust').value=localInput(c);$('grCust').min=localInput(new Date());
  }
  function expiry(){
    var v=durVal();
    if(v==='custom'){var s=$('grCust').value;return s?new Date(s):null}
    var o=opts.filter(function(x){return x[0]===v})[0];return o?o[2]:null;
  }
  function warn(){
    var u=$('grUser').value,s=staff.filter(function(x){return x.user_id===u})[0],r=s&&roles.filter(function(x){return x.id===s.role_id})[0],w=$('grWarn');
    var scoped=r&&r.perms&&r.perms.scope==='granted';
    w.hidden=!s||scoped;
    if(s&&!scoped)w.textContent='Группа «'+r.name+'» и так видит всех клиентов, поэтому доступ ничего не ограничит. Чтобы сотрудник видел только выданных клиентов, включите это в «Доступ → Группы и права» (флаг «Только клиенты с выданным доступом»).';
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
        :'<option value="">Нет сотрудников — создайте их во вкладке «Доступ»</option>';
      warn();return loadList();
    }).then(null,err);
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-grant]');if(!b)return;
    var cs=C.getCase(),cn=cs&&cs.cn;
    open(cn,C.nameOf(cs.rows[0])||('Дело №'+cn));
  });

  /* ---------- сотрудник с ограничением по клиентам ---------- */
  var mine=null,timer=null,poll=null;
  function key(list){return list.map(function(g){return g.case_no}).sort().join(',')}
  function paintHead(list){
    var el=$('whoAmI');if(!el||!ACL.scoped())return;
    var base=el.getAttribute('data-base');if(base==null){base=el.textContent;el.setAttribute('data-base',base)}
    if(!list.length){el.textContent=base+' · нет доступа к клиентам';return}
    var first=list.reduce(function(a,g){return !a||new Date(g.expires_at)<new Date(a)?g.expires_at:a},null);
    el.textContent=base+' · клиентов с доступом: '+list.length+', ближайший срок до '+hm(first);
  }
  function check(){
    return sb.rpc('my_grants').then(chk).then(function(list){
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
    open:open,paintBanner:paintBanner,
    start:function(){
      if(!ACL.scoped())return;
      mine=null;check();clearInterval(poll);poll=setInterval(check,30000);
      document.addEventListener('visibilitychange',function(){if(!document.hidden)check()});
    },
    stop:function(){clearTimeout(timer);clearInterval(poll);mine=null}
  };
})();
