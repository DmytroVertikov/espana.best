(function(){
  'use strict';
  /* «Экспорт в Excel» (только администратор): файл в том же формате «База услуг», который читает import.js,
     плюс лист «Список дел» (задачи сотрудникам и администратору) и листы «Услуги подробно» и «Оплаты» с тем, что в старый формат не помещается (IVA, способ оплаты, примечания).
     build() ничего не читает из базы сам: ему передают готовые данные. */
  function r2(n){return Math.round((n+Number.EPSILON)*100)/100}
  function group(list,key){var m={};list.forEach(function(x){(m[key(x)]=m[key(x)]||[]).push(x)});return m}

  // db: {clients, items, amounts, payments, apps, requests, companies, commissions, mediators, medcom, tasks}
  function build(X,db){
    var wb=X.utils.book_new();
    function date(iso){return iso?{t:'n',v:Math.round(Date.parse(iso.slice(0,10))/864e5)+25569,z:'dd.mm.yyyy'}:null}
    function num(v){return v==null||v===''?null:+v}
    // 195.2 — дело 195, человек 2; начиная с десятого человека текстом, чтобы 5.10 не стало 5.1
    function no(cn,mn){return cn==null?null:mn>9?cn+'.'+mn:+(cn+'.'+(mn||0))}
    function ref(ci,ri){return X.utils.encode_cell({c:ci,r:ri})}
    function sheet(name,rows,head){
      var ws={},maxc=0;
      rows.forEach(function(row,r){
        for(var c=0;c<row.length;c++){
          var v=row[c];maxc=Math.max(maxc,c);
          if(v==null||v==='')continue;
          ws[ref(c,r)]=typeof v==='object'?v:typeof v==='number'?{t:'n',v:v}:{t:'s',v:String(v)};
        }
      });
      ws['!ref']=X.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(rows.length-1,0),c:maxc}});
      ws['!cols']=[];for(var i=0;i<=maxc;i++){var t=head&&head[i];ws['!cols'].push({wch:Math.min(30,Math.max(11,String(t||'').length+1))})}
      X.utils.book_append_sheet(wb,ws,name);
      return ws;
    }

    var clients=db.clients.slice().sort(function(a,b){return a.case_no-b.case_no||a.member_no-b.member_no}),byId={};
    clients.forEach(function(c){byId[c.id]=c});
    function who(c){return [no(c.case_no,c.member_no),c.first_name,c.last_name]}

    /* данные клиентов */
    var F=[['Телефон','phone'],['Телефон испанский','phone_es'],['Паспорт','passport_no'],['Срок действия паспорта "До"','passport_expires',1],['Дата Рождения','birth_date',1],['NIE','nie'],['Адрес','addr_street'],['e-mail','email'],['Страна','country'],['Кол-во чел','people_count',2],['Детей','children_count',2],['Номер счёта','bank_account'],['Мама','mother'],['Папа','father'],['Место Рождения','birth_place'],
      ['Вторая фамилия','second_last_name'],['Пол','sex'],['Семейное положение','marital_status'],['Tipo de vía','addr_type'],['Número','addr_no'],['Escalera','addr_stair'],['Piso','addr_floor'],['Puerta','addr_door'],['Municipio','addr_city'],['Provincia','addr_province'],['Código postal','addr_zip'],['Адрес в своей стране','addr_home'],['Банк','bank_name'],['Налоговый номер','tax_id'],['СНИЛС','snils'],['Резиденция','residence_type'],['Срок резиденции','residence_until',1],['Дополнительные счета','more_accounts',3],['Ещё телефоны','phone_more',4],['Ещё испанские телефоны','phone_es_more',4],['Ещё адреса','addr_more',5],['Ещё адреса в своей стране','addr_home_more',6]];
    var head=['№','Имя','Фамилия'].concat(F.map(function(f){return f[0]}));
    sheet('Данные клиентов',[head].concat(clients.map(function(c){
      return who(c).concat(F.map(function(f){
        var v=c[f[1]];
        if(f[2]===1)return date(v);
        if(f[2]===2)return num(v);
        if(f[2]===3)return (v||[]).map(function(a){return [a.no,a.bank].filter(Boolean).join(' ')}).join('; ');
        if(f[2]===4)return (v||[]).map(function(p){return p.no}).join('; ');
        if(f[2]===5)return (v||[]).map(function(a){return ['type','street','no','stair','floor','door','zip','city','province'].map(function(k){return a[k]}).filter(Boolean).join(' ')}).join('; ');
        if(f[2]===6)return (v||[]).join('; ');
        return v;
      }));
    })),head);

    /* подачи */
    var reqBy=group(db.requests,function(q){return q.application_id});
    var maxReq=db.apps.reduce(function(m,a){return Math.max(m,(reqBy[a.id]||[]).length)},2);
    var ah=['№','Имя','Фамилия','Дата приезда','Виза до','Вид услуги','EXPEDIENTE','Дата подачи','Дозапрос','Ответ на дозапрос','2 дозапрос','ответ на второй дозапрос'];
    for(var n=3;n<=maxReq;n++)ah.push(n+' дозапрос','ответ на дозапрос '+n);
    ah.push('ответ','Дата ответа','Комментарий');
    sheet('подачи в процессе',[ah].concat(db.apps.filter(function(a){return byId[a.client_id]}).map(function(a){
      var row=who(byId[a.client_id]).concat([date(a.arrival_on),date(a.visa_until),a.service,a.expediente,date(a.filed_on)]);
      var q=(reqBy[a.id]||[]).slice().sort(function(x,y){return x.requested_on<y.requested_on?-1:1});
      for(var i=0;i<maxReq;i++)row.push(date(q[i]&&q[i].requested_on),date(q[i]&&q[i].answered_on));
      return row.concat([a.decision,date(a.decided_on),a.comment]);
    })),ah);

    /* услуги */
    var itemBy={};db.items.forEach(function(i){itemBy[i.id]=i});
    function items(sec){return db.items.filter(function(i){return i.section===sec}).sort(function(a,b){return a.sort_order-b.sort_order||a.id-b.id})}
    function eff(a){
      if(a.amount!=null)return +a.amount;
      var it=itemBy[a.item_id];
      return it&&it.qty_label&&it.price!=null&&a.qty!=null?r2(a.qty*it.price):0;
    }
    var amBy=group(db.amounts,function(a){return a.client_id}),payBy=group(db.payments,function(p){return p.client_id});
    var own={};db.amounts.forEach(function(a){if(a.item_id==null)own[a.name]=1});
    var sc=[],sh=['№','Имя','Фамилия'],codes=[null,null,null],prices=[null,null,null];
    items('services').forEach(function(it){
      var q=null;
      if(it.qty_label){q=sh.length;sh.push('кол-во '+it.qty_label);codes.push(null);prices.push(null)}
      sc.push({item:it,col:sh.length,qty:q});sh.push(it.name);codes.push(it.code);prices.push(num(it.price));
    });
    var notCol=sh.length;sh.push('Нотариальные переводы');
    Object.keys(own).forEach(function(name){sc.push({name:name,col:sh.length,qty:null});sh.push(name)});
    var ivaCol=sh.length;sh.push('IVA 21%');
    var totCol=sh.length;
    sh.push('Общая сумма услуг в евро','Предоплата евро','"+"Нам должны евро, "-" мы должны','Дата предоплаты','Окончательный расчёт','Дата окончательного расчёта','Итог "+"Нам должны евро, "-" мы должны');
    var rows=[sh,codes,prices],maxExtra=0;
    clients.forEach(function(c){
      var list=amBy[c.id]||[],pay=(payBy[c.id]||[]).slice().sort(function(a,b){return a.id-b.id});
      if(!list.length&&!pay.length)return;
      var r=rows.length,row=who(c);while(row.length<totCol+7)row.push(null);
      var sum=0;
      sc.forEach(function(k){
        var mine=list.filter(function(a){return k.item?a.item_id===k.item.id:a.item_id==null&&a.name===k.name});
        if(!mine.length)return;
        var v=r2(mine.reduce(function(s,a){return s+eff(a)},0)),q=mine.reduce(function(s,a){return s+(+a.qty||0)},0);
        sum+=v;
        if(k.qty!=null&&q)row[k.qty]=q;
        // сумма «по количеству» остаётся формулой, как в исходном файле
        var auto=k.qty!=null&&q&&mine.every(function(a){return a.amount==null});
        row[k.col]=auto?{t:'n',v:v,f:ref(k.qty,r)+'*'+ref(k.col,2)}:v;
      });
      var nt=0,iva=0;
      list.forEach(function(a){
        var it=itemBy[a.item_id];
        if(it&&it.section==='notary')nt+=eff(a);else if(a.vat)iva+=r2(eff(a)*0.21);
      });
      nt=r2(nt);iva=r2(iva);
      if(nt)row[notCol]=nt;
      if(iva)row[ivaCol]=iva;
      var total=r2(sum+nt+iva);
      // количества в общую сумму не входят, поэтому перечислены только колонки с деньгами
      var money=sc.map(function(k){return ref(k.col,r)}).concat([ref(notCol,r),ref(ivaCol,r)]),parts=[];
      for(var i=0;i<money.length;i+=30)parts.push('SUM('+money.slice(i,i+30).join(',')+')');
      row[totCol]={t:'n',v:total,f:parts.join('+')};
      var pre=null,fin=null,extra=[];
      pay.forEach(function(p){if(p.kind==='prepay'&&!pre)pre=p;else if(p.kind==='final'&&!fin)fin=p;else extra.push(p)});
      var vPre=pre?+pre.amount:0,vFin=fin?+fin.amount:0,vEx=extra.reduce(function(s,p){return s+(+p.amount||0)},0);
      if(pre){row[totCol+1]=vPre;row[totCol+3]=date(pre.paid_on)}
      if(fin){row[totCol+4]=vFin;row[totCol+5]=date(fin.paid_on)}
      row[totCol+2]={t:'n',v:r2(total-vPre),f:ref(totCol,r)+'-'+ref(totCol+1,r)};
      var minus=ref(totCol,r)+'-'+ref(totCol+1,r)+'-'+ref(totCol+4,r);
      extra.forEach(function(p,i){row.push(date(p.paid_on),+p.amount);minus+='-'+ref(totCol+8+i*2,r)});
      row[totCol+6]={t:'n',v:r2(total-vPre-vFin-vEx),f:minus};
      maxExtra=Math.max(maxExtra,extra.length);
      rows.push(row);
    });
    for(var e=0;e<maxExtra;e++)sh.push('Дата доплаты '+(e+1),'Доплата '+(e+1));
    sheet('Услуги',rows,sh);

    /* нотариальные переводы */
    var nit=items('notary');
    var nh=['№','Имя','Фамилия','Общая сумма переводов'].concat(nit.map(function(i){return i.name}));
    var nrows=[nh];
    clients.forEach(function(c){
      var list=amBy[c.id]||[],total=0;
      var vals=nit.map(function(it){
        var v=r2(list.filter(function(a){return a.item_id===it.id}).reduce(function(s,a){return s+eff(a)},0));
        total+=v;return v||null;
      });
      if(total)nrows.push(who(c).concat([r2(total)],vals));
    });
    sheet('Нотариальные переводы',nrows,nh);

    /* комиссии компаний плюс реквизиты страхового полиса */
    var P=['health','home','life','car','edu_20h','edu_stay','edu_camp','electricity'],coName={},insuranceBy={};
    db.companies.forEach(function(x){coName[x.id]=x.name});
    (db.insurances||[]).forEach(function(x){insuranceBy[x.commission_id]=x});
    var c1=['Дата',null,'Компания по сотрудничеству','Ставка','Клиент №','Клиент','Адрес','Страховка',null,null,null,'Обучение',null,null,'Электрокомпании','Наша комиссия','Номер нашей фактуры','Дата выставления счёта нами','Дата оплаты нам комиссии','Дата окончания страхового полиса','Номер полиса','Компания страхового полиса'];
    var c2=[null,null,null,null,null,null,null,'Здоровья','Жилья','Смерти','Автомобиль','20 часов','Проживание','Лагерь'];
    var com=sheet('Комиссии',[c1,c2].concat(db.commissions.map(function(x,i){
      var el=x.rate_type==='fix',rate=el?1:x.rate==null?null:x.rate/100,v=num(el?x.rate:x.base),r=i+2;
      var row=[date(x.deal_date),null,coName[x.company_id],rate,no(x.case_no,x.member_no),x.client_name,x.address];
      P.forEach(function(p){row.push(p===x.product?v:null)});
      var fee=v==null||rate==null?0:r2(v*rate);
      var ins=insuranceBy[x.id]||{};
      return row.concat([{t:'n',v:fee,f:ref(3,r)+'*SUM('+ref(7,r)+':'+ref(14,r)+')'},x.invoice_no,date(x.invoiced_on),date(x.paid_on),date(ins.until),x.policy_number,x.insurance_company]);
    })),c1);
    com['!merges']=[{s:{r:0,c:7},e:{r:0,c:10}},{s:{r:0,c:11},e:{r:0,c:13}}];

    /* комиссии посредникам */
    var med={};db.mediators.forEach(function(m){med[m.id]=m});
    var mh=['Посредник','Телефон','Клиент','Сумма для расчёта','Процент комиссии','Сумма комиссии','Выплачено посреднику','Дата выплаты','За что','Примечание','Имя клиента'];
    sheet('Комиссии посредникам',[mh].concat(db.medcom.map(function(x,i){
      var m=med[x.mediator_id]||{},r=i+1,auto=x.amount==null&&x.base!=null&&x.pct!=null;
      return [m.name,m.phone,x.case_no==null?x.client_name:no(x.case_no,x.member_no),num(x.base),x.pct==null?null:x.pct/100,
        auto?{t:'n',v:r2(x.base*x.pct/100),f:ref(3,r)+'*'+ref(4,r)}:num(x.amount),num(x.paid),date(x.paid_on),x.comment,x.note,x.client_name];
    })),mh);

    /* подробности, которых нет в старом формате */
    var dh=['№','Имя','Фамилия','Раздел','Услуга','Количество','Сумма','IVA','Tarifa'];
    sheet('Услуги подробно',[dh].concat(db.amounts.filter(function(a){return byId[a.client_id]}).map(function(a){
      var it=itemBy[a.item_id];
      return who(byId[a.client_id]).concat([it&&it.section==='notary'?'Переводы':'Услуги',it?it.name:a.name,num(a.qty),eff(a),a.vat?'да':null,num(a.tarifa)]);
    })),dh);
    var ph=['№','Имя','Фамилия','Дата','Сумма','Способ','Примечание'];
    sheet('Оплаты',[ph].concat(db.payments.filter(function(p){return byId[p.client_id]}).map(function(p){
      return who(byId[p.client_id]).concat([date(p.paid_on),num(p.amount),p.method,p.note]);
    })),ph);
    /* список дел: все задачи, включая закрытые; дата и время — как на этом компьютере */
    function time(iso){
      if(!iso)return null;var d=new Date(iso);
      return {t:'n',v:(Math.round(d.getTime()/1000)*1000-d.getTimezoneOffset()*6e4)/864e5+25569,z:'dd.mm.yyyy hh:mm'};
    }
    var ST={open:'Новая',in_progress:'В работе',review:'На проверке',done:'Выполнена',cancelled:'Отменена'};
    var th=['Задача','Исполнитель','Email исполнителя','Клиенты №','Срок','Приоритет','Статус','Создана','Взята в работу','Сдана','Закрыта','Отчёт','Замечание','Email поставившего'];
    sheet('Список дел',[th].concat((db.tasks||[]).map(function(t){
      return [t.title,t.assignee_name,t.assignee_email,(t.case_nos||[]).join(', '),time(t.due_at),t.priority==='high'?'Срочно':'Обычный',ST[t.status],
        time(t.created_at),time(t.started_at),time(t.submitted_at),time(t.closed_at),t.result,t.admin_note,t.creator_email];
    })),th);
    return wb;
  }

  // окно «Сохранить как» есть в Chrome и Edge; null — браузер его не умеет (обычная загрузка), false — отменили
  function place(name){
    if(!window.showSaveFilePicker)return Promise.resolve(null);
    return window.showSaveFilePicker({suggestedName:name,types:[{description:'Excel',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]})
      .catch(function(e){return e&&e.name==='AbortError'?false:null});
  }

  if(typeof module!=='undefined'){module.exports={build:build};return}

  var C=window.CRM;if(!C)return;
  var sb=C.sb,toast=C.toast,busy=false;
  function chk(r){if(r.error)throw r.error;return r.data||[]}
  function all(table,order){
    var out=[];
    function page(from){
      return sb.from(table).select('*').order(order).range(from,from+999).then(chk).then(function(d){
        out=out.concat(d);return d.length===1000?page(from+1000):out;
      });
    }
    return page(0);
  }
  document.addEventListener('click',function(e){
    var btn=e.target.closest&&e.target.closest('#expBtn');
    if(!btn||busy)return;
    busy=true;btn.disabled=true;
    var d=new Date(),p=function(n){return ('0'+n).slice(-2)};
    var name='База услуг '+p(d.getDate())+'.'+p(d.getMonth()+1)+'.'+d.getFullYear()+'.xlsx';
    // место сохранения спрашиваем сразу: позже браузер уже не даст открыть окно без нового клика
    place(name).then(function(handle){
      if(handle===false)return; // окно закрыли — ничего не делаем
      toast('Готовлю файл…');
      return Promise.all([window.XLSXLIB(),sb.rpc('clients_list').then(chk),all('price_items','id'),all('client_amounts','id'),all('client_payments','id'),
        all('applications','id'),all('application_requests','id'),all('commission_companies','id'),all('commissions','deal_date'),all('client_insurances','commission_id'),all('mediators','id'),all('mediator_commissions','id'),sb.rpc('tasks_export').then(chk)
      ]).then(function(r){
        var X=r[0],wb=build(X,{clients:r[1],items:r[2],amounts:r[3],payments:r[4],apps:r[5],requests:r[6],companies:r[7],commissions:r[8],insurances:r[9],mediators:r[10],medcom:r[11],tasks:r[12].tasks});
        if(!handle){X.writeFile(wb,name);toast('Файл скачан в папку загрузок');return}
        return handle.createWritable().then(function(w){
          return w.write(X.write(wb,{type:'array',bookType:'xlsx'})).then(function(){return w.close()});
        }).then(function(){toast('Файл сохранён: '+handle.name)});
      });
    }).catch(function(e){toast('Экспорт не получился: '+(e&&e.message||e))}).then(function(){busy=false;btn.disabled=false});
  });
})();
