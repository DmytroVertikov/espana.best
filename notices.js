/* «Список дел» администратора: дела, о которых приходят уведомления в Telegram (index.ts, функция daily-report).
   Правила те же, что в отчёте: дозапросы без ответа — за 14 дней до срока и просроченные; резиденции — с первого
   уведомления (за N месяцев из Справочника); страховки — с двух месяцев. Резиденция и страховка остаются в списке
   и между днями уведомлений; пропадают, когда срок в карточке изменён или нажата «Прекратить уведомления». */
(function(){
  'use strict';
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc;
  var BUSINESS_DAYS=10,SOON_DAYS=14,INS_MONTHS=2;
  var INS_LABEL={health:'здоровья',home:'жилья',life:'смерти',car:'автомобиль'};
  var items=[],failed='';
  function chk(r){if(r.error)throw r.error;return r.data||[]}
  function dayNo(s){return Date.parse(s+'T00:00:00Z')/864e5}
  function iso(d){return d.toISOString().slice(0,10)}
  function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}).format(new Date())}
  // Срок ответа на дозапрос: requested_on + N рабочих дней (без выходных и праздников)
  function addBusinessDays(start,n,hol){
    var d=new Date(start+'T00:00:00Z'),k=0;
    while(k<n){d.setUTCDate(d.getUTCDate()+1);var w=d.getUTCDay();if(w!==0&&w!==6&&!hol[iso(d)])k++}
    return iso(d);
  }

  function build(d){
    var td=today(),N=C.notice,out=[],people={},byNo={},months={},hol={},byApp={},ins={},comp={};
    (C.getClients()||[]).forEach(function(c){people[c.id]=c;byNo[c.case_no+'.'+c.member_no]=c});
    d.hol.forEach(function(h){hol[h.day]=1});
    d.types.forEach(function(t){months[t.name]=t.notify_months});
    function who(c,no){return c?C.nameOf(c)||('№ '+no):'№ '+no}
    function left(u){return Math.round(dayNo(u)-dayNo(td))}
    function add(c,no,o){o.case_no=c?c.case_no:+no.split('.')[0];o.member_no=c?c.member_no:+no.split('.')[1]||0;o.no=no;o.name=who(c,no);out.push(o)}

    d.reqs.forEach(function(r){(byApp[r.application_id]=byApp[r.application_id]||[]).push(r)});
    Object.keys(byApp).forEach(function(k){
      var l=byApp[k].sort(function(a,b){return (a.requested_on||'').localeCompare(b.requested_on||'')||a.id-b.id});
      l.forEach(function(r,i){
        var app=r.applications,c=app&&(app.clients||people[app.client_id]);
        if(!c||!r.requested_on||r.answered_on||app.decided_on)return;
        var due=addBusinessDays(r.requested_on,BUSINESS_DAYS,hol),n=left(due);
        if(n>SOON_DAYS)return;
        add(c,c.case_no+'.'+c.member_no,{kind:'Дозапрос',what:'Дозапрос '+(i+1),until:due,days:n,tg:true});
      });
    });

    (C.getClients()||[]).forEach(function(c){
      var u=c.residence_until,n=months[c.residence_type||''];
      if(!u||n==null||c.residence_notify_stop===u||(td<N.minusMonths(u,n)&&left(u)>0))return;
      add(c,c.case_no+'.'+c.member_no,{kind:'Резиденция',what:'Резиденция: '+c.residence_type,until:u,days:left(u),
        tg:N.isNoticeDay('res',u,n,td),next:N.nextNotice('res',u,n,td)});
    });

    d.ins.forEach(function(x){ins[x.commission_id]=x});
    d.comp.forEach(function(x){comp[x.id]=x.name||('№'+x.number)});
    d.com.forEach(function(r){
      var i=ins[r.id],u=i&&i.until;
      if(!u||i.notify_stop===u||(td<N.minusMonths(u,INS_MONTHS)&&left(u)>0))return;
      var no=r.case_no+'.'+r.member_no;
      add(byNo[no],no,{kind:'Страховка',what:'Страховка '+INS_LABEL[r.product]+(r.company_id&&comp[r.company_id]?' — '+comp[r.company_id]:''),
        until:u,days:left(u),tg:N.isNoticeDay('ins',u,INS_MONTHS,td),next:N.nextNotice('ins',u,INS_MONTHS,td)});
    });
    return out.sort(function(a,b){return a.days-b.days});
  }

  // Ошибка здесь не должна мешать списку задач: показывается внутри блока
  function load(){
    return Promise.all([
      sb.from('application_requests').select('id,application_id,requested_on,answered_on,applications(client_id,decided_on)').then(chk),
      sb.from('holidays').select('day').then(chk),
      sb.from('residence_types').select('name,notify_months').then(chk),
      sb.from('commissions').select('id,case_no,member_no,product,company_id').in('product',Object.keys(INS_LABEL)).then(chk),
      sb.from('commission_companies').select('id,name,number').then(chk),
      sb.from('client_insurances').select('commission_id,until,notify_stop').then(chk)
    ]).then(function(r){
      items=build({reqs:r[0],hol:r[1],types:r[2],com:r[3],comp:r[4],ins:r[5]});failed='';
    },function(e){items=[];failed=e&&e.message||String(e)});
  }

  function rowHtml(x){
    var d=x.days,rel=d<0?'просрочено на '+(-d)+' дн.':d===0?'сегодня последний день':'осталось '+d+' дн.';
    var cls=d<0?' over':d<=14?' soon':'';
    return '<article class="tk nt'+(d<0?' tk-over':'')+'"><div class="tkh">'
      +'<button class="lnkb" type="button" data-nopen="'+x.case_no+'" data-nm="'+x.member_no+'" title="Открыть карточку клиента">'+esc(x.no+' · '+x.name)+'</button>'
      +'<span>'+esc(x.what)+'</span>'
      +(x.tg?'<span class="tkst st-tg">сегодня в Telegram</span>':'')+'</div>'
      +'<div class="tkm"><span>Срок: до '+C.isoToRu(x.until)+' <span class="tkrel'+cls+'">'+rel+'</span></span>'
      +(!x.tg&&x.next?'<span class="mut">следующее уведомление '+C.isoToRu(x.next)+'</span>':'')+'</div></article>';
  }
  function html(){
    if(failed)return '<p class="empty">Не удалось загрузить сроки из уведомлений: '+esc(failed)+'</p>';
    if(!items.length)return '';
    return '<section class="ntbox"><h3 class="tkgh">Сроки из уведомлений Telegram <span class="mut">'+items.length+'</span></h3>'
      +'<div class="tklist">'+items.map(rowHtml).join('')+'</div></section>';
  }
  function reset(){items=[];failed=''}

  window.NOTICES={load:load,html:html,reset:reset};
})();
