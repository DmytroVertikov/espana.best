(function(){
  'use strict';
  /* «Импорт из Excel» (только администратор): файл вида «База услуг».
     Три шага: parse (читает листы) → plan (сверяет с базой, ничего не пишет) → apply (пишет то, что показано в предпросмотре).
     Правила:
       клиент тот же, если совпали номер и имя с фамилией (или имя с фамилией есть в базе ровно у одного);
       номер занят другим человеком — решает администратор (пропустить / новый номер / это он же);
       у существующих клиентов заполняются только пустые поля; то, что уже есть в базе, не меняется и не удваивается. */

  var XLSX_URL='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';

  /* ---------- значения ---------- */
  function txt(v){return v==null?'':String(v).replace(/\s+/g,' ').trim()}
  function up(v){return txt(v).toUpperCase()}
  function norm(v){return txt(v).toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9№]/g,'')}
  function r2(n){return Math.round((n+Number.EPSILON)*100)/100}
  function num(v){
    if(typeof v==='number')return isFinite(v)?v:null;
    var s=txt(v).replace(/[\s€]/g,'').replace(',','.');
    if(!s)return null;var n=Number(s);return isFinite(n)?n:null;
  }
  // дата: серийный номер Excel или текст дд.мм.гггг
  function date(v){
    if(typeof v==='number'&&v>10000&&v<80000)return new Date(Math.round((v-25569)*864e5)).toISOString().slice(0,10);
    var m=/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/.exec(txt(v));
    if(!m)return null;
    var d=new Date(Date.UTC(+m[3],m[2]-1,+m[1]));
    return d.getUTCMonth()===m[2]-1?d.toISOString().slice(0,10):null;
  }
  // дата и время: число Excel или текст «дд.мм.гггг чч:мм» по часам этого компьютера; без времени — конец дня
  function dateTime(v){
    var y,mo,d,h,mi,s=0;
    if(typeof v==='number'&&v>10000&&v<80000){
      var u=new Date(Math.round((v-25569)*86400)*1000);
      y=u.getUTCFullYear();mo=u.getUTCMonth();d=u.getUTCDate();h=u.getUTCHours();mi=u.getUTCMinutes();s=u.getUTCSeconds();
    }else{
      var m=/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})(?:,? (\d{1,2}):(\d{2}))?$/.exec(txt(v));
      if(!m)return null;
      y=+m[3];mo=m[2]-1;d=+m[1];h=m[4]?+m[4]:23;mi=m[5]?+m[5]:59;
    }
    var r=new Date(y,mo,d,h,mi,s);
    return r.getMonth()===mo?r.toISOString():null;
  }
  // 195.2 → дело 195, человек 2
  function caseNo(v){
    var t=/^(\d+)\.(\d{2})$/.exec(typeof v==='string'?v.trim():'');
    if(t&&+t[2]>9)return {cn:+t[1],mn:+t[2]};
    var n=num(v);if(n==null||n<=0)return null;
    var cn=Math.floor(n+1e-9),f=r2(n-cn);
    var mn=f?(Math.abs(f*10-Math.round(f*10))<1e-9?Math.round(f*10):Math.round(f*100)):0;
    return {cn:cn,mn:mn};
  }
  var COUNTRY={'россия':'Rusia','украина':'Ucrania','беларусь':'Bielorrusia','белоруссия':'Bielorrusia','азербайджан':'Azerbaiyán','турция':'Turquía','израиль':'Israel','испания':'España','венесуэла':'Venezuela','аргентина':'Argentina','армения':'Armenia','казахстан':'Kazajistán','грузия':'Georgia','молдова':'Moldavia','молдавия':'Moldavia','узбекистан':'Uzbekistán','киргизия':'Kirguistán','кыргызстан':'Kirguistán','таджикистан':'Tayikistán','латвия':'Letonia','литва':'Lituania','эстония':'Estonia'};
  function phone(v,pre){
    var s=txt(typeof v==='number'?v.toFixed(0):v).replace(/[^\d\s()\-+]/g,'').trim();
    if(!s)return null;
    if(s.charAt(0)==='+')return s;
    var p=pre.slice(1);
    return p&&s.replace(/\D/g,'').length<=9?pre+s:'+'+s;
  }

  /* ---------- чтение файла ---------- */
  // ячейки листа как массив строк; ошибка (#REF!) → {err:true}
  function grid(X,ws){
    if(!ws||!ws['!ref'])return [];
    var rg=X.utils.decode_range(ws['!ref']),out=[];
    for(var r=0;r<=rg.e.r;r++){
      var row=[];
      for(var c=0;c<=rg.e.c;c++){
        var x=ws[X.utils.encode_cell({r:r,c:c})];
        row.push(!x||x.v===undefined?null:x.t==='e'?{err:true}:x.v);
        if(x&&x.f)(row.f||(row.f={}))[c]=true;
      }
      out.push(row);
    }
    return out;
  }
  function val(v){return v&&v.err?null:v}
  var SHEETS={clients:'данные клиентов',cases:'подачи в процессе',svc:'услуги',not:'нотариальные переводы',com:'комиссии',med:'комиссии посредникам',tasks:'список дел'};
  function parse(X,wb){
    var sh={},found=[];
    Object.keys(SHEETS).forEach(function(k){
      var name=wb.SheetNames.filter(function(n){return up(n)===SHEETS[k].toUpperCase()})[0];
      sh[k]=name?grid(X,wb.Sheets[name]):null;
      if(name)found.push(name);
    });
    return {sheets:sh,found:found};
  }
  function cols(head){
    var m={};(head||[]).forEach(function(h,i){var k=norm(val(h));if(k&&m[k]===undefined)m[k]=i});
    return function(){for(var i=0;i<arguments.length;i++){var k=norm(arguments[i]);if(m[k]!==undefined)return m[k]}return -1};
  }

  /* ---------- сверка с базой ---------- */
  var CLIENT_MAP=[
    ['phone',['Телефон'],function(v){return phone(v,'+')}],
    ['phone_es',['Телефон испанский'],function(v){return phone(v,'+34')}],
    ['passport_no',['Паспорт'],function(v){return up(v)||null}],
    ['passport_expires',['Срок действия паспорта "До"'],date],
    ['birth_date',['Дата Рождения'],date],
    ['nie',['NIE'],function(v){return up(v).replace(/[\s\-]/g,'')||null}],
    ['addr_street',['Адрес'],function(v){return up(v)||null}],
    ['email',['e-mail'],function(v){return txt(v)||null}],
    ['country',['Страна'],function(v){var s=txt(v);return s?COUNTRY[s.toLowerCase()]||s:null}],
    ['people_count',['Кол-во чел'],function(v){var n=num(v);return n!=null&&n>=0?Math.round(n):null}],
    ['children_count',['Детей'],function(v){var n=num(v);return n!=null&&n>=0?Math.round(n):null}],
    ['bank_account',['Номер счёта'],function(v){return txt(v)||null}],
    ['mother',['Мама'],function(v){return up(v)||null}],
    ['father',['Папа'],function(v){return up(v)||null}],
    ['birth_place',['Место Рождения'],function(v){return up(v)||null}],
    ['second_last_name',['Вторая фамилия'],function(v){return up(v)||null}],
    ['sex',['Пол'],function(v){return txt(v)||null}],
    ['marital_status',['Семейное положение'],function(v){return txt(v)||null}],
    ['addr_type',['Tipo de vía'],function(v){return up(v)||null}],
    ['addr_no',['Número'],function(v){return up(v)||null}],
    ['addr_stair',['Escalera'],function(v){return up(v)||null}],
    ['addr_floor',['Piso'],function(v){return up(v)||null}],
    ['addr_door',['Puerta'],function(v){return up(v)||null}],
    ['addr_city',['Municipio'],function(v){return up(v)||null}],
    ['addr_province',['Provincia'],function(v){return up(v)||null}],
    ['addr_zip',['Código postal'],function(v){return txt(v)||null}],
    ['addr_home',['Адрес в своей стране'],function(v){return txt(v)||null}],
    ['bank_name',['Банк'],function(v){return txt(v)||null}],
    ['tax_id',['Налоговый номер'],function(v){return up(v)||null}],
    ['snils',['СНИЛС'],function(v){return txt(v)||null}],
    ['residence_type',['Резиденция'],function(v){return txt(v)||null}],
    ['residence_until',['Срок резиденции'],date]
  ];
  function nameKey(f,l){return up(f)+'|'+up(l)}

  // db: {clients, items, amounts, payments, apps, requests, companies, commissions, mediators, medcom, tasks, staff}
  // choices: {'дело.человек': 'skip'|'new'|'same'} для занятых номеров
  function plan(data,db,choices){
    choices=choices||{};
    var S=data.sheets,P={clients:[],fills:[],conflicts:[],amounts:[],payments:[],apps:[],companies:[],commissions:[],mediators:[],medcom:[],tasks:[],skipped:[],notes:[],same:{clients:0,amounts:0,payments:0,apps:0,commissions:0,medcom:0,tasks:0}};
    function skip(sheet,row,why){P.skipped.push({sheet:sheet,row:row,why:why})}

    var byNo={},byName={},maxCase=0;
    db.clients.forEach(function(c){
      byNo[c.case_no+'.'+c.member_no]=c;maxCase=Math.max(maxCase,c.case_no);
      var k=nameKey(c.first_name,c.last_name);(byName[k]=byName[k]||[]).push(c);
    });
    function dbRef(c){return {id:c.id,cn:c.case_no,mn:c.member_no,name:up(c.first_name+' '+c.last_name)}}

    /* клиенты */
    var fileBy={};
    if(S.clients&&S.clients.length){
      var c=cols(S.clients[0]),iNo=c('№'),iF=c('Имя'),iL=c('Фамилия');
      var list=[];
      S.clients.forEach(function(row,i){
        if(!i)return;
        var no=caseNo(val(row[iNo])),f=up(val(row[iF])),l=up(val(row[iL]));
        if(!no||!f)return;
        list.push({row:i+1,no:no,first:f,last:l,cells:row});
        maxCase=Math.max(maxCase,no.cn);
      });
      var renum={};
      list.forEach(function(x){
        var key=x.no.cn+'.'+x.no.mn,fields={};
        CLIENT_MAP.forEach(function(m){var j=c.apply(null,m[1]);if(j>=0){var v=m[2](val(x.cells[j]));if(v!=null&&v!=='')fields[m[0]]=v}});
        if(fileBy[key]){skip('Данные клиентов',x.row,'номер '+key+' в файле повторяется');return}
        var at=byNo[key],named=byName[nameKey(x.first,x.last)]||[];
        var hit=at&&nameKey(at.first_name,at.last_name)===nameKey(x.first,x.last)?at:(named.length===1?named[0]:null);
        if(!hit&&at){
          var ch=choices[key]||'skip';
          P.conflicts.push({key:key,file:x.first+' '+x.last,db:up(at.first_name+' '+at.last_name),choice:ch});
          if(ch==='same')hit=at;
          else if(ch==='skip'){fileBy[key]={skipped:true,name:x.first+' '+x.last};return}
        }
        if(hit){
          P.same.clients++;
          var fill={};
          Object.keys(fields).forEach(function(k){if(hit[k]==null||hit[k]==='')fill[k]=fields[k]});
          if(Object.keys(fill).length)P.fills.push({id:hit.id,name:up(hit.first_name+' '+hit.last_name),fields:fill});
          fileBy[key]=dbRef(hit);
          return;
        }
        var cn=x.no.cn,mn=x.no.mn;
        if(at){ // новый номер: семья из файла получает один и тот же
          if(!renum[cn])renum[cn]=++maxCase;
          cn=renum[cn];
        }
        var ref={tmp:'n'+P.clients.length,cn:cn,mn:mn,name:x.first+' '+x.last};
        P.clients.push({tmp:ref.tmp,row:Object.assign({case_no:cn,member_no:mn,first_name:x.first,last_name:x.last},fields),name:ref.name,no:cn+'.'+mn});
        fileBy[key]=ref;
      });
    }
    // клиент по номеру и имени из любого листа
    function find(no,first,last){
      var key=no.cn+'.'+no.mn,full=up(txt(first)+' '+txt(last)),f=fileBy[key];
      if(f&&(!full||f.name===full))return f.skipped?null:f;
      var at=byNo[key];
      if(at&&full&&up(at.first_name+' '+at.last_name)===full)return dbRef(at);
      var named=full?byName[nameKey(first,last)]||[]:[];
      return named.length===1?dbRef(named[0]):null;
    }
    // строка листа услуг/переводов/подач → клиент
    var missingAppRefs={};
    function rowClient(sheet,i,row,iNo,iF,iL,money,createMissing){
      var raw=row[iNo],no=caseNo(val(raw));
      if(!no){
        if(money)skip(sheet,i+1,raw&&raw.err?'ссылка на клиента сломана (#REF!), сумма '+money+' €':'не указан клиент, сумма '+money+' €');
        return null;
      }
      var ref=find(no,val(row[iF]),val(row[iL])),f=fileBy[no.cn+'.'+no.mn];
      if(!ref&&f&&f.skipped){if(money!==0)skip(sheet,i+1,'клиент №'+no.cn+'.'+no.mn+' пропущен: номер занят другим человеком');return null}
      if(!ref&&createMissing){
        var sourceKey=no.cn+'.'+no.mn;
        ref=missingAppRefs[sourceKey];
        if(!ref){
          var mn=Math.max(1,no.mn);
          while(byNo[no.cn+'.'+mn]||P.clients.some(function(c){return c.row.case_no===no.cn&&c.row.member_no===mn}))mn++;
          var first=up(val(row[iF]))||'КЛИЕНТ ИЗ ПОДАЧИ',last=up(val(row[iL]));
          ref={tmp:'n'+P.clients.length,cn:no.cn,mn:mn,name:first+(last?' '+last:'')};
          P.clients.push({tmp:ref.tmp,row:{case_no:no.cn,member_no:mn,first_name:first,last_name:last},name:ref.name,no:no.cn+'.'+mn});
          missingAppRefs[sourceKey]=ref;
        }
      }
      if(!ref&&!createMissing&&money!==0)skip(sheet,i+1,'клиент не найден: №'+no.cn+'.'+no.mn+' '+txt(val(row[iF]))+' '+txt(val(row[iL])));
      return ref;
    }

    /* что уже есть у клиентов */
    var itemBy={services:{},notary:{}};
    db.items.forEach(function(it){itemBy[it.section][norm(it.name)]=it});
    var have={};db.amounts.forEach(function(a){have[a.client_id+':'+(a.item_id!=null?a.item_id:'='+norm(a.name))]=1});
    var paid={};db.payments.forEach(function(p){var k=p.client_id+':'+r2(+p.amount);paid[k]=(paid[k]||0)+1});
    function addAmount(ref,item,name,qty,amount){
      var k=(ref.id||ref.tmp)+':'+(item?item.id:'='+norm(name));
      if(have[k]){P.same.amounts++;return}
      have[k]=1;
      P.amounts.push({ref:ref,nocalc:!!item&&item.section==='notary',item_id:item?item.id:null,name:item?null:name,qty:qty,amount:amount,label:item?item.name:name});
    }
    function addPay(ref,kind,amount,on){
      var k=(ref.id||ref.tmp)+':'+r2(amount);
      if(paid[k]>0){paid[k]--;P.same.payments++;return}
      P.payments.push({ref:ref,kind:kind,amount:r2(amount),paid_on:on});
    }

    /* услуги */
    if(S.svc&&S.svc.length){
      var h=S.svc[0],s=cols(h),sNo=s('№'),sF=s('Имя'),sL=s('Фамилия');
      var iTotal=s('Общая сумма услуг в евро'),iPre=s('Предоплата евро'),iPreD=s('Дата предоплаты'),iFin=s('Окончательный расчёт'),iFinD=s('Дата окончательного расчёта'),iNot=s('Нотариальные переводы');
      var end=iTotal>=0?iTotal:h.length,colsSvc=[],qtyCol=null,unknown=[];
      for(var j=0;j<end;j++){
        if(j===sNo||j===sF||j===sL||j===iNot)continue;
        var title=txt(val(h[j]));if(!title||title==='IVA 21%')continue; // IVA считается, это не услуга
        if(/^кол-во/i.test(title)){qtyCol=j;continue}
        var it=itemBy.services[norm(title)]||null;
        // в Excel часы для «переводов после первого часа» пишутся в колонку «Консультация», она входит и в сумму как евро
        if(!it)unknown.push(title);
        colsSvc.push({j:j,item:it,name:title,qty:it&&it.qty_label?qtyCol:null});
        qtyCol=null;
      }
      var usedUnknown={};
      S.svc.forEach(function(row,i){
        if(i<1||val(row[sF])===0)return;
        var isData=row[sNo]!=null;if(!isData)return; // строки кодов и цен
        var vals=[],sum=0;
        colsSvc.forEach(function(k){
          var raw=val(row[k.j]),v=num(raw),q=k.qty!=null?num(val(row[k.qty])):null;
          if(raw!=null&&txt(raw)!==''&&v==null)skip('Услуги',i+1,'не число в колонке «'+k.name+'»: '+txt(raw));
          if(!v&&!q)return;
          var auto=k.item&&q!=null&&k.item.price!=null&&row.f&&row.f[k.j]&&v===r2(q*k.item.price);
          if(!v&&q&&!auto)v=null;
          vals.push({k:k,qty:q||null,amount:auto?null:v});
          sum+=v||0;
        });
        var pre=iPre>=0?num(val(row[iPre])):null,fin=iFin>=0?num(val(row[iFin])):null,extra=[];
        // дополнительные пары «дата, сумма» правее колонки «Итог»
        var iItog=iFinD>=0?iFinD+1:-1;
        if(iItog>=0)for(var x=iItog+1;x+1<row.length;x+=2){var ev=num(val(row[x+1]));if(ev)extra.push({amount:ev,on:date(val(row[x]))})}
        if(!vals.length&&!pre&&!fin&&!extra.length)return;
        var ref=rowClient('Услуги',i,row,sNo,sF,sL,r2(sum)||pre||fin||extra.length);
        if(!ref)return;
        vals.forEach(function(v){if(v.k.item)addAmount(ref,v.k.item,null,v.qty,v.amount);else{usedUnknown[v.k.name]=1;addAmount(ref,null,v.k.name,null,v.amount)}});
        if(pre)addPay(ref,'prepay',pre,date(val(row[iPreD])));
        if(fin)addPay(ref,'final',fin,date(val(row[iFinD])));
        extra.forEach(function(e){addPay(ref,'extra',e.amount,e.on)});
      });
      var un=Object.keys(usedUnknown);
      if(un.length)P.notes.push('Нет в прайсе услуг, добавятся как свои услуги: '+un.join(', '));
    }

    /* нотариальные переводы */
    if(S.not&&S.not.length){
      var nh=S.not[0],nc=cols(S.clients?S.clients[0]:nh),nNo=0,nF=1,nL=2,nTot=-1,colsNot=[],bad={};
      for(var q=0;q<nh.length;q++){
        var t=txt(val(nh[q]));if(norm(t)===norm('Общая сумма переводов')){nTot=q;break}
      }
      for(var w=(nTot<0?3:nTot+1);w<nh.length;w++){var tt=txt(val(nh[w]));if(tt)colsNot.push({j:w,name:tt,item:itemBy.notary[norm(tt)]||null})}
      S.not.forEach(function(row,i){
        if(i<1)return;
        var vals=[],sum=0;
        colsNot.forEach(function(k){var v=num(val(row[k.j]));if(v){vals.push({k:k,v:v});sum+=v}});
        if(!vals.length)return;
        var ref=rowClient('Нотариальные переводы',i,row,nNo,nF,nL,r2(sum));
        if(!ref)return;
        vals.forEach(function(x){if(x.k.item)addAmount(ref,x.k.item,null,null,x.v);else bad[x.k.name]=1});
      });
      Object.keys(bad).forEach(function(n){skip('Нотариальные переводы',1,'нет в прайсе переводов: «'+n+'», добавьте в прайс и повторите импорт')});
    }

    /* подачи */
    if(S.cases&&S.cases.length){
      var a=cols(S.cases[0]),aSvc=a('Вид услуги');
      var aMap={expediente:a('EXPEDIENTE'),arrival_on:a('Дата приезда'),visa_until:a('Виза до'),filed_on:a('Дата подачи'),decision:a('ответ'),decided_on:a('Дата ответа'),comment:a('Комментарий')};
      var reqs=[[a('Дозапрос'),a('Ответ на дозапрос')],[a('2 дозапрос'),a('ответ на второй дозапрос')]];
      var haveApp={};db.apps.forEach(function(x){haveApp[x.client_id+':'+norm(x.service)]=1});
      S.cases.forEach(function(row,i){
        if(i<1||row[0]==null)return;
        var service=aSvc>=0?txt(val(row[aSvc])):'';
        var rec={service:service||null};
        Object.keys(aMap).forEach(function(k){
          var j=aMap[k];if(j<0)return;var v=val(row[j]);
          if(k==='expediente'||k==='comment')rec[k]=txt(v)||null;
          else if(k==='decision'){var d=txt(v).toLowerCase();rec[k]=d==='positivo'||d==='negativo'||d==='cambiado'?d:null;if(d&&!rec[k])skip('Подачи',i+1,'неизвестный ответ «'+d+'» (допустимы positivo, negativo, cambiado)')}
          else rec[k]=date(v);
        });
        if(!service&&!rec.filed_on&&!rec.expediente)return;
        var ref=rowClient('Подачи',i,row,0,1,2,null,true);
        if(!ref)return;
        var key=(ref.id||ref.tmp)+':'+norm(service);
        if(haveApp[key]){P.same.apps++;return}
        haveApp[key]=1;
        var list=[];
        reqs.forEach(function(p){var on=p[0]>=0?date(val(row[p[0]])):null;if(on)list.push({requested_on:on,answered_on:p[1]>=0?date(val(row[p[1]])):null})});
        P.apps.push({ref:ref,row:rec,requests:list});
      });
    }

    /* комиссия компаний: новый формат страховых полисов; старый файл остаётся читаемым */
    if(S.com&&S.com.length>1){
      var cm=cols(S.com[0]),iPolicy=cm('Номер полиса');
      if(iPolicy>=0){
        var iDate=cm('Дата'),iCo=cm('Компания по сотрудничеству'),iIns=cm('Компания страхового полиса'),iNo=cm('Клиент №'),iFirst=cm('Имя'),iLast=cm('Фамилия'),iUntil=cm('Дата окончания страхового полиса');
        var coByName={},coNoByName={},maxCo=0,seenPolicy={},policyHave={};
        db.companies.forEach(function(x){maxCo=Math.max(maxCo,x.number||0);coByName[norm(x.name)]=x;coNoByName[norm(x.name)]=x.number});
        db.commissions.forEach(function(x){if(x.policy_number){var k=x.deal_date+':'+norm(x.policy_number)+':'+(x.case_no==null?'':x.case_no+'.'+(x.member_no||0));policyHave[k]=(policyHave[k]||0)+1}});
        S.com.forEach(function(row,i){
          if(!i)return;
          var policy=txt(val(row[iPolicy])),on=iDate>=0?date(val(row[iDate])):null,coName=iCo>=0?txt(val(row[iCo])):'',insName=iIns>=0?txt(val(row[iIns])):'',no=iNo>=0?caseNo(val(row[iNo])):null;
          if(!policy&&!on&&!insName&&!coName)return;
          if(!on){skip('Комиссии компаний',i+1,'не указана дата');return}
          var ref=no?find(no,val(row[iFirst]),val(row[iLast])):null;
          if(!ref&&no){var source=no.cn+'.'+no.mn,f=fileBy[source];if(f&&!f.skipped)ref=f;else if(!f&&byNo[source])ref=dbRef(byNo[source])}
          if(no&&!ref){skip('Комиссии компаний',i+1,'клиент не найден: №'+no.cn+'.'+no.mn);return}
          if(!no&&iUntil>=0&&date(val(row[iUntil]))){skip('Комиссии компаний',i+1,'для срока страховки не указан клиент');return}
          var companyKey=norm(coName),company=coByName[companyKey],companyNo=coNoByName[companyKey];
          if(coName&&!companyNo){companyNo=++maxCo;coNoByName[companyKey]=companyNo;P.companies.push({number:companyNo,name:coName})}
          var pk=on+':'+norm(policy)+':'+(no?no.cn+'.'+no.mn:'');
          if(policyHave[pk]>0){policyHave[pk]--;P.same.commissions++;return}
          if(seenPolicy[pk]){P.same.commissions++;return}seenPolicy[pk]=1;
          var clientName=ref?ref.name:up(txt(val(row[iFirst]))+' '+txt(val(row[iLast])));
          P.commissions.push({ref:ref,number:companyNo,row:{deal_date:on,product:'health',policy_number:policy||null,insurance_company:insName||null,
            client_name:clientName||null,rate_type:'pct'},until:iUntil>=0?date(val(row[iUntil])):null});
        });
      }else{
      var top=S.com[0],sub=S.com[1],m=cols(top);
      var PRODUCT={'страховка|здоровья':'health','страховка|жилья':'home','страховка|смерти':'life','страховка|автомобиль':'car','обучение|20 часов':'edu_20h','обучение|проживание':'edu_stay','обучение|лагерь':'edu_camp','электрокомпании|':'electricity'};
      var prodCols=[],group='';
      var stop=m('Наша комиссия');
      for(var z=7;z<(stop<0?sub.length:stop);z++){
        group=txt(val(top[z]))||group;
        var p=PRODUCT[(group+'|'+txt(val(sub[z]))).toLowerCase()];
        if(p)prodCols.push({j:z,p:p});
      }
      var iInv=m('Номер нашей фактуры'),iInvD=m('Дата выставления счёта нами'),iPaidD=m('Дата оплаты нам комиссии');
      var compBy={};db.companies.forEach(function(x){compBy[x.number]=x});
      var haveCom={};db.commissions.forEach(function(x){// по дате, услуге и сумме: имя клиента в CRM могли поправить после переноса
        var k=x.deal_date+':'+x.product+':'+r2(+(x.rate_type==='fix'?x.rate:x.base)||0);haveCom[k]=(haveCom[k]||0)+1});
      var newComp={};
      S.com.forEach(function(row,i){
        if(i<2)return;
        var on=date(val(row[0])),company=num(val(row[2])),rate=num(val(row[3])),name=txt(val(row[5]));
        var used=prodCols.filter(function(k){return num(val(row[k.j]))});
        if(!used.length)return;
        if(!company){skip('Комиссии',i+1,'не указан номер компании'+(name?': '+name:''));return}
        var no=caseNo(val(row[4])),parts=name.split(' '),ref=null;
        if(no)ref=find(no,parts[0],parts.slice(1).join(' '));
        else if(name){var nm=byName[nameKey(parts[0],parts.slice(1).join(' '))]||[];if(nm.length===1)ref=dbRef(nm[0])}
        if(!compBy[company]&&!newComp[company]){newComp[company]=1;P.companies.push({number:company,name:'Компания '+company})}
        used.forEach(function(k){
          var v=num(val(row[k.j])),el=k.p==='electricity';
          var cname=up(name||(ref&&ref.name)||(no?'№'+no.cn+'.'+no.mn:''));
          var key=on+':'+k.p+':'+r2(el?v*(rate==null?1:rate):v);
          if(haveCom[key]>0){haveCom[key]--;P.same.commissions++;return}
          if(!ref)P.notes.push('Комиссии, строка '+(i+1)+': клиент «'+cname+'» не найден в базе, строка добавится без ссылки на карточку');
          // у электрокомпаний сумма в колонке и есть наша комиссия (фиксированная)
          P.commissions.push({ref:ref,number:company,row:{deal_date:on,product:k.p,client_name:cname,address:txt(val(row[6]))||null,
            base:el?null:v,rate_type:el?'fix':'pct',rate:el?r2(v*(rate==null?1:rate)):(rate==null?null:r2(rate*100)),
            invoice_no:iInv>=0?txt(val(row[iInv]))||null:null,invoiced_on:iInvD>=0?date(val(row[iInvD])):null,paid_on:iPaidD>=0?date(val(row[iPaidD])):null}});
        });
      });
      }
    }

    /* комиссии посредникам: клиент указан только номером */
    if(S.med&&S.med.length){
      var d=cols(S.med[0]),dM=d('Посредник'),dT=d('Телефон'),dC=d('Клиент'),dB=d('Сумма для расчёта'),dP=d('Процент комиссии'),dA=d('Сумма комиссии'),dG=d('Выплачено посреднику'),dD=d('Дата выплаты');
      var medBy={};db.mediators.forEach(function(x){medBy[norm(x.name)]=x});
      var haveMed={};db.medcom.forEach(function(x){var k=x.mediator_id+':'+(x.case_no==null?up(x.client_name):x.case_no+'.'+(x.member_no||0))+':'+(x.paid_on||'')+':'+r2(+x.paid||0);haveMed[k]=(haveMed[k]||0)+1});
      var newMed={};
      S.med.forEach(function(row,i){
        if(i<1)return;
        var who=dM>=0?txt(val(row[dM])):'';if(!who)return;
        var no=caseNo(val(row[dC])),ref=null,cname=null,cn=null,mn=null;
        if(no){
          var key=no.cn+'.'+no.mn,f=fileBy[key];
          if(f&&!f.skipped)ref=f;
          else if(!f&&byNo[key]){ref=dbRef(byNo[key]);P.notes.push('Посредники, строка '+(i+1)+': клиент найден только по номеру: №'+key+' = '+ref.name+'. Проверьте')}
          if(ref){cn=ref.cn;mn=ref.mn;cname=ref.name}
          else{cname=f?f.name:'№'+key;P.notes.push('Посредники, строка '+(i+1)+': клиент №'+key+' не найден, строка добавится без ссылки на карточку')}
        }else cname=txt(val(row[dC]))||null;
        var mk=norm(who),med=medBy[mk];
        if(!med&&!newMed[mk]){newMed[mk]=1;P.mediators.push({key:mk,name:who,phone:dT>=0&&val(row[dT])!=null?phone(val(row[dT]),'+'):null})}
        var base=num(val(row[dB])),pct=num(val(row[dP])),paidV=num(val(row[dG])),on=dD>=0?date(val(row[dD])):null;
        var amount=row.f&&row.f[dA]&&base!=null&&pct!=null?null:num(val(row[dA]));
        var k=(med?med.id:mk)+':'+(cn==null?up(cname):cn+'.'+(mn||0))+':'+(on||'')+':'+r2(paidV||0);
        if(haveMed[k]>0){haveMed[k]--;P.same.medcom++;return}
        P.medcom.push({med:mk,ref:ref,row:{client_name:cname,base:base,pct:pct==null?null:r2(pct*100),amount:amount,paid:paidV,paid_on:on,
          comment:txt(val(row[8]))||null,note:txt(val(row[9]))||null}});
      });
    }
    /* список дел */
    if(S.tasks&&S.tasks.length){
      var t=cols(S.tasks[0]),tT=t('Задача'),tN=t('Исполнитель'),tE=t('Email исполнителя'),tC=t('Клиенты №'),tD=t('Срок'),tP=t('Приоритет'),tS=t('Статус'),tBy=t('Email поставившего');
      var tAt={created_at:t('Создана'),started_at:t('Взята в работу'),submitted_at:t('Сдана'),closed_at:t('Закрыта')},tR=t('Отчёт'),tM=t('Замечание');
      var staff=db.staff||[];
      function low(v){return txt(v).toLowerCase()}
      function person(email,name){
        var m=email?staff.filter(function(s){return low(s.email)===email}):[];
        if(m.length!==1&&name)m=(m.length?m:staff).filter(function(s){return low(s.name)===name});
        return m.length===1?m[0]:null;
      }
      function long(row,j){var v=j>=0?val(row[j]):null;return v==null?null:String(v).replace(/\r\n?/g,'\n').trim()||null}
      // номер клиента из файла → номер, под которым он записан в базе (мог поменяться); null — такого клиента нет
      function caseNow(n){
        var keys=Object.keys(fileBy).filter(function(k){return +k.split('.')[0]===n});
        if(keys.length){var live=keys.filter(function(k){return !fileBy[k].skipped});return live.length?fileBy[live[0]].cn:null}
        return db.clients.some(function(c){return c.case_no===n})?n:null;
      }
      function sec(iso){return iso?Math.round(Date.parse(iso)/1000):''}
      function key(x,created){return [txt(x.title),x.assignee,sec(x.due_at),(x.case_nos||[]).slice().sort().join(','),created?sec(x.created_at):''].join('|')}
      var exact={},loose={};
      (db.tasks||[]).forEach(function(x){var a=key(x,true),b=key(x,false);exact[a]=(exact[a]||0)+1;loose[b]=(loose[b]||0)+1});
      var CODE={'новая':'open','вработе':'in_progress','напроверке':'review','выполнена':'done','отменена':'cancelled'};
      S.tasks.forEach(function(row,i){
        if(i<1)return;
        var title=long(row,tT);if(!title)return;
        var email=tE>=0?low(val(row[tE])):'',name=tN>=0?low(val(row[tN])):'';
        var who=person(email,name);
        if(!who){skip('Список дел',i+1,'нет сотрудника «'+(txt(val(row[tN]))||email||'не указан')+'» — заведите его и повторите импорт: '+txt(title));return}
        var cases=[],lost=[];
        txt(tC>=0?val(row[tC]):'').split(/[^0-9]+/).forEach(function(s){
          if(!s)return;var n=caseNow(+s);
          if(n==null)lost.push(s);else if(cases.indexOf(n)<0)cases.push(n);
        });
        if(lost.length)P.notes.push('Список дел, строка '+(i+1)+': клиент №'+lost.join(', ')+' не найден, задача добавится без него');
        var st=tS>=0?txt(val(row[tS])):'',status=CODE[norm(st)];
        if(st&&!status)P.notes.push('Список дел, строка '+(i+1)+': неизвестный статус «'+st+'», задача добавится как новая');
        var by=tBy>=0&&low(val(row[tBy]))?person(low(val(row[tBy])),''):null;
        var rec={title:title,assignee:who.user_id,created_by:by?by.user_id:null,case_nos:cases,priority:tP>=0&&norm(val(row[tP]))==='срочно'?'high':'normal',
          due_at:tD>=0?dateTime(val(row[tD])):null,status:status||'open',result:long(row,tR),admin_note:long(row,tM)};
        Object.keys(tAt).forEach(function(k){rec[k]=tAt[k]>=0?dateTime(val(row[tAt[k]])):null});
        var created=!!rec.created_at,k=key(rec,created),map=created?exact:loose;
        if(map[k]>0){map[k]--;P.same.tasks++;return}
        P.tasks.push(rec);
      });
    }
    return P;
  }

  /* ---------- запись ---------- */
  // part: {clients,svc,apps,com,med,tasks}; без «Клиентов» строки новых людей не записываются
  function apply(sb,P,part,step){
    var ids={},done={};
    function chk(r){if(r.error)throw r.error;return r.data}
    function insert(table,rows,label){
      var i=0;
      function next(){
        if(i>=rows.length)return Promise.resolve();
        var chunk=rows.slice(i,i+200);i+=200;
        return sb.from(table).insert(chunk).then(chk).then(function(){done[label]=(done[label]||0)+chunk.length;return next()});
      }
      return next();
    }
    function cid(ref){return ref.id||ids[ref.tmp]}
    function ok(x){return x.ref&&cid(x.ref)}
    var chain=Promise.resolve();
    function then(label,f){chain=chain.then(function(){step(label);return f()})}

    if(part.clients){
      then('Клиенты',function(){
        return P.clients.reduce(function(p,c){return p.then(function(){
          return sb.from('clients').insert(c.row).select('id').single().then(chk).then(function(d){ids[c.tmp]=d.id;done['клиенты']=(done['клиенты']||0)+1});
        })},Promise.resolve()).then(function(){
          // номера вписаны явно — сдвигаем счётчик, чтобы следующий новый клиент не получил занятый
          return P.clients.length?sb.rpc('clients_sync_case_seq').then(chk):null;
        });
      });
      then('Пустые поля клиентов',function(){
        return P.fills.reduce(function(p,f){return p.then(function(){
          return sb.from('clients').update(f.fields).eq('id',f.id).then(chk).then(function(){done['дополнено карточек']=(done['дополнено карточек']||0)+1});
        })},Promise.resolve());
      });
    }
    if(part.svc){
      then('Услуги и переводы',function(){
        return insert('client_amounts',P.amounts.filter(ok).map(function(a){return {client_id:cid(a.ref),item_id:a.item_id,name:a.name,qty:a.qty,amount:a.amount,vat:false,nocalc:a.nocalc}}),'услуги и переводы');
      });
      then('Оплаты',function(){
        return insert('client_payments',P.payments.filter(ok).map(function(a){return {client_id:cid(a.ref),kind:a.kind,amount:a.amount,paid_on:a.paid_on}}),'оплаты');
      });
    }
    if(part.apps){
      then('Подачи',function(){
        return P.apps.filter(ok).reduce(function(p,a){return p.then(function(){
          return sb.from('applications').insert(Object.assign({client_id:cid(a.ref)},a.row)).select('id').single().then(chk).then(function(d){
            done['подачи']=(done['подачи']||0)+1;
            return insert('application_requests',a.requests.map(function(q){return Object.assign({application_id:d.id},q)}),'дозапросы');
          });
        })},Promise.resolve());
      });
    }
    if(part.com){
      then('Комиссии компаний',function(){
        return insert('commission_companies',P.companies,'компании').then(function(){
          return sb.from('commission_companies').select('id,number').then(chk);
        }).then(function(list){
          var by={};list.forEach(function(x){by[x.number]=x.id});
          return P.commissions.reduce(function(chain,c){return chain.then(function(){
            var ref=c.ref&&cid(c.ref)?c.ref:null,row=Object.assign({company_id:by[c.number],case_no:ref?ref.cn:null,member_no:ref?ref.mn:0},c.row),until=c.until;
            return sb.from('commissions').insert(row).select('id').single().then(chk).then(function(d){
              done['комиссии компаний']=(done['комиссии компаний']||0)+1;
              if(!ref)return null;
              return sb.from('client_insurances').upsert({commission_id:d.id,until:until||null,notify_stop:null},{onConflict:'commission_id'}).then(chk);
            });
          })},Promise.resolve());
        });
      });
    }
    if(part.med){
      then('Комиссии посредникам',function(){
        var by={};
        return P.mediators.reduce(function(p,m){return p.then(function(){
          return sb.from('mediators').insert({name:m.name,phone:m.phone}).select('id').single().then(chk).then(function(d){by[m.key]=d.id;done['посредники']=(done['посредники']||0)+1});
        })},Promise.resolve()).then(function(){
          return sb.from('mediators').select('id,name').then(chk);
        }).then(function(list){
          list.forEach(function(x){var k=norm(x.name);if(!by[k])by[k]=x.id});
          return insert('mediator_commissions',P.medcom.map(function(c){
            var ref=c.ref&&cid(c.ref)?c.ref:null;
            return Object.assign({mediator_id:by[c.med],case_no:ref?ref.cn:null,member_no:ref?ref.mn:0},c.row);
          }),'комиссии посредникам');
        });
      });
    }
    if(part.tasks&&P.tasks.length){
      then('Список дел',function(){
        return sb.rpc('tasks_import',{p_rows:P.tasks}).then(chk).then(function(n){done['задачи']=n});
      });
    }
    return chain.then(function(){return done},function(e){e.done=done;throw e});
  }

  if(typeof module!=='undefined'){module.exports={parse:parse,plan:plan,apply:apply};return}

  /* ---------- окно ---------- */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast;
  var $=function(id){return document.getElementById(id)};
  var data=null,db=null,choices={},P=null,off={},busy=false;

  function lib(){
    if(window.XLSX)return Promise.resolve(window.XLSX);
    return new Promise(function(ok,no){
      var s=document.createElement('script');s.src=XLSX_URL;
      s.onload=function(){ok(window.XLSX)};
      s.onerror=function(){s.remove();no(new Error('не загрузилась библиотека чтения Excel, проверьте интернет'))};
      document.head.appendChild(s);
    });
  }
  function all(table,cols,order){
    var out=[];
    function page(from){
      return sb.from(table).select(cols).order(order).range(from,from+999).then(function(r){
        if(r.error)throw r.error;
        out=out.concat(r.data||[]);
        return (r.data||[]).length===1000?page(from+1000):out;
      });
    }
    return page(0);
  }
  function loadDb(){
    var clientCols='id,case_no,member_no,first_name,last_name,'+CLIENT_MAP.map(function(m){return m[0]}).join(',');
    return Promise.all([
      sb.rpc('clients_list').then(function(r){if(r.error)throw r.error;return r.data||[]}).catch(function(){return all('clients',clientCols,'id')}),
      all('price_items','id,section,name,price,qty_label','id'),
      all('client_amounts','id,client_id,item_id,name','id'),
      all('client_payments','id,client_id,amount','id'),
      all('applications','id,client_id,service','id'),
      all('commission_companies','id,number,name','id'),
      all('commissions','id,deal_date,product,base,rate,rate_type,case_no,member_no,policy_number','id'),
      all('mediators','id,name','id'),
      all('mediator_commissions','id,mediator_id,case_no,member_no,client_name,paid,paid_on','id'),
      sb.rpc('tasks_export').then(function(r){if(r.error)throw r.error;return r.data})
    ]).then(function(r){return {clients:r[0],items:r[1],amounts:r[2],payments:r[3],apps:r[4],companies:r[5],commissions:r[6],mediators:r[7],medcom:r[8],tasks:r[9].tasks,staff:r[9].staff}});
  }

  var box=null;
  function open(){
    if(!box){
      box=document.createElement('div');box.className='modal';box.id='imModal';
      box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','imT');
      box.innerHTML='<div class="imbox"><h3 id="imT">Импорт из Excel</h3>'
        +'<p class="imhint">Файл вида «База услуг» (.xlsx). Сначала будет показано, что именно запишется.</p>'
        +'<input type="file" id="imFile" accept=".xlsx,.xlsm,.xls"><div id="imBody" aria-live="polite"></div>'
        +'<div class="imbtns"><button class="btn ghost" type="button" id="imClose">Закрыть</button><button class="btn" type="button" id="imGo" hidden>Импортировать</button></div></div>';
      document.body.appendChild(box);
      $('imClose').addEventListener('click',function(){if(!busy)box.hidden=true});
      $('imFile').addEventListener('change',read);
      $('imGo').addEventListener('click',run);
      $('imBody').addEventListener('change',function(e){
        var t=e.target;
        if(t.dataset.part){off[t.dataset.part]=!t.checked;show();return}
        if(t.dataset.conf){choices[t.dataset.conf]=t.value;show();return}
        if(t.id==='imAll'&&t.value){P.conflicts.forEach(function(c){choices[c.key]=t.value});show()}
      });
    }
    $('imFile').value='';$('imBody').innerHTML='';$('imGo').hidden=true;data=db=P=null;
    box.hidden=false;
  }
  function read(){
    var f=$('imFile').files[0];if(!f)return;
    $('imBody').innerHTML='<p>Читаю файл и сверяю с базой…</p>';$('imGo').hidden=true;choices={};off={};
    Promise.all([lib(),f.arrayBuffer(),loadDb()]).then(function(r){
      var X=r[0];
      data=parse(X,X.read(new Uint8Array(r[1]),{type:'array',cellFormula:true}));
      if(!data.found.length)throw new Error('в файле нет ни одного знакомого листа (например «Данные клиентов», «Услуги»)');
      db=r[2];show();
    }).catch(function(e){$('imBody').innerHTML='<p class="imerr">Не получилось: '+esc(e&&e.message||e)+'</p>'});
  }
  function selected(){return {clients:!off.clients,svc:!off.svc,apps:!off.apps,com:!off.com,med:!off.med,tasks:!off.tasks}}
  function show(){
    P=plan(data,db,choices);
    // без «Клиентов» строки для ещё не созданных людей записать нельзя
    var live=function(x){return !off.clients||(x.ref&&x.ref.id)};
    function part(k,label,count,same){
      return '<label class="imrow"><input type="checkbox" data-part="'+k+'"'+(off[k]?'':' checked')+'><span><b>'+label+'</b>: '+count+(same?' <small>уже есть в базе: '+same+'</small>':'')+'</span></label>';
    }
    var am=P.amounts.filter(live),pay=P.payments.filter(live),ap=P.apps.filter(live);
    var h=part('clients','Клиенты','новых '+P.clients.length+', дополнить пустые поля у '+P.fills.length,P.same.clients)
      +part('svc','Услуги и переводы','сумм '+am.length+', оплат '+pay.length,P.same.amounts+P.same.payments)
      +part('apps','Подачи в процессе',ap.length,P.same.apps)
      +part('com','Комиссии компаний',P.commissions.length,P.same.commissions)
      +part('med','Комиссии посредникам',P.medcom.length,P.same.medcom)
      +part('tasks','Список дел',P.tasks.length,P.same.tasks);
    if(P.conflicts.length){
      h+='<div class="imsec"><b>Номер занят другим человеком ('+P.conflicts.length+')</b>'
        +'<select id="imAll"><option value="">для всех сразу…</option><option value="skip">пропустить</option><option value="new">добавить под новым номером</option><option value="same">это тот же человек</option></select>'
        +P.conflicts.map(function(c){
          function o(v,l){return '<option value="'+v+'"'+(c.choice===v?' selected':'')+'>'+l+'</option>'}
          return '<div class="imconf"><span>№'+esc(c.key)+': в файле <b>'+esc(c.file)+'</b>, в базе <b>'+esc(c.db)+'</b></span><select data-conf="'+esc(c.key)+'">'+o('skip','пропустить')+o('new','добавить под новым номером')+o('same','это тот же человек')+'</select></div>';
        }).join('')+'</div>';
    }
    function list(title,arr,openIt){
      return arr.length?'<details class="imsec"'+(openIt?' open':'')+'><summary><b>'+title+' ('+arr.length+')</b></summary><ul>'+arr.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></details>':'';
    }
    if(P.clients.length)h+=list('Новые клиенты',P.clients.map(function(c){return '№'+c.no+' '+c.name}));
    // строки со сломанной ссылкой одинаковые — одной строкой на лист
    var broken={},other=[];
    P.skipped.forEach(function(x){
      var m=/^ссылка на клиента сломана.*сумма (\S+) €$/.exec(x.why);
      if(!m){other.push(x.sheet+', строка '+x.row+': '+x.why);return}
      var b=broken[x.sheet]=broken[x.sheet]||{n:0,sum:0};b.n++;b.sum+=+m[1]||0;
    });
    Object.keys(broken).forEach(function(k){other.unshift(k+': строк с суммами без клиента (в файле #REF!): '+broken[k].n+', всего '+r2(broken[k].sum).toLocaleString('ru-RU')+' €')});
    h+=list('Не будет импортировано',other,true);
    h+=list('Обратите внимание',P.notes);
    $('imBody').innerHTML=h;
    var n=(off.clients?0:P.clients.length+P.fills.length)+(off.svc?0:am.length+pay.length)+(off.apps?0:ap.length)+(off.com?0:P.commissions.length)+(off.med?0:P.medcom.length)+(off.tasks?0:P.tasks.length);
    $('imGo').hidden=!n;
  }
  function run(){
    if(busy||!P)return;
    busy=true;$('imGo').disabled=true;$('imClose').disabled=true;$('imFile').disabled=true;
    var body=$('imBody');
    function report(done){return Object.keys(done).map(function(k){return k+': '+done[k]}).join(', ')||'ничего'}
    function end(html){body.innerHTML=html+'<p>Чтобы увидеть данные во всех вкладках, обновите страницу.</p><button class="btn" type="button" id="imReload">Обновить страницу</button>';$('imReload').addEventListener('click',function(){location.reload()})}
    apply(sb,P,selected(),function(s){body.innerHTML='<p>Записываю: '+esc(s)+'…</p>'}).then(function(done){
      end('<p><b>Импорт завершён.</b> Записано: '+esc(report(done))+'.</p>');toast('Импорт завершён');
    }).catch(function(e){
      end('<p class="imerr">Импорт остановился: '+esc(e&&e.message||e)+'. Успело записаться: '+esc(report(e.done||{}))+'. Тот же файл можно загрузить ещё раз: записанное повторно не добавится.</p>');
    }).then(function(){busy=false;$('imGo').disabled=false;$('imGo').hidden=true;$('imClose').disabled=false;$('imFile').disabled=false;if(C.clearClientLabelCache)C.clearClientLabelCache()});
  }

  window.XLSXLIB=lib;
  document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#impBtn'))open()});
})();
