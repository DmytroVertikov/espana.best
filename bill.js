(function(){
  'use strict';
  /* Вкладки «Услуги» и «Нотариальные переводы» (перенос из Excel «База услуг»).
     Строка = один человек (запись в «Данных клиентов»). Колонки берутся из прайса (таблица price_items),
     суммы лежат в client_amounts, платежи в client_payments.

     Формулы из Excel:
       сумма услуги с количеством (отпечатки, NIE, счёт, цифровая подпись, часы переводов) = кол-во × цена из прайса,
         но если сумму вписали вручную, она главнее (как когда в Excel формулу затирали числом);
       «Нотариальные переводы» в услугах = итог вкладки «Нотариальные переводы» по этому клиенту;
       IVA: у каждой суммы услуги своя галочка «IVA»; если она стоит, к этой сумме добавляется 21% (нотариальные переводы без IVA);
       Общая сумма услуг = все суммы услуг + IVA + нотариальные переводы (количества не суммируются);
       Остаток после предоплаты = Общая сумма − Предоплата;
       Итог = Общая сумма − Предоплата − Окончательный расчёт − доплаты (возврат клиенту вводится со знаком минус);
       «+» клиент должен нам, «−» мы должны клиенту;
       Нотариальные переводы, итого = сумма по всем видам документов. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};

  var VAT=0.21;
  var items=[],amounts={},pays={},notes={},flags={},clients=[],isAdmin=false,loaded=false,loading=false;
  var cur='services',sel={},fqs={services:'',notary:''},allOn=false,allNot=false,allCli={services:false,notary:false},csel={},cq='',lastLoad=0,loadP=null;
  try{sel=JSON.parse(localStorage.getItem('bill_sel')||'{}')||{}}catch(_){sel={}}
  try{allOn=localStorage.getItem('bill_all')==='1'}catch(_){}
  try{allNot=localStorage.getItem('bill_all_not')==='1'}catch(_){}
  var ntPos=null;
  try{var _np=localStorage.getItem('bill_ntpos');if(_np!==null)ntPos=_np}catch(_){}
  function setNtPos(v){ntPos=v;try{localStorage.setItem('bill_ntpos',v)}catch(_){}}
  function saveSel(){try{localStorage.setItem('bill_sel',JSON.stringify(sel));localStorage.setItem('bill_all',allOn?'1':'0');localStorage.setItem('bill_all_not',allNot?'1':'0')}catch(_){}}
  // вкладка переводов без выбранного клиента показывает все колонки; галочка «Показать все переводы» нужна только при выборе клиента
  function allFlag(sec){return sec==='services'?allOn:(allNot||!Object.keys(csel).length)}
  var orig=null,seq=0,tmpItem=0,saving=false;
  function pkey(p){return p.id!=null?String(p.id):p._k}

  /* ---------- вычисления ---------- */
  function r2(n){return Math.round(n*100)/100}
  function money(v){
    if(v==null||v===''||isNaN(v))return '';
    return (+v).toLocaleString('ru-RU',{minimumFractionDigits:0,maximumFractionDigits:2});
  }
  function numStr(v){return v==null?'':String(+v)}
  function parseMoney(s){
    s=String(s==null?'':s).trim().replace(/\s/g,'').replace(',','.');
    if(s==='')return {v:null};
    var n=Number(s);
    return isNaN(n)?{err:1}:{v:n};
  }
  function secItems(sec){return items.filter(function(i){return i.section===sec}).sort(function(a,b){return a.sort_order-b.sort_order})}
  function am(cid,iid){return (amounts[cid]||{})[iid]||null}
  function isAuto(cid,it){var a=am(cid,it.id);return !!(a&&a.amount==null&&a.qty!=null&&it.qty_label&&it.price!=null)}
  // сумма по позиции: вручную введённая, иначе кол-во × цена
  function eff(cid,it){
    var a=am(cid,it.id);if(!a)return 0;
    if(a.amount!=null)return +a.amount;
    if(isAuto(cid,it))return r2(a.qty*it.price);
    return 0;
  }
  function sum(cid,sec){return r2(secItems(sec).reduce(function(s,it){return s+eff(cid,it)},0))}
  function notaryTotal(cid){return sum(cid,'notary')}
  function hasRes(cid){return !!(flags[cid]&&flags[cid].res)}
  // IVA 21% по отдельной услуге (галочка в ячейке услуги); нотариальные переводы без IVA
  function itVat(cid,it){var a=am(cid,it.id);return !!(a&&a.vat)}
  function itVatSum(cid,it){return itVat(cid,it)?r2(eff(cid,it)*VAT):0}
  function vatOf(cid){return r2(secItems('services').reduce(function(s,it){return s+itVatSum(cid,it)},0))}
  function hasVat(cid){return vatOf(cid)!==0}
  function total(cid){return r2(sum(cid,'services')+vatOf(cid)+notaryTotal(cid))}
  function payOf(cid,kind){return (pays[cid]||[]).filter(function(p){return p.kind===kind})}
  function one(cid,kind){return payOf(cid,kind)[0]||null}
  function extraSum(cid){return r2(payOf(cid,'extra').reduce(function(s,p){return s+(+p.amount||0)},0))}
  function paidSum(cid){var a=one(cid,'prepay'),b=one(cid,'final');return r2((a&&+a.amount||0)+(b&&+b.amount||0)+extraSum(cid))}
  function afterPre(cid){var a=one(cid,'prepay');return r2(total(cid)-(a&&+a.amount||0))}
  function debt(cid){return r2(total(cid)-paidSum(cid))}

  /* ---------- загрузка ---------- */
  function all(table,cols){
    var out=[];
    function page(from){
      return sb.from(table).select(cols).range(from,from+999).then(function(r){
        if(r.error)throw r.error;
        out=out.concat(r.data||[]);
        return (r.data||[]).length===1000?page(from+1000):out;
      });
    }
    return page(0);
  }
  function load(quiet){
    if(loading&&loadP)return loadP;
    loading=true;
    loadP=Promise.all([
      sb.from('clients').select('id,case_no,member_no,first_name,last_name').order('case_no').order('member_no'),
      sb.from('price_items').select('*').order('section').order('sort_order').order('id'),
      all('client_amounts','client_id,item_id,qty,amount,vat'),
      all('client_payments','id,client_id,kind,amount,paid_on,note,created_at'),
      all('client_billing','client_id,notary_note,result_received'),
      sb.from('staff').select('role').maybeSingle()
    ]).then(function(rs){
      if(rs[0].error)throw rs[0].error;if(rs[1].error)throw rs[1].error;
      clients=rs[0].data||[];items=rs[1].data||[];
      amounts={};rs[2].forEach(function(x){(amounts[x.client_id]=amounts[x.client_id]||{})[x.item_id]=x});
      pays={};rs[3].sort(function(a,b){return a.id-b.id}).forEach(function(p){(pays[p.client_id]=pays[p.client_id]||[]).push(p)});
      notes={};flags={};rs[4].forEach(function(x){notes[x.client_id]=x.notary_note||'';flags[x.client_id]={res:!!x.result_received}});
      isAdmin=!!(rs[5].data&&rs[5].data.role==='admin');
      loaded=true;lastLoad=Date.now();
    }).catch(function(e){if(!quiet)toast('Не удалось загрузить данные: '+(e&&e.message||e))}).then(function(){loading=false});
    return loadP;
  }

  /* ---------- вывод ---------- */
  function nm(c){return ((c.first_name||'')+' '+(c.last_name||'')).trim()}
  function rowsOf(){
    // выбраны клиенты галочками: показываем их семьи; иначе строка поиска фильтрует таблицу на лету
    if(Object.keys(csel).length)return clients.filter(function(c){return csel[c.case_no]});
    var q=cq.trim().toUpperCase();
    // поиск ищет среди всех клиентов; без поиска и без галочки остаются только клиенты с ненулевой общей суммой
    if(q)return clients.filter(function(c){return LK.has(nm(c),q)||(c.case_no+'.'+c.member_no).indexOf(q)>=0});
    if(allCli[cur])return clients;
    // семья показывается целиком, если хотя бы у одного её члена сумма не нулевая
    var cases={};
    clients.forEach(function(c){if((cur==='services'?total(c.id):notaryTotal(c.id))!==0)cases[c.case_no]=1});
    return clients.filter(function(c){return cases[c.case_no]});
  }
  // короткая подсказка в пустом поле количества: первое слово подписи, «часов» → «час.»
  function qtyHint(label){
    var w=String(label).split(/\s+/)[0];
    if(/^час(ов|а)?\.?$/i.test(w))w='час.';
    return w.slice(0,6);
  }
  function amtCell(c,it){
    var a=am(c.id,it.id)||{},auto=isAuto(c.id,it);
    var val=auto?eff(c.id,it):a.amount;
    var h='';
    if(it.qty_label)h+='<input class="ce q" type="text" inputmode="decimal" autocomplete="off" data-c="'+c.id+'" data-i="'+it.id+'" data-f="qty" title="'+esc(it.qty_label)+'" placeholder="'+esc(qtyHint(it.qty_label))+'" value="'+esc(numStr(a.qty))+'">';
    h+='<input class="ce mn'+(auto?' auto':'')+'" type="text" inputmode="decimal" autocomplete="off" data-c="'+c.id+'" data-i="'+it.id+'" data-f="amount" value="'+esc(numStr(val))+'">';
    // галочка IVA видна только когда у услуги есть сумма (или IVA уже отмечен)
    if(it.section==='services')h+='<div class="ivaln'+(ivaShown(c.id,it)?'':' off')+'" data-ivaln="'+it.id+'"><label class="ivack" title="Добавить IVA 21% к этой услуге"><input type="checkbox" data-c="'+c.id+'" data-i="'+it.id+'" data-vat="1"'+(itVat(c.id,it)?' checked':'')+'> IVA</label><span class="ivax" data-ivax="'+it.id+'">'+ivaTxt(c.id,it)+'</span></div>';
    return h;
  }
  function dInp(c,kind,p,pid,ph){
    return '<input class="ce dt" type="text" inputmode="numeric" maxlength="10" autocomplete="off"'+(ph?' placeholder="'+esc(ph)+'"':'')+' data-c="'+c.id+'" data-pk="'+kind+'" '+(pid!=null?'data-pid="'+pid+'" ':'')+'data-pf="paid_on" value="'+esc(p&&p.paid_on?isoToRu(p.paid_on):'')+'">';
  }
  function pInp(c,kind,p,pid,ph){
    return '<input class="ce mn" type="text" inputmode="decimal" autocomplete="off"'+(ph?' placeholder="'+esc(ph)+'"':'')+' data-c="'+c.id+'" data-pk="'+kind+'" '+(pid!=null?'data-pid="'+pid+'" ':'')+'data-pf="amount" value="'+esc(p?numStr(p.amount):'')+'">';
  }
  function extraLines(c){
    var h=payOf(c.id,'extra').map(function(p){
      return '<div class="ln">'+pInp(c,'extra',p,pkey(p),'сумма, €')+dInp(c,'extra',p,pkey(p),'дд.мм.гггг')
        +'<input class="ce nt" type="text" autocomplete="off" placeholder="примечание" data-c="'+c.id+'" data-pk="extra" data-pid="'+pkey(p)+'" data-pf="note" value="'+esc(p.note||'')+'">'
        +'<button type="button" class="lnx" data-delpay="'+pkey(p)+'" data-c="'+c.id+'" title="Удалить платёж" aria-label="Удалить платёж">×</button></div>';
    }).join('');
    return h+'<button type="button" class="lnadd" data-addpay="'+c.id+'">+ платёж / возврат</button>';
  }
  function dText(v){
    if(!v)return '';
    return '<span class="'+(v>0?'debt':(v<0?'owe':''))+'">'+money(v)+'</span>';
  }
  function ivaShown(cid,it){return eff(cid,it)!==0||itVat(cid,it)}
  function ivaTxt(cid,it){var v=itVatSum(cid,it);return v?'+'+money(v):''}
  function vatNote(cid){
    var v=vatOf(cid);if(!v)return '';
    return '<span class="vatn">'+money(r2(sum(cid,'services')+notaryTotal(cid)))+' + IVA '+money(v)+'</span>';
  }
  function flagCell(c,f,label){
    var on=hasRes(c.id);
    return '<label class="resck" title="'+label+'"><input type="checkbox" class="ce" data-c="'+c.id+'" data-flag="'+f+'"'+(on?' checked':'')+' aria-label="'+label+'"></label>';
  }
  var CALC={
    tot:function(c){return '<b>'+money(total(c.id))+'</b>'+vatNote(c.id)},
    nt:function(c){var v=notaryTotal(c.id);return v?money(v):''},
    ap:function(c){var v=afterPre(c.id);return one(c.id,'prepay')?dText(v)+(hasVat(c.id)&&v?'<span class="vatn">с IVA</span>':''):''},
    debt:function(c){var v=debt(c.id);return total(c.id)||paidSum(c.id)?dText(v)+(hasVat(c.id)&&v?'<span class="vatn">с IVA</span>':''):''}
  };
  // у выбранных клиентов автоматически показываем услуги, по которым есть суммы
  function autoKeys(){
    var o={};if(!Object.keys(csel).length)return o;
    var rows=clients.filter(function(c){return csel[c.case_no]});
    secItems('services').concat(secItems('notary')).forEach(function(it){
      if(rows.some(function(c){var a=am(c.id,it.id);return a&&((+a.amount||0)!==0||(+a.qty||0)!==0)}))o[it.id]=1;
    });
    if(rows.some(function(c){return notaryTotal(c.id)!==0}))o.nt=1;
    return o;
  }
  function visItems(sec){
    sec=sec||'services';
    var auto=autoKeys(),all=allFlag(sec);
    return secItems(sec).filter(function(it){return all||sel[it.id]||auto[it.id]});
  }
  function ntDefault(){
    var f=secItems('services').filter(function(x){return /^Стоимость переводов/i.test(x.name)})[0];
    return f?String(f.id):'';
  }
  // услуга, после которой стоит колонка «Нотариальные переводы» (ближайшая видимая слева), null — в начале
  function ntAnchor(its){
    var full=secItems('services'),p=ntPos==null?ntDefault():ntPos,k=-1;
    function ix(v){var r=-1;full.forEach(function(x,i){if(String(x.id)===v)r=i});return r}
    k=ix(p);
    if(p!==''&&k<0){p=ntDefault();k=ix(p)}
    if(p===''||k<0)return null;
    for(var i=k;i>=0;i--)if(its.indexOf(full[i])>=0)return full[i];
    return null;
  }
  function svcColumns(){
    var auto=autoKeys(),its=visItems();
    // колонки услуг и «Нотариальные переводы» показываются только по галочке «Показать колонки услуг»
    var showNt=allOn||!!sel.nt||!!auto.nt;
    var ntAfter=ntAnchor(its);
    var ntCol={id:'nt',h:'Нотариальные\nпереводы',c:'lft ro',f:CALC.nt};
    var cols=[
      {id:'no',h:'№',c:'c-no',f:function(c){return c.case_no+'.'+c.member_no}},
      {id:'nm',h:'Имя и фамилия',c:'c-nm',f:function(c){return esc(nm(c))}},
      {id:'res',h:'Получен\nрезультат',c:'resc',f:function(c){return flagCell(c,'res','Получен результат')}}
    ];
    if(showNt&&!ntAfter)cols.push(ntCol);
    its.forEach(function(it,i){
      cols.push({id:'i'+it.id,h:it.name,c:'lft'+(it.qty_label?' qc':' ac'),f:function(c){return amtCell(c,it)},it:it});
      // «Нотариальные переводы» по умолчанию после «Стоимости переводов» (как в Excel), положение можно менять перетаскиванием
      if(showNt&&it===ntAfter)cols.push(ntCol);
    });
    // порядок как в Excel: BS общая сумма, BT предоплата, BU остаток, BV дата, BW окончательный расчёт, BX дата, BY итог, затем доплаты
    cols.push(
      {id:'tot',h:'Общая сумма\nуслуг в евро',c:'lft ro tot',f:CALC.tot},
      {id:'pre',g:1,h:'Предоплата\nевро',c:'lft',f:function(c){return pInp(c,'prepay',one(c.id,'prepay'))}},
      {id:'ap',h:'"+" нам должны евро\n"−" мы должны',c:'lft ro nw',f:CALC.ap},
      {id:'pred',g:1,h:'Дата\nпредоплаты',c:'dt',f:function(c){return dInp(c,'prepay',one(c.id,'prepay'))}},
      {id:'fin',g:1,h:'Окончательный\nрасчёт',c:'lft',f:function(c){return pInp(c,'final',one(c.id,'final'))}},
      {id:'find',g:1,h:'Дата окончательного\nрасчёта',c:'dt',f:function(c){return dInp(c,'final',one(c.id,'final'))}},
      {id:'debt',h:'Итог\n"+" нам должны евро\n"−" мы должны',c:'lft ro nw',f:CALC.debt},
      {id:'debt_end',skip:1}
    );
    cols.pop();
    // в Excel это безымянные колонки BZ и CA, заполнены у единичных клиентов: скрыты, пока нет ни одной доплаты (или не включена галочка «Показать колонки услуг»)
    var showEx=allOn||!!sel.ex||clients.some(function(c){return payOf(c.id,'extra').length>0});
    if(showEx)cols.push({id:'ex',h:'Доплаты и возвраты\n(возврат со знаком "−")',c:'rl exl',f:extraLines});
    return withLink(cols,'services');
  }
  // колонка-ссылка «открыть клиента с семьёй»: пока клиенты не выбраны; после выбора скрывается
  function withLink(cols,sec){
    cols.forEach(function(k){if(!k.skip&&['no','nm','note','ex','lnk','res'].indexOf(k.id)<0)k.c=(k.c||'')+' eq'});
    if(Object.keys(csel).length)return cols;
    var nt=sec==='notary';
    cols.splice(2,0,{id:'lnk',h:'',c:'lnk',f:function(c){return '<button type="button" class="lnkb" data-open="'+esc(c.case_no)+'" title="'+(nt?'Показать переводы этого клиента и его семьи':'Показать услуги этого клиента и его семьи')+'" aria-label="'+(nt?'Показать переводы клиента':'Показать услуги клиента')+'">'+(nt?'Показать переводы клиента':'Показать услуги клиента')+'</button>'}});
    return cols;
  }
  function notColumns(){
    var cols=[
      {id:'no',h:'№',c:'c-no',f:function(c){return c.case_no+'.'+c.member_no}},
      {id:'nm',h:'Имя и фамилия',c:'c-nm',f:function(c){return esc(nm(c))}},
      {id:'nt',h:'Общая сумма\nпереводов, €',c:'lft ro tot',f:CALC.nt}
    ];
    visItems('notary').forEach(function(it){cols.push({id:'i'+it.id,h:it.name,c:'lft ac',f:function(c){return amtCell(c,it)},it:it})});
    cols.push({id:'note',h:'Примечание',c:'cmt',f:function(c){return '<textarea class="ce" rows="1" data-c="'+c.id+'" data-note="1">'+esc(notes[c.id]||'')+'</textarea>'}});
    return withLink(cols,'notary');
  }
  function paneRefs(sec){return sec==='services'?{pane:'svcPane',tbl:'svcTbl',sum:'svcSum'}:{pane:'notPane',tbl:'notTbl',sum:'notSum'}}
  function summary(sec,rows){
    if(sec==='notary'){
      return 'Всего переводов: <b>'+money(r2(rows.reduce(function(s,c){return s+notaryTotal(c.id)},0)))+' €</b>';
    }
    var t=0,vt=0,paid=0,pos=0,neg=0;
    rows.forEach(function(c){t+=total(c.id);vt+=vatOf(c.id);paid+=paidSum(c.id);var d=debt(c.id);if(d>0)pos+=d;else neg+=d});
    return '<span class="sum2"><span>Услуги: <b>'+money(r2(t))+' €</b></span>'+(vt?'<span>в т.ч. + IVA <b>'+money(r2(vt))+' €</b></span>':'')+'</span> · получено: <b>'+money(r2(paid))+' €</b> · клиенты должны: <b class="crit">'+money(r2(pos))+' €</b>'+(neg?' · мы должны: <b>'+money(r2(-neg))+' €</b>':'');
  }
  function render(){
    var sec=cur,R=paneRefs(sec),tbl=$(R.tbl);if(!tbl)return;
    var rows=rowsOf(),cols=sec==='services'?svcColumns():notColumns();
    var wrap=tbl.parentNode,st=wrap.scrollTop,sl=wrap.scrollLeft;
    $(R.sum).innerHTML=summary(sec,rows);
    var h=headHtml(cols,sec)+'<tbody>';
    if(!rows.length)h+='<tr><td colspan="'+cols.length+'" class="empty">'+(clients.length?(Object.keys(csel).length||cq.trim()?'Никто не найден.':'Нет клиентов с ненулевой суммой. Включите «Показать всех клиентов».'):'В «Данных клиентов» пока нет клиентов.')+'</td></tr>';
    // семья (один номер дела, больше одного человека) — тот же оттенок, что в «Данных клиентов» и «Подачах в процессе»
    var famN={};
    clients.forEach(function(c){famN[c.case_no]=(famN[c.case_no]||0)+1});
    rows.forEach(function(c){
      var fc=(famN[c.case_no]>1?' fam':'')+(sec==='services'&&hasRes(c.id)?' res':'');
      h+='<tr class="row'+fc+'" data-id="'+c.id+'">'+cols.map(function(k){return '<td class="'+(k.c||'')+'" data-col="'+k.id+'">'+k.f(c)+'</td>'}).join('')+'</tr>';
    });
    tbl.innerHTML=h+'</tbody>';
    autosize(tbl);
    stickHead(tbl);
    wrap.scrollTop=st;wrap.scrollLeft=sl;
  }
  /* Шапка как в Excel: название, код услуги, цена, подпись количества. Администратор правит их прямо в шапке. */
  function hInp(it,f,val,cls,ph){
    var v=val==null?'':String(val);
    if(!isAdmin)return '<span class="hv">'+esc(v)+'</span>';
    // название и подпись количества — многострочные поля: длинный текст переносится, а не обрезается
    if(f==='name'||f==='qty_label')return '<textarea class="ce hd '+cls+'" rows="1" data-hi="'+it.id+'" data-hf="'+f+'" aria-label="'+esc(ph)+'">'+esc(v)+'</textarea>';
    return '<input class="ce hd '+cls+'" type="text" autocomplete="off" data-hi="'+it.id+'" data-hf="'+f+'" aria-label="'+esc(ph)+'" value="'+esc(v)+'">';
  }
  function headHtml(cols,sec){
    var svc=sec==='services',n=svc?4:1;
    var labels=svc?['','Код','Цена, €','Подпись количества']:[''];
    var h='<thead>';
    for(var r=0;r<n;r++){
      h+='<tr class="hr'+r+'">';
      cols.forEach(function(c,ci){
        if(!c.it){
          if(c.id==='nt'&&svc){
            if(r===0)h+='<th class="'+(c.c||'')+' hc nth" rowspan="'+n+'" data-hid="nt"><span class="hdrag" draggable="true" data-drag="nt" title="Перетащите, чтобы переставить колонку" aria-label="Переставить колонку">⋯⋯</span><a href="#" class="hlink" data-gonot="1" title="Открыть вкладку «Нотариальные переводы»">Нотариальные переводы</a></th>';
          }
          else if(c.id==='nm')h+='<th class="'+(c.c||'')+(r?' hl':'')+'">'+(r?esc(labels[r]).replace('Подпись количества','Подпись<br>количества'):esc(c.h))+'</th>';
          else if(r===0)h+='<th class="'+(c.c||'')+'" rowspan="'+n+'">'+esc(c.h).replace(/\n/g,'<br>')+'</th>';
          return;
        }
        var it=c.it,cell;
        if(r===0)cell=(isAdmin?'<span class="hdrag" draggable="true" data-drag="'+it.id+'" title="Перетащите, чтобы переставить колонку" aria-label="Переставить колонку">⋯⋯</span>':'')+hInp(it,'name',it.name,'nm','Название')+(isAdmin?'<button type="button" class="hdel" data-hdel="'+it.id+'" title="Удалить колонку" aria-label="Удалить колонку">×</button>':'');
        else if(r===1)cell=hInp(it,'code',it.code,'sm','Код');
        else if(r===2)cell=hInp(it,'price',it.price==null?'':numStr(it.price),'sm','Цена');
        else cell=it.qty_label||isAdmin?hInp(it,'qty_label',it.qty_label,'sm','Подпись количества'):'';
        h+='<th class="'+(c.c||'')+' hc" data-hid="'+it.id+'">'+cell+'</th>';
      });
      if(r===0&&isAdmin)h+='<th class="hadd" rowspan="'+n+'"><button type="button" class="btn small" data-hadd="'+sec+'">+ Новая услуга</button></th>';
      h+='</tr>';
    }
    return h+'</thead>';
  }
  // строки шапки липнут друг под другом: смещение считаем по реальной высоте
  function stickHead(tbl){
    var top=0;
    Array.prototype.forEach.call(tbl.querySelectorAll('thead tr'),function(tr){
      Array.prototype.forEach.call(tr.children,function(th){th.style.top=top+'px'});
      top+=tr.getBoundingClientRect().height;
    });
  }
  function autosize(root){
    Array.prototype.forEach.call(root.querySelectorAll('textarea.ce'),function(t){t.style.height='auto';t.style.height=Math.max(26,t.scrollHeight+2)+'px'});
  }
  // после правки пересчитываем только эту строку и итоги сверху: колонки и порядок не прыгают
  function refreshRow(cid){
    var tr=document.querySelector('#'+paneRefs(cur).tbl+' tr.row[data-id="'+cid+'"]');
    if(tr){
      var c=clients.filter(function(x){return x.id===cid})[0];
      if(cur==='services')tr.classList.toggle('res',hasRes(cid));
      Object.keys(CALC).forEach(function(k){var td=tr.querySelector('td[data-col="'+k+'"]');if(td&&c)td.innerHTML=CALC[k](c)});
      secItems(cur).forEach(function(it){
        if(!it.qty_label)return;
        var inp=tr.querySelector('input[data-i="'+it.id+'"][data-f="amount"]');
        if(!inp||inp===document.activeElement)return;
        var a=am(cid,it.id)||{},auto=isAuto(cid,it);
        inp.value=auto?numStr(eff(cid,it)):numStr(a.amount);inp.classList.toggle('auto',auto);
      });
      Array.prototype.forEach.call(tr.querySelectorAll('[data-ivaln]'),function(ln){
        var it=items.filter(function(x){return x.id===+ln.getAttribute('data-ivaln')})[0];if(!it)return;
        ln.classList.toggle('off',!ivaShown(cid,it));
        var sp=ln.querySelector('[data-ivax]');if(sp)sp.textContent=ivaTxt(cid,it);
      });
    }
    $(paneRefs(cur).sum).innerHTML=summary(cur,rowsOf());
  }

  /* ---------- черновик и сохранение ----------
     Правки копятся в памяти. В базу они уходят только по кнопке «Сохранить» внизу, «Отмена» возвращает всё как было
     (так же, как на вкладке «Подачи в процессе»). */
  function nn(v){return v==null||v===''?null:+v}
  function snap(){
    var o={items:{},am:{},pays:{},notes:{},flags:{}};
    items.forEach(function(i){o.items[i.id]={section:i.section,name:i.name,code:i.code||null,price:nn(i.price),qty_label:i.qty_label||null,sort_order:i.sort_order}});
    Object.keys(amounts).forEach(function(c){Object.keys(amounts[c]).forEach(function(i){var a=amounts[c][i];if(nn(a.qty)!=null||nn(a.amount)!=null)o.am[c+':'+i]={client_id:+c,item_id:+i,qty:nn(a.qty),amount:nn(a.amount),vat:!!a.vat}})});
    Object.keys(pays).forEach(function(c){pays[c].forEach(function(p){if(p.kind==='extra'&&nn(p.amount)==null&&!p.paid_on&&!p.note)return;o.pays[pkey(p)]={client_id:+c,kind:p.kind,amount:nn(p.amount),paid_on:p.paid_on||null,note:p.note||null}})});
    Object.keys(notes).forEach(function(c){if(notes[c])o.notes[c]=notes[c]});
    Object.keys(flags).forEach(function(c){var f=flags[c];if(f.res)o.flags[c]={res:true}});
    return o;
  }
  function takeOrig(){orig=JSON.parse(JSON.stringify(snap()))}
  function isDirty(){return !!orig&&JSON.stringify(snap())!==JSON.stringify(orig)}
  function updateBar(){
    var d=isDirty();
    ['svcBar','notBar'].forEach(function(id){var e=$(id);if(e)e.hidden=!d});
  }
  function load0(quiet){loaded=false;loading=false;loadP=null;return load(quiet).then(takeOrig)}
  function chk(r){if(r&&r.error)throw r.error;return r}
  function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
  function saveAll(){
    if(saving||!isDirty())return;
    saving=true;['svcBarSave','notBarSave'].forEach(function(id){$(id).disabled=true});
    var chain=Promise.resolve(),done=0,o=orig,idMap={};
    var cur0=snap();
    // 1. колонки: удалённые, изменённые, новые
    Object.keys(o.items).forEach(function(id){
      if(!cur0.items[id]){done++;chain=chain.then(function(){return sb.from('price_items').delete().eq('id',+id).then(chk)})}
      else if(!same(cur0.items[id],o.items[id])){
        done++;chain=chain.then(function(){var u=Object.assign({},cur0.items[id]);delete u.section;return sb.from('price_items').update(u).eq('id',+id).then(chk)});
      }
    });
    items.filter(function(i){return i.id<0}).forEach(function(it){
      done++;
      chain=chain.then(function(){
        var u=Object.assign({},cur0.items[it.id]);
        return sb.from('price_items').insert(u).select('id').single().then(function(r){chk(r);idMap[it.id]=r.data.id});
      });
    });
    // 2. новые колонки получили настоящие номера: переносим на них суммы
    chain=chain.then(function(){
      Object.keys(idMap).forEach(function(t){
        items.forEach(function(i){if(i.id===+t)i.id=idMap[t]});
        if(sel[t]){sel[idMap[t]]=true;delete sel[t];saveSel()}
        Object.keys(amounts).forEach(function(c){if(amounts[c][t]){amounts[c][idMap[t]]=amounts[c][t];amounts[c][idMap[t]].item_id=idMap[t];delete amounts[c][t]}});
      });
    });
    // 3. суммы
    chain=chain.then(function(){
      var cur=snap(),up=[],del=[];
      Object.keys(cur.am).forEach(function(k){if(!same(cur.am[k],o.am[k]))up.push(cur.am[k])});
      Object.keys(o.am).forEach(function(k){if(!cur.am[k]&&cur.items[o.am[k].item_id])del.push(o.am[k])});
      var c2=Promise.resolve();
      if(up.length){done+=up.length;c2=c2.then(function(){return sb.from('client_amounts').upsert(up).then(chk)})}
      del.forEach(function(d){done++;c2=c2.then(function(){return sb.from('client_amounts').delete().eq('client_id',d.client_id).eq('item_id',d.item_id).then(chk)})});
      // 4. платежи
      var ins=[],gone=[];
      Object.keys(cur.pays).forEach(function(k){
        var n=cur.pays[k];
        if(!o.pays[k])ins.push(n);
        else if(!same(n,o.pays[k]))c2=c2.then(function(){done++;return sb.from('client_payments').update(n).eq('id',+k).then(chk)});
      });
      Object.keys(o.pays).forEach(function(k){if(!cur.pays[k])gone.push(+k)});
      if(ins.length)c2=c2.then(function(){done+=ins.length;return sb.from('client_payments').insert(ins).then(chk)});
      if(gone.length)c2=c2.then(function(){done+=gone.length;return sb.from('client_payments').delete().in('id',gone).then(chk)});
      // 5. примечания и галочка «Получен результат» (одна строка client_billing на клиента)
      var ids={},NF={res:false};
      Object.keys(cur.notes).concat(Object.keys(o.notes),Object.keys(cur.flags),Object.keys(o.flags)).forEach(function(c){ids[c]=1});
      Object.keys(ids).forEach(function(c){
        var fn=cur.flags[c]||NF,fo=o.flags[c]||NF;
        if((cur.notes[c]||null)!==(o.notes[c]||null)||!same(fn,fo))c2=c2.then(function(){done++;return sb.from('client_billing').upsert({client_id:+c,notary_note:cur.notes[c]||null,result_received:!!fn.res}).then(chk)});
      });
      return c2;
    });
    chain.then(function(){
      return load0().then(function(){render();updateBar();toast('Сохранено')});
    },function(err){
      toast('Ошибка, часть изменений не сохранена: '+(err&&err.message||err));
    }).then(function(){saving=false;['svcBarSave','notBarSave'].forEach(function(id){$(id).disabled=false});updateBar()});
  }
  function cancelAll(){
    if(!isDirty())return;
    load0().then(function(){render();updateBar();toast('Изменения отменены')});
  }

  function saveAmount(el){
    var cid=+el.getAttribute('data-c'),iid=+el.getAttribute('data-i'),f=el.getAttribute('data-f');
    var it=items.filter(function(x){return x.id===iid})[0],p=parseMoney(el.value);
    if(p.err){el.classList.add('bad');toast('Введите число');return}
    el.classList.remove('bad');
    var a=am(cid,iid),prev=a?{qty:a.qty,amount:a.amount}:{qty:null,amount:null},next={qty:prev.qty,amount:prev.amount};
    if(a&&a.qty==null&&a.amount==null)prev={qty:undefined,amount:undefined}; // запись есть только ради галочки IVA
    if(f==='qty')next.qty=p.v;
    else{
      // сумма, совпавшая с расчётной «кол-во × цена», остаётся расчётной
      if(a&&p.v!=null&&isAuto(cid,it)&&p.v===eff(cid,it)){el.value=numStr(p.v);return}
      next.amount=p.v;
    }
    el.value=numStr(p.v);
    if(next.qty===prev.qty&&next.amount===prev.amount)return;
    (amounts[cid]=amounts[cid]||{})[iid]=a=a||{client_id:cid,item_id:iid};
    a.qty=next.qty;a.amount=next.amount;
    if(a.qty==null&&a.amount==null&&!a.vat)delete amounts[cid][iid];
    refreshRow(cid);updateBar();
  }
  function savePay(el){
    var cid=+el.getAttribute('data-c'),kind=el.getAttribute('data-pk'),f=el.getAttribute('data-pf'),pid=el.getAttribute('data-pid');
    var list=pays[cid]=pays[cid]||[],p=pid!=null?list.filter(function(x){return pkey(x)===pid})[0]:one(cid,kind),v;
    if(f==='amount'){var m=parseMoney(el.value);if(m.err){el.classList.add('bad');toast('Введите число');return}v=m.v;el.value=numStr(v)}
    else if(f==='paid_on'){
      var s=el.value.trim();
      if(!s)v=null;else{v=ruToIso(s);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
    }else v=el.value.trim()||null;
    el.classList.remove('bad');
    if(!p){
      if(v==null)return;
      p={id:null,_k:'n'+(++seq),client_id:cid,kind:kind,amount:null,paid_on:null,note:null};list.push(p);
    }
    if(p[f]===v)return;
    p[f]=v;
    // предоплата и окончательный расчёт без суммы и даты исчезают; доплаты остаются, пока их не удалят крестиком
    if(kind!=='extra'&&p.amount==null&&!p.paid_on)list.splice(list.indexOf(p),1);
    refreshRow(cid);updateBar();
  }
  function saveFlag(el){
    var cid=+el.getAttribute('data-c'),f=el.getAttribute('data-flag');
    var x=flags[cid]=flags[cid]||{res:false};
    x[f]=el.checked;
    refreshRow(cid);updateBar();
  }
  function saveVat(el){
    var cid=+el.getAttribute('data-c'),iid=+el.getAttribute('data-i');
    var a=am(cid,iid);
    if(!a){a=(amounts[cid]=amounts[cid]||{})[iid]={client_id:cid,item_id:iid,qty:null,amount:null}}
    a.vat=el.checked;
    refreshRow(cid);updateBar();
  }
  function saveNote(el){
    var cid=+el.getAttribute('data-c'),v=el.value.trim();
    if((notes[cid]||'')===v)return;
    notes[cid]=v;
    autosize(el.parentNode);updateBar();
  }
  function addPay(cid){
    (pays[cid]=pays[cid]||[]).push({id:null,_k:'n'+(++seq),client_id:cid,kind:'extra',amount:null,paid_on:null,note:null});
    render();updateBar();
    var l=document.querySelectorAll('#svcTbl tr[data-id="'+cid+'"] input[data-pk="extra"][data-pf="amount"]');if(l.length)l[l.length-1].focus();
  }
  function delPay(cid,key){
    pays[cid]=(pays[cid]||[]).filter(function(p){return pkey(p)!==key});
    render();updateBar();
  }

  /* ---------- правка шапки: название, код, цена, подпись количества (только администратор) ---------- */
  function headChange(el){
    if(!isAdmin)return;
    var id=+el.getAttribute('data-hi'),f=el.getAttribute('data-hf');
    var it=items.filter(function(x){return x.id===id})[0],v=el.value.trim().replace(/\s+/g,' ');
    if(!it)return;
    if(f==='price'){var m=parseMoney(v);if(m.err){el.classList.add('bad');toast('Введите число');return}v=m.v}
    else if(f==='name'){if(!v){el.value=it.name;toast('Название не может быть пустым');return}}
    else v=v||null;
    if(it[f]===v)return;
    it[f]=v;
    render();updateBar();
  }
  var dragId=null;
  function clearDrop(tbl){Array.prototype.forEach.call(tbl.querySelectorAll('th.dropL,th.dropR,th.dragging'),function(t){t.classList.remove('dropL','dropR','dragging')})}
  function moveCol(fromId,toId,after){
    var list=secItems(cur),from=list.filter(function(i){return i.id===fromId})[0];
    if(!from||fromId===toId)return;
    list=list.filter(function(i){return i!==from});
    var ti=-1;list.forEach(function(i,k){if(i.id===toId)ti=k});
    if(toId==null){ti=0;after=false}
    if(ti<0)return;
    list.splice(ti+(after?1:0),0,from);
    list.forEach(function(i,k){i.sort_order=k+1});
    render();updateBar();
  }
  function setupDrag(tbl){
    var wrap=tbl.parentNode;
    tbl.addEventListener('dragstart',function(e){
      var h=e.target.closest&&e.target.closest('[data-drag]');if(!h||(!isAdmin&&h.getAttribute('data-drag')!=='nt')){return}
      dragId=h.getAttribute('data-drag');if(dragId!=='nt')dragId=+dragId;
      try{e.dataTransfer.setData('text/plain',String(dragId));e.dataTransfer.effectAllowed='move'}catch(_){}
      Array.prototype.forEach.call(tbl.querySelectorAll('th[data-hid="'+dragId+'"]'),function(t){t.classList.add('dragging')});
    });
    tbl.addEventListener('dragover',function(e){
      if(dragId==null)return;
      var th=e.target.closest&&e.target.closest('th[data-hid]');
      var r=wrap.getBoundingClientRect();
      if(e.clientX>r.right-60)wrap.scrollLeft+=18;else if(e.clientX<r.left+60)wrap.scrollLeft-=18;
      if(!th)return;
      var id=th.getAttribute('data-hid');if(id===String(dragId))return;if(dragId!=='nt'&&!isAdmin)return;
      e.preventDefault();
      var b=th.getBoundingClientRect(),after=e.clientX>b.left+b.width/2;
      Array.prototype.forEach.call(tbl.querySelectorAll('th.dropL,th.dropR'),function(t){t.classList.remove('dropL','dropR')});
      Array.prototype.forEach.call(tbl.querySelectorAll('th[data-hid="'+id+'"]'),function(t){t.classList.add(after?'dropR':'dropL')});
    });
    tbl.addEventListener('drop',function(e){
      if(dragId==null)return;
      var th=e.target.closest&&e.target.closest('th[data-hid]');if(!th)return;
      e.preventDefault();
      var after=th.classList.contains('dropR'),from=dragId,tid=th.getAttribute('data-hid');dragId=null;
      if(from==='nt'){
        if(tid==='nt')return;
        var full=secItems(cur),ti=-1;full.forEach(function(x,i){if(String(x.id)===tid)ti=i});
        if(after)setNtPos(tid);else setNtPos(ti>0?String(full[ti-1].id):'');
        clearDrop(tbl);render();return;
      }
      if(tid==='nt'){
        var vi=visItems(),A=ntAnchor(vi);
        if(A&&A.id===from){
          if(after){var k=vi.indexOf(A);setNtPos(k>0?String(vi[k-1].id):'')}
          clearDrop(tbl);render();return;
        }
        setNtPos(after?(A?String(A.id):''):String(from));
        moveCol(from,A?A.id:null,true);
        return;
      }
      moveCol(from,+tid,after);
    });
    tbl.addEventListener('dragend',function(){dragId=null;clearDrop(tbl)});
  }
  function colAdd(sec){
    var mx=secItems(sec).reduce(function(m,i){return Math.max(m,i.sort_order)},0);
    items.push({id:--tmpItem,section:sec,code:null,name:'Новая услуга',price:null,qty_label:null,sort_order:mx+1});
    sel[items[items.length-1].id]=true;saveSel();render();renderFilter();updateBar();
    var l=document.querySelectorAll('#'+paneRefs(sec).tbl+' [data-hf="name"]');
    if(l.length){var e=l[l.length-1];e.focus();e.select();e.scrollIntoView({block:'nearest',inline:'end'})}
  }
  function colDel(id){
    var it=items.filter(function(x){return x.id===id})[0];if(!it)return;
    var n=clients.filter(function(c){var a=am(c.id,id);return a&&(a.amount!=null||a.qty!=null)}).length;
    if(!window.confirm('Удалить колонку «'+it.name+'»?'+(n?' Суммы у клиентов ('+n+') по этой колонке тоже удалятся после сохранения.':'')))return;
    items=items.filter(function(x){return x.id!==id});
    clients.forEach(function(c){if(amounts[c.id])delete amounts[c.id][id]});
    render();updateBar();
  }

  /* ---------- панели и события ---------- */
  /* ---------- фильтр «какие услуги показывать» ---------- */
  function filterEntries(sec){
    var e=secItems(sec).map(function(it){
      var n=clients.filter(function(c){var a=am(c.id,it.id);return a&&((+a.amount||0)!==0||(+a.qty||0)!==0)}).length;
      return {k:String(it.id),name:it.name,code:it.code,n:n};
    });
    if(sec==='services'){
      e.push({k:'nt',name:'Нотариальные переводы (сумма)',n:clients.filter(function(c){return notaryTotal(c.id)!==0}).length});
      e.push({k:'ex',name:'Доплаты и возвраты',n:clients.filter(function(c){return payOf(c.id,'extra').length>0}).length});
    }
    return e;
  }
  function pfxOf(sec){return sec==='services'?'svc':'not'}
  function renderFilter(){renderFilterOf('services');renderFilterOf('notary')}
  function renderFilterOf(sec){
    var P=pfxOf(sec),svc=sec==='services',word=svc?'Услуги':'Переводы';
    var btn=$(P+'FilterBtn'),pop=$(P+'Filter');if(!btn||!pop)return;
    var all=filterEntries(sec),q=fqs[sec].trim().toLowerCase();
    var list=all.filter(function(e){return !q||LK.has(e.name+' '+(e.code||''),q)});
    var auto=autoKeys(),on=allFlag(sec);
    btn.textContent=word+': '+(on?'все':all.filter(function(e){return sel[e.k]||auto[e.k]}).length+' из '+all.length)+' ▾';
    var ac=$(P+'All');if(ac)ac.checked=on;
    var h='<input class="inl" type="search" id="'+P+'FilterQ" placeholder="'+(svc?'Найти услугу':'Найти перевод')+'" autocomplete="off" value="'+esc(fqs[sec])+'">'
      +'<div class="fltact"><button type="button" class="btn small ghost" data-fa="used">С суммами</button><button type="button" class="btn small ghost" data-fa="all">Все'+(q?' найденные':'')+'</button><button type="button" class="btn small ghost" data-fa="none">Снять'+(q?' найденные':' все')+'</button></div>'
      +'<div class="fltlist">';
    list.forEach(function(e){
      h+='<label class="fltrow"><input type="checkbox" data-fk="'+esc(e.k)+'"'+(sel[e.k]?' checked':'')+'><span class="fn">'+esc(e.name)+(e.code?' <i>'+esc(e.code)+'</i>':'')+(auto[e.k]&&!sel[e.k]&&!on?' <i>· у выбранных клиентов</i>':'')+'</span><span class="fc">'+(e.n||'')+'</span></label>';
    });
    if(!list.length)h+='<div class="hint">Ничего не найдено</div>';
    pop.innerHTML=h+'</div>';
    var inp=$(P+'FilterQ');
    inp.addEventListener('input',function(){fqs[sec]=this.value;var p=this.selectionStart;renderFilterOf(sec);var n=$(P+'FilterQ');n.focus();try{n.setSelectionRange(p,p)}catch(_){}});
  }
  function filterAct(sec,a){
    var q=fqs[sec].trim().toLowerCase(),all=filterEntries(sec);
    all.forEach(function(e){
      var hit=!q||LK.has(e.name+' '+(e.code||''),q);
      if(a==='used'){if(e.n>0)sel[e.k]=true;else delete sel[e.k]}
      else if(hit){if(a==='all')sel[e.k]=true;else delete sel[e.k]}
    });
    saveSel();renderFilter();render();
  }
  function closeFilter(){Array.prototype.forEach.call(document.querySelectorAll('.fltpop'),function(p){p.hidden=true})}

  /* ---------- фильтр по клиентам: номер, имя, фамилия; семья выбирается целиком ---------- */
  function famOf(case_no){return clients.filter(function(c){return c.case_no===case_no})}
  function cliShown(){
    var q=cq.trim().toUpperCase();
    if(!q)return clients;
    var cases={};
    clients.forEach(function(c){if(LK.has(nm(c),q)||(c.case_no+'.'+c.member_no).indexOf(q)>=0||String(c.case_no)===q)cases[c.case_no]=1});
    // показываем семью целиком, если совпал хотя бы один её член
    return clients.filter(function(c){return cases[c.case_no]});
  }
  function syncCli(){
    var n=clients.filter(function(c){return csel[c.case_no]}).length;
    ['svc','not'].forEach(function(p){
      var i=$(p+'CliQ');if(!i)return;
      if(i.value!==cq)i.value=cq;
      i.placeholder=n?'Выбрано клиентов: '+n+' (нажмите, чтобы изменить)':'Клиенты: имя, фамилия, номер';
      i.classList.toggle('has',n>0);
      var bk=$(p+'Back');if(bk)bk.hidden=!n;
      var ac=$(p+'AllCli');if(ac)ac.checked=!!allCli[p==='svc'?'services':'notary'];
      if(p==='not'){var sh=n?'':'none',w1=$('notAllWrap'),w2=$('notFilterWrap');if(w1)w1.style.display=sh;if(w2)w2.style.display=sh}
    });
    return n;
  }
  function renderClientFilter(pfx){
    var pop=$(pfx+'Cli');if(!pop)return;
    syncCli();
    var list=cliShown();
    var h='<div class="fltact"><button type="button" class="btn small ghost" data-ca="found">Выбрать'+(cq.trim()?' найденных':' всех')+'</button><button type="button" class="btn small ghost" data-ca="clear">Снять выбор</button></div>'
      +'<div class="hint" style="margin:0 0 6px">Выбор одного члена семьи выбирает всю семью. У выбранных автоматически показываются услуги с суммами.</div><div class="fltlist">';
    list.forEach(function(c){
      h+='<label class="fltrow'+(c.member_no>0?' fam':'')+'"><input type="checkbox" data-cc="'+c.case_no+'"'+(csel[c.case_no]?' checked':'')+'><span class="fn"><i class="cn">'+c.case_no+'.'+c.member_no+'</i> '+esc(nm(c))+'</span></label>';
    });
    if(!list.length)h+='<div class="hint">Никого не найдено</div>';
    pop.innerHTML=h+'</div>';
  }
  function openCli(pfx){closeFilter();$(pfx+'Cli').hidden=false;renderClientFilter(pfx)}
  function setupClientFilter(pfx){
    var inp=$(pfx+'CliQ'),pop=$(pfx+'Cli');
    inp.addEventListener('click',function(e){e.stopPropagation();if(pop.hidden)openCli(pfx)});
    inp.addEventListener('focus',function(){if(pop.hidden)openCli(pfx)});
    inp.addEventListener('input',function(){cq=this.value;if(pop.hidden)openCli(pfx);else renderClientFilter(pfx);render()});
    pop.addEventListener('click',function(e){
      e.stopPropagation();
      var b=e.target.closest('[data-ca]');if(!b)return;
      if(b.getAttribute('data-ca')==='clear'){csel={};cq=''}
      else cliShown().forEach(function(c){csel[c.case_no]=true});
      renderClientFilter(pfx);renderFilter();render();
    });
    pop.addEventListener('change',function(e){
      var k=e.target.getAttribute('data-cc');if(k==null)return;
      if(e.target.checked)csel[k]=true;else delete csel[k];
      renderClientFilter(pfx);renderFilter();render();
    });
  }
  function build(sec){
    var R=paneRefs(sec),svc=sec==='services',p=$(R.pane);
    p.innerHTML='<div class="apbar">'
      +'<span class="fltwrap clifld"><input class="inl apq" type="search" id="'+(svc?'svc':'not')+'CliQ" placeholder="Клиенты: имя, фамилия, номер" autocomplete="off"><div class="fltpop" id="'+(svc?'svc':'not')+'Cli" hidden></div></span>'
      +'<button type="button" class="btn small backb" id="'+(svc?'svc':'not')+'Back" hidden>← Все клиенты</button>'
      +'<label class="chk2"><input type="checkbox" id="'+(svc?'svc':'not')+'AllCli"> Показать всех клиентов</label>'
      +'<span class="fltwrap" id="'+(svc?'svc':'not')+'FilterWrap"><button class="btn small ghost" type="button" id="'+(svc?'svc':'not')+'FilterBtn" aria-haspopup="true">'+(svc?'Услуги':'Переводы')+' ▾</button><div class="fltpop" id="'+(svc?'svc':'not')+'Filter" hidden></div></span><label class="chk2" id="'+(svc?'svc':'not')+'AllWrap"><input type="checkbox" id="'+(svc?'svc':'not')+'All"> '+(svc?'Показать все услуги':'Показать все переводы')+'</label>'
      +'<span class="apsum" id="'+R.sum+'"></span></div>'
      +'<div class="apwrap"><table class="aptbl" id="'+R.tbl+'"></table></div>'
      +'<div class="savebar" id="'+(svc?'svcBar':'notBar')+'" role="region" aria-label="Сохранение изменений в таблице" hidden><span class="sbmsg">Есть несохранённые изменения</span>'
      +'<button class="btn ghost" type="button" id="'+(svc?'svcBarCancel':'notBarCancel')+'">Отмена</button><button class="btn" type="button" id="'+(svc?'svcBarSave':'notBarSave')+'">Сохранить</button></div>';
    $(svc?'svcBarSave':'notBarSave').addEventListener('click',saveAll);
    $(svc?'svcBarCancel':'notBarCancel').addEventListener('click',cancelAll);
    var tbl=$(R.tbl);
    setupDrag(tbl);
    setupClientFilter(svc?'svc':'not');
    $(svc?'svcBack':'notBack').addEventListener('click',function(){csel={};cq='';closeFilter();syncCli();renderFilter();render();tbl.parentNode.scrollTop=0});
    var P=svc?'svc':'not';
    $(P+'AllCli').addEventListener('change',function(){allCli[sec]=this.checked;render()});
    $(P+'All').addEventListener('change',function(){if(svc)allOn=this.checked;else allNot=this.checked;saveSel();renderFilter();render()});
    $(P+'FilterBtn').addEventListener('click',function(e){e.stopPropagation();var p=$(P+'Filter'),was=p.hidden;closeFilter();p.hidden=!was;if(was){renderFilterOf(sec);$(P+'FilterQ').focus()}});
    $(P+'Filter').addEventListener('click',function(e){e.stopPropagation();var b=e.target.closest('[data-fa]');if(b)filterAct(sec,b.getAttribute('data-fa'))});
    $(P+'Filter').addEventListener('change',function(e){var k=e.target.getAttribute('data-fk');if(k==null)return;if(e.target.checked)sel[k]=true;else delete sel[k];saveSel();renderFilter();render()});
    if(svc){document.addEventListener('click',closeFilter);document.addEventListener('keydown',function(e){if(e.key==='Escape')closeFilter()})}
    tbl.addEventListener('input',function(e){
      var el=e.target;
      if(el.getAttribute('data-pf')==='paid_on'){var v=maskDate(el.value);if(v!==el.value)el.value=v}
      if(el.tagName==='TEXTAREA'){autosize(el.parentNode);if(el.hasAttribute('data-hf'))stickHead(tbl)}
    });
    tbl.addEventListener('change',function(e){
      var el=e.target;
      if(el.hasAttribute('data-vat'))saveVat(el);
      else if(el.hasAttribute('data-flag'))saveFlag(el);
      else if(el.hasAttribute('data-hf'))headChange(el);
      else if(el.hasAttribute('data-note'))saveNote(el);
      else if(el.hasAttribute('data-pk'))savePay(el);
      else if(el.hasAttribute('data-f'))saveAmount(el);
    });
    tbl.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.target.tagName==='INPUT'||(e.target.tagName==='TEXTAREA'&&e.target.getAttribute('data-hf')==='qty_label'))){e.preventDefault();e.target.blur()}});
    tbl.addEventListener('click',function(e){
      var ga=e.target.closest('a[data-gonot]');
      if(ga){e.preventDefault();var tb=document.getElementById('tabNot');if(tb)tb.click();return}
      var t=e.target.closest('button');if(!t)return;
      if(t.hasAttribute('data-open')){
        csel={};csel[t.getAttribute('data-open')]=true;cq='';
        if(cur==='notary'){allNot=false;secItems('notary').forEach(function(it){delete sel[it.id]});saveSel()}
        closeFilter();syncCli();renderFilter();render();tbl.parentNode.scrollTop=0;
      }
      else if(t.hasAttribute('data-hadd'))colAdd(t.getAttribute('data-hadd'));
      else if(t.hasAttribute('data-hdel'))colDel(+t.getAttribute('data-hdel'));
      else if(t.hasAttribute('data-addpay'))addPay(+t.getAttribute('data-addpay'));
      else if(t.hasAttribute('data-delpay'))delPay(+t.getAttribute('data-c'),t.getAttribute('data-delpay'));
    });
  }
  build('services');build('notary');

  /* ---------- блок на карточке «Данные клиентов»: ссылки на услуги и переводы, долг ---------- */
  function signed(v){return (v>0?'+':'')+money(v)+' €'}
  function infoHtml(cn){
    var fam=clients.filter(function(c){return String(c.case_no)===String(cn)});
    if(!fam.length)return '';
    var vt=r2(fam.reduce(function(s,c){return s+vatOf(c.id)},0));
    var svc=r2(fam.reduce(function(s,c){return s+total(c.id)},0)),nt=r2(fam.reduce(function(s,c){return s+notaryTotal(c.id)},0));
    function lnk(sec,all,text,sumv){
      if(!all&&!sumv)return '<span class="bz">'+text+' (0 €)</span>';
      var vx=sec==='services'&&vt?', в т.ч. + IVA '+money(vt)+' €':'';
      return '<button type="button" class="lnkb" data-bo="'+sec+'"'+(all?' data-all="1"':'')+'>'+text+(all?'':' ('+money(sumv)+' €'+vx+')')+'</button>';
    }
    var h='<div class="bl"><span class="bk">Услуги</span>'+lnk('services',1,'Показать все услуги')+lnk('services',0,'Показать услуги с суммами',svc)+'</div>'
      +'<div class="bl"><span class="bk">Переводы</span>'+lnk('notary',1,'Показать все переводы')+lnk('notary',0,'Показать переводы с суммами',nt)+'</div>';
    var ds=fam.filter(function(c){return (total(c.id)||paidSum(c.id))&&debt(c.id)!==0});
    if(ds.length){
      h+='<div class="bl"><span class="bk">Долг</span>'+ds.map(function(c){
        return '<span class="debt">'+(fam.length>1?'<span class="dn">'+esc(c.case_no+'.'+c.member_no+' '+nm(c))+':</span> ':'')+signed(debt(c.id))+(hasVat(c.id)?' <span class="dn">(с IVA)</span>':'')+'</span>';
      }).join('')+'<span class="bz">«+» нам должны евро, «−» мы должны</span></div>';
    }
    return h;
  }
  function freshInfo(){
    if(loaded&&(isDirty()||Date.now()-lastLoad<20000))return Promise.resolve();
    return load0(true);
  }
  function paintInfo(el,cn){
    if(!el)return;
    el.setAttribute('data-bcase',String(cn));
    if(!el._bound){
      el._bound=true;
      el.addEventListener('click',function(e){
        var b=e.target.closest('[data-bo]');if(!b)return;
        openFor(b.getAttribute('data-bo'),el.getAttribute('data-bcase'),b.hasAttribute('data-all'));
      });
    }
    freshInfo().then(function(){
      if(!loaded||!document.body.contains(el)||el.getAttribute('data-bcase')!==String(cn))return;
      el.innerHTML=infoHtml(cn);
    });
  }
  // открыть вкладку с этим клиентом (семья открывается целиком): all — все колонки, иначе только колонки с суммами
  function openFor(sec,cn,all){
    if(!C.showTab(sec==='services'?'svc':'not'))return;
    csel={};csel[cn]=true;cq='';
    if(sec==='services'){
      allOn=!!all;
      if(!all){secItems('services').forEach(function(it){delete sel[it.id]});delete sel.nt;delete sel.ex}
    }else{
      allNot=!!all;
      if(!all)secItems('notary').forEach(function(it){delete sel[it.id]});
    }
    saveSel();
  }

  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});
  window.BILL={
    show:function(sec){
      cur=sec;cq='';allCli[sec]=false;
      var go=function(){
        renderFilter();syncCli();render();
      };
      // свежие данные при каждом открытии вкладки
      return load0().then(go);
    },
    paint:paintInfo,
    reset:function(){lastLoad=0;loadP=null;items=[];amounts={};pays={};notes={};flags={};clients=[];orig=null;loaded=false;isAdmin=false;['svcTbl','notTbl'].forEach(function(id){$(id).innerHTML=''})},
    isDirty:isDirty,
    _t:{eff:eff,total:total,vatOf:vatOf,debt:debt,afterPre:afterPre,set:function(d){items=d.items;amounts=d.amounts;pays=d.pays;clients=d.clients;flags=d.flags||{}}}
  };
})();
