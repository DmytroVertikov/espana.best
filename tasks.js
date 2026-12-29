/* Задачи сотрудникам («Список дел → Задачи»): срок, исполнитель, приоритет, необязательно клиент, контроль исполнения.
   Администратор ставит задачу и видит все; сотрудник видит только свои: берёт в работу и сдаёт на проверку с отчётом;
   администратор принимает или возвращает с замечанием. Просрочка считается по сроку. Вся логика и права в базе
   (функции базы: tasks_list, task_save, task_action, task_delete, tasks_counts), здесь только интерфейс.
   Значок на вкладке: у сотрудника просрочено и новые, у администратора на проверке и просрочено. */
(function(){
  'use strict';
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast;
  var $=function(id){return document.getElementById(id)};
  function chk(r){if(r.error)throw r.error;return r.data}
  function err(e){toast('Ошибка: '+(e&&e.message||e))}
  function p2(n){return n<10?'0'+n:''+n}
  function fmt(ts){var d=new Date(ts);return p2(d.getDate())+'.'+p2(d.getMonth()+1)+'.'+d.getFullYear()+' '+p2(d.getHours())+':'+p2(d.getMinutes())}
  function localInput(d){return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+'T'+p2(d.getHours())+':'+p2(d.getMinutes())}
  function plural(n,a,b,c){var m=n%100,k=n%10;return (m>10&&m<20)?c:k===1?a:(k>=2&&k<=4)?b:c}
  function span(ms){
    var m=Math.floor(ms/60000),h=Math.floor(m/60),d=Math.floor(h/24);
    if(d>=1)return d+' '+plural(d,'день','дня','дней');
    if(h>=1)return h+' ч';
    return Math.max(m,1)+' мин';
  }
  function admin(){return !!(window.ACL&&ACL.isAdmin())}

  var ST={open:'Новая',in_progress:'В работе',review:'На проверке',done:'Выполнена',cancelled:'Отменена'};
  var EV={created:'Задача поставлена',edited:'Изменена',started:'Взята в работу',submitted:'Сдана на проверку',accepted:'Принята',
    returned:'Возвращена на доработку',cancelled:'Отменена',reopened:'Открыта заново',comment:'Комментарий'};
  var FL=[['active','Активные'],['review','На проверке'],['over','Просроченные'],['closed','Закрытые'],['log','Изменения сотрудников']];

  var changes=[],rejected=[],approved=[],logSt='',grants=[],scopedRole={},adminRole={},tasks=[],staff=[],people=[],uid=null,box=null,flt='active',who='',editId=null,formOpen=false,busy=false,timer=null,lastFresh=null;
  var openHist={},openCm={},drafts={},form={};

  function isActive(t){return t.status==='open'||t.status==='in_progress'||t.status==='review'}
  function isOver(t){return (t.status==='open'||t.status==='in_progress')&&t.due_at&&new Date(t.due_at).getTime()<Date.now()}
  function match(t,f){
    if(f==='active')return isActive(t);
    if(f==='review')return t.status==='review';
    if(f==='over')return isOver(t);
    return !isActive(t);
  }

  /* ---------- загрузка ---------- */
  // early: вызывается, когда задачи уже есть, а сроки по клиентам и отклонённые правки ещё грузятся
  function load(early){
    var ps=[sb.rpc('tasks_list').then(chk)];
    if(admin()){
      ps.push(sb.rpc('staff_list').then(chk));
      ps.push(sb.from('roles').select('id,perms,is_admin').order('sort_order').order('id').then(chk));
      ps.push(people.length?Promise.resolve(people):sb.from('clients').select('case_no,member_no,first_name,last_name').order('case_no').order('member_no').then(chk));
    }
    ps.push(uid?Promise.resolve(uid):sb.auth.getSession().then(function(r){return r.data&&r.data.session&&r.data.session.user.id}));
    var pn=admin()&&window.NOTICES?NOTICES.load().catch(function(e){console.error(e);err(e)}):Promise.resolve();
    var pg=admin()?sb.rpc('grants_list').then(chk):Promise.resolve([]);
    var pr=admin()&&window.REVIEW&&REVIEW.pending?REVIEW.pending().catch(function(e){err(e);return []}):Promise.resolve([]);
    var pj=admin()&&window.REVIEW&&REVIEW.rejected?REVIEW.rejected().catch(function(){return []}):Promise.resolve([]);
    var pa=admin()&&window.REVIEW&&REVIEW.approved?REVIEW.approved().catch(function(e){err(e);return []}):Promise.resolve([]);
    return Promise.all([Promise.all(ps),pg,pr]).then(function(all){
      var rs=all[0];grants=all[1]||[];changes=all[2]||[];
      tasks=rs[0]||[];
      if(admin()){
        // сотрудники в порядке групп: администратор, затем сотрудник, затем только просмотр (как в «Доступ → Группы и права»)
        var ord={};scopedRole={};adminRole={};(rs[2]||[]).forEach(function(r,i){ord[r.id]=i;adminRole[r.id]=!!r.is_admin;scopedRole[r.id]=!!(r.perms&&r.perms.scope==='granted')});
        staff=(rs[1]||[]).filter(function(s){return s.active}).map(function(s,i){return {s:s,i:i}})
          .sort(function(a,b){return ((ord[a.s.role_id]==null?99:ord[a.s.role_id])-(ord[b.s.role_id]==null?99:ord[b.s.role_id]))||a.i-b.i}).map(function(o){return o.s});
        people=rs[3]||[];uid=rs[4];
      }else uid=rs[1];
      if(early)early();
      return Promise.all([pj,pn,pa]).then(function(x){rejected=x[0]||[];approved=x[2]||[]});
    });
  }
  function reload(){return load().then(function(){draw();refresh()})}

  /* ---------- форма (администратор) ---------- */
  function clientLabel(c){return '№'+c.case_no+' · '+((c.first_name||'')+' '+(c.last_name||'')).trim()}
  function pname(c){return (C.nameOf&&C.nameOf(c))||((c.first_name||'')+' '+(c.last_name||'')).trim()}
  // Клиенты по делам: одно дело = семья, выбор одного члена выбирает всех
  function famList(){
    var map={},arr=[];
    people.forEach(function(c){
      var m=map[c.case_no];
      if(!m){m=map[c.case_no]={cn:c.case_no,names:[],rows:[]};arr.push(m)}
      m.names.push(pname(c));m.rows.push({no:c.member_no,nm:pname(c)});
    });
    arr.forEach(function(m){m.hay=(m.cn+' '+m.names.join(' ')).toLowerCase()});
    return arr;
  }
  function famMatch(){var q=(form.cq||'').trim().toLowerCase(),a=famList();return q?a.filter(function(m){return m.hay.indexOf(q)>=0}):a}
  function famHtml(){
    var f=famMatch(),sel={};form.cases.forEach(function(n){sel[n]=1});
    return f.length?f.map(function(m){
      return m.rows.map(function(r,k){return '<label class="gfi'+(k?' gfs':'')+'"><input type="checkbox" data-tc="'+m.cn+'"'+(sel[m.cn]?' checked':'')+'> <span class="gfn">'+m.cn+'.'+r.no+'</span> '+esc(r.nm)
        +(k===0&&sel[m.cn]?' <button type="button" class="lnkb tkjump" data-gopen="'+m.cn+'" title="Открыть карточку клиента">карточка</button>':'')+'</label>'}).join('');
    }).join(''):'<p class="hint">Никого не найдено.</p>';
  }
  // Выбранные клиенты, которых исполнитель не увидит: его группе нужен выданный доступ, а действующего нет
  function missing(){
    var st=staff.filter(function(x){return x.user_id===form.assignee})[0];
    if(!st||!scopedRole[st.role_id])return [];
    return (form.cases||[]).filter(function(n){
      return !grants.some(function(g){return g.active&&g.case_no===n&&(g.user_id?g.user_id===st.user_id:g.staff_name===st.name)});
    });
  }
  function dueEnd(){
    if(!C.validIso(form.due||''))return null;
    var d=endOfDay(new Date(form.due+'T00:00'));
    return d.getTime()-Date.now()>5*60e3?d:null;
  }
  function grantHow(){
    var h=form.grant||'due';
    return h==='due'&&!dueEnd()?'today':h;
  }
  function grantUntil(how){
    return how==='due'?dueEnd():endOfDay(new Date(Date.now()+(how==='tom'?864e5:0)));
  }
  function accHtml(){
    var m=missing();if(!m.length)return '';
    var st=staff.filter(function(x){return x.user_id===form.assignee})[0],fam=famList(),how=grantHow();
    var names=m.map(function(n){var c=fam.filter(function(x){return x.cn===n})[0];return esc(c?c.names[0]:'Дело №'+n)}).join(', ');
    var opts=[];
    if(dueEnd())opts.push(['due','до срока задачи ('+fmt(dueEnd()).slice(0,10)+' 23:59)']);
    opts.push(['today','сегодня до 23:59'],['tom','завтра до 23:59'],['no','не выдавать']);
    return '<div class="tkgrant" role="alert"><span>У сотрудника <b>'+esc(st.name||st.email)+'</b> нет доступа к '+(m.length>1?'клиентам':'клиенту')+': '+names+'.</span>'
      +'<label class="tkgl">Выдать доступ <select class="inl" id="tkGrant">'+opts.map(function(o){return '<option value="'+o[0]+'"'+(o[0]===how?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label></div>';
  }
  function paintAcc(){
    var el=$('tkAcc');if(el)el.innerHTML=accHtml();
    var b=$('tkSave');
    if(b)b.textContent=(editId?'Сохранить':'Поставить задачу')+(missing().length&&grantHow()!=='no'?' и выдать доступ':'');
  }
  // Выбранные клиенты под полем: видно, кто выбран, когда список закрыт
  function chipsHtml(){
    var fam=famList();
    return (form.cases||[]).map(function(n){
      var c=fam.filter(function(x){return x.cn===n})[0],nm=esc(c?c.names[0]+(c.names.length>1?' +'+(c.names.length-1):''):'Дело №'+n);
      return '<span class="tkchip"><button type="button" class="lnkb" data-gopen="'+n+'" title="Открыть карточку клиента">'+n+' · '+nm+'</button>'
        +'<button type="button" class="tkx" data-tcx="'+n+'" aria-label="Убрать: '+nm+'">×</button></span>';
    }).join('');
  }
  function pop(open){var p=$('tkPop');if(p)p.hidden=!open}
  // список закрывается щелчком мимо него
  if(document.addEventListener)document.addEventListener('mousedown',function(e){if(!(e.target.closest&&e.target.closest('.tkpick')))pop(false)});
  function paintFam(){
    var l=$('tkFam');if(l)l.innerHTML=famHtml();
    var c=$('tkChips');if(c)c.innerHTML=chipsHtml();
    paintAcc();
  }
  // Исполнитель по умолчанию: Аделина (если есть среди активных сотрудников)
  function defWho(){var s=staff.filter(function(x){return /^\s*аделина/i.test(x.name||'')})[0];return s?s.user_id:''}
  function tomorrowStr(){var d=new Date();d.setDate(d.getDate()+1);return localInput(d).slice(0,10)}
  function emptyForm(){return {text:'',assignee:defWho(),cases:[],cq:'',priority:false,due:tomorrowStr(),time:'23:59'}}
  function formFor(t){
    return {text:t.title,assignee:t.assignee||'',cases:(t.clients||[]).filter(function(c){return c.case_no!=null}).map(function(c){return c.case_no}),priority:t.priority==='high',due:t.due_at?localInput(new Date(t.due_at)).slice(0,10):'',time:t.due_at?localInput(new Date(t.due_at)).slice(11):'23:59'};
  }
  function formHtml(){
    var f=form,h='<section class="tkform"><h3 class="ach">'+(editId?'Изменение задачи №'+editId:'Новая задача')+'</h3>'
      +'<div class="tkgrid">'
      +'<div class="tkw tkwt"><div class="tkhrow"><label for="tkText">Что нужно сделать</label><label class="tkchk"><input type="checkbox" id="tkPri"'+(f.priority?' checked':'')+'> Срочно</label></div>'
      +'<textarea class="inl" id="tkText" rows="3" placeholder="Например: позвонить клиенту и уточнить документы">'+esc(f.text)+'</textarea></div>'
      +'<label>Кому<select class="inl" id="tkWho"><option value="">— выберите —</option>'
      +staff.map(function(s){return '<option value="'+s.user_id+'"'+(s.user_id===f.assignee?' selected':'')+'>'+esc(s.name||s.email)+'</option>'}).join('')+'</select></label>'
      +'<div class="tkdue"><label>Срок'+DATEF.html('tkDue',f.due)+'</label>'
      +'<label class="tktm">Время<input class="inl" id="tkTime" type="text" inputmode="numeric" maxlength="5" placeholder="23:59" value="'+esc(f.time||'')+'"></label>'
      +'<div class="tkpre" role="group" aria-label="Быстрый срок"><button class="btn small ghost" type="button" data-dp="0">Сегодня</button><button class="btn small ghost" type="button" data-dp="1">Завтра</button><button class="btn small ghost" type="button" data-dp="3">+3 дня</button><button class="btn small ghost" type="button" data-dp="7">+неделя</button><button class="btn small ghost" type="button" data-dp="-">Без срока</button></div></div>'
      +'<div class="tkcl reql"><b class="tkcll">Клиенты (необязательно, можно несколько)</b>'
      +'<div class="tkpick"><input class="inl" id="tkClQ" type="search" autocomplete="off" aria-label="Поиск клиентов" placeholder="Клиенты: имя, фамилия, номер" value="'+esc(f.cq||'')+'">'
      +'<div class="tkpop" id="tkPop" hidden><div class="gfbar"><button class="btn small ghost" type="button" id="tkClAll">Выбрать найденных</button><button class="btn small ghost" type="button" id="tkClNone">Снять выбор</button></div>'
      +'<p class="hint">Выбор одного члена семьи выбирает всю семью.</p><div class="gflist" id="tkFam">'+famHtml()+'</div></div></div>'
      +'<div class="tkchips" id="tkChips">'+chipsHtml()+'</div></div>'
      +'</div><div id="tkAcc">'+accHtml()+'</div><div class="mbtns tkbtns"><button class="btn" type="button" id="tkSave">'+(editId?'Сохранить':'Поставить задачу')+'</button>'
      +'<button class="btn ghost" type="button" id="tkCancelEdit">Отмена</button>'+'</div></section>';
    return h;
  }
  function readForm(){
    form={text:$('tkText').value,assignee:$('tkWho').value,cases:form.cases||[],cq:$('tkClQ')?$('tkClQ').value:'',priority:$('tkPri').checked,due:DATEF.read($('tkDue').value),time:$('tkTime').value,grant:$('tkGrant')?$('tkGrant').value:form.grant};
  }
  // Время в формате 24 часа: «9», «930», «23:59» → «09:00», «09:30», «23:59»; неверное → null
  function time24(v){
    var m=/^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(v.trim());
    return m&&+m[1]<24&&+(m[2]||0)<60?p2(+m[1])+':'+p2(+(m[2]||0)):null;
  }
  function save(){
    readForm();
    var ttl=form.text.trim();
    if(!ttl){toast('Напишите, что нужно сделать');$('tkText').focus();return}
    if(!form.assignee){toast('Выберите сотрудника');$('tkWho').focus();return}
    var tm=form.time.trim()?time24(form.time):'';
    if(tm===null){toast('Время укажите так: 23:59');$('tkTime').focus();return}
    if(form.due&&!C.validIso(form.due)){toast('Дату укажите так: ДД.ММ.ГГГГ');$('tkDue').focus();return}
    var need=missing(),how=grantHow(),user=form.assignee,until=need.length&&how!=='no'?grantUntil(how):null;
    busy=true;
    sb.rpc('task_save',{p_id:editId,p_title:ttl,p_assignee:form.assignee,p_cases:form.cases,p_priority:form.priority?'high':'normal',
      p_due:form.due?new Date(form.due+'T'+(tm||'23:59')).toISOString():null}).then(chk)
      .then(function(){
        toast(editId?'Задача сохранена':'Задача поставлена');editId=null;formOpen=false;form=emptyForm();
        if(!until)return;
        // задача уже сохранена: ошибка выдачи доступа не должна выглядеть как ошибка отправки
        return sb.rpc('grant_clients',{p_user:user,p_cases:need,p_expires:until.toISOString(),p_note:'Задача: '+ttl}).then(chk).then(function(){
          toast('Задача отправлена, доступ выдан до '+fmt(until));if(window.ACCESS)ACCESS.refreshGrants();
        },function(e){toast('Задача сохранена, но доступ не выдан: '+(e&&e.message||e))});
      }).then(load)
      .then(function(){draw();refresh()},err).then(function(){busy=false});
  }

  /* ---------- список ---------- */
  // 0 = сегодня; urg задаёт цвет: просрочено, сегодня, завтра, 2–3 дня, 4–7 дней, 8 и больше; без срока без цвета
  function dayDiff(ms){return Math.round((new Date(ms).setHours(0,0,0,0)-new Date().setHours(0,0,0,0))/864e5)}
  function urg(ms){if(!isFinite(ms))return '';var d=dayDiff(ms);return ms<Date.now()?' u-over':d<=0?' u-today':d===1?' u-tomorrow':d<=3?' u-soon':d<=7?' u-later':' u-far'}
  function dueHtml(t){
    if(!t.due_at)return '<span class="tkdu">без срока</span>';
    return dueBadge(t.due_at,isActive(t)&&t.status!=='review');
  }
  // один бейдж срока для задач и сроков по клиентам; countdown: показывать, сколько осталось
  function dueBadge(at,countdown){
    var x=new Date(at),ms=x.getTime(),f=fmt(at),date=f.slice(0,6)+f.slice(8,10),time=f.slice(11);
    if(time!=='23:59')date+=' '+time;
    if(!countdown)return '<span class="tkdu">'+date+'</span>';
    var d=dayDiff(ms),w=ms<Date.now()?'Просрочено'+(d<0?' '+(-d)+' '+plural(-d,'день','дня','дней'):''):d===0?'Сегодня':d===1?'Завтра':d+' '+plural(d,'день','дня','дней');
    return '<span class="tkdu'+urg(ms)+'">'+w+' · '+date+'</span>';
  }
  function caseNo(cn){var p=people.filter(function(x){return x.case_no===cn})[0];return cn+'.'+(p?p.member_no:0)}
  function clientsHtml(t){
    var cl=t.clients||[];if(!cl.length)return '';
    return '<span class="tkcls">'+cl.map(function(c){
      return c.case_no!=null?'<button class="lnkb tkcl1" type="button" data-gopen="'+c.case_no+'" title="Открыть карточку клиента">'+'<span class="cno">'+esc(caseNo(c.case_no))+'</span><span class="cnm">'+esc(c.name||'Дело №'+c.case_no)+'</span></button>'
        :'<span class="mut" title="У вас нет доступа к этому клиенту">клиент недоступен</span>';
    }).join(', ')+'</span>';
  }
  // Клиенты задачи, к которым у исполнителя нет доступа (видит только администратор)
  function noAccess(t){return admin()?(t.clients||[]).filter(function(c){return c.access===false&&c.case_no!=null}):[]}
  function endOfDay(d){var x=new Date(d);x.setHours(23,59,59,0);return x}
  function grantHtml(t){
    var m=noAccess(t);if(!m.length||!isActive(t))return '';
    var now=Date.now(),b='';
    if(t.due_at&&new Date(t.due_at).getTime()>now&&endOfDay(t.due_at).getTime()-now>5*60e3)b+='<button class="btn small" type="button" data-gr="due">Выдать до срока ('+fmt(endOfDay(t.due_at)).slice(0,10)+' 23:59)</button>';
    if(endOfDay(new Date()).getTime()-now>5*60e3)b+='<button class="btn small'+(b?' ghost':'')+'" type="button" data-gr="today">Сегодня до 23:59</button>';
    b+='<button class="btn small ghost" type="button" data-gr="tom">Завтра до 23:59</button><button class="btn small ghost" type="button" data-gr="custom">Другой срок…</button>';
    return '<div class="tkgrant"><span>У сотрудника <b>'+esc(t.assignee_name||'')+'</b> нет доступа к '+(m.length>1?'клиентам':'клиенту')+': '
      +m.map(function(c){return esc(c.name||('№'+c.case_no))}).join(', ')+'. Выдать доступ?</span><span class="tkbtn">'+b+'</span></div>';
  }
  function giveAccess(t,how,btn){
    var m=noAccess(t);if(!m.length)return;
    var cases=m.map(function(c){return c.case_no});
    if(how==='custom'){
      if(window.GRANTS)GRANTS.open(cases[0],m[0].name||('Дело №'+cases[0]));
      return;
    }
    var d=how==='due'?endOfDay(t.due_at):how==='tom'?endOfDay(new Date(Date.now()+864e5)):endOfDay(new Date());
    busy=true;btn.disabled=true;
    sb.rpc('grant_clients',{p_user:t.assignee,p_cases:cases,p_expires:d.toISOString(),p_note:'Задача: '+t.title}).then(chk)
      .then(function(){toast('Доступ выдан '+(t.assignee_name||'сотруднику')+' до '+fmt(d));if(window.ACCESS)ACCESS.refreshGrants();return load()})
      .then(function(){draw()},function(e){err(e);btn.disabled=false}).then(function(){busy=false});
  }
  // Правки исполнителя по клиентам задачи, ждущие согласования (показываются, пока задача на проверке)
  function taskChanges(t){
    if(!admin()||t.status!=='review')return [];
    return changes.filter(function(g){return ofTask(t,g)});
  }
  function ofTask(t,g){return g.user_id===t.assignee&&(t.clients||[]).some(function(c){return c.case_no!=null&&c.case_no===g.case_no})}
  // Правки, не относящиеся ни к одной активной задаче: отдельной вкладки нет, поэтому решаются здесь же
  function looseHtml(){
    var l=changes.filter(function(g){return (!who||g.user_id===who)&&!tasks.some(function(t){return isActive(t)&&ofTask(t,g)})});
    if(!l.length)return '';
    return '<div class="tkchg tkloose"><b>Изменения вне задач: '+l.length+'</b>'
      +l.map(function(g){return '<div class="tkchgc">'+esc(g.user_name||'—')+' · '+esc(g.case_no==null?'Справочники':g.client_name||('Дело №'+g.case_no))+'</div>'+REVIEW.itemHtml(g)}).join('')+'</div>';
  }
  // «Изменения»: принятые и отклонённые правки сотрудников за 30 дней, по дням, новые сверху.
  // Отклонённые можно подтвердить или вернуть на проверку (в данных снова будут значения сотрудника)
  function decided(){
    var w=isAdm(who)?'':who;
    return approved.concat(rejected).filter(function(g){return !w||g.user_id===w})
      .sort(function(a,b){return new Date(b.updated_at)-new Date(a.updated_at)||b.id-a.id});
  }
  function logHtml(){
    var all=decided(),l=all.filter(function(g){return !logSt||g.status===logSt}),rej=l.filter(function(g){return g.status==='rejected'});
    var h='<div class="tklogh"><div class="dseg">'+[['','Все'],['approved','Принятые'],['rejected','Отклонённые']].map(function(o){
      var n=all.filter(function(g){return !o[0]||g.status===o[0]}).length;
      return '<button type="button" class="dsb" data-lg="'+o[0]+'" aria-selected="'+(logSt===o[0])+'">'+o[1]+'<span class="dn">'+n+'</span></button>';
    }).join('')+'</div>'+whoHtml()+'<span class="mut">за последние 30 дней</span>';
    if(rej.length>1)h+='<span class="tkbtn"><button class="btn small" type="button" data-rv="re-ok" data-ids="'+ids(rej).join(',')+'">Подтвердить все отклонённые</button>'
      +'<button class="btn small ghost" type="button" data-rv="re-pend" data-ids="'+ids(rej).join(',')+'">Вернуть все на проверку</button></span>';
    h+='</div>';
    if(!l.length)return h+'<p class="empty">Записей нет.</p>';
    var day='';
    l.forEach(function(g){
      var d=fmt(g.updated_at).slice(0,10),ok=g.status==='approved';
      if(d!==day){h+=(day?'</div>':'')+'<div class="tkchg tklog"><b>'+d+'</b>';day=d}
      h+='<div class="tkchgc">'+esc(g.user_name||'—')+' · '+esc(g.case_no==null?'Справочники':g.client_name||('Дело №'+g.case_no))
        +' <span class="tkst '+(ok?'st-done':'st-no')+'">'+(ok?'Принято':'Отклонено')+'</span></div>'+REVIEW.itemHtml(g);
    });
    return h+'</div>';
  }
  function ids(list){return list.map(function(g){return g.id})}
  function changesHtml(t){
    var l=taskChanges(t);if(!l.length)return '';
    return '<div class="tkchg"><b>Изменения на согласование: '+l.length+'</b>'
      +l.map(function(g){return '<div class="tkchgc">'+esc(g.client_name||('Дело №'+g.case_no))+'</div>'+REVIEW.itemHtml(g)}).join('')+'</div>';
  }
  function decide(kind,list,btn){
    if(kind==='re-ok'||kind==='re-pend'){
      var nn=list.length,w=nn+' '+plural(nn,'изменение','изменения','изменений');
      if(!window.confirm(kind==='re-ok'?'Подтвердить '+w+', ранее отклонённых?\n\nИзменения сотрудника снова применятся в данных и сразу станут подтверждёнными.'
        :'Вернуть на проверку: '+w+'?\n\nИзменения сотрудника снова применятся в данных и будут ждать вашего решения.'))return;
      busy=true;btn.disabled=true;
      sb.rpc('review_reapply',{p_ids:list,p_to:kind==='re-ok'?'approved':'pending'}).then(chk).then(function(r){
        toast((kind==='re-ok'?'Подтверждено, данные применены: ':'Возвращено на проверку, данные применены: ')+r.done+(r.failed&&r.failed.length?'. Не удалось: '+r.failed.length+' ('+(r.failed[0].error||'')+')':''));
        if(C.reloadClients)C.reloadClients();
        if(window.REVIEW)REVIEW.refresh();
        return load();
      }).then(function(){draw()},function(e){err(e);btn.disabled=false}).then(function(){busy=false});
      return;
    }
    if(kind==='no'&&!window.confirm('Отклонить изменение? В данных вернётся прежнее значение.'))return;
    busy=true;btn.disabled=true;
    sb.rpc(kind==='ok'?'review_approve':'review_reject',{p_ids:list}).then(chk).then(function(r){
      if(kind==='ok')toast('Изменение подтверждено');
      else{
        toast(r.failed&&r.failed.length?'Не удалось отклонить: '+(r.failed[0].error||''):'Отклонено, прежнее значение возвращено');
        if(C.reloadClients)C.reloadClients();
      }
      if(window.REVIEW)REVIEW.refresh();
      return load();
    }).then(function(){draw()},function(e){err(e);btn.disabled=false}).then(function(){busy=false});
  }
  function cardHtml(t){
    var adm=admin(),mine=t.assignee===uid,over=isOver(t),act=isActive(t);
    var h='<article class="tk tk-'+t.status+(over?' tk-over':'')+(act&&t.status!=='review'&&t.due_at?urg(new Date(t.due_at).getTime()):'')+(t.priority==='high'?' tk-hi':'')+'" data-t="'+t.id+'">'
      // колонки строки: клиент, название, статусы, кому, история
      +'<div class="tkmain"><div class="tkrow tkh">'+(clientsHtml(t)||'<span></span>')+'<b class="tkt" title="'+esc(t.title)+'">'+esc(t.title)+'</b>'
      +'<span class="tkmeta"><span class="tkpills"><span class="tkst st-'+t.status+'">'+ST[t.status]+'</span>'+(t.priority==='high'&&act?'<span class="tkst st-hi">Срочно</span>':'')+'</span>'
      // у дел администратора «Кому» не пишется
      +(adm&&isAdm(t.assignee)?'<span></span>':'<span class="tkwhom">'+(adm?'Кому: <b>'+esc(t.assignee_name||'—')+'</b>':'Поставил(а):<br>'+esc(t.creator_name||'администратор'))+'</span>')
      +((t.events||[]).length?'<button type="button" class="tkhbtn" data-hb="'+t.id+'" aria-expanded="'+!!openHist[t.id]+'">История ('+t.events.length+')</button>':'<span></span>')+'</span></div>'
      +(t.closed_at?'<div class="tkm"><span class="mut">закрыта '+fmt(t.closed_at)+'</span></div>':'');
    h+=grantHtml(t);
    if(t.admin_note&&act)h+='<p class="tknote"><b>Нужно сделать:</b> '+esc(t.admin_note)+'</p>';
    if(t.result&&(t.status==='review'||t.status==='done'))h+='<p class="tkres"><b>Отчёт:</b> '+esc(t.result)+'</p>';
    // комментарии видны сразу на карточке (у активных задач), полная переписка остаётся в «Истории»
    var cms=act?(t.events||[]).filter(function(e){return e.kind==='comment'&&e.text}):[];
    if(cms.length)h+='<div class="tkcms"><b>Комментарии</b>'+(cms.length>3?' <span class="mut">последние 3 из '+cms.length+'</span>':'')
      +cms.slice(-3).map(function(e){return '<div><b>'+esc(e.who||'')+'</b> <span class="mut">'+fmt(e.at)+'</span>: '+esc(e.text)+'</div>'}).join('')+'</div>';
    h+=changesHtml(t);
    var btn='',cm=!!(openCm[t.id]||drafts[t.id]);
    if(mine&&t.status==='open')btn+='<button class="btn small" type="button" data-ta="start">Взять в работу</button>';
    if(mine&&(t.status==='open'||t.status==='in_progress'))btn+='<button class="btn small'+(t.status==='open'?' ghost':'')+'" type="button" data-ta="submit">'+(adm?'Выполнена':'Сдать на проверку')+'</button>';
    if(adm&&t.status==='review')btn+='<button class="btn small" type="button" data-ta="accept">'+(taskChanges(t).length?'Принять и подтвердить изменения':'Принять')+'</button><button class="btn small ghost" type="button" data-ta="return">Вернуть на доработку</button>';
    if(adm&&!act)btn+='<button class="btn small ghost" type="button" data-ta="reopen">Открыть заново</button>';
    var cmBtn=(act||adm)?'<button class="btn small ghost" type="button" data-ta="comment">'+(cm?'Отправить комментарий':'Комментарий')+'</button>':'';
    // при открытом поле «Свернуть» стоит под «Отправить комментарий»
    btn+=cm?'<span class="tkcmb">'+cmBtn+'<button class="btn small ghost" type="button" data-ta="close">Свернуть</button></span>':cmBtn;
    if(adm)btn+=act?'<button class="btn small ghost" type="button" data-tedit="'+t.id+'">Изменить</button><button class="btn small ghost" type="button" data-ta="cancel">Отменить задачу</button>'
      :'<button class="btn small danger" type="button" data-tdel="'+t.id+'">Удалить</button>';
    var side='';
    if(btn){
      side='<div class="tkact">'+(cm?'<textarea class="inl tkcm" rows="4" data-draft="'+t.id+'" placeholder="'+(mine&&!adm?'Отчёт: что сделано (для «Сдать на проверку»), или комментарий':adm&&t.status==='review'?'Замечание (обязательно для «Вернуть на доработку») или комментарий':adm&&!act?'Что сделать заново (обязательно для «Открыть заново»)':'Комментарий')+'">'+esc(drafts[t.id]||'')+'</textarea>':'')
        +'<div class="tkbtn">'+btn+'</div></div>';
    }
    var ev=t.events||[];
    if(ev.length&&openHist[t.id])h+='<ul class="tkhlist">'
      +ev.map(function(e){return '<li><span class="mut">'+fmt(e.at)+'</span> <b>'+esc(e.who||'')+'</b>: '+esc(EV[e.kind]||e.kind)+(e.text?' — '+esc(e.text):'')+'</li>'}).join('')+'</ul>';
    h+='</div>'+side+dueHtml(t)+'</article>';
    return side?h.replace('<article class="tk ','<article class="tk tk2 '+(cm?'tkopen ':'')):h;
  }
  // Активные задачи и сроки по клиентам (notices.js) одним списком: от ближайшего срока, без срока в конце
  function mergedHtml(list,extra){
    var all=list.map(function(t){return {due:t.due_at?new Date(t.due_at).getTime():Infinity,hi:t.priority==='high',html:cardHtml(t)}}).concat(extra);
    all.sort(function(x,y){return (x.due===y.due?0:x.due<y.due?-1:1)||((y.hi?1:0)-(x.hi?1:0))});
    return all.map(function(x){
      var h;
      // карточки сроков из notices.js приходят функцией, задачи строкой
      try{h=typeof x.html==='function'?x.html(dueBadge(x.due,true),/u-(over|today)/.test(urg(x.due))):x.html}
      catch(e){console.error(e);h='<p class="empty">Не удалось показать срок по клиенту.</p>'}
      return String(h==null?'':h).replace('class="tk ','class="tk'+urg(x.due)+' ');
    }).join('');
  }
  // Сроки по клиентам (notices.js) числятся за сотрудниками с ролью «Администратор»
  function noticeList(){
    if(!admin()||!window.NOTICES)return [];
    var a=staff.filter(function(s){return adminRole[s.role_id]});
    if(who&&!a.some(function(s){return s.user_id===who}))return [];
    return NOTICES.list();
  }
  // Изменения бывают только у сотрудников: администратора в фильтре этой вкладки нет,
  // а выбранный на другой вкладке администратор здесь считается как «все»
  function isAdm(id){return staff.some(function(s){return s.user_id===id&&adminRole[s.role_id]})}
  function whoHtml(){
    var l=flt==='log'?staff.filter(function(s){return !adminRole[s.role_id]}):staff;
    return '<label class="tkwho">Сотрудник: <select class="inl" id="tkFilter"><option value="">все</option>'
      +l.map(function(s){return '<option value="'+s.user_id+'"'+(s.user_id===who?' selected':'')+'>'+esc(s.name||s.email)+'</option>'}).join('')+'</select></label>';
  }
  // «Сотрудник: все»: дела администратора отдельной группой наверху, ниже своя таблица на каждого сотрудника
  function groupsHtml(list,extra){
    var names=staff.filter(function(s){return adminRole[s.role_id]}).map(function(s){return s.name||s.email}).join(', ');
    var mine=list.filter(function(t){return isAdm(t.assignee)}),rest=list.filter(function(t){return !isAdm(t.assignee)});
    function group(cls,title,l,x){
      var n=l.length+x.length;
      return '<section class="tkgrp '+cls+'"><h3>'+title+' <span class="dn">'+n+'</span></h3>'
        +(n?'<div class="tklist">'+mergedHtml(l,x)+'</div>':'<p class="empty">Дел нет.</p>')+'</section>';
    }
    var h=group('tkgrp-adm','Администратор'+(names?': '+esc(names):''),mine,extra),by={},order=[];
    rest.forEach(function(t){var k=t.assignee||'';if(!by[k]){by[k]=[];order.push(k)}by[k].push(t)});
    function pos(k){for(var i=0;i<staff.length;i++)if(staff[i].user_id===k)return i;return staff.length}
    order.sort(function(a,b){return pos(a)-pos(b)}).forEach(function(k){
      var s=staff[pos(k)],nm=s?s.name||s.email:by[k][0].assignee_name;
      h+=group('tkgrp-staff',nm?'Сотрудник: '+esc(nm):'Без исполнителя',by[k],[]);
    });
    return h;
  }
  function draw(){
    if(!box)return;
    var adm=admin(),h='';
    if(adm&&(!form.cases||(!formOpen&&!form.text&&!editId&&!form.cases.length&&!form.cq)))form=emptyForm();
    var base=tasks.filter(function(t){return !who||t.assignee===who});
    var extra=noticeList(),late=extra.filter(function(x){return x.due<Date.now()});
    h+='<div class="tkbar"><div class="dseg">'+FL.filter(function(f){return adm||(f[0]!=='log'&&(f[0]!=='review'||tasks.some(function(t){return t.status==='review'})))}).map(function(f){
      var n=f[0]==='log'?decided().length:base.filter(function(t){return match(t,f[0])}).length+(f[0]==='active'?extra.length:f[0]==='over'?late.length:0);
      return '<button type="button" class="dsb" data-tf="'+f[0]+'" aria-selected="'+(flt===f[0])+'">'+f[1]+'<span class="dn">'+n+'</span></button>';
    }).join('')+'</div>';
    // на «Изменениях» выбор сотрудника стоит в строке фильтров этой вкладки
    if(adm&&flt!=='log')h+=whoHtml();
    if(adm)h+='<button type="button" class="dsb tkacc" data-seg="grants">Доступ <span class="tkaccx">сотрудников </span>к клиентам <span class="dn">'+grants.filter(function(g){return g.active}).length+'</span></button>';
    if(adm)h+='<button class="btn tknew" type="button" id="tkNew" aria-expanded="'+formOpen+'">+ Новая задача</button>';
    h+='</div>';
    if(adm&&formOpen)h+=formHtml();   // форма над списком
    if(adm&&flt==='active')h+=looseHtml();
    var list=base.filter(function(t){return match(t,flt)});
    if(flt==='closed')list.sort(function(a,b){return new Date(b.closed_at||0)-new Date(a.closed_at||0)});
    var merged=flt==='active'||flt==='over';
    extra=flt==='active'?extra:flt==='over'?late:[];
    if(merged&&adm&&window.NOTICES)h+=NOTICES.error();
    if(flt==='log'&&adm)h+=logHtml();
    else if(merged&&adm&&!who&&(list.length||extra.length))h+=groupsHtml(list,extra);
    else h+=list.length||extra.length?'<div class="tklist">'+(merged?mergedHtml(list,extra):list.map(cardHtml).join(''))+'</div>'
      :'<p class="empty">'+(flt==='active'?(adm?'Активных задач нет.':'Для вас задач нет.'):flt==='closed'?'Закрытых задач за последние 60 дней нет.':'Здесь пусто.')+'</p>';
    var sy=window.scrollY;
    box.innerHTML=h;
    if(adm&&formOpen)paintAcc();
    window.scrollTo(0,sy);
  }

  function showForm(){
    draw();
    var f=box.querySelector('.tkform');if(!f)return;
    f.scrollIntoView({block:'start'});
    $('tkText').focus({preventScroll:true});
  }

  /* ---------- действия ---------- */
  function act(id,a,b){
    var ta=box.querySelector('[data-draft="'+id+'"]'),text=ta?ta.value.trim():'';
    if(a==='close'){
      if(text&&!window.confirm('Свернуть поле? Набранный текст не сохранится.'))return;
      delete drafts[id];delete openCm[id];draw();return;
    }
    // поле открывается по кнопке: сначала текст, потом отправка
    if(!ta&&(a==='comment'||a==='return'||a==='reopen'||(a==='submit'&&!admin()))){
      openCm[id]=true;draw();
      var n=box.querySelector('[data-draft="'+id+'"]');if(n)n.focus();
      if(a==='submit')toast('Напишите отчёт и нажмите «Сдать на проверку» ещё раз');
      return;
    }
    if(a==='return'&&!text){toast('Напишите, что нужно доделать');ta&&ta.focus();return}
    if(a==='reopen'&&!text){toast('Напишите сотруднику, что нужно сделать заново');ta&&ta.focus();return}
    if(a==='comment'&&!text){toast('Напишите комментарий');ta&&ta.focus();return}
    if(a==='cancel'&&!window.confirm('Отменить задачу?'))return;
    busy=true;b.disabled=true;
    var own=a==='accept'?ids(taskChanges(tasks.filter(function(x){return x.id===id})[0]||{})):[];
    var first=own.length?sb.rpc('review_approve',{p_ids:own}).then(chk).then(function(){if(window.REVIEW)REVIEW.refresh()}):Promise.resolve();
    first.then(function(){return sb.rpc('task_action',{p_id:id,p_action:a,p_text:text||null})}).then(chk).then(function(){
      delete drafts[id];delete openCm[id];if(a==='comment'||a==='return'||a==='submit'||a==='reopen')openHist[id]=true;
      toast({start:'Задача в работе',submit:admin()?'Задача выполнена':'Сдано на проверку',accept:'Задача принята',return:'Возвращено сотруднику',cancel:'Задача отменена',reopen:'Задача открыта заново',comment:'Комментарий добавлен'}[a]);
      return load();
    }).then(function(){draw();refresh()},function(e){err(e);b.disabled=false}).then(function(){busy=false});
  }
  function onClick(e){
    var b=e.target.closest&&e.target.closest('button');if(!b||busy)return;
    if(b.hasAttribute('data-hb')){var hid=b.getAttribute('data-hb');openHist[hid]=!openHist[hid];draw();return}
    if(b.hasAttribute('data-tf')){flt=b.getAttribute('data-tf');draw();return}
    if(b.hasAttribute('data-lg')){logSt=b.getAttribute('data-lg');draw();return}
    // «Открыть в Подачах / страховках»: вкладка сразу с выбранным клиентом
    if(b.hasAttribute('data-go')){
      var apps=b.getAttribute('data-go')==='apps',cn=+b.getAttribute('data-nc'),mn=+b.getAttribute('data-nm');
      var tab=$(apps?'tabApps':'tabCom');
      if(!tab||tab.hidden){toast('Эта вкладка вам недоступна');return}
      // комиссии запоминают фильтр до открытия вкладки, подачи фильтруются после (как «Показать подачи клиента»)
      if(!apps&&window.COMM)COMM.filter(cn,mn,b.getAttribute('data-prod'));
      if(!C.showTab(apps?'apps':'com'))return;
      if(apps&&window.APPS){
        var cl=(C.getClients()||[]).filter(function(x){return x.case_no===cn&&(x.member_no||0)===mn})[0];
        if(cl)APPS.filter(C.nameOf(cl));
      }
      return;
    }
    if(b.hasAttribute('data-nopen')){
      var nc=+b.getAttribute('data-nopen');
      if(!(C.getClients()||[]).some(function(x){return x.case_no===nc})){toast('Клиент недоступен или не найден');return}
      C.openClient(nc,+b.getAttribute('data-nm'));return;
    }
    if(b.hasAttribute('data-gopen')){
      var gc=+b.getAttribute('data-gopen');
      if(!(C.getClients()||[]).some(function(x){return x.case_no===gc})){toast('Клиент недоступен или не найден');return}
      C.openClient(gc,0);return;
    }
    if(b.hasAttribute('data-dp')){
      var v=b.getAttribute('data-dp'),inp=$('tkDue');
      if(v==='-'){inp.value='';$('tkTime').value='23:59';readForm();paintAcc();return}
      var d=new Date();
      if(!$('tkTime').value.trim())$('tkTime').value='23:59';
      d.setDate(d.getDate()+(+v));
      inp.value=p2(d.getDate())+'.'+p2(d.getMonth()+1)+'.'+d.getFullYear();readForm();paintAcc();return;
    }
    if(b.hasAttribute('data-gr')){
      var gid=+b.closest('[data-t]').getAttribute('data-t');
      giveAccess(tasks.filter(function(x){return x.id===gid})[0],b.getAttribute('data-gr'),b);return;
    }
    if(b.hasAttribute('data-rv')){decide(b.getAttribute('data-rv'),b.getAttribute('data-ids').split(',').map(Number),b);return}
    if(b.hasAttribute('data-tcx')){var x=+b.getAttribute('data-tcx');form.cases=form.cases.filter(function(n){return n!==x});paintFam();return}
    if(b.id==='tkSave'){save();return}
    if(b.id==='tkNew'){
      if(editId||!(form.text||'').trim()&&!(form.cases||[]).length){editId=null;form=emptyForm()}
      formOpen=true;showForm();return;
    }
    if(b.id==='tkCancelEdit'){editId=null;formOpen=false;form=emptyForm();draw();return}
    if(b.id==='tkClAll'){famMatch().forEach(function(m){if(form.cases.indexOf(m.cn)<0)form.cases.push(m.cn)});paintFam();return}
    if(b.id==='tkClNone'){form.cases=[];paintFam();return}
    if(b.hasAttribute('data-tedit')){
      var id=+b.getAttribute('data-tedit'),t=tasks.filter(function(x){return x.id===id})[0];if(!t)return;
      editId=id;form=formFor(t);formOpen=true;showForm();return;
    }
    if(b.hasAttribute('data-tdel')){
      if(!window.confirm('Удалить задачу вместе с историей? Это нельзя отменить.'))return;
      busy=true;
      sb.rpc('task_delete',{p_id:+b.getAttribute('data-tdel')}).then(chk).then(function(){toast('Задача удалена');return load()}).then(function(){draw();refresh()},err).then(function(){busy=false});
      return;
    }
    if(b.hasAttribute('data-ta')){act(+b.closest('[data-t]').getAttribute('data-t'),b.getAttribute('data-ta'),b)}
  }
  function onInput(e){
    var el=e.target;
    if(el.closest&&el.closest('.tkform'))readForm();   // набранное не теряется при перерисовке
    if(el.hasAttribute&&el.hasAttribute('data-draft'))drafts[el.getAttribute('data-draft')]=el.value;
    if(el.id==='tkClQ'){form.cq=el.value;pop(true);paintFam()}
  }
  function onChange(e){
    var el=e.target;
    if(el.id==='tkPri'||el.id==='tkWho'||el.id==='tkDue'||el.id==='tkGrant'){readForm();paintAcc()}
    if(el.id==='tkTime'){var v=time24(el.value);if(v){el.value=v;readForm()}return}
    if(el.id==='tkFilter'){who=el.value;draw();return}
    var c=el.getAttribute&&el.getAttribute('data-tc');
    if(c!=null){
      var n=+c;form.cases=form.cases.filter(function(x){return x!==n});
      if(el.checked)form.cases.push(n);
      paintFam();
    }
  }

  /* ---------- вкладка и значок ---------- */
  function mount(el){
    if(box&&box!==el){box.removeEventListener('click',onClick);box.removeEventListener('input',onInput);box.removeEventListener('change',onChange)}
    box=el;
    el.addEventListener('click',onClick);el.addEventListener('input',onInput);el.addEventListener('change',onChange);
    el.addEventListener('focusin',function(e){if(e.target.id==='tkClQ')pop(true)});
    el.addEventListener('focusout',function(e){var to=e.relatedTarget;if(to&&!(to.closest&&to.closest('.tkpick')))pop(false)});
    el.addEventListener('keydown',function(e){if(e.key==='Escape')pop(false)});
    el.addEventListener('click',function(e){if(e.target.id==='tkClQ')pop(true)});
    el.addEventListener('toggle',function(e){var d=e.target;if(d&&d.hasAttribute&&d.hasAttribute('data-h'))openHist[d.getAttribute('data-h')]=d.open},true);
    el.innerHTML='<p class="empty">Загрузка…</p>';
    var shown=false;
    return load(function(){shown=true;draw()}).then(function(){
      // не перерисовываем, если уже начали что-то вводить
      var f=document.activeElement;
      if(!(shown&&f&&el.contains(f)&&/INPUT|TEXTAREA|SELECT/.test(f.tagName)))draw();
    },function(e){el.innerHTML='<p class="empty">Не удалось загрузить: '+esc(e.message||e)+'</p>'});
  }
  function refresh(){
    if(!window.ACL||!ACL.me())return Promise.resolve();
    return sb.rpc('tasks_counts').then(function(r){
      if(r.error||!r.data)return;
      var c=r.data,adm=admin(),n=adm?(c.review||0)+(c.overdue||0):(c.overdue||0)+(c.fresh||0);
      if(window.ACCESS)ACCESS.setTaskCount(n);
      if(!adm){
        ACL.setExtra('tasks',c.overdue?'просрочено задач: '+c.overdue:c.fresh?'новых задач: '+c.fresh:'');
        if(lastFresh!=null&&c.fresh>lastFresh)toast('Вам поставили новую задачу');
        lastFresh=c.fresh;
      }
    });
  }
  function start(){
    stop();refresh();
    timer=setInterval(function(){
      if(document.hidden)return;
      refresh();
      // открытый список обновляем, если в нём ничего не вводят
      var typing=document.activeElement&&box&&box.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if(box&&box.offsetParent!==null&&!busy&&!typing)load().then(draw,function(){});
    },300000);
  }
  function stop(){if(timer)clearInterval(timer);timer=null}
  function reset(){stop();if(window.NOTICES)NOTICES.reset();tasks=[];staff=[];people=[];uid=null;box=null;flt='active';who='';changes=[];rejected=[];approved=[];logSt='';editId=null;formOpen=false;form={};drafts={};openHist={};openCm={};lastFresh=null}

  window.TASKS={mount:mount,refresh:refresh,start:start,stop:stop,reset:reset};
})();
