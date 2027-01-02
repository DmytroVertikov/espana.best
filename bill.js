(function(){
  'use strict';
  /* Вкладки «Услуги» и «Нотариальные переводы» (перенос из Excel «База услуг»).
     «Услуги»: по каждому человеку (записи в «Данных клиентов») блок — строка клиента, под ней его услуги, добавление услуги
     и история оплат (дата, сумма, способ). Прайс услуг (таблица price_items) администратор правит по кнопке «Прайс услуг».
     «Нотариальные переводы»: устроены так же — блок на каждого клиента (строка клиента, под ней его переводы, добавление
     перевода из прайса переводов, примечание). Оплаты и долг ведутся только в «Услугах», туда же уходит итог переводов.
     Суммы лежат в client_amounts, оплаты в client_payments (старые kind prepay/final/extra показываются одной историей).

     Формулы из Excel:
       сумма услуги с количеством (отпечатки, NIE, счёт, цифровая подпись, часы переводов) = кол-во × цена из прайса,
         но если сумму вписали вручную, она главнее (как когда в Excel формулу затирали числом);
       «Нотариальные переводы» в услугах = итог вкладки «Нотариальные переводы» по этому клиенту;
       IVA: у каждой суммы услуги своя галочка «IVA»; если она стоит, к этой сумме добавляется 21% (в нотариальных переводах введённая сумма уже с IVA; из неё вычитается retención 15% от суммы без IVA);
       Общая сумма услуг = все суммы услуг + IVA + нотариальные переводы (количества не суммируются);
       Итог = Общая сумма − все оплаты из истории (возврат клиенту вводится со знаком минус);
       «+» клиент должен нам, «−» мы должны клиенту;
       Нотариальные переводы, итого = сумма по всем видам документов. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};

  var VAT=0.21,RET=0.15; // RET — retención (удержание 15% IRPF) по нотариальным переводам
  var items=[],amounts={},pays={},notes={},clients=[],isAdmin=false,loaded=false,loading=false;
  var cur='services',csel={},cq='',lastLoad=0,loadP=null,loadSeq=0;
  var orig=null,seq=0,tmpItem=0,saving=false,priceMode={services:false,notary:false},draft={},opened={},openCase=null,sortBy='paid'; // «Услуги» при каждой загрузке открываются по последней оплате
  var sortNot='no';
  try{sortNot=localStorage.getItem('bill_sort_not')||'no'}catch(_){}
  var SORTS=[['no','по номеру'],['first','по имени'],['last','по фамилии'],['debt','сначала с долгом'],['total','по сумме услуг'],['paid','по последней оплате']];
  var SORTS_N=[['no','по номеру'],['first','по имени'],['last','по фамилии'],['total','по сумме переводов']];
  function pfx(sec){return sec==='services'?'svc':'not'}
  var METHODS=['Наличные','Банковский перевод','Карта','Bizum','Другое'];
  function pkey(p){return p.id!=null?String(p.id):p._k}

  /* ---------- вычисления ---------- */
  function r2(n){return Math.round(n*100)/100}
  function money(v){
    if(v==null||v===''||isNaN(v))return '';
    var n=r2(+v),d=n%1===0?0:2; // целые без центов, остальные с двумя знаками
    return n.toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
  }
  // в полях и на экране десятичный разделитель — запятая
  function numStr(v){return v==null?'':String(+v).replace('.',',')}
  // принимает любой формат: 1000, 1 000,50, 1.000,50, 1,000.50, 527.42, −50, 100 €
  function parseMoney(s){
    s=String(s==null?'':s).trim().replace(/[\s\u00a0\u202f€]/g,'').replace(/^[−–—]/,'-');
    if(s==='')return {v:null};
    var c=s.lastIndexOf(','),d=s.lastIndexOf('.');
    if(c>=0&&d>=0){
      var dec=Math.max(c,d);
      s=s.slice(0,dec).replace(/[.,]/g,'')+'.'+s.slice(dec+1);
    }else if(c>=0||d>=0){
      var ch=c>=0?',':'.',parts=s.split(ch);
      if(parts.length>2){
        var last=parts.pop();
        s=last.length===3?parts.join('')+last:parts.join('')+'.'+last;
      }else if(ch==='.'&&/^-?[1-9]\d{0,2}\.\d{3}$/.test(s))s=s.replace('.','');// 1.000 — тысяча, как принято в Испании
      else s=s.replace(ch,'.');
    }
    var n=Number(s);
    return isNaN(n)?{err:1}:{v:n};
  }
  function secItems(sec){return items.filter(function(i){return i.section===sec}).sort(function(a,b){return a.sort_order-b.sort_order})}
  function itemById(id){return items.filter(function(x){return x.id===id})[0]}
  function akey(a){return a.id!=null?String(a.id):a._k}
  function rowsAm(cid){return amounts[cid]||[]}
  // первая строка клиента по позиции прайса (в переводах она одна)
  function am(cid,iid){return rowsAm(cid).filter(function(a){return a.item_id===iid})[0]||null}
  function lineByKey(cid,k){return rowsAm(cid).filter(function(a){return akey(a)===k})[0]||null}
  function addLine(cid,o){
    var a=Object.assign({id:null,_k:'a'+(++seq),client_id:cid,item_id:null,name:null,qty:null,amount:null,vat:false,tarifa:null,nocalc:false},o);
    (amounts[cid]=amounts[cid]||[]).push(a);return a;
  }
  function dropLine(cid,a){amounts[cid]=rowsAm(cid).filter(function(x){return x!==a})}
  // услуга вне прайса (item_id пустой, название своё) всегда относится к «Услугам»
  function secOf(a){if(a.item_id==null)return 'services';var it=itemById(a.item_id);return it?it.section:''}
  function isAuto(a){var it=a&&a.item_id!=null&&itemById(a.item_id);return !!(it&&a.amount==null&&a.qty!=null&&it.qty_label&&it.price!=null)}
  // сумма строки: вручную введённая, иначе кол-во × цена
  function eff(a){
    if(!a)return 0;
    if(a.amount!=null)return +a.amount;
    if(isAuto(a))return r2(a.qty*itemById(a.item_id).price);
    return 0;
  }
  function sum(cid,sec){return r2(rowsAm(cid).reduce(function(s,a){return secOf(a)===sec?s+eff(a):s},0))}
  // нотариальные переводы. Сумма строки — «озвученная клиенту» (с IVA 21%); клиент платит её владельцу CRM.
  // Tarifa строки (реальная стоимость без IVA) правится вручную; пока не задана — озвученная сумма / 1,21.
  // IVA 21% и retención 15% считаются от Tarifa; retención удерживает и платит в Agencia Tributaria владелец CRM (заказчик).
  // Пример: Tarifa 45 → IVA 9,45; retención 6,75; исполнителю 47,70. Итоги по клиенту — суммы по строкам.
  // Строки из импорта Excel (nocalc) не рассчитываются, пока Tarifa не введена вручную: их колонки пустые.
  function noCalc(a){return !!a.nocalc&&a.tarifa==null}
  function lnNet(a){return a.tarifa!=null?+a.tarifa:(a.nocalc?0:r2(eff(a)/(1+VAT)))}
  function lnVat(a){return r2(lnNet(a)*VAT)}
  function lnRet(a){return r2(lnNet(a)*RET)}
  function lnToExec(a){return r2(lnNet(a)+lnVat(a)-lnRet(a))}
  // стоимость с IVA: пока тариф не вписан вручную, это ровно сумма клиента (без расхождения в цент)
  function lnClient(a){return a.tarifa!=null?r2(lnNet(a)+lnVat(a)):(a.nocalc?0:eff(a))}
  // наш IVA — из суммы клиента с IVA: база = сумма / 1,21 с округлением до цента (0,5 — вверх), IVA = сумма − база
  function ourIva(g){return r2(g-r2(g/(1+VAT)))}
  function nLines(cid){return svcLines(cid,'notary')}
  function nsum(cid,f){return r2(nLines(cid).reduce(function(s,a){return s+f(a)},0))}
  function notaryGross(cid){return sum(cid,'notary')}
  function notaryNet(cid){return nsum(cid,lnNet)}
  function notaryVat(cid){return nsum(cid,lnVat)}
  function notaryRet(cid){return nsum(cid,lnRet)}
  function notaryToExec(cid){return nsum(cid,lnToExec)}
  function notaryTotal(cid){return notaryGross(cid)}
  function notaryBreak(cid){return '<span>платим исполнителю '+money(notaryToExec(cid))+'</span><span>платим в AEAT '+money(notaryRet(cid))+'</span>'}
  // IVA 21% по отдельной услуге (галочка в ячейке услуги); нотариальные переводы — см. notaryGross
  function itVatSum(a){return a&&a.vat?r2(eff(a)*VAT):0}
  function vatOf(cid){return r2(rowsAm(cid).reduce(function(s,a){return secOf(a)==='services'?s+itVatSum(a):s},0))}
  function hasVat(cid){return vatOf(cid)!==0}
  function total(cid){return r2(sum(cid,'services')+vatOf(cid)+notaryTotal(cid))}
  function paysOf(cid){return pays[cid]||[]}
  function paidSum(cid){return r2(paysOf(cid).reduce(function(s,p){return s+(+p.amount||0)},0))}
  function debt(cid){return r2(total(cid)-paidSum(cid))}

  /* ---------- загрузка ---------- */
  function all(table,cols,key){
    var out=[];
    function page(from){
      var q=sb.from(table).select(cols);if(key)q=q.order(key);
      return q.range(from,from+999).then(function(r){
        if(r.error)throw r.error;
        out=out.concat(r.data||[]);
        return (r.data||[]).length===1000?page(from+1000):out;
      });
    }
    return page(0);
  }
  function load(quiet){
    if(loading&&loadP)return loadP;
    loading=true;var seq=++loadSeq;
    loadP=Promise.all([
      C.getClientLabels(),
      C.getPriceItems(),
      all('client_amounts','id,client_id,item_id,name,qty,amount,vat,tarifa,nocalc,done_on','id'),
      all('client_payments','id,client_id,kind,amount,paid_on,method,note,created_at'),
      all('client_billing','client_id,notary_note')
    ]).then(function(rs){
      if(seq!==loadSeq)return;
      clients=rs[0]||[];items=rs[1]||[];
      amounts={};rs[2].forEach(function(x){(amounts[x.client_id]=amounts[x.client_id]||[]).push(x)});
      pays={};rs[3].sort(function(a,b){return a.id-b.id}).forEach(function(p){(pays[p.client_id]=pays[p.client_id]||[]).push(p)});
      notes={};rs[4].forEach(function(x){notes[x.client_id]=x.notary_note||''});
      isAdmin=!!(window.ACL&&ACL.isAdmin()); // прайс (колонки, цены) меняет только администратор
      loaded=true;lastLoad=Date.now();
    }).catch(function(e){if(seq===loadSeq&&!quiet)toast('Не удалось загрузить данные: '+(e&&e.message||e))}).then(function(){if(seq===loadSeq){loading=false;loadP=null}});
    return loadP;
  }

  /* ---------- вывод ---------- */
  function nm(c){return ((c.first_name||'')+' '+(c.last_name||'')).trim()}
  function rowsOf(){
    // выбраны клиенты галочками: показываем их семьи; иначе строка поиска фильтрует таблицу на лету
    if(Object.keys(csel).length)return clients.filter(function(c){return csel[c.case_no]});
    var q=cq.trim().toUpperCase();
    // поиск ищет среди всех клиентов; без поиска и без галочки остаются только клиенты с ненулевой общей суммой
    if(q)return clients.filter(function(c){return window.CRM.nameHit(nm(c),q)||(c.case_no+'.'+c.member_no).indexOf(q)>=0});
    // семья показывается целиком, если хотя бы у одного её члена сумма не нулевая
    var cases={};
    clients.forEach(function(c){if(cur==='services'?(total(c.id)!==0||paidSum(c.id)!==0):notaryTotal(c.id)!==0)cases[c.case_no]=1});
    return clients.filter(function(c){return cases[c.case_no]});
  }
  // короткая подсказка в пустом поле количества: первое слово подписи, «часов» → «час.»
  function qtyHint(label){
    var w=String(label).split(/\s+/)[0];
    if(/^час(ов|а)?\.?$/i.test(w))w='час.';
    return w.slice(0,6);
  }
  function amtCell(c,it){
    var a=am(c.id,it.id)||{},auto=isAuto(am(c.id,it.id));
    var val=auto?eff(a):a.amount;
    var h='';
    if(it.qty_label)h+='<input class="ce q" type="text" inputmode="decimal" autocomplete="off" data-c="'+c.id+'" data-i="'+it.id+'" data-f="qty" title="'+esc(it.qty_label)+'" placeholder="'+esc(qtyHint(it.qty_label))+'" value="'+esc(numStr(a.qty))+'">';
    h+='<input class="ce mn'+(auto?' auto':'')+'" type="text" inputmode="decimal" autocomplete="off" data-c="'+c.id+'" data-i="'+it.id+'" data-f="amount" value="'+esc(numStr(val))+'">';
    return h;
  }
  function ivaTxt(a){return a.vat?money(r2(eff(a)+itVatSum(a)))+' €':''} // сумма с IVA
  /* ---------- «Услуги»: блок на каждого клиента ---------- */
  function today(){var d=new Date();return ('0'+d.getDate()).slice(-2)+'.'+('0'+(d.getMonth()+1)).slice(-2)+'.'+d.getFullYear()}
  // строки клиента по разделу: услуги (в т.ч. не из прайса) или переводы, в порядке добавления
  function svcLines(cid,sec){
    return rowsAm(cid).filter(function(a){return secOf(a)===(sec||'services')&&(a.item_id==null||a.amount!=null||a.qty!=null)});
  }
  // черновик «добавить услугу / оплату» у каждой вкладки свой
  function drf(cid){var k=cur+cid;return draft[k]=draft[k]||{item:'',name:'',qty:'',amount:'',vat:false,pdate:today(),psum:'',tarifa:'',method:'',note:'',sdate:today()}}
  function totHtml(c){
    var t=total(c.id),p=paidSum(c.id),d=debt(c.id),v=vatOf(c.id);
    // четыре колонки фиксированной ширины, чтобы суммы у всех клиентов стояли друг под другом
    function cell(cls,label,val){return '<span class="'+cls+'"><span>'+label+'</span><b>'+money(val)+' €</b></span>'}
    // разбивка «сумма + IVA» стоит под итогом услуг, внутри того же поля
    var svc='<span class="t-svc"><span>Услуги:</span><span class="tv"><b>'+money(t)+' €</b>'+(v?'<small>'+money(r2(t-v))+' + IVA '+money(v)+'</small>':'')+'</span></span>';
    return svc+cell('t-paid','Оплачено:',p)
      +(d>0?cell('t-st debt','Долг клиента:',d):(d<0?cell('t-st owe','Мы должны:',-d):'<span class="t-st paidok">'+(t||p?'Оплачено полностью':'')+'</span>'));
  }
  function box(l,v,cls,tip){return '<div'+(cls?' class="'+cls+'"':'')+(tip?' title="'+tip+'"':'')+'><span>'+l+'</span><b>'+money(v)+' €</b></div>'}
  // разбивка по одному переводу: Tarifa правится, остальное считается
  function lineNbk(c,a){
    var k=akey(a),auto=isAuto(a),at=' data-c="'+c.id+'" data-k="'+k+'" ';
    function inp(cls,f,val,label){return '<span class="nbi"><input class="ce mn'+cls+'" type="text" inputmode="decimal" autocomplete="off"'+at+f+' aria-label="'+label+'" value="'+esc(val)+'"> €</span>'}
    function cell(cls,label,inner,tip){return '<span class="'+cls+'" title="'+tip+'"><span>'+label+'</span>'+inner+'</span>'}
    function pv(v){return '<b>'+(noCalc(a)?'':money(v)+' €')+'</b>'}
    return '<div class="nbt">'
      +cell('t-n','Тариф<br>без IVA:',inp(a.tarifa==null?' auto':'','data-ltar="1"',noCalc(a)?'':numStr(lnNet(a)),'Тариф без IVA, €'),'Реальная стоимость перевода без IVA. Пусто — считается из суммы, которую платит клиент')
      +cell('t-n','Стоимость<br>с IVA:',pv(lnClient(a)),'Тариф + IVA 21%')
      +cell('t-get','Клиент<br>платит нам:',inp(auto?' auto':'','data-f="amount"',numStr(auto?eff(a):a.amount),'Сколько клиент платит нам, €'),'Сумма с IVA, которую клиент платит нам')
      +cell('t-n','Наш<br>IVA:','<b>'+(a.amount!=null||auto?money(ourIva(eff(a)))+' €':'')+'</b>','IVA 21% внутри суммы, которую платит клиент')+'</div>';
  }
  // итог по клиенту: суммы по всем его переводам — выводится в заголовке карточки
  function notTotHtml(c){
    // без переводов (например, член семьи) — никаких нулей; у строк из импорта пусты только расчётные колонки
    var id=c.id,on=isOpen(c),empty=!nLines(id).length,none=nLines(id).every(noCalc);
    function cell(cls,label,val,tip){return '<span class="'+cls+'" title="'+tip+'"><span>'+label+'</span>'+(empty?'':'<b>'+(none&&cls!=='t-get'?'':money(val)+' €')+'</b>')+'</span>'}
    return cell('t-n','Тариф<br>без IVA:',notaryNet(id),'Сумма тарифов всех переводов')
      +cell('t-n','Стоимость<br>с IVA:',r2(nsum(id,lnClient)),'Тариф + IVA 21%')
      +cell('t-get','Клиент<br>платит нам:',notaryGross(id),'Сумма с IVA, которую клиент платит нам')
      +(empty?'<span class="t-n"><span>Наш<br>IVA:</span></span>':'<span class="t-n" title="IVA 21% внутри всей суммы клиента"><span>Наш<br>IVA:</span><b>'+money(ourIva(notaryGross(id)))+' €</b></span>');
  }
  function nbNote(c){
    return nLines(c.id).length?'<div class="none">Клиент платит нам озвученную сумму (с IVA). Она может быть больше стоимости по тарифу. «Наш IVA» считается из этой суммы.</div>':'';
  }
  function svcLineHtml(c,a){
    var it=a.item_id!=null?itemById(a.item_id):null,auto=isAuto(a),cid=c.id,at=' data-c="'+cid+'" data-k="'+akey(a)+'" ';
    var name=it?esc(it.name)+(it.code?' <i>'+esc(it.code)+'</i>':'')
      :'<input class="ce" type="text" autocomplete="off" aria-label="Название услуги" title="Услуга не из прайса"'+at+'data-f="name" value="'+esc(a.name||'')+'">';
    var qty='<span class="sl-q">'+(it&&it.qty_label?'<input class="ce q" type="text" inputmode="decimal" autocomplete="off"'+at+'data-f="qty" title="'+esc(it.qty_label)+'" aria-label="'+esc(it.qty_label)+'" placeholder="'+esc(qtyHint(it.qty_label))+'" value="'+esc(numStr(a.qty))+'"><small>'+esc(it.qty_label)+'</small>':'')+'</span>';
    var del='<button type="button" class="lnx" data-delsvc="'+akey(a)+'" data-c="'+cid+'" title="Убрать услугу" aria-label="Убрать услугу">×</button>';
    if(cur==='notary')return '<div class="sl nl" data-line="'+akey(a)+'"><span class="sl-n">'+name+'</span>'+qty+'<div class="nbl" data-nl="'+akey(a)+'">'+lineNbk(c,a)+'</div>'+del+'</div>';
    return '<div class="ul" data-line="'+akey(a)+'"><input class="ce dt" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="дд.мм.гггг" aria-label="Дата услуги"'+at+'data-f="done_on" value="'+esc(a.done_on?isoToRu(a.done_on):'')+'"><span class="sl-n">'+name+'</span>'+qty
      +'<span class="sl-s"><input class="ce mn'+(auto?' auto':'')+'" type="text" inputmode="decimal" autocomplete="off" aria-label="Сумма, €"'+at+'data-f="amount" value="'+esc(money(auto?eff(a):a.amount))+'"> €</span>'
      +'<span class="sl-v"><label class="ivack" title="Добавить IVA 21% к этой услуге"><input type="checkbox"'+at+'data-vat="1"'+(a.vat?' checked':'')+'> IVA</label><span class="ivax" data-ivax="'+akey(a)+'">'+ivaTxt(a)+'</span></span>'
      +'<span></span>'+del+'</div>';
  }
  // «озвученная» сумма и Tarifa из черновика нового перевода (пусто — по прайсу / из озвученной суммы)
  function draftGross(d){
    var it=d.item&&d.item!=='own'?itemById(+d.item):null,m=parseMoney(d.amount);
    if(m.v!=null)return m.v;
    if(!it||it.price==null)return null;
    if(it.qty_label){var q=parseMoney(d.qty);return q.v!=null?r2(q.v*it.price):null}
    return +it.price;
  }
  function draftNet(d){var t=parseMoney(d.tarifa);if(t.v!=null)return t.v;var g=draftGross(d);return g==null?null:r2(g/(1+VAT))}
  function dm(v){return v==null?'—':money(v)+' €'}
  function draftVals(d){
    var n=draftNet(d),v=n==null?null:r2(n*VAT),r=n==null?null:r2(n*RET);
    return {g:draftGross(d),n:n,vat:v,ret:r,exec:n==null?null:r2(n+v-r),cli:parseMoney(d.tarifa).v==null?draftGross(d):(n==null?null:r2(n+v)),
      iva:draftGross(d)==null?null:ourIva(draftGross(d))};
  }
  function addNbk(c){
    var d=drf(c.id),x=draftVals(d),at=' data-c="'+c.id+'" ';
    function cell(cls,label,inner,tip){return '<span class="'+cls+'" title="'+tip+'"><span>'+label+'</span>'+inner+'</span>'}
    function b(g){return '<b data-g="'+g+'">'+dm(x[g])+'</b>'}
    function inp(k,val,ph,label){return '<span class="nbi"><input class="ce mn" type="text" inputmode="decimal" autocomplete="off"'+at+'data-d="'+k+'" aria-label="'+label+'" placeholder="'+esc(ph)+'" value="'+esc(val)+'"> €</span>'}
    return '<div class="nbt">'
      +cell('t-n','Тариф<br>без IVA:',inp('tarifa',d.tarifa,x.n==null?'':numStr(x.n),'Тариф без IVA, €'),'Реальная стоимость перевода без IVA. Пусто — считается из суммы, которую платит клиент')
      +cell('t-n','Стоимость<br>с IVA:',b('cli'),'Тариф + IVA 21%')
      +cell('t-get','Клиент<br>платит нам:',inp('amount',d.amount,x.g==null?'сумма':numStr(x.g),'Сколько клиент платит нам, €'),'Сумма с IVA, которую клиент платит нам')
      +cell('t-n','Наш<br>IVA:',b('iva'),'IVA 21% внутри суммы, которую платит клиент')+'</div>';
  }
  // пересчёт расчётных полей формы без перерисовки (курсор остаётся в поле)
  function updateAddStrip(cid){
    var el=cardOf(cid),box=el&&el.querySelector('.nbl.add');if(!box)return;
    var x=draftVals(drf(cid));
    Array.prototype.forEach.call(box.querySelectorAll('[data-g]'),function(n){n.textContent=dm(x[n.getAttribute('data-g')])});
    var t=box.querySelector('[data-d="tarifa"]'),a=box.querySelector('[data-d="amount"]');
    if(t)t.placeholder=x.n==null?'':numStr(x.n);
    if(a){a.placeholder=x.g==null?'сумма':numStr(x.g);if(document.activeElement!==a)a.value=drf(cid).amount||''}
  }
  // новый перевод сразу в прайс (Справочник); прайс меняет только администратор
  function newTrHtml(c){
    if(!isAdmin)return '';
    var d=drf(c.id),at=' data-c="'+c.id+'" ';
    if(!d.newtr)return '<button type="button" class="newtr-open" data-newtr="1"'+at+'>+ Новый перевод в Справочник</button>';
    return '<span class="newtr"><input class="inl" type="text" autocomplete="off" data-d="trname"'+at+'placeholder="название нового перевода" aria-label="Название нового перевода" value="'+esc(d.trname||'')+'">'
      +'<input class="inl" type="text" inputmode="decimal" autocomplete="off" data-d="trprice"'+at+'placeholder="цена, € (необязательно)" aria-label="Цена нового перевода, €" value="'+esc(d.trprice||'')+'">'
      +'<span><button type="button" class="btn small" data-trsave="1"'+at+'>Добавить в Справочник</button><button type="button" class="btn small ghost" data-newtr="0"'+at+'>Отмена</button></span></span>';
  }
  function saveTr(cid,btn){
    var d=drf(cid),name=String(d.trname||'').trim().replace(/\s+/g,' '),m=parseMoney(d.trprice);
    if(!name){toast('Введите название перевода');return}
    if(m.err){toast('Цена вводится числом');return}
    function pick(id){d.item=String(id);d.newtr=false;d.trname=d.trprice=d.qty=d.amount=d.tarifa='';d.atouched=false;render()}
    var list=secItems('notary'),same=list.filter(function(x){return x.name.trim().toLowerCase()===name.toLowerCase()})[0];
    if(same){pick(same.id);toast('Такой перевод уже есть в Справочнике — он выбран');return}
    var row={section:'notary',name:name,price:m.v,sort_order:list.reduce(function(x,i){return Math.max(x,i.sort_order)},0)+1};
    btn.disabled=true;
    sb.from('price_items').insert(row).select('id,section,code,name,price,qty_label,sort_order').single().then(function(r){
      if(r.error){btn.disabled=false;toast('Не удалось добавить: '+r.error.message);return}
      var it=r.data;items.push(it);
      // позиция уже в базе: она не считается несохранённым изменением
      if(orig)orig.items[it.id]=JSON.parse(JSON.stringify(snap().items[it.id]));
      if(C.clearPriceItemCache)C.clearPriceItemCache();
      pick(it.id);updateBar();toast('Перевод добавлен в Справочник');
    });
  }
  function addSvcHtml(c){
    var notary=cur==='notary',d=drf(c.id),own=!notary&&d.item==='own';
    var it=d.item&&!own?itemById(+d.item):null;
    var opts='<option value="">'+(notary?'Выберите перевод…':'Выберите услугу…')+'</option>'+(notary?'':'<option value="own"'+(own?' selected':'')+'>✎ Своя услуга (нет в прайсе)</option>')+secItems(cur).map(function(x){
      return '<option value="'+x.id+'"'+(String(x.id)===d.item?' selected':'')+'>'+esc(x.name)+(x.price!=null?' — '+money(x.price)+' €':'')+'</option>';
    }).join('');
    var ph='сумма';
    if(it&&it.price!=null){var q=parseMoney(d.qty);ph=it.qty_label?(q.v!=null?money(r2(q.v*it.price)):'сумма'):money(it.price)}
    if(notary)return '<div class="sl add nl"><span class="sl-n"><span class="selw'+(it?'':' ph')+'"><span class="selv">'+(it?esc(it.name):'Выберите перевод…')+'</span><select class="inl" data-d="item" data-c="'+c.id+'" aria-label="Перевод">'+opts+'</select></span>'+newTrHtml(c)+'</span>'
      +'<span class="sl-q">'+(it&&it.qty_label?'<input class="inl" type="text" inputmode="decimal" autocomplete="off" data-d="qty" data-c="'+c.id+'" aria-label="'+esc(it.qty_label)+'" placeholder="'+esc(qtyHint(it.qty_label))+'" value="'+esc(d.qty)+'"><small>'+esc(it.qty_label)+'</small>':'')+'</span>'
      +'<div class="nbl add" data-c="'+c.id+'">'+addNbk(c)+'</div>'
      +'<button type="button" class="btn small" data-addsvc="'+c.id+'">Добавить перевод</button></div>';
    return '<div class="'+(notary?'sl':'ul')+' add">'+(notary?'':'<input class="inl" type="text" inputmode="numeric" maxlength="10" data-d="sdate" data-c="'+c.id+'" aria-label="Дата услуги" placeholder="дд.мм.гггг" value="'+esc(d.sdate)+'">')+'<span class="sl-n"><select class="inl" data-d="item" data-c="'+c.id+'" aria-label="'+(notary?'Перевод':'Услуга')+'">'+opts+'</select>'
      +(own?'<input class="inl" type="text" autocomplete="off" data-d="name" data-c="'+c.id+'" aria-label="Название своей услуги" placeholder="название услуги" value="'+esc(d.name)+'">':'')+'</span>'
      +'<span class="sl-q">'+(it&&it.qty_label?'<input class="inl" type="text" inputmode="decimal" autocomplete="off" data-d="qty" data-c="'+c.id+'" aria-label="'+esc(it.qty_label)+'" placeholder="'+esc(qtyHint(it.qty_label))+'" value="'+esc(d.qty)+'"><small>'+esc(it.qty_label)+'</small>':'')+'</span>'
      +'<span class="sl-s"><input class="inl" type="text" inputmode="decimal" autocomplete="off" data-d="amount" data-c="'+c.id+'" aria-label="Сумма, €" placeholder="'+esc(ph)+'" value="'+esc(d.amount)+'"> €</span>'
      +'<span class="sl-v">'+(notary?'':'<label class="ivack"><input type="checkbox" data-d="vat" data-c="'+c.id+'"'+(d.vat?' checked':'')+'> IVA</label>')+'</span>'+(notary?'':'<span></span>')
      +'<button type="button" class="btn small" data-addsvc="'+c.id+'">'+(notary?'Добавить перевод':'Добавить услугу')+'</button></div>';
  }
  function methodOpts(v,empty){
    var list=v&&METHODS.indexOf(v)<0?METHODS.concat(v):METHODS;
    return '<option value="">'+empty+'</option>'+list.map(function(m){return '<option'+(m===v?' selected':'')+'>'+esc(m)+'</option>'}).join('');
  }
  function methodOpts(v,empty){
    var list=v&&METHODS.indexOf(v)<0?METHODS.concat(v):METHODS;
    return '<option value="">'+empty+'</option>'+list.map(function(m){return '<option'+(m===v?' selected':'')+'>'+esc(m)+'</option>'}).join('');
  }
  function payLineHtml(c,p){
    var at=' data-c="'+c.id+'" data-pid="'+pkey(p)+'" ';
    // пустые «способ» и «примечание» — ссылками, поле открывается по нажатию
    function more(f,label){return '<button type="button" class="lnadd" data-payshow="'+f+'">+ '+label+'</button>'}
    return '<div class="ul pay"><input class="ce dt" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="дд.мм.гггг" aria-label="Дата оплаты"'+at+'data-pf="paid_on" value="'+esc(p.paid_on?isoToRu(p.paid_on):'')+'">'
      +'<span class="ul-pm"><span class="ul-lbl">Оплата</span>'+(p.method?'':more('method','Добавить способ оплаты'))+'<select class="ce"'+(p.method?'':' hidden')+' aria-label="Способ оплаты"'+at+'data-pf="method">'+methodOpts(p.method||'','способ не указан')+'</select>'
      +(p.note?'':more('note','Добавить примечание'))+'<input class="ce nt"'+(p.note?'':' hidden')+' type="text" autocomplete="off" placeholder="примечание" aria-label="Примечание"'+at+'data-pf="note" value="'+esc(p.note||'')+'"></span>'
      +'<span class="pl-s"><input class="ce mn'+(parseMoney(p.amount).v<0?' neg':'')+'" type="text" autocomplete="off" aria-label="Сумма оплаты, €"'+at+'data-pf="amount" value="'+esc(money(p.amount))+'"> €</span>'
      +'<button type="button" class="lnx" data-delpay="'+pkey(p)+'" data-c="'+c.id+'" title="Удалить оплату" aria-label="Удалить оплату">×</button></div>';
  }
  function addPayHtml(c){
    var d=drf(c.id),at=' data-c="'+c.id+'" ';
    return '<div class="ul pay add"><input class="inl" type="text" inputmode="numeric" maxlength="10" data-d="pdate"'+at+'aria-label="Дата новой оплаты" placeholder="дд.мм.гггг" value="'+esc(d.pdate)+'">'
      +'<span class="ul-pm"><select class="inl" data-d="method"'+at+'aria-label="Способ новой оплаты">'+methodOpts(d.method,'способ оплаты…')+'</select>'
      +'<input class="inl" type="text" autocomplete="off" data-d="note"'+at+'aria-label="Примечание к новой оплате" placeholder="примечание" value="'+esc(d.note)+'"></span>'
      +'<span class="pl-s"><input class="inl" type="text" autocomplete="off" data-d="psum"'+at+'aria-label="Сумма новой оплаты" placeholder="оплата" value="'+esc(d.psum)+'"> €</span>'
      +'<button type="button" class="btn small" data-addpay="'+c.id+'">Добавить оплату</button></div>';
  }
  // одна форма добавления: сотрудник выбирает, что вносит — услугу или оплату
  function addHtml(c){
    var pay=drf(c.id).mode==='pay';
    function tab(m,label){var on=(m==='pay')===pay;return '<button type="button" class="'+(on?'on':'')+'" aria-pressed="'+on+'" data-addmode="'+m+'" data-c="'+c.id+'">'+label+'</button>'}
    return '<div class="addbox'+(pay?' pay':'')+'"><div class="ul addhead"><div class="addsw" role="group" aria-label="Что добавить">'+tab('svc','Услуга')+tab('pay','Оплата')+'</div>'+(pay?'<span class="payhint">возврат — сумма с минусом</span>':'')+'</div>'+(pay?addPayHtml(c):addSvcHtml(c))+'</div>';
  }
  // услуги и оплаты одним списком по датам; записи без даты — сверху, в прежнем порядке
  function ledgerHtml(c,lines,nt){
    var all=lines.map(function(a){return {d:a.done_on||'',h:svcLineHtml(c,a)}})
      .concat(paysOf(c.id).map(function(p){return {d:p.paid_on||'',h:payLineHtml(c,p)}}));
    all.sort(function(x,y){return x.d<y.d?-1:x.d>y.d?1:0});
    var h='<div class="csec led"><div class="ul uh"><span>Дата</span><span>Услуга / оплата</span><span></span><span>Сумма</span><span>IVA</span><span>С IVA</span><span>Оплата</span><span></span></div>';

    if(nt)h+='<div class="ul"><span></span><span class="sl-n"><a href="#" class="ntbtn" data-gonot="'+esc(c.case_no)+'" title="Открыть переводы клиента">Нотариальные переводы →</a></span><span></span><span class="sl-s ro">'+money(nt)+' €</span></div>';
    h+=all.map(function(x){return x.h}).join('');
    if(!all.length&&!nt)h+='<div class="none">Услуг и оплат пока нет</div>';
    return h+addHtml(c)+'</div>';
  }
  function cardInner(c){
    var notary=cur==='notary',lines=svcLines(c.id,cur),nt=notaryTotal(c.id),on=isOpen(c);
    var h='<div class="chead'+(notary?' nh':'')+'" data-toggle="'+c.id+'"><button type="button" class="ctgl" aria-expanded="'+on+'" aria-label="'+(on?'Свернуть ':'Развернуть ')+esc(nm(c))+'">'+(on?'▾':'▸')+'</button><span class="cno">'+c.case_no+'.'+c.member_no+'</span><span class="cnm">'+esc(nm(c))+'</span>'
      +(notary?'<span class="ctot nbt'+(on?'':' cl')+'">'+notTotHtml(c)+'</span>':'<span class="ctot">'+totHtml(c)+'</span>')+'</div>';
    if(!on)return h;
    if(notary){
      var back='<a href="#" class="ntbtn" data-gosvc="'+esc(c.case_no)+'" title="Открыть услуги и оплаты клиента">← Услуги клиента</a>';
      return h+'<div class="csec nsec"><div class="nback">'+back+'</div><div class="cttl">Переводы</div>'+lines.map(function(a){return svcLineHtml(c,a)}).join('')
        +(lines.length?'':'<div class="none">Переводов пока нет</div>')+addSvcHtml(c)
        +nbNote(c)
        +'<div class="nfoot"><span class="cttl">Примечание</span><textarea class="ce" rows="1" data-c="'+c.id+'" data-note="1" aria-label="Примечание" placeholder="примечание">'+esc(notes[c.id]||'')+'</textarea>'
        +'<span class="nlink">Оплаты и долг клиента ведутся во вкладке «Услуги»: <a href="#" class="ntbtn" data-gosvc="'+esc(c.case_no)+'" title="Открыть услуги и оплаты клиента">Услуги и оплаты →</a></span></div>'
        +'</div>';
    }
    return h+ledgerHtml(c,lines,nt);
  }
  function cardOf(cid){return document.querySelector('#'+paneRefs(cur).tbl+' .ccard[data-id="'+cid+'"]')}
  function renderCard(cid){
    var el=cardOf(cid),c=clients.filter(function(x){return x.id===cid})[0];
    if(!el||!c)return;
    el.innerHTML=cardInner(c);autosize(el);
    $(paneRefs(cur).sum).innerHTML=summary(cur,rowsOf());
  }
  function priceHtml(sec){
    var nt=sec==='notary';
    var h='<div class="price"><div class="pr prh"><span></span><span>'+(nt?'Название перевода':'Название услуги')+'</span><span>Код</span><span>Цена, €</span><span>Подпись количества</span><span></span></div>';
    secItems(sec).forEach(function(it){
      h+='<div class="pr"><span class="mv"><button type="button" class="lnx" data-mv="-1" data-id="'+it.id+'" title="Выше" aria-label="Поднять выше">↑</button><button type="button" class="lnx" data-mv="1" data-id="'+it.id+'" title="Ниже" aria-label="Опустить ниже">↓</button></span>'
        +hInp(it,'name',it.name,'nm','Название')+hInp(it,'code',it.code,'sm','Код')+hInp(it,'price',it.price==null?'':numStr(it.price),'sm','Цена')+hInp(it,'qty_label',it.qty_label,'sm','Подпись количества')
        +'<button type="button" class="lnx" data-hdel="'+it.id+'" title="Удалить из прайса" aria-label="Удалить из прайса">×</button></div>';
    });
    return h+'<button type="button" class="btn small" data-hadd="'+sec+'">'+(nt?'+ Новый перевод в прайс':'+ Новая услуга в прайс')+'</button></div>';
  }
  function renderCards(sec){
    var R=paneRefs(sec),box=$(R.tbl);if(!box)return;
    var wrap=box.parentNode,st=wrap.scrollTop,rows=rowsOf(),pb=$(pfx(sec)+'Price');
    // прайс переводов ведётся в Справочнике, прайс услуг — здесь
    if(pb){
      pb.hidden=sec==='services'?!isAdmin:!!(window.ACL&&!ACL.can('dict','view'));
      pb.textContent=sec==='services'?(priceMode[sec]?'← К клиентам':'Прайс услуг'):'Прайс переводов — в Справочнике';
    }
    $(R.sum).innerHTML=summary(sec,rows);
    if(priceMode[sec]&&isAdmin){box.innerHTML=priceHtml(sec);autosize(box)}
    else{
      var famN={};clients.forEach(function(c){famN[c.case_no]=(famN[c.case_no]||0)+1});
      box.innerHTML=sortRows(rows).map(function(c){
        return '<article class="ccard'+(famN[c.case_no]>1?' fam':'')+'" data-id="'+c.id+'">'+cardInner(c)+'</article>';
      }).join('')||'<div class="empty">'+(clients.length?(Object.keys(csel).length||cq.trim()?'Никто не найден.':(sec==='services'?'Нет клиентов с услугами или оплатами. Найдите клиента в поиске, чтобы добавить услугу.':'Нет клиентов с переводами. Найдите клиента в поиске, чтобы добавить перевод.')):'В «Данных клиентов» пока нет клиентов.')+'</div>';
      autosize(box);
    }
    wrap.scrollTop=st;
  }
  function addSvc(cid){
    var d=drf(cid),own=d.item==='own',it=d.item&&!own?itemById(+d.item):null;
    if(!it&&!own){toast(cur==='notary'?'Выберите перевод':'Выберите услугу');return}
    var name=own?d.name.trim().replace(/\s+/g,' '):null;
    if(own&&!name){toast('Введите название услуги');return}
    var q=parseMoney(d.qty),m=parseMoney(d.amount),tm=parseMoney(d.tarifa);
    if(q.err||m.err||tm.err||(tm.v!=null&&tm.v<0)){toast('Введите число');return}
    var qty=it&&it.qty_label?q.v:null,sumv=m.v,price=it&&it.price!=null?+it.price:null;
    if(sumv==null&&!(qty!=null&&price!=null)){
      if(price!=null&&!it.qty_label)sumv=price;
      else{toast('Введите сумму');return}
    }
    if(sumv!=null&&qty!=null&&price!=null&&sumv===r2(qty*price))sumv=null;
    var tv=null;
    if(cur==='notary'&&tm.v!=null){
      var gr=sumv!=null?sumv:(qty!=null&&price!=null?r2(qty*price):null);
      tv=gr!=null&&tm.v===r2(gr/(1+VAT))?null:tm.v;
    }
    var day=null;
    if(cur==='services'&&d.sdate.trim()){day=ruToIso(d.sdate.trim());if(!day||!validIso(day)){toast('Дата в формате ДД.ММ.ГГГГ');return}}
    addLine(cid,{done_on:day,item_id:it?it.id:null,name:name,qty:qty,amount:sumv,vat:cur==='services'&&d.vat,tarifa:tv});
    d.item=d.name=d.qty=d.amount=d.tarifa='';d.vat=false;d.atouched=false;d.sdate=today();
    renderCard(cid);updateBar();
  }
  function delSvc(cid,k){
    var a=lineByKey(cid,k);if(a)dropLine(cid,a);
    renderCard(cid);updateBar();
  }
  function setDraft(el){
    var cid=+el.getAttribute('data-c'),k=el.getAttribute('data-d');
    drf(cid)[k]=el.type==='checkbox'?el.checked:el.value;
    if(k==='item'){drf(cid).qty=drf(cid).amount=drf(cid).tarifa='';drf(cid).atouched=false;renderCard(cid);var n=cardOf(cid).querySelector('[data-d="name"],[data-d="qty"],[data-d="amount"]');if(n)n.focus()}
    if(cur==='notary'){
      // «Клиент платит нам» подставляется из «Стоимость с IVA», пока его не правили вручную
      var dd=drf(cid);
      if(k==='amount')dd.atouched=el.value.trim()!=='';
      if(k==='tarifa'&&!dd.atouched){var tt=parseMoney(dd.tarifa);dd.amount=tt.v!=null?numStr(r2(tt.v+r2(tt.v*VAT))):''}
      updateAddStrip(cid);return;
    }
    if(k==='qty'){
      var it=itemById(+drf(cid).item),q=parseMoney(el.value),inp=cardOf(cid).querySelector('[data-d="amount"]');
      if(it&&it.price!=null&&inp)inp.placeholder=q.v!=null?money(r2(q.v*it.price)):'сумма';
    }
  }

  function isOpen(c){return opened[c.id]!=null?opened[c.id]:String(c.case_no)===openCase}
  // сортировка: семья всегда держится вместе; имя берём у главы семьи, долг и сумму — по всей семье
  function sortRows(rows){
    var fams=[],by={},sec=cur,sk=sec==='services'?sortBy:sortNot;
    rows.forEach(function(c){var f=by[c.case_no];if(!f){f=by[c.case_no]=[];fams.push(f)}f.push(c)});
    var key={
      no:function(f){return f[0].case_no},
      first:function(f){return nm(f[0])},
      last:function(f){return ((f[0].last_name||'')+' '+(f[0].first_name||'')).trim()},
      debt:function(f){return f.reduce(function(s,c){return s+debt(c.id)},0)},
      total:function(f){return f.reduce(function(s,c){return s+(sec==='services'?total(c.id):notaryTotal(c.id))},0)},
      paid:function(f){return f.reduce(function(m,c){return paysOf(c.id).reduce(function(x,p){return p.paid_on&&p.paid_on>x?p.paid_on:x},m)},'')}
    }[sk]||function(f){return f[0].case_no};
    var desc=sk==='debt'||sk==='total'||sk==='paid';
    return fams.map(function(f){return {f:f,k:key(f)}}).sort(function(a,b){
      var r=typeof a.k==='string'?a.k.localeCompare(b.k):a.k-b.k;
      return (desc?-r:r)||a.f[0].case_no-b.f[0].case_no;
    }).reduce(function(out,x){return out.concat(x.f)},[]);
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
  function render(){renderCards(cur)}
  /* Шапка как в Excel: название, код услуги, цена, подпись количества. Администратор правит их прямо в шапке. */
  function hInp(it,f,val,cls,ph){
    var v=val==null?'':String(val);
    if(!isAdmin)return '<span class="hv">'+esc(v)+'</span>';
    // название и подпись количества — многострочные поля: длинный текст переносится, а не обрезается
    if(f==='name'||f==='qty_label')return '<textarea class="ce hd '+cls+'" rows="1" data-hi="'+it.id+'" data-hf="'+f+'" aria-label="'+esc(ph)+'">'+esc(v)+'</textarea>';
    return '<input class="ce hd '+cls+'" type="text" autocomplete="off" data-hi="'+it.id+'" data-hf="'+f+'" aria-label="'+esc(ph)+'" value="'+esc(v)+'">';
  }
  function autosize(root){
    Array.prototype.forEach.call(root.querySelectorAll('textarea.ce'),function(t){t.style.height='auto';t.style.height=Math.max(26,t.scrollHeight+2)+'px'});
  }
  // после правки пересчитываем только суммы этого клиента: поля не перерисовываются, курсор не прыгает
  // пересобрать полосу перевода; если курсор стоял в её поле — вернуть его туда же
  function rebuildStrip(c,a,b){
    var ae=document.activeElement,sel=null;
    if(ae&&b.contains(ae))sel=ae.hasAttribute('data-ltar')?'[data-ltar]':'[data-f="amount"]';
    b.innerHTML=lineNbk(c,a);
    if(sel){var n=b.querySelector(sel);if(n){n.focus();try{n.setSelectionRange(n.value.length,n.value.length)}catch(_){}}}
  }
  function refreshRow(cid){
    var c=clients.filter(function(x){return x.id===cid})[0],el=cardOf(cid);
    if(el&&c){
      el.querySelector('.ctot').innerHTML=cur==='services'?totHtml(c):notTotHtml(c);
      if(cur==='notary')svcLines(cid,'notary').forEach(function(a){var b=el.querySelector('.nbl[data-nl="'+akey(a)+'"]');if(b)rebuildStrip(c,a,b)});
      svcLines(cid,cur).forEach(function(a){
        var k=akey(a),sp=el.querySelector('[data-ivax="'+k+'"]');if(sp)sp.textContent=ivaTxt(a);
        var inp=el.querySelector('input[data-k="'+k+'"][data-f="amount"]');
        var it=a.item_id!=null?itemById(a.item_id):null;
        if(!it||!it.qty_label||!inp||inp===document.activeElement)return;
        var auto=isAuto(a);
        inp.value=money(auto?eff(a):a.amount);inp.classList.toggle('auto',auto);
      });
    }
    $(paneRefs(cur).sum).innerHTML=summary(cur,rowsOf());
  }

  /* ---------- черновик и сохранение ----------
     Правки копятся в памяти. В базу они уходят только по кнопке «Сохранить» внизу, «Отмена» возвращает всё как было
     (так же, как на вкладке «Подачи в процессе»). */
  function nn(v){return v==null||v===''?null:+v}
  function snap(){
    var o={items:{},am:{},pays:{},notes:{}};
    items.forEach(function(i){o.items[i.id]={section:i.section,name:i.name,code:i.code||null,price:nn(i.price),qty_label:i.qty_label||null,sort_order:i.sort_order}});
    Object.keys(amounts).forEach(function(c){amounts[c].forEach(function(a){
      if(a.item_id!=null&&nn(a.qty)==null&&nn(a.amount)==null)return;
      o.am[akey(a)]={client_id:+c,item_id:a.item_id,name:a.item_id==null?a.name:null,qty:nn(a.qty),amount:nn(a.amount),vat:!!a.vat,tarifa:a.item_id!=null?nn(a.tarifa):null,nocalc:!!a.nocalc,done_on:a.done_on||null};
    })});
    Object.keys(pays).forEach(function(c){pays[c].forEach(function(p){if(nn(p.amount)==null&&!p.paid_on&&!p.note&&!p.method)return;o.pays[pkey(p)]={client_id:+c,kind:p.kind,amount:nn(p.amount),paid_on:p.paid_on||null,method:p.method||null,note:p.note||null}})});
    Object.keys(notes).forEach(function(c){if(notes[c])o.notes[c]=notes[c]});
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
        Object.keys(amounts).forEach(function(c){amounts[c].forEach(function(a){if(a.item_id===+t)a.item_id=idMap[t]})});
      });
    });
    // 3. суммы и услуги клиентов
    chain=chain.then(function(){
      var cur=snap(),ains=[],agone=[],c2=Promise.resolve();
      Object.keys(cur.am).forEach(function(k){
        var n=cur.am[k];
        if(!o.am[k])ains.push(n);
        else if(!same(n,o.am[k]))c2=c2.then(function(){done++;return sb.from('client_amounts').update(n).eq('id',+k).then(chk)});
      });
      // строки удалённой из прайса позиции база убирает сама
      Object.keys(o.am).forEach(function(k){if(!cur.am[k]&&(o.am[k].item_id==null||cur.items[o.am[k].item_id]))agone.push(+k)});
      if(ains.length)c2=c2.then(function(){done+=ains.length;return sb.from('client_amounts').insert(ains).then(chk)});
      if(agone.length)c2=c2.then(function(){done+=agone.length;return sb.from('client_amounts').delete().in('id',agone).then(chk)});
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
      // 5. примечания (client_billing; отметка «Получен результат» ставится только в «Подачах в процессе»)
      var ids={};
      Object.keys(cur.notes).concat(Object.keys(o.notes)).forEach(function(c){ids[c]=1});
      Object.keys(ids).forEach(function(c){
        if((cur.notes[c]||null)!==(o.notes[c]||null))c2=c2.then(function(){done++;return sb.from('client_billing').upsert({client_id:+c,notary_note:cur.notes[c]||null}).then(chk)});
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
    var cid=+el.getAttribute('data-c'),f=el.getAttribute('data-f'),k=el.getAttribute('data-k');
    // в карточке услуг поле привязано к строке, в таблице переводов — к позиции прайса
    var a=k!=null?lineByKey(cid,k):am(cid,+el.getAttribute('data-i'));
    if(f==='name'){
      var s=el.value.trim().replace(/\s+/g,' ');
      if(!a)return;
      if(!s){el.value=a.name||'';toast('Название не может быть пустым');return}
      if(a.name!==s){a.name=s;updateBar()}
      return;
    }
    var p=parseMoney(el.value);
    if(p.err){el.classList.add('bad');toast('Введите число');return}
    el.classList.remove('bad');
    var v=p.v;
    // сумма, совпавшая с расчётной «кол-во × цена», остаётся расчётной
    if(f==='amount'&&a&&v!=null&&isAuto(a)&&v===eff(a)){el.value=money(v);return}
    el.value=f==='amount'?money(v):numStr(v);
    if(!a){
      if(v==null)return;
      a=addLine(cid,{item_id:+el.getAttribute('data-i')});
    }
    if(a[f]===v)return;
    a[f]=v;
    if(k==null&&a.qty==null&&a.amount==null)dropLine(cid,a);
    refreshRow(cid);updateBar();
  }
  function savePay(el){
    var cid=+el.getAttribute('data-c'),f=el.getAttribute('data-pf'),pid=el.getAttribute('data-pid');
    var p=paysOf(cid).filter(function(x){return pkey(x)===pid})[0],v;if(!p)return;
    if(f==='amount'){var m=parseMoney(el.value);if(m.err){el.classList.add('bad');toast('Введите число');return}v=m.v;el.value=money(v)}
    else if(f==='paid_on'){
      var s=el.value.trim();
      if(!s)v=null;else{v=ruToIso(s);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
    }else v=el.value.trim()||null;
    el.classList.remove('bad');
    if(p[f]===v)return;
    p[f]=v;
    refreshRow(cid);updateBar();
  }
  function saveDate(el){
    var a=lineByKey(+el.getAttribute('data-c'),el.getAttribute('data-k')),t=el.value.trim(),v=t?ruToIso(t):null;
    if(!a)return;
    if(t&&(!v||!validIso(v))){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}
    el.classList.remove('bad');a.done_on=v;updateBar();
  }
  function saveVat(el){
    var cid=+el.getAttribute('data-c'),a=lineByKey(cid,el.getAttribute('data-k'));
    if(!a)return;
    a.vat=el.checked;
    refreshRow(cid);updateBar();
  }
  function saveTar(el){
    var cid=+el.getAttribute('data-c'),a=lineByKey(cid,el.getAttribute('data-k')),m=parseMoney(el.value);
    if(!a)return;
    if(m.err||(m.v!=null&&m.v<0)){el.classList.add('bad');toast('Введите число');return}
    el.classList.remove('bad');
    var v=m.v;
    // совпало с расчётным значением — остаётся расчётным
    if(v!=null&&!a.nocalc&&a.tarifa==null&&v===r2(eff(a)/(1+VAT)))v=null;
    if(a.tarifa===v||(v==null&&a.tarifa==null)){el.value=noCalc(a)?'':numStr(lnNet(a));return}
    a.tarifa=v;
    refreshRow(cid);updateBar();
  }
  function saveNote(el){
    var cid=+el.getAttribute('data-c'),v=el.value.trim();
    if((notes[cid]||'')===v)return;
    notes[cid]=v;
    autosize(el.parentNode);updateBar();
  }
  function addPay(cid){
    var d=drf(cid),m=parseMoney(d.psum),iso=ruToIso(d.pdate.trim());
    if(m.err||m.v==null||m.v===0){toast('Введите сумму оплаты');return}
    if(d.pdate.trim()&&(!iso||!validIso(iso))){toast('Дата в формате ДД.ММ.ГГГГ');return}
    if(!d.method){toast('Выберите способ оплаты');return}
    (pays[cid]=pays[cid]||[]).push({id:null,_k:'n'+(++seq),client_id:cid,kind:'extra',amount:m.v,paid_on:iso||null,method:d.method,note:d.note.trim()||null});
    d.psum=d.method=d.note='';d.pdate=today();
    renderCard(cid);updateBar();
  }
  function delPay(cid,key){
    pays[cid]=paysOf(cid).filter(function(p){return pkey(p)!==key});
    renderCard(cid);updateBar();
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
  function colAdd(sec){
    var mx=secItems(sec).reduce(function(m,i){return Math.max(m,i.sort_order)},0);
    items.push({id:--tmpItem,section:sec,code:null,name:'Новая услуга',price:null,qty_label:null,sort_order:mx+1});
    render();updateBar();
    var l=document.querySelectorAll('#'+paneRefs(sec).tbl+' [data-hf="name"]');
    if(l.length){var e=l[l.length-1];e.focus();e.select();e.scrollIntoView({block:'nearest',inline:'end'})}
  }
  function colDel(id){
    var it=items.filter(function(x){return x.id===id})[0];if(!it)return;
    var n=clients.filter(function(c){return rowsAm(c.id).some(function(a){return a.item_id===id&&(a.amount!=null||a.qty!=null)})}).length;
    if(!window.confirm('Удалить «'+it.name+'» из прайса?'+(n?' Суммы у клиентов ('+n+') по этой услуге тоже удалятся после сохранения.':'')))return;
    items=items.filter(function(x){return x.id!==id});
    Object.keys(amounts).forEach(function(c){amounts[c]=amounts[c].filter(function(a){return a.item_id!==id})});
    render();updateBar();
  }

  /* ---------- панели и события ---------- */
  function closeFilter(){Array.prototype.forEach.call(document.querySelectorAll('.fltpop'),function(p){p.hidden=true})}

  /* ---------- фильтр по клиентам: номер, имя, фамилия; семья выбирается целиком ---------- */
  function famOf(case_no){return clients.filter(function(c){return c.case_no===case_no})}
  function cliShown(){
    var q=cq.trim().toUpperCase();
    if(!q)return clients;
    var cases={};
    clients.forEach(function(c){if(window.CRM.nameHit(nm(c),q)||(c.case_no+'.'+c.member_no).indexOf(q)>=0||String(c.case_no)===q)cases[c.case_no]=1});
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
    });
    return n;
  }
  function renderClientFilter(pfx){
    var pop=$(pfx+'Cli');if(!pop)return;
    syncCli();
    var list=cliShown(),old=pop.querySelector('.fltlist'),top=old?old.scrollTop:0,q=cq.trim(),every=allPicked(),head={};
    list.forEach(function(c){if(!c.member_no)head[c.case_no]=1});
    var n=clients.filter(function(c){return csel[c.case_no]}).length;
    pop.innerHTML='<div class="fltlist">'
      +(q?'':'<label class="fltrow"><input type="checkbox" data-all'+(every?' checked':'')+'><span class="fn">Все</span></label>')
      // отступ только там, где над членом семьи стоит его .0
      +(list.map(function(c){return '<label class="fltrow'+(c.member_no>0&&head[c.case_no]?' fam':'')+'"><input type="checkbox" data-cc="'+c.case_no+'"'+(csel[c.case_no]?' checked':'')+'><span class="fn"><i class="cn">'+c.case_no+'.'+c.member_no+'</i> '+esc(nm(c))+'</span></label>'}).join('')||'<div class="hint">Никого не найдено</div>')
      +'</div><button type="button" class="btn small fltgo" data-ca="show"'+(n||q?'':' disabled')+'>'+(every?'Показать всех':n?'Показать: '+n:q?'Показать найденных: '+list.length:'Отметьте клиента')+'</button>';
    pop.querySelector('.fltlist').scrollTop=top;
  }
  function allPicked(){return clients.length>0&&clients.every(function(c){return csel[c.case_no]})}
  // кнопка внизу и Enter: если ничего не отмечено, но набран текст — берём всех найденных
  function doneCli(pfx){
    if(!Object.keys(csel).length&&cq.trim()){
      cliShown().forEach(function(c){csel[c.case_no]=true});
      if(!Object.keys(csel).length)return;
    }
    cq='';closeFilter();$(pfx+'CliQ').blur();syncCli();render();
  }
  function openCli(pfx){closeFilter();$(pfx+'Cli').hidden=false;renderClientFilter(pfx)}
  function setupClientFilter(pfx){
    var inp=$(pfx+'CliQ'),pop=$(pfx+'Cli');
    inp.addEventListener('click',function(e){e.stopPropagation();if(pop.hidden)openCli(pfx)});
    inp.addEventListener('focus',function(){if(pop.hidden)openCli(pfx)});
    inp.addEventListener('input',function(){cq=this.value;if(pop.hidden)openCli(pfx);else renderClientFilter(pfx);render()});
    pop.addEventListener('click',function(e){
      e.stopPropagation();
      if(e.target.closest('[data-ca]'))doneCli(pfx);
    });
    inp.addEventListener('keydown',function(e){if(e.key==='Enter'&&!pop.hidden){e.preventDefault();doneCli(pfx)}});
    pop.addEventListener('change',function(e){
      var t=e.target,k=t.getAttribute('data-cc');
      if(t.hasAttribute('data-all')){csel={};if(t.checked)clients.forEach(function(c){csel[c.case_no]=true})}
      else if(k==null)return;
      // пока выбраны все, нажатие на человека оставляет только его семью
      else if(allPicked()){csel={};csel[k]=true}
      else if(t.checked)csel[k]=true;
      else delete csel[k];
      renderClientFilter(pfx);render();
    });
  }
  function build(sec){
    var R=paneRefs(sec),svc=sec==='services',p=$(R.pane),P=pfx(sec);
    var sk=svc?sortBy:sortNot,SL=svc?SORTS:SORTS_N;
    p.innerHTML='<div class="apbar">'
      +'<span class="fltwrap clifld"><input class="inl apq" type="search" id="'+P+'CliQ" placeholder="Клиенты: имя, фамилия, номер" autocomplete="off"><div class="fltpop" id="'+P+'Cli" hidden></div></span>'
      +'<button type="button" class="btn small backb" id="'+P+'Back" hidden>← Все клиенты</button>'
      +'<label class="chk2">Сортировка: <select class="inl" id="'+P+'Sort">'+SL.map(function(o){return '<option value="'+o[0]+'"'+(o[0]===sk?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'
      +'<button class="btn small ghost" type="button" id="'+P+'OpenAll">Развернуть все</button><button class="btn small ghost" type="button" id="'+P+'CloseAll">Свернуть все</button>'
      +'<button class="btn small ghost" type="button" id="'+P+'Price" hidden>'+(svc?'Прайс услуг':'Прайс переводов')+'</button>'
      +'<span class="apsum" id="'+R.sum+'"></span></div>'
      +'<div class="apwrap"><div class="cards" id="'+R.tbl+'"></div></div>'
      +'<div class="savebar" id="'+P+'Bar" role="region" aria-label="Сохранение изменений" hidden><span class="sbmsg">Есть несохранённые изменения</span>'
      +'<button class="btn ghost" type="button" id="'+P+'BarCancel">Отмена</button><button class="btn" type="button" id="'+P+'BarSave">Сохранить</button></div>';
    $(P+'BarSave').addEventListener('click',saveAll);
    $(P+'BarCancel').addEventListener('click',cancelAll);
    var tbl=$(R.tbl);
    setupClientFilter(P);
    $(P+'Back').addEventListener('click',function(){csel={};cq='';closeFilter();syncCli();render();tbl.parentNode.scrollTop=0});
    $(P+'Sort').addEventListener('change',function(){
      if(svc){sortBy=this.value}
      else{sortNot=this.value;try{localStorage.setItem('bill_sort_not',sortNot)}catch(_){}}
      render();tbl.parentNode.scrollTop=0;
    });
    $(P+'OpenAll').addEventListener('click',function(){rowsOf().forEach(function(c){opened[c.id]=true});priceMode[sec]=false;render()});
    $(P+'CloseAll').addEventListener('click',function(){opened={};openCase=null;priceMode[sec]=false;render()});
    $(P+'Price').addEventListener('click',function(){
      if(sec==='notary'){if(window.DICT)DICT.goTrans();$('dictBtn').click();return}
      priceMode[sec]=!priceMode[sec];render();tbl.parentNode.scrollTop=0});
    if(svc){document.addEventListener('click',closeFilter);document.addEventListener('keydown',function(e){if(e.key==='Escape')closeFilter()})}
    tbl.addEventListener('input',function(e){
      var el=e.target;
      if(el.getAttribute('data-pf')==='paid_on'||el.getAttribute('data-d')==='pdate'||el.getAttribute('data-d')==='sdate'||el.getAttribute('data-f')==='done_on'){var v=maskDate(el.value);if(v!==el.value)el.value=v}
      if(el.hasAttribute('data-d')&&el.tagName!=='SELECT')setDraft(el);
      if(el.tagName==='TEXTAREA')autosize(el.parentNode);
    });
    tbl.addEventListener('change',function(e){
      var el=e.target;
      if(el.hasAttribute('data-d')){if(el.tagName==='SELECT'||el.type==='checkbox')setDraft(el)}
      else if(el.hasAttribute('data-vat'))saveVat(el);
      else if(el.hasAttribute('data-hf'))headChange(el);
      else if(el.hasAttribute('data-note'))saveNote(el);
      else if(el.hasAttribute('data-ltar'))saveTar(el);
      else if(el.hasAttribute('data-pf'))savePay(el);
      else if(el.getAttribute('data-f')==='done_on')saveDate(el);
      else if(el.hasAttribute('data-f'))saveAmount(el);
    });
    tbl.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.target.tagName==='INPUT'||(e.target.tagName==='TEXTAREA'&&e.target.getAttribute('data-hf')==='qty_label'))){e.preventDefault();e.target.blur()}});
    tbl.addEventListener('click',function(e){
      var ga=e.target.closest('a[data-gonot]');
      if(ga){e.preventDefault();openFor('notary',ga.getAttribute('data-gonot'));return}
      var gs=e.target.closest('a[data-gosvc]');
      if(gs){e.preventDefault();openFor('services',gs.getAttribute('data-gosvc'));return}
      var hd=e.target.closest('[data-toggle]');
      if(hd&&!e.target.closest('label,input,a')){
        var id=+hd.getAttribute('data-toggle'),cl=clients.filter(function(x){return x.id===id})[0];
        if(cl){opened[id]=!isOpen(cl);renderCard(id);var tg=cardOf(id).querySelector('.ctgl');if(e.target.closest('.ctgl'))tg.focus()}
        return;
      }
      var t=e.target.closest('button');if(!t)return;
      if(t.hasAttribute('data-hadd'))colAdd(t.getAttribute('data-hadd'));
      else if(t.hasAttribute('data-hdel'))colDel(+t.getAttribute('data-hdel'));
      else if(t.hasAttribute('data-addmode')){var mc=+t.getAttribute('data-c'),mm=t.getAttribute('data-addmode');drf(mc).mode=mm;renderCard(mc);var mb=cardOf(mc).querySelector('[data-addmode="'+mm+'"]');if(mb)mb.focus()}
      else if(t.hasAttribute('data-payshow')){var pf=t.parentNode.querySelector('[data-pf="'+t.getAttribute('data-payshow')+'"]');if(pf){t.hidden=true;pf.hidden=false;pf.focus()}}
      else if(t.hasAttribute('data-newtr')){var nc=+t.getAttribute('data-c');drf(nc).newtr=t.getAttribute('data-newtr')==='1';renderCard(nc);var nf=cardOf(nc).querySelector('[data-d="trname"]');if(nf)nf.focus()}
      else if(t.hasAttribute('data-trsave'))saveTr(+t.getAttribute('data-c'),t);
      else if(t.hasAttribute('data-addpay'))addPay(+t.getAttribute('data-addpay'));
      else if(t.hasAttribute('data-delpay'))delPay(+t.getAttribute('data-c'),t.getAttribute('data-delpay'));
      else if(t.hasAttribute('data-addsvc'))addSvc(+t.getAttribute('data-addsvc'));
      else if(t.hasAttribute('data-delsvc'))delSvc(+t.getAttribute('data-c'),t.getAttribute('data-delsvc'));
      else if(t.hasAttribute('data-mv')){
        var list=secItems(sec),i=list.map(function(x){return x.id}).indexOf(+t.getAttribute('data-id')),j=i+(+t.getAttribute('data-mv'));
        if(i>=0&&list[j]){var so=list[i];list[i]=list[j];list[j]=so;list.forEach(function(x,k){x.sort_order=k+1});render();updateBar()}
      }
    });
  }
  build('services');build('notary');

  /* ---------- блок на карточке «Данные клиентов»: ссылки на услуги и переводы, долг ---------- */
  function signed(v){return (v>0?'+':'')+money(v)+' €'}
  // m задан — блок члена семьи: только его услуги, переводы и долг; без m — вся семья
  function infoHtml(cn,m){
    var fam=clients.filter(function(c){return String(c.case_no)===String(cn)&&(m==null||c.member_no===m)});
    if(!fam.length)return '';
    var vt=r2(fam.reduce(function(s,c){return s+vatOf(c.id)},0));
    var svc=r2(fam.reduce(function(s,c){return s+total(c.id)},0)),nt=r2(fam.reduce(function(s,c){return s+notaryTotal(c.id)},0));
    function lnk(sec,all,text,sumv){
      if(!all&&!sumv)return '<span class="bz">'+text+' (0 €)</span>';
      var vx=sec==='services'&&vt?', в т.ч. + IVA '+money(vt)+' €':'';
      return '<button type="button" class="lnkb" data-bo="'+sec+'"'+(all?' data-all="1"':'')+'>'+text+(all?'':' ('+money(sumv)+' €'+vx+')')+'</button>';
    }
    var h='<div class="bl"><span class="bk">Услуги</span>'+lnk('services',svc?0:1,svc?'Услуги и оплаты':'Добавить услуги и оплаты',svc)+'</div>'
      +'<div class="bl"><span class="bk">Переводы</span>'+lnk('notary',nt?0:1,nt?'Нотариальные переводы':'Добавить нотариальные переводы',nt)+'</div>';
    var ds=fam.filter(function(c){return (total(c.id)||paidSum(c.id))&&debt(c.id)!==0});
    if(ds.length){
      h+='<div class="bl"><span class="bk">Долг</span>'+ds.map(function(c){
        return '<span class="debt">'+(m==null&&fam.length>1?'<span class="dn">'+esc(c.case_no+'.'+c.member_no+' '+nm(c))+':</span> ':'')+signed(debt(c.id))+(hasVat(c.id)?' <span class="dn">(с IVA)</span>':'')+'</span>';
      }).join('')+'<span class="bz">«+» нам должны евро, «−» мы должны</span></div>';
    }
    return h;
  }
  function freshInfo(){
    if(loaded&&(isDirty()||Date.now()-lastLoad<20000))return Promise.resolve();
    return load0(true);
  }
  function paintInfo(el,cn,m){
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
      if(m!=null&&!isDirty()&&!clients.some(function(c){return String(c.case_no)===String(cn)&&c.member_no===m}))
        return load0(true).then(function(){if(document.body.contains(el))el.innerHTML=infoHtml(cn,m)}); // только что добавленный член семьи
      el.innerHTML=infoHtml(cn,m);
    });
  }
  // открыть вкладку с этим клиентом (семья открывается целиком, карточка клиента развёрнута)
  function openFor(sec,cn){
    if(!C.showTab(sec==='services'?'svc':'not'))return;
    csel={};csel[cn]=true;cq='';
    priceMode[sec]=false;opened={};openCase=String(cn);
    if(loaded){syncCli();render()}
  }

  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});
  window.BILL={
    show:function(sec){
      cur=sec;cq='';opened={};openCase=null;
      var go=function(){
        syncCli();render();
      };
      // свежие данные при каждом открытии вкладки
      return load0().then(go);
    },
    paint:paintInfo,
    reset:function(){loadSeq++;loading=false;draft={};opened={};openCase=null;priceMode={services:false,notary:false};lastLoad=0;loadP=null;items=[];amounts={};pays={};notes={};clients=[];orig=null;loaded=false;isAdmin=false;['svcTbl','notTbl'].forEach(function(id){$(id).innerHTML=''})},
    isDirty:isDirty,
    _t:{eff:eff,total:total,vatOf:vatOf,debt:debt,set:function(d){items=d.items;amounts=d.amounts;pays=d.pays;clients=d.clients}}
  };
})();
