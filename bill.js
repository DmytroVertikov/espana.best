(function(){
  'use strict';
  /* Вкладки «Услуги» и «Нотариальные переводы» (перенос из Excel «База услуг»).
     «Услуги»: по каждому человеку (записи в «Данных клиентов») блок — строка клиента, под ней его услуги, добавление услуги
     и история оплат (дата, сумма, способ). Прайс услуг (таблица price_items) администратор правит по кнопке «Прайс услуг».
     «Нотариальные переводы»: таблица, строка = человек, колонки из прайса.
     Суммы лежат в client_amounts, оплаты в client_payments (старые kind prepay/final/extra показываются одной историей).

     Формулы из Excel:
       сумма услуги с количеством (отпечатки, NIE, счёт, цифровая подпись, часы переводов) = кол-во × цена из прайса,
         но если сумму вписали вручную, она главнее (как когда в Excel формулу затирали числом);
       «Нотариальные переводы» в услугах = итог вкладки «Нотариальные переводы» по этому клиенту;
       IVA: у каждой суммы услуги своя галочка «IVA»; если она стоит, к этой сумме добавляется 21% (нотариальные переводы без IVA);
       Общая сумма услуг = все суммы услуг + IVA + нотариальные переводы (количества не суммируются);
       Итог = Общая сумма − все оплаты из истории (возврат клиенту вводится со знаком минус);
       «+» клиент должен нам, «−» мы должны клиенту;
       Нотариальные переводы, итого = сумма по всем видам документов. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};

  var VAT=0.21;
  var items=[],amounts={},pays={},notes={},flags={},clients=[],isAdmin=false,loaded=false,loading=false;
  var cur='services',sel={},fqs={notary:''},allNot=false,allCli={services:false,notary:false},csel={},cq='',lastLoad=0,loadP=null;
  try{sel=JSON.parse(localStorage.getItem('bill_sel')||'{}')||{}}catch(_){sel={}}
  try{allNot=localStorage.getItem('bill_all_not')==='1'}catch(_){}
  function saveSel(){try{localStorage.setItem('bill_sel',JSON.stringify(sel));localStorage.setItem('bill_all_not',allNot?'1':'0')}catch(_){}}
  // вкладка переводов без выбранного клиента показывает все колонки; галочка «Показать все переводы» нужна только при выборе клиента
  function allFlag(){return allNot||!Object.keys(csel).length}
  var orig=null,seq=0,tmpItem=0,saving=false,priceMode=false,draft={},opened={},openCase=null,sortBy='no';
  try{sortBy=localStorage.getItem('bill_sort')||'no'}catch(_){}
  var SORTS=[['no','по номеру'],['first','по имени'],['last','по фамилии'],['debt','сначала с долгом'],['total','по сумме услуг'],['paid','по последней оплате']];
  var METHODS=['Наличные','Банковский перевод','Карта','Bizum','Другое'];
  function pkey(p){return p.id!=null?String(p.id):p._k}

  /* ---------- вычисления ---------- */
  function r2(n){return Math.round(n*100)/100}
  function money(v){
    if(v==null||v===''||isNaN(v))return '';
    return (+v).toLocaleString('ru-RU',{minimumFractionDigits:0,maximumFractionDigits:2});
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
    var a=Object.assign({id:null,_k:'a'+(++seq),client_id:cid,item_id:null,name:null,qty:null,amount:null,vat:false},o);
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
  function notaryTotal(cid){return sum(cid,'notary')}
  function hasRes(cid){return !!(flags[cid]&&flags[cid].res)}
  // IVA 21% по отдельной услуге (галочка в ячейке услуги); нотариальные переводы без IVA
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
    loading=true;
    loadP=Promise.all([
      sb.from('clients').select('id,case_no,member_no,first_name,last_name').order('case_no').order('member_no'),
      sb.from('price_items').select('*').order('section').order('sort_order').order('id'),
      all('client_amounts','id,client_id,item_id,name,qty,amount,vat','id'),
      all('client_payments','id,client_id,kind,amount,paid_on,method,note,created_at'),
      all('client_billing','client_id,notary_note,result_received')
    ]).then(function(rs){
      if(rs[0].error)throw rs[0].error;if(rs[1].error)throw rs[1].error;
      clients=rs[0].data||[];items=rs[1].data||[];
      amounts={};rs[2].forEach(function(x){(amounts[x.client_id]=amounts[x.client_id]||[]).push(x)});
      pays={};rs[3].sort(function(a,b){return a.id-b.id}).forEach(function(p){(pays[p.client_id]=pays[p.client_id]||[]).push(p)});
      notes={};flags={};rs[4].forEach(function(x){notes[x.client_id]=x.notary_note||'';flags[x.client_id]={res:!!x.result_received}});
      isAdmin=!!(window.ACL&&ACL.isAdmin()); // прайс (колонки, цены) меняет только администратор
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
  function ivaTxt(a){var v=itVatSum(a);return v?'+'+money(v):''}
  function flagCell(c,f,label){
    return '<label class="resck" title="'+label+'"><input type="checkbox" class="ce" data-c="'+c.id+'" data-flag="'+f+'"'+(hasRes(c.id)?' checked':'')+'><span>'+label.replace(' ','<br>')+'</span></label>';
  }
  var CALC={
    nt:function(c){var v=notaryTotal(c.id);return v?money(v):''}
  };
  // у выбранных клиентов автоматически показываем услуги, по которым есть суммы
  function autoKeys(){
    var o={};if(!Object.keys(csel).length)return o;
    var rows=clients.filter(function(c){return csel[c.case_no]});
    secItems('notary').forEach(function(it){
      if(rows.some(function(c){var a=am(c.id,it.id);return a&&((+a.amount||0)!==0||(+a.qty||0)!==0)}))o[it.id]=1;
    });
    return o;
  }
  function visItems(){
    var auto=autoKeys(),all=allFlag();
    return secItems('notary').filter(function(it){return all||sel[it.id]||auto[it.id]});
  }
  // колонка-ссылка «открыть клиента с семьёй»: пока клиенты не выбраны; после выбора скрывается
  function withLink(cols){
    cols.forEach(function(k){if(['no','nm','note'].indexOf(k.id)<0)k.c=(k.c||'')+' eq'});
    if(Object.keys(csel).length)return cols;
    cols.splice(2,0,{id:'lnk',h:'',c:'lnk',f:function(c){return '<button type="button" class="lnkb" data-open="'+esc(c.case_no)+'" title="Показать переводы этого клиента и его семьи" aria-label="Показать переводы клиента">Показать переводы клиента</button>'}});
    return cols;
  }
  function notColumns(){
    var cols=[
      {id:'no',h:'№',c:'c-no',f:function(c){return c.case_no+'.'+c.member_no}},
      {id:'nm',h:'Имя и фамилия',c:'c-nm',f:function(c){return esc(nm(c))}},
      {id:'nt',h:'Общая сумма\nпереводов, €',c:'lft ro tot',f:CALC.nt}
    ];
    visItems().forEach(function(it){cols.push({id:'i'+it.id,h:it.name,c:'lft ac',f:function(c){return amtCell(c,it)},it:it})});
    cols.push({id:'note',h:'Примечание',c:'cmt',f:function(c){return '<textarea class="ce" rows="1" data-c="'+c.id+'" data-note="1">'+esc(notes[c.id]||'')+'</textarea>'}});
    return withLink(cols);
  }
  /* ---------- «Услуги»: блок на каждого клиента ---------- */
  function today(){var d=new Date();return ('0'+d.getDate()).slice(-2)+'.'+('0'+(d.getMonth()+1)).slice(-2)+'.'+d.getFullYear()}
  // строки услуг клиента: в порядке прайса (повторы — по порядку добавления), услуги вне прайса в конце
  function svcLines(cid){
    var ord={};secItems('services').forEach(function(it,i){ord[it.id]=i});
    return rowsAm(cid).map(function(a,i){return {a:a,i:i}}).filter(function(x){var a=x.a;return secOf(a)==='services'&&(a.item_id==null||a.amount!=null||a.qty!=null)})
      .map(function(x){return x.a});
  }
  function drf(cid){return draft[cid]=draft[cid]||{item:'',name:'',qty:'',amount:'',vat:false,pdate:today(),psum:'',method:'',note:''}}
  function totHtml(c){
    var t=total(c.id),p=paidSum(c.id),d=debt(c.id),v=vatOf(c.id);
    // четыре колонки фиксированной ширины, чтобы суммы у всех клиентов стояли друг под другом
    function cell(cls,label,val){return '<span class="'+cls+'"><span>'+label+'</span><b>'+money(val)+' €</b></span>'}
    // разбивка «сумма + IVA» стоит под итогом услуг, внутри того же поля
    var svc='<span class="t-svc"><span>Услуги:</span><span class="tv"><b>'+money(t)+' €</b>'+(v?'<small>'+money(r2(t-v))+' + IVA '+money(v)+'</small>':'')+'</span></span>';
    return svc+cell('t-paid','Оплачено:',p)
      +(d>0?cell('t-st debt','Долг клиента:',d):(d<0?cell('t-st owe','Мы должны:',-d):'<span class="t-st paidok">'+(t||p?'Оплачено полностью':'')+'</span>'));
  }
  function svcLineHtml(c,a){
    var it=a.item_id!=null?itemById(a.item_id):null,auto=isAuto(a),cid=c.id,at=' data-c="'+cid+'" data-k="'+akey(a)+'" ';
    var name=it?esc(it.name)+(it.code?' <i>'+esc(it.code)+'</i>':'')
      :'<input class="ce" type="text" autocomplete="off" aria-label="Название услуги" title="Услуга не из прайса"'+at+'data-f="name" value="'+esc(a.name||'')+'">';
    return '<div class="sl" data-line="'+akey(a)+'"><span class="sl-n">'+name+'</span>'
      +'<span class="sl-q">'+(it&&it.qty_label?'<input class="ce q" type="text" inputmode="decimal" autocomplete="off"'+at+'data-f="qty" title="'+esc(it.qty_label)+'" aria-label="'+esc(it.qty_label)+'" placeholder="'+esc(qtyHint(it.qty_label))+'" value="'+esc(numStr(a.qty))+'"><small>'+esc(it.qty_label)+'</small>':'')+'</span>'
      +'<span class="sl-s"><input class="ce mn'+(auto?' auto':'')+'" type="text" inputmode="decimal" autocomplete="off" aria-label="Сумма, €"'+at+'data-f="amount" value="'+esc(numStr(auto?eff(a):a.amount))+'"> €</span>'
      +'<span class="sl-v"><label class="ivack" title="Добавить IVA 21% к этой услуге"><input type="checkbox"'+at+'data-vat="1"'+(a.vat?' checked':'')+'> IVA</label><span class="ivax" data-ivax="'+akey(a)+'">'+ivaTxt(a)+'</span></span>'
      +'<button type="button" class="lnx" data-delsvc="'+akey(a)+'" data-c="'+cid+'" title="Убрать услугу" aria-label="Убрать услугу">×</button></div>';
  }
  function addSvcHtml(c){
    var d=drf(c.id),own=d.item==='own';
    var it=d.item&&!own?itemById(+d.item):null;
    var opts='<option value="">Выберите услугу…</option><option value="own"'+(own?' selected':'')+'>✎ Своя услуга (нет в прайсе)</option>'+secItems('services').map(function(x){
      return '<option value="'+x.id+'"'+(String(x.id)===d.item?' selected':'')+'>'+esc(x.name)+(x.price!=null?' — '+money(x.price)+' €':'')+'</option>';
    }).join('');
    var ph='сумма';
    if(it&&it.price!=null){var q=parseMoney(d.qty);ph=it.qty_label?(q.v!=null?money(r2(q.v*it.price)):'сумма'):money(it.price)}
    return '<div class="sl add"><span class="sl-n"><select class="inl" data-d="item" data-c="'+c.id+'" aria-label="Услуга">'+opts+'</select>'
      +(own?'<input class="inl" type="text" autocomplete="off" data-d="name" data-c="'+c.id+'" aria-label="Название своей услуги" placeholder="название услуги" value="'+esc(d.name)+'">':'')+'</span>'
      +'<span class="sl-q">'+(it&&it.qty_label?'<input class="inl" type="text" inputmode="decimal" autocomplete="off" data-d="qty" data-c="'+c.id+'" aria-label="'+esc(it.qty_label)+'" placeholder="'+esc(qtyHint(it.qty_label))+'" value="'+esc(d.qty)+'"><small>'+esc(it.qty_label)+'</small>':'')+'</span>'
      +'<span class="sl-s"><input class="inl" type="text" inputmode="decimal" autocomplete="off" data-d="amount" data-c="'+c.id+'" aria-label="Сумма, €" placeholder="'+esc(ph)+'" value="'+esc(d.amount)+'"> €</span>'
      +'<span class="sl-v"><label class="ivack"><input type="checkbox" data-d="vat" data-c="'+c.id+'"'+(d.vat?' checked':'')+'> IVA</label></span>'
      +'<button type="button" class="btn small" data-addsvc="'+c.id+'">Добавить услугу</button></div>';
  }
  function methodOpts(v,empty){
    var list=v&&METHODS.indexOf(v)<0?METHODS.concat(v):METHODS;
    return '<option value="">'+empty+'</option>'+list.map(function(m){return '<option'+(m===v?' selected':'')+'>'+esc(m)+'</option>'}).join('');
  }
  function payHtml(c){
    var list=paysOf(c.id).slice();
    var h=list.map(function(p){
      var at=' data-c="'+c.id+'" data-pid="'+pkey(p)+'" ';
      return '<div class="pl"><input class="ce dt" type="text" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="дд.мм.гггг" aria-label="Дата оплаты"'+at+'data-pf="paid_on" value="'+esc(p.paid_on?isoToRu(p.paid_on):'')+'">'
        +'<span class="pl-s"><input class="ce mn'+(parseMoney(p.amount).v<0?' neg':'')+'" type="text" inputmode="text" autocomplete="off" aria-label="Сумма оплаты, €"'+at+'data-pf="amount" value="'+esc(numStr(p.amount))+'"> €</span>'
        +'<select class="ce" aria-label="Способ оплаты"'+at+'data-pf="method">'+methodOpts(p.method||'','способ не указан')+'</select>'
        +'<input class="ce nt" type="text" autocomplete="off" placeholder="примечание" aria-label="Примечание"'+at+'data-pf="note" value="'+esc(p.note||'')+'">'
        +'<button type="button" class="lnx" data-delpay="'+pkey(p)+'" data-c="'+c.id+'" title="Удалить оплату" aria-label="Удалить оплату">×</button></div>';
    }).join('');
    var d=drf(c.id);
    return '<div class="pl ph"><span>Дата</span><span class="r">Сумма</span><span>Способ</span><span>Примечание</span><span></span></div>'+(h||'<div class="none">Оплат пока нет</div>')
      +'<div class="pl add"><input class="inl" type="text" inputmode="numeric" maxlength="10" data-d="pdate" data-c="'+c.id+'" aria-label="Дата новой оплаты" placeholder="дд.мм.гггг" value="'+esc(d.pdate)+'">'
      +'<span class="pl-s"><input class="inl" type="text" inputmode="text" autocomplete="off" data-d="psum" data-c="'+c.id+'" aria-label="Сумма новой оплаты" placeholder="сумма" value="'+esc(d.psum)+'"> €</span>'
      +'<select class="inl" data-d="method" data-c="'+c.id+'" aria-label="Способ новой оплаты">'+methodOpts(d.method,'способ оплаты…')+'</select>'
      +'<input class="inl" type="text" autocomplete="off" data-d="note" data-c="'+c.id+'" aria-label="Примечание к новой оплате" placeholder="примечание" value="'+esc(d.note)+'">'
      +'<button type="button" class="btn small" data-addpay="'+c.id+'">Добавить оплату</button></div>';
  }
  function cardInner(c){
    var lines=svcLines(c.id),nt=notaryTotal(c.id),on=isOpen(c);
    var h='<div class="chead" data-toggle="'+c.id+'"><button type="button" class="ctgl" aria-expanded="'+on+'" aria-label="'+(on?'Свернуть ':'Развернуть ')+esc(nm(c))+'">'+(on?'▾':'▸')+'</button><span class="cno">'+c.case_no+'.'+c.member_no+'</span><span class="cnm">'+esc(nm(c))+'</span><span class="ctot">'+totHtml(c)+'</span>'+flagCell(c,'res','Получен результат')+'</div>';
    if(!on)return h;
    h+='<div class="csec"><div class="cttl">Услуги</div>'+lines.map(function(a){return svcLineHtml(c,a)}).join('');
    if(nt)h+='<div class="sl"><span class="sl-n"><a href="#" class="ntbtn" data-gonot="'+esc(c.case_no)+'" title="Открыть переводы клиента">Нотариальные переводы →</a></span><span class="sl-q"></span><span class="sl-s ro"><span class="rov">'+money(nt)+'</span> €</span></div>';
    if(!lines.length&&!nt)h+='<div class="none">Услуг пока нет</div>';
    return h+addSvcHtml(c)+'</div><div class="csec pays"><div class="cttl">История оплат <span class="refhint">Возврат клиенту указывайте со знаком минус, например -50</span></div>'+payHtml(c)+'</div>';
  }
  function cardOf(cid){return document.querySelector('#svcTbl .ccard[data-id="'+cid+'"]')}
  function renderCard(cid){
    var el=cardOf(cid),c=clients.filter(function(x){return x.id===cid})[0];
    if(!el||!c)return;
    el.classList.toggle('res',hasRes(cid));el.innerHTML=cardInner(c);
    $('svcSum').innerHTML=summary('services',rowsOf());
  }
  function priceHtml(){
    var h='<div class="price"><div class="pr prh"><span></span><span>Название услуги</span><span>Код</span><span>Цена, €</span><span>Подпись количества</span><span></span></div>';
    secItems('services').forEach(function(it){
      h+='<div class="pr"><span class="mv"><button type="button" class="lnx" data-mv="-1" data-id="'+it.id+'" title="Выше" aria-label="Поднять выше">↑</button><button type="button" class="lnx" data-mv="1" data-id="'+it.id+'" title="Ниже" aria-label="Опустить ниже">↓</button></span>'
        +hInp(it,'name',it.name,'nm','Название')+hInp(it,'code',it.code,'sm','Код')+hInp(it,'price',it.price==null?'':numStr(it.price),'sm','Цена')+hInp(it,'qty_label',it.qty_label,'sm','Подпись количества')
        +'<button type="button" class="lnx" data-hdel="'+it.id+'" title="Удалить услугу из прайса" aria-label="Удалить услугу из прайса">×</button></div>';
    });
    return h+'<button type="button" class="btn small" data-hadd="services">+ Новая услуга в прайс</button></div>';
  }
  function renderSvc(){
    var box=$('svcTbl');if(!box)return;
    var wrap=box.parentNode,st=wrap.scrollTop,rows=rowsOf(),pb=$('svcPrice');
    if(pb){pb.hidden=!isAdmin;pb.textContent=priceMode?'← К клиентам':'Прайс услуг'}
    $('svcSum').innerHTML=summary('services',rows);
    if(priceMode&&isAdmin){box.innerHTML=priceHtml();autosize(box)}
    else{
      var famN={};clients.forEach(function(c){famN[c.case_no]=(famN[c.case_no]||0)+1});
      box.innerHTML=sortRows(rows).map(function(c){
        return '<article class="ccard'+(famN[c.case_no]>1?' fam':'')+(hasRes(c.id)?' res':'')+'" data-id="'+c.id+'">'+cardInner(c)+'</article>';
      }).join('')||'<div class="empty">'+(clients.length?(Object.keys(csel).length||cq.trim()?'Никто не найден.':'Нет клиентов с услугами или оплатами. Найдите клиента в поиске, чтобы добавить услугу.'):'В «Данных клиентов» пока нет клиентов.')+'</div>';
    }
    wrap.scrollTop=st;
  }
  function addSvc(cid){
    var d=drf(cid),own=d.item==='own',it=d.item&&!own?itemById(+d.item):null;
    if(!it&&!own){toast('Выберите услугу');return}
    var name=own?d.name.trim().replace(/\s+/g,' '):null;
    if(own&&!name){toast('Введите название услуги');return}
    var q=parseMoney(d.qty),m=parseMoney(d.amount);
    if(q.err||m.err){toast('Введите число');return}
    var qty=it&&it.qty_label?q.v:null,sumv=m.v,price=it&&it.price!=null?+it.price:null;
    if(sumv==null&&!(qty!=null&&price!=null)){
      if(price!=null&&!it.qty_label)sumv=price;
      else{toast('Введите сумму');return}
    }
    if(sumv!=null&&qty!=null&&price!=null&&sumv===r2(qty*price))sumv=null;
    addLine(cid,{item_id:it?it.id:null,name:name,qty:qty,amount:sumv,vat:d.vat});
    d.item=d.name=d.qty=d.amount='';d.vat=false;
    renderCard(cid);updateBar();
  }
  function delSvc(cid,k){
    var a=lineByKey(cid,k);if(a)dropLine(cid,a);
    renderCard(cid);updateBar();
  }
  function setDraft(el){
    var cid=+el.getAttribute('data-c'),k=el.getAttribute('data-d');
    drf(cid)[k]=el.type==='checkbox'?el.checked:el.value;
    if(k==='item'){drf(cid).qty=drf(cid).amount='';renderCard(cid);var n=cardOf(cid).querySelector('[data-d="name"],[data-d="qty"],[data-d="amount"]');if(n)n.focus()}
    if(k==='qty'){
      var it=itemById(+drf(cid).item),q=parseMoney(el.value),inp=cardOf(cid).querySelector('[data-d="amount"]');
      if(it&&it.price!=null&&inp)inp.placeholder=q.v!=null?money(r2(q.v*it.price)):'сумма';
    }
  }

  function isOpen(c){return opened[c.id]!=null?opened[c.id]:String(c.case_no)===openCase}
  // сортировка: семья всегда держится вместе; имя берём у главы семьи, долг и сумму — по всей семье
  function sortRows(rows){
    var fams=[],by={};
    rows.forEach(function(c){var f=by[c.case_no];if(!f){f=by[c.case_no]=[];fams.push(f)}f.push(c)});
    var key={
      no:function(f){return f[0].case_no},
      first:function(f){return nm(f[0])},
      last:function(f){return ((f[0].last_name||'')+' '+(f[0].first_name||'')).trim()},
      debt:function(f){return f.reduce(function(s,c){return s+debt(c.id)},0)},
      total:function(f){return f.reduce(function(s,c){return s+total(c.id)},0)},
      paid:function(f){return f.reduce(function(m,c){return paysOf(c.id).reduce(function(x,p){return p.paid_on&&p.paid_on>x?p.paid_on:x},m)},'')}
    }[sortBy]||function(f){return f[0].case_no};
    var desc=sortBy==='debt'||sortBy==='total'||sortBy==='paid';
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
  function render(){
    if(cur==='services'){renderSvc();return}
    var sec=cur,R=paneRefs(sec),tbl=$(R.tbl);if(!tbl)return;
    var rows=rowsOf(),cols=notColumns();
    var wrap=tbl.parentNode,st=wrap.scrollTop,sl=wrap.scrollLeft;
    $(R.sum).innerHTML=summary(sec,rows);
    var h=headHtml(cols,sec)+'<tbody>';
    if(!rows.length)h+='<tr><td colspan="'+cols.length+'" class="empty">'+(clients.length?(Object.keys(csel).length||cq.trim()?'Никто не найден.':'Нет клиентов с ненулевой суммой. Включите «Показать всех клиентов».'):'В «Данных клиентов» пока нет клиентов.')+'</td></tr>';
    // семья (один номер дела, больше одного человека) — тот же оттенок, что в «Данных клиентов» и «Подачах в процессе»
    var famN={};
    clients.forEach(function(c){famN[c.case_no]=(famN[c.case_no]||0)+1});
    rows.forEach(function(c){
      var fc=famN[c.case_no]>1?' fam':'';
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
    var h='<thead><tr class="hr0">';
    cols.forEach(function(c){
      if(!c.it){h+='<th class="'+(c.c||'')+'">'+esc(c.h).replace(/\n/g,'<br>')+'</th>';return}
      var it=c.it;
      h+='<th class="'+(c.c||'')+' hc" data-hid="'+it.id+'">'+(isAdmin?'<span class="hdrag" draggable="true" data-drag="'+it.id+'" title="Перетащите, чтобы переставить колонку" aria-label="Переставить колонку">⋯⋯</span>':'')+hInp(it,'name',it.name,'nm','Название')+(isAdmin?'<button type="button" class="hdel" data-hdel="'+it.id+'" title="Удалить колонку" aria-label="Удалить колонку">×</button>':'')+'</th>';
    });
    if(isAdmin)h+='<th class="hadd"><button type="button" class="btn small" data-hadd="'+sec+'">+ Новая услуга</button></th>';
    return h+'</tr></thead>';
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
  // после правки пересчитываем только суммы этого клиента: поля не перерисовываются, курсор не прыгает
  function refreshRow(cid){
    var c=clients.filter(function(x){return x.id===cid})[0];
    if(cur==='services'){
      var el=cardOf(cid);
      if(el&&c){
        el.classList.toggle('res',hasRes(cid));
        el.querySelector('.ctot').innerHTML=totHtml(c);
        svcLines(cid).forEach(function(a){
          var k=akey(a),sp=el.querySelector('[data-ivax="'+k+'"]');if(sp)sp.textContent=ivaTxt(a);
          var inp=el.querySelector('input[data-k="'+k+'"][data-f="amount"]');
          var it=a.item_id!=null?itemById(a.item_id):null;
          if(!it||!it.qty_label||!inp||inp===document.activeElement)return;
          var auto=isAuto(a);
          inp.value=auto?numStr(eff(a)):numStr(a.amount);inp.classList.toggle('auto',auto);
        });
      }
    }else{
      var tr=document.querySelector('#notTbl tr.row[data-id="'+cid+'"]');
      if(tr){
        var td=tr.querySelector('td[data-col="nt"]');if(td&&c)td.innerHTML=CALC.nt(c);
        secItems('notary').forEach(function(it){
          if(!it.qty_label)return;
          var inp=tr.querySelector('input[data-i="'+it.id+'"][data-f="amount"]');
          if(!inp||inp===document.activeElement)return;
          var a=am(cid,it.id)||{},auto=isAuto(am(cid,it.id));
          inp.value=auto?numStr(eff(a)):numStr(a.amount);inp.classList.toggle('auto',auto);
        });
      }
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
    Object.keys(amounts).forEach(function(c){amounts[c].forEach(function(a){
      if(a.item_id!=null&&nn(a.qty)==null&&nn(a.amount)==null)return;
      o.am[akey(a)]={client_id:+c,item_id:a.item_id,name:a.item_id==null?a.name:null,qty:nn(a.qty),amount:nn(a.amount),vat:!!a.vat};
    })});
    Object.keys(pays).forEach(function(c){pays[c].forEach(function(p){if(nn(p.amount)==null&&!p.paid_on&&!p.note&&!p.method)return;o.pays[pkey(p)]={client_id:+c,kind:p.kind,amount:nn(p.amount),paid_on:p.paid_on||null,method:p.method||null,note:p.note||null}})});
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
    if(f==='amount'&&a&&v!=null&&isAuto(a)&&v===eff(a)){el.value=numStr(v);return}
    el.value=numStr(v);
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
    if(f==='amount'){var m=parseMoney(el.value);if(m.err){el.classList.add('bad');toast('Введите число');return}v=m.v;el.value=numStr(v)}
    else if(f==='paid_on'){
      var s=el.value.trim();
      if(!s)v=null;else{v=ruToIso(s);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
    }else v=el.value.trim()||null;
    el.classList.remove('bad');
    if(p[f]===v)return;
    p[f]=v;
    refreshRow(cid);updateBar();
  }
  function saveFlag(el){
    var cid=+el.getAttribute('data-c'),f=el.getAttribute('data-flag');
    var x=flags[cid]=flags[cid]||{res:false};
    x[f]=el.checked;
    refreshRow(cid);updateBar();
  }
  function saveVat(el){
    var cid=+el.getAttribute('data-c'),a=lineByKey(cid,el.getAttribute('data-k'));
    if(!a)return;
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
    var d=drf(cid),m=parseMoney(d.psum),iso=ruToIso(d.pdate.trim());
    if(m.err||m.v==null||m.v===0){toast('Введите сумму оплаты');return}
    if(!iso||!validIso(iso)){toast('Дата в формате ДД.ММ.ГГГГ');return}
    if(!d.method){toast('Выберите способ оплаты');return}
    (pays[cid]=pays[cid]||[]).push({id:null,_k:'n'+(++seq),client_id:cid,kind:'extra',amount:m.v,paid_on:iso,method:d.method,note:d.note.trim()||null});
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
      var h=e.target.closest&&e.target.closest('[data-drag]');if(!h||!isAdmin){return}
      dragId=+h.getAttribute('data-drag');
      try{e.dataTransfer.setData('text/plain',String(dragId));e.dataTransfer.effectAllowed='move'}catch(_){}
      Array.prototype.forEach.call(tbl.querySelectorAll('th[data-hid="'+dragId+'"]'),function(t){t.classList.add('dragging')});
    });
    tbl.addEventListener('dragover',function(e){
      if(dragId==null)return;
      var th=e.target.closest&&e.target.closest('th[data-hid]');
      var r=wrap.getBoundingClientRect();
      if(e.clientX>r.right-60)wrap.scrollLeft+=18;else if(e.clientX<r.left+60)wrap.scrollLeft-=18;
      if(!th)return;
      var id=th.getAttribute('data-hid');if(id===String(dragId))return;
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
    var n=clients.filter(function(c){return rowsAm(c.id).some(function(a){return a.item_id===id&&(a.amount!=null||a.qty!=null)})}).length;
    if(!window.confirm('Удалить «'+it.name+'»'+(it.section==='services'?' из прайса':'')+'?'+(n?' Суммы у клиентов ('+n+') по этой услуге тоже удалятся после сохранения.':'')))return;
    items=items.filter(function(x){return x.id!==id});
    Object.keys(amounts).forEach(function(c){amounts[c]=amounts[c].filter(function(a){return a.item_id!==id})});
    render();updateBar();
  }

  /* ---------- панели и события ---------- */
  /* ---------- фильтр «какие услуги показывать» ---------- */
  function filterEntries(sec){
    var e=secItems(sec).map(function(it){
      var n=clients.filter(function(c){var a=am(c.id,it.id);return a&&((+a.amount||0)!==0||(+a.qty||0)!==0)}).length;
      return {k:String(it.id),name:it.name,code:it.code,n:n};
    });
    return e;
  }
  function renderFilter(){
    var sec='notary',btn=$('notFilterBtn'),pop=$('notFilter');if(!btn||!pop)return;
    var all=filterEntries(sec),q=fqs[sec].trim().toLowerCase();
    var list=all.filter(function(e){return !q||LK.has(e.name+' '+(e.code||''),q)});
    var auto=autoKeys(),on=allFlag();
    btn.textContent='Переводы: '+(on?'все':all.filter(function(e){return sel[e.k]||auto[e.k]}).length+' из '+all.length)+' ▾';
    var ac=$('notAll');if(ac)ac.checked=on;
    var h='<input class="inl" type="search" id="notFilterQ" placeholder="Найти перевод" autocomplete="off" value="'+esc(fqs[sec])+'">'
      +'<div class="fltact"><button type="button" class="btn small ghost" data-fa="used">С суммами</button><button type="button" class="btn small ghost" data-fa="all">Все'+(q?' найденные':'')+'</button><button type="button" class="btn small ghost" data-fa="none">Снять'+(q?' найденные':' все')+'</button></div>'
      +'<div class="fltlist">';
    list.forEach(function(e){
      h+='<label class="fltrow"><input type="checkbox" data-fk="'+esc(e.k)+'"'+(sel[e.k]?' checked':'')+'><span class="fn">'+esc(e.name)+(e.code?' <i>'+esc(e.code)+'</i>':'')+(auto[e.k]&&!sel[e.k]&&!on?' <i>· у выбранных клиентов</i>':'')+'</span><span class="fc">'+(e.n||'')+'</span></label>';
    });
    if(!list.length)h+='<div class="hint">Ничего не найдено</div>';
    pop.innerHTML=h+'</div>';
    var inp=$('notFilterQ');
    inp.addEventListener('input',function(){fqs[sec]=this.value;var p=this.selectionStart;renderFilter();var n=$('notFilterQ');n.focus();try{n.setSelectionRange(p,p)}catch(_){}});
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
      +'<div class="hint" style="margin:0 0 6px">Выбор одного члена семьи выбирает всю семью. </div><div class="fltlist">';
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
    var P=svc?'svc':'not';
    p.innerHTML='<div class="apbar">'
      +'<span class="fltwrap clifld"><input class="inl apq" type="search" id="'+P+'CliQ" placeholder="Клиенты: имя, фамилия, номер" autocomplete="off"><div class="fltpop" id="'+P+'Cli" hidden></div></span>'
      +'<button type="button" class="btn small backb" id="'+P+'Back" hidden>← Все клиенты</button>'
      +(svc?'<label class="chk2">Сортировка: <select class="inl" id="svcSort">'+SORTS.map(function(o){return '<option value="'+o[0]+'"'+(o[0]===sortBy?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'
        +'<button class="btn small ghost" type="button" id="svcOpenAll">Развернуть все</button><button class="btn small ghost" type="button" id="svcCloseAll">Свернуть все</button>'
        +'<button class="btn small ghost" type="button" id="svcPrice" hidden>Прайс услуг</button>'
        :'<label class="chk2"><input type="checkbox" id="notAllCli"> Показать всех клиентов</label><span class="fltwrap" id="notFilterWrap"><button class="btn small ghost" type="button" id="notFilterBtn" aria-haspopup="true">Переводы ▾</button><div class="fltpop" id="notFilter" hidden></div></span><label class="chk2" id="notAllWrap"><input type="checkbox" id="notAll"> Показать все переводы</label>')
      +'<span class="apsum" id="'+R.sum+'"></span></div>'
      +(svc?'<div class="apwrap"><div class="cards" id="svcTbl"></div></div>':'<div class="apwrap"><table class="aptbl" id="notTbl"></table></div>')
      +'<div class="savebar" id="'+P+'Bar" role="region" aria-label="Сохранение изменений" hidden><span class="sbmsg">Есть несохранённые изменения</span>'
      +'<button class="btn ghost" type="button" id="'+P+'BarCancel">Отмена</button><button class="btn" type="button" id="'+P+'BarSave">Сохранить</button></div>';
    $(svc?'svcBarSave':'notBarSave').addEventListener('click',saveAll);
    $(svc?'svcBarCancel':'notBarCancel').addEventListener('click',cancelAll);
    var tbl=$(R.tbl);
    if(!svc)setupDrag(tbl);
    setupClientFilter(svc?'svc':'not');
    $(svc?'svcBack':'notBack').addEventListener('click',function(){csel={};cq='';closeFilter();syncCli();renderFilter();render();tbl.parentNode.scrollTop=0});
    if(!svc)$('notAllCli').addEventListener('change',function(){allCli.notary=this.checked;render()});
    if(svc){
      $('svcSort').addEventListener('change',function(){sortBy=this.value;try{localStorage.setItem('bill_sort',sortBy)}catch(_){}render();tbl.parentNode.scrollTop=0});
      $('svcOpenAll').addEventListener('click',function(){rowsOf().forEach(function(c){opened[c.id]=true});priceMode=false;render()});
      $('svcCloseAll').addEventListener('click',function(){opened={};openCase=null;priceMode=false;render()});
      $('svcPrice').addEventListener('click',function(){priceMode=!priceMode;render();tbl.parentNode.scrollTop=0});
      document.addEventListener('click',closeFilter);document.addEventListener('keydown',function(e){if(e.key==='Escape')closeFilter()});
    }else{
      $('notAll').addEventListener('change',function(){allNot=this.checked;saveSel();renderFilter();render()});
      $('notFilterBtn').addEventListener('click',function(e){e.stopPropagation();var p=$('notFilter'),was=p.hidden;closeFilter();p.hidden=!was;if(was){renderFilter();$('notFilterQ').focus()}});
      $('notFilter').addEventListener('click',function(e){e.stopPropagation();var b=e.target.closest('[data-fa]');if(b)filterAct(sec,b.getAttribute('data-fa'))});
      $('notFilter').addEventListener('change',function(e){var k=e.target.getAttribute('data-fk');if(k==null)return;if(e.target.checked)sel[k]=true;else delete sel[k];saveSel();renderFilter();render()});
    }
    tbl.addEventListener('input',function(e){
      var el=e.target;
      if(el.getAttribute('data-pf')==='paid_on'||el.getAttribute('data-d')==='pdate'){var v=maskDate(el.value);if(v!==el.value)el.value=v}
      if(el.hasAttribute('data-d')&&el.tagName!=='SELECT')setDraft(el);
      if(el.tagName==='TEXTAREA'){autosize(el.parentNode);if(!svc&&el.hasAttribute('data-hf'))stickHead(tbl)}
    });
    tbl.addEventListener('change',function(e){
      var el=e.target;
      if(el.hasAttribute('data-d')){if(el.tagName==='SELECT'||el.type==='checkbox')setDraft(el)}
      else if(el.hasAttribute('data-vat'))saveVat(el);
      else if(el.hasAttribute('data-flag'))saveFlag(el);
      else if(el.hasAttribute('data-hf'))headChange(el);
      else if(el.hasAttribute('data-note'))saveNote(el);
      else if(el.hasAttribute('data-pf'))savePay(el);
      else if(el.hasAttribute('data-f'))saveAmount(el);
    });
    tbl.addEventListener('keydown',function(e){if(e.key==='Enter'&&(e.target.tagName==='INPUT'||(e.target.tagName==='TEXTAREA'&&e.target.getAttribute('data-hf')==='qty_label'))){e.preventDefault();e.target.blur()}});
    tbl.addEventListener('click',function(e){
      var ga=e.target.closest('a[data-gonot]');
      if(ga){e.preventDefault();openFor('notary',ga.getAttribute('data-gonot'),false);return}
      var hd=e.target.closest('[data-toggle]');
      if(hd&&!e.target.closest('label,input,a')){
        var id=+hd.getAttribute('data-toggle'),cl=clients.filter(function(x){return x.id===id})[0];
        if(cl){opened[id]=!isOpen(cl);renderCard(id);var tg=cardOf(id).querySelector('.ctgl');if(e.target.closest('.ctgl'))tg.focus()}
        return;
      }
      var t=e.target.closest('button');if(!t)return;
      if(t.hasAttribute('data-open')){
        csel={};csel[t.getAttribute('data-open')]=true;cq='';
        allNot=false;secItems('notary').forEach(function(it){delete sel[it.id]});saveSel();
        closeFilter();syncCli();renderFilter();render();tbl.parentNode.scrollTop=0;
      }
      else if(t.hasAttribute('data-hadd'))colAdd(t.getAttribute('data-hadd'));
      else if(t.hasAttribute('data-hdel'))colDel(+t.getAttribute('data-hdel'));
      else if(t.hasAttribute('data-addpay'))addPay(+t.getAttribute('data-addpay'));
      else if(t.hasAttribute('data-delpay'))delPay(+t.getAttribute('data-c'),t.getAttribute('data-delpay'));
      else if(t.hasAttribute('data-addsvc'))addSvc(+t.getAttribute('data-addsvc'));
      else if(t.hasAttribute('data-delsvc'))delSvc(+t.getAttribute('data-c'),t.getAttribute('data-delsvc'));
      else if(t.hasAttribute('data-mv')){
        var list=secItems('services'),i=list.map(function(x){return x.id}).indexOf(+t.getAttribute('data-id')),j=i+(+t.getAttribute('data-mv'));
        if(i>=0&&list[j]){var so=list[i];list[i]=list[j];list[j]=so;list.forEach(function(x,k){x.sort_order=k+1});render();updateBar()}
      }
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
    var h='<div class="bl"><span class="bk">Услуги</span>'+lnk('services',svc?0:1,svc?'Услуги и оплаты':'Добавить услуги и оплаты',svc)+'</div>'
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
    if(sec==='services'){priceMode=false;opened={};openCase=String(cn)}
    else{
      allNot=!!all;
      if(!all)secItems('notary').forEach(function(it){delete sel[it.id]});
    }
    saveSel();
    if(loaded){syncCli();renderFilter();render()}
  }

  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});
  window.BILL={
    show:function(sec){
      cur=sec;cq='';allCli[sec]=false;opened={};openCase=null;
      var go=function(){
        renderFilter();syncCli();render();
      };
      // свежие данные при каждом открытии вкладки
      return load0().then(go);
    },
    paint:paintInfo,
    reset:function(){draft={};opened={};openCase=null;priceMode=false;lastLoad=0;loadP=null;items=[];amounts={};pays={};notes={};flags={};clients=[];orig=null;loaded=false;isAdmin=false;['svcTbl','notTbl'].forEach(function(id){$(id).innerHTML=''})},
    isDirty:isDirty,
    _t:{eff:eff,total:total,vatOf:vatOf,debt:debt,set:function(d){items=d.items;amounts=d.amounts;pays=d.pays;clients=d.clients;flags=d.flags||{}}}
  };
})();
