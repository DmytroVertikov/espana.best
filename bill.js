(function(){
  'use strict';
  /* Вкладки «Услуги» и «Нотариальные переводы» (перенос из Excel «База услуг»).
     Строка = один человек (запись в «Данных клиентов»). Колонки берутся из прайса (таблица price_items),
     суммы лежат в client_amounts, платежи в client_payments.

     Формулы из Excel:
       сумма услуги с количеством (отпечатки, NIE, счёт, цифровая подпись, часы переводов) = кол-во × цена из прайса,
         но если сумму вписали вручную, она главнее (как когда в Excel формулу затирали числом);
       «Нотариальные переводы» в услугах = итог вкладки «Нотариальные переводы» по этому клиенту;
       Общая сумма услуг = все суммы услуг + нотариальные переводы (количества не суммируются);
       Остаток после предоплаты = Общая сумма − Предоплата;
       Итог = Общая сумма − Предоплата − Окончательный расчёт − доплаты (возврат клиенту вводится со знаком минус);
       «+» клиент должен нам, «−» мы должны клиенту;
       Нотариальные переводы, итого = сумма по всем видам документов. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};

  var items=[],amounts={},pays={},notes={},clients=[],isAdmin=false,loaded=false,loading=false;
  var cur='services',query='',showAll=false,showPrice=false;
  var Q=Promise.resolve();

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
  function secItems(sec){return items.filter(function(i){return i.section===sec})}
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
  function total(cid){return r2(sum(cid,'services')+notaryTotal(cid))}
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
  function load(){
    if(loading)return Promise.resolve();
    loading=true;
    return Promise.all([
      sb.from('clients').select('id,case_no,member_no,first_name,last_name').order('case_no').order('member_no'),
      sb.from('price_items').select('*').order('section').order('sort_order').order('id'),
      all('client_amounts','client_id,item_id,qty,amount'),
      all('client_payments','id,client_id,kind,amount,paid_on,note,created_at'),
      all('client_billing','client_id,notary_note'),
      sb.from('staff').select('role').maybeSingle()
    ]).then(function(rs){
      if(rs[0].error)throw rs[0].error;if(rs[1].error)throw rs[1].error;
      clients=rs[0].data||[];items=rs[1].data||[];
      amounts={};rs[2].forEach(function(x){(amounts[x.client_id]=amounts[x.client_id]||{})[x.item_id]=x});
      pays={};rs[3].sort(function(a,b){return a.id-b.id}).forEach(function(p){(pays[p.client_id]=pays[p.client_id]||[]).push(p)});
      notes={};rs[4].forEach(function(x){notes[x.client_id]=x.notary_note||''});
      isAdmin=!!(rs[5].data&&rs[5].data.role==='admin');
      loaded=true;
    }).catch(function(e){toast('Не удалось загрузить данные: '+(e&&e.message||e))}).then(function(){loading=false});
  }

  /* ---------- вывод ---------- */
  function nm(c){return ((c.first_name||'')+' '+(c.last_name||'')).trim()}
  function usedItem(it){return clients.some(function(c){var a=am(c.id,it.id);return a&&(a.amount!=null||a.qty!=null)})}
  function rowsOf(){
    var q=query.trim().toUpperCase();
    return clients.filter(function(c){return !q||nm(c).toUpperCase().indexOf(q)>=0||(c.case_no+'.'+c.member_no).indexOf(q)>=0});
  }
  function amtCell(c,it){
    var a=am(c.id,it.id)||{},auto=isAuto(c.id,it);
    var val=auto?eff(c.id,it):a.amount;
    var h='';
    if(it.qty_label)h+='<input class="ce q" type="text" inputmode="decimal" autocomplete="off" data-c="'+c.id+'" data-i="'+it.id+'" data-f="qty" placeholder="'+esc(it.qty_label.split(' ')[0])+'" title="'+esc(it.qty_label)+'" value="'+esc(numStr(a.qty))+'">';
    h+='<input class="ce mn'+(auto?' auto':'')+'" type="text" inputmode="decimal" autocomplete="off" data-c="'+c.id+'" data-i="'+it.id+'" data-f="amount" '+(it.price!=null&&!it.qty_label?'placeholder="'+esc(numStr(it.price))+'" ':'')+'value="'+esc(numStr(val))+'">';
    return h;
  }
  function dInp(c,kind,p,pid){
    return '<input class="ce dt" type="text" inputmode="numeric" placeholder="ДД.ММ.ГГГГ" maxlength="10" autocomplete="off" data-c="'+c.id+'" data-pk="'+kind+'" '+(pid?'data-pid="'+pid+'" ':'')+'data-pf="paid_on" value="'+esc(p&&p.paid_on?isoToRu(p.paid_on):'')+'">';
  }
  function pInp(c,kind,p,pid){
    return '<input class="ce mn" type="text" inputmode="decimal" autocomplete="off" data-c="'+c.id+'" data-pk="'+kind+'" '+(pid?'data-pid="'+pid+'" ':'')+'data-pf="amount" value="'+esc(p?numStr(p.amount):'')+'">';
  }
  function extraLines(c){
    var h=payOf(c.id,'extra').map(function(p){
      return '<div class="ln">'+pInp(c,'extra',p,p.id)+dInp(c,'extra',p,p.id)
        +'<input class="ce nt" type="text" autocomplete="off" placeholder="комментарий" data-c="'+c.id+'" data-pk="extra" data-pid="'+p.id+'" data-pf="note" value="'+esc(p.note||'')+'">'
        +'<button type="button" class="lnx" data-delpay="'+p.id+'" data-c="'+c.id+'" title="Удалить платёж" aria-label="Удалить платёж">×</button></div>';
    }).join('');
    return h+'<button type="button" class="lnadd" data-addpay="'+c.id+'">+ платёж / возврат</button>';
  }
  function dText(v){
    if(!v)return '';
    return '<span class="'+(v>0?'debt':(v<0?'owe':''))+'">'+money(v)+'</span>';
  }
  var CALC={
    tot:function(c){return '<b>'+money(total(c.id))+'</b>'},
    nt:function(c){return money(notaryTotal(c.id))},
    ap:function(c){var v=afterPre(c.id);return one(c.id,'prepay')?dText(v):''},
    debt:function(c){return total(c.id)||paidSum(c.id)?dText(debt(c.id)):''}
  };
  function svcColumns(){
    var its=secItems('services').filter(function(it){return showAll||usedItem(it)});
    var cols=[
      {id:'no',h:'№',c:'c-no',f:function(c){return c.case_no+'.'+c.member_no}},
      {id:'nm',h:'Имя и фамилия',c:'c-nm',f:function(c){return esc(nm(c))}}
    ];
    its.forEach(function(it,i){
      cols.push({id:'i'+it.id,h:it.name+(it.qty_label&&it.price!=null?'\n× '+money(it.price)+' €':''),c:'lft'+(it.qty_label?' qc':' ac'),f:function(c){return amtCell(c,it)},it:it});
      // «Нотариальные переводы» стоят после «Стоимости переводов» (как в Excel)
      if(it.sort_order===4&&it.section==='services')cols.push({id:'nt',h:'Нотариальные\nпереводы',c:'lft ro',f:CALC.nt});
    });
    if(!its.some(function(x){return x.sort_order===4}))cols.splice(2,0,{id:'nt',h:'Нотариальные\nпереводы',c:'lft ro',f:CALC.nt});
    cols.push(
      {id:'tot',h:'Общая сумма\nуслуг, €',c:'lft ro tot',f:CALC.tot},
      {id:'pre',g:1,h:'Предоплата, €',c:'lft',f:function(c){return pInp(c,'prepay',one(c.id,'prepay'))}},
      {id:'pred',g:1,h:'Дата\nпредоплаты',c:'dt',f:function(c){return dInp(c,'prepay',one(c.id,'prepay'))}},
      {id:'ap',h:'Остаток после\nпредоплаты, €',c:'lft ro',f:CALC.ap},
      {id:'fin',g:1,h:'Окончательный\nрасчёт, €',c:'lft',f:function(c){return pInp(c,'final',one(c.id,'final'))}},
      {id:'find',g:1,h:'Дата окончат.\nрасчёта',c:'dt',f:function(c){return dInp(c,'final',one(c.id,'final'))}},
      {id:'ex',h:'Доплаты и возвраты\n(возврат со знаком −)',c:'rl exl',f:extraLines},
      {id:'debt',h:'Итог, €\n«+» клиент должен,\n«−» мы должны',c:'lft ro',f:CALC.debt}
    );
    return cols;
  }
  function notColumns(){
    var cols=[
      {id:'no',h:'№',c:'c-no',f:function(c){return c.case_no+'.'+c.member_no}},
      {id:'nm',h:'Имя и фамилия',c:'c-nm',f:function(c){return esc(nm(c))}},
      {id:'nt',h:'Общая сумма\nпереводов, €',c:'lft ro tot',f:CALC.nt}
    ];
    secItems('notary').forEach(function(it){cols.push({id:'i'+it.id,h:it.name,c:'lft ac',f:function(c){return amtCell(c,it)},it:it})});
    cols.push({id:'note',h:'Примечание',c:'cmt',f:function(c){return '<textarea class="ce" rows="1" data-c="'+c.id+'" data-note="1">'+esc(notes[c.id]||'')+'</textarea>'}});
    return cols;
  }
  function paneRefs(sec){return sec==='services'?{pane:'svcPane',tbl:'svcTbl',sum:'svcSum',price:'svcPrice'}:{pane:'notPane',tbl:'notTbl',sum:'notSum',price:'notPrice'}}
  function summary(sec,rows){
    if(sec==='notary'){
      return 'Всего переводов: <b>'+money(r2(rows.reduce(function(s,c){return s+notaryTotal(c.id)},0)))+' €</b>';
    }
    var t=0,paid=0,pos=0,neg=0;
    rows.forEach(function(c){t+=total(c.id);paid+=paidSum(c.id);var d=debt(c.id);if(d>0)pos+=d;else neg+=d});
    return 'Услуги: <b>'+money(r2(t))+' €</b> · получено: <b>'+money(r2(paid))+' €</b> · клиенты должны: <b class="crit">'+money(r2(pos))+' €</b>'+(neg?' · мы должны: <b>'+money(r2(-neg))+' €</b>':'');
  }
  function render(){
    var sec=cur,R=paneRefs(sec),tbl=$(R.tbl);if(!tbl)return;
    var rows=rowsOf(),cols=sec==='services'?svcColumns():notColumns();
    var wrap=tbl.parentNode,st=wrap.scrollTop,sl=wrap.scrollLeft;
    $(R.sum).innerHTML=summary(sec,rows);
    var h='<thead><tr>'+cols.map(function(c){return '<th class="'+(c.c||'')+'">'+esc(c.h).replace(/\n/g,'<br>')+'</th>'}).join('')+'</tr></thead><tbody>';
    if(!rows.length)h+='<tr><td colspan="'+cols.length+'" class="empty">'+(clients.length?'Никто не найден.':'В «Данных клиентов» пока нет клиентов.')+'</td></tr>';
    rows.forEach(function(c){
      h+='<tr class="row" data-id="'+c.id+'">'+cols.map(function(k){return '<td class="'+(k.c||'')+'" data-col="'+k.id+'">'+k.f(c)+'</td>'}).join('')+'</tr>';
    });
    tbl.innerHTML=h+'</tbody>';
    autosize(tbl);
    wrap.scrollTop=st;wrap.scrollLeft=sl;
    if(showPrice)renderPrice(sec);
  }
  function autosize(root){
    Array.prototype.forEach.call(root.querySelectorAll('textarea.ce'),function(t){t.style.height='auto';t.style.height=Math.max(26,t.scrollHeight+2)+'px'});
  }
  // после правки пересчитываем только эту строку и итоги сверху: колонки и порядок не прыгают
  function refreshRow(cid){
    var tr=document.querySelector('#'+paneRefs(cur).tbl+' tr.row[data-id="'+cid+'"]');
    if(tr){
      var c=clients.filter(function(x){return x.id===cid})[0];
      Object.keys(CALC).forEach(function(k){var td=tr.querySelector('td[data-col="'+k+'"]');if(td&&c)td.innerHTML=CALC[k](c)});
      secItems(cur).forEach(function(it){
        if(!it.qty_label)return;
        var inp=tr.querySelector('input[data-i="'+it.id+'"][data-f="amount"]');
        if(!inp||inp===document.activeElement)return;
        var a=am(cid,it.id)||{},auto=isAuto(cid,it);
        inp.value=auto?numStr(eff(cid,it)):numStr(a.amount);inp.classList.toggle('auto',auto);
      });
    }
    $(paneRefs(cur).sum).innerHTML=summary(cur,rowsOf());
  }

  /* ---------- сохранение (по одной ячейке, очередью) ---------- */
  function enqueue(fn,el){
    Q=Q.then(fn).then(function(){
      if(el){el.classList.remove('bad');el.classList.add('sv');setTimeout(function(){el.classList.remove('sv')},900)}
    },function(e){
      if(el)el.classList.add('bad');
      toast('Не сохранилось: '+(e&&e.message||e));
      return load0().then(render);
    });
    return Q;
  }
  function load0(){loaded=false;loading=false;return load()}
  function chk(r){if(r&&r.error)throw r.error;return r}
  function saveAmount(el){
    var cid=+el.getAttribute('data-c'),iid=+el.getAttribute('data-i'),f=el.getAttribute('data-f');
    var it=items.filter(function(x){return x.id===iid})[0],p=parseMoney(el.value);
    if(p.err){el.classList.add('bad');toast('Введите число');return}
    var a=am(cid,iid),prev=a?{qty:a.qty,amount:a.amount}:{qty:null,amount:null},next={qty:prev.qty,amount:prev.amount};
    if(f==='qty')next.qty=p.v;
    else{
      // сумма, совпавшая с расчётной «кол-во × цена», остаётся расчётной
      if(a&&p.v!=null&&isAuto(cid,it)&&p.v===eff(cid,it))return;
      next.amount=p.v;
    }
    if(next.qty===prev.qty&&next.amount===prev.amount)return;
    (amounts[cid]=amounts[cid]||{})[iid]=a=a||{client_id:cid,item_id:iid};
    a.qty=next.qty;a.amount=next.amount;
    var empty=a.qty==null&&a.amount==null;
    if(empty)delete amounts[cid][iid];
    refreshRow(cid);
    enqueue(function(){
      return empty?sb.from('client_amounts').delete().eq('client_id',cid).eq('item_id',iid).then(chk)
        :sb.from('client_amounts').upsert({client_id:cid,item_id:iid,qty:next.qty,amount:next.amount}).then(chk);
    },el);
  }
  function savePay(el){
    var cid=+el.getAttribute('data-c'),kind=el.getAttribute('data-pk'),f=el.getAttribute('data-pf'),pid=el.getAttribute('data-pid');
    var list=pays[cid]=pays[cid]||[],p=pid?list.filter(function(x){return String(x.id)===pid})[0]:one(cid,kind),v;
    if(f==='amount'){var m=parseMoney(el.value);if(m.err){el.classList.add('bad');toast('Введите число');return}v=m.v}
    else if(f==='paid_on'){
      var s=el.value.trim();
      if(!s)v=null;else{v=ruToIso(s);if(!v||!validIso(v)){el.classList.add('bad');toast('Дата в формате ДД.ММ.ГГГГ');return}}
    }else v=el.value.trim()||null;
    if(!p){
      if(v==null)return;
      p={id:null,client_id:cid,kind:kind,amount:null,paid_on:null,note:null};list.push(p);
    }
    if(p[f]===v)return;
    p[f]=v;
    var drop=kind!=='extra'&&p.amount==null&&!p.paid_on;
    if(drop){list.splice(list.indexOf(p),1)}
    refreshRow(cid);
    enqueue(function(){
      var row={client_id:cid,kind:kind,amount:p.amount,paid_on:p.paid_on,note:p.note};
      if(drop)return p.id?sb.from('client_payments').delete().eq('id',p.id).then(chk):null;
      if(p.id)return sb.from('client_payments').update(row).eq('id',p.id).then(chk);
      return sb.from('client_payments').insert(row).select('id').single().then(function(r){chk(r);p.id=r.data.id});
    },el);
  }
  function saveNote(el){
    var cid=+el.getAttribute('data-c'),v=el.value.trim();
    if((notes[cid]||'')===v)return;
    notes[cid]=v;
    enqueue(function(){return sb.from('client_billing').upsert({client_id:cid,notary_note:v||null}).then(chk)},el);
    autosize(el.parentNode);
  }
  function addPay(cid){
    enqueue(function(){
      return sb.from('client_payments').insert({client_id:cid,kind:'extra'}).select('id,client_id,kind,amount,paid_on,note,created_at').single().then(function(r){
        chk(r);(pays[cid]=pays[cid]||[]).push(r.data);
      });
    }).then(function(){render()});
  }
  function delPay(cid,pid){
    pays[cid]=(pays[cid]||[]).filter(function(p){return String(p.id)!==pid});
    render();
    enqueue(function(){return sb.from('client_payments').delete().eq('id',pid).then(chk)});
  }

  /* ---------- прайс-лист (только администратор) ---------- */
  function renderPrice(sec){
    var box=$(paneRefs(sec).price);if(!box)return;
    box.hidden=!showPrice;if(!showPrice)return;
    var its=secItems(sec),svc=sec==='services';
    var h='<div class="pbh"><b>'+(svc?'Прайс услуг':'Виды документов')+'</b><span class="hint">'+(svc?'Цена подставляется в расчёт «кол-во × цена» и показывается как подсказка в пустых ячейках. Изменения сохраняются сразу.':'Названия колонок вкладки. Изменения сохраняются сразу.')+'</span></div>'
      +'<div class="prow phead'+(svc?'':' nt')+'">'+(svc?'<span>Код</span>':'')+'<span>Название</span>'+(svc?'<span>Цена, €</span><span>Количество (если считается по числу)</span>':'')+'<span></span></div>';
    its.forEach(function(it){
      h+='<div class="prow'+(svc?'':' nt')+'" data-pid="'+it.id+'">'
        +(svc?'<input class="inl" data-pf="code" value="'+esc(it.code||'')+'" autocomplete="off" aria-label="Код">':'')
        +'<input class="inl" data-pf="name" value="'+esc(it.name)+'" autocomplete="off" aria-label="Название">'
        +(svc?'<input class="inl" data-pf="price" inputmode="decimal" value="'+esc(numStr(it.price))+'" autocomplete="off" aria-label="Цена">'
          +'<input class="inl" data-pf="qty_label" placeholder="например: чел. на NIE" value="'+esc(it.qty_label||'')+'" autocomplete="off" aria-label="Подпись количества">':'')
        +'<button type="button" class="ib del" data-pdel="'+it.id+'" aria-label="Удалить">×</button></div>';
    });
    h+='<div class="pbf"><button type="button" class="btn small" data-padd="'+sec+'">+ Добавить</button></div>';
    box.innerHTML=h;
  }
  function priceChange(el){
    var row=el.closest('.prow'),id=+row.getAttribute('data-pid'),f=el.getAttribute('data-pf');
    var it=items.filter(function(x){return x.id===id})[0],v=el.value.trim();
    if(f==='price'){var m=parseMoney(v);if(m.err){el.classList.add('bad');toast('Введите число');return}v=m.v}
    else if(f==='name'){if(!v){el.value=it.name;toast('Название не может быть пустым');return}}
    else v=v||null;
    if(it[f]===v)return;
    it[f]=v;
    enqueue(function(){var u={};u[f]=v;return sb.from('price_items').update(u).eq('id',id).then(chk)},el).then(function(){render()});
  }
  function priceAdd(sec){
    var mx=secItems(sec).reduce(function(m,i){return Math.max(m,i.sort_order)},0);
    enqueue(function(){
      return sb.from('price_items').insert({section:sec,name:'Новая позиция',sort_order:mx+1}).select('*').single().then(function(r){chk(r);items.push(r.data)});
    }).then(function(){showAll=true;syncChecks();render();var l=document.querySelectorAll('#'+paneRefs(sec).price+' [data-pf="name"]');if(l.length){var e=l[l.length-1];e.focus();e.select()}});
  }
  function priceDel(id){
    var it=items.filter(function(x){return x.id===id})[0];if(!it)return;
    var n=clients.filter(function(c){var a=am(c.id,id);return a&&(a.amount!=null||a.qty!=null)}).length;
    if(!window.confirm('Удалить «'+it.name+'»?'+(n?' Суммы у клиентов ('+n+') по этой позиции тоже удалятся. Это нельзя отменить.':'')))return;
    items=items.filter(function(x){return x.id!==id});
    clients.forEach(function(c){if(amounts[c.id])delete amounts[c.id][id]});
    enqueue(function(){return sb.from('price_items').delete().eq('id',id).then(chk)}).then(function(){render()});
  }

  /* ---------- панели и события ---------- */
  function syncChecks(){['svcAll'].forEach(function(id){var e=$(id);if(e)e.checked=showAll})}
  function build(sec){
    var R=paneRefs(sec),svc=sec==='services',p=$(R.pane);
    p.innerHTML='<div class="apbar">'
      +'<input class="inl apq" type="search" id="'+(svc?'svcQ':'notQ')+'" placeholder="Поиск: имя, фамилия, номер" autocomplete="off">'
      +(svc?'<label class="chk2"><input type="checkbox" id="svcAll"> Все услуги (в т. ч. пустые колонки)</label>':'')
      +'<button class="btn small ghost" type="button" id="'+(svc?'svcPb':'notPb')+'" hidden>Прайс</button>'
      +'<span class="apsum" id="'+R.sum+'"></span></div>'
      +'<div class="pricebox" id="'+R.price+'" hidden></div>'
      +'<div class="apwrap"><table class="aptbl" id="'+R.tbl+'"></table></div>';
    var tbl=$(R.tbl);
    $(svc?'svcQ':'notQ').addEventListener('input',function(){query=this.value;render()});
    if(svc)$('svcAll').addEventListener('change',function(){showAll=this.checked;render()});
    $(svc?'svcPb':'notPb').addEventListener('click',function(){showPrice=!showPrice;render()});
    tbl.addEventListener('input',function(e){
      var el=e.target;
      if(el.getAttribute('data-pf')==='paid_on'){var v=maskDate(el.value);if(v!==el.value)el.value=v}
      if(el.tagName==='TEXTAREA')autosize(el.parentNode);
    });
    tbl.addEventListener('change',function(e){
      var el=e.target;
      if(el.hasAttribute('data-note'))saveNote(el);
      else if(el.hasAttribute('data-pk'))savePay(el);
      else if(el.hasAttribute('data-f'))saveAmount(el);
    });
    tbl.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();e.target.blur()}});
    tbl.addEventListener('click',function(e){
      var t=e.target.closest('button');if(!t)return;
      if(t.hasAttribute('data-addpay'))addPay(+t.getAttribute('data-addpay'));
      else if(t.hasAttribute('data-delpay'))delPay(+t.getAttribute('data-c'),t.getAttribute('data-delpay'));
    });
    var box=$(R.price);
    box.addEventListener('change',function(e){if(e.target.hasAttribute('data-pf'))priceChange(e.target)});
    box.addEventListener('click',function(e){
      var t=e.target.closest('button');if(!t)return;
      if(t.hasAttribute('data-padd'))priceAdd(t.getAttribute('data-padd'));
      else if(t.hasAttribute('data-pdel'))priceDel(+t.getAttribute('data-pdel'));
    });
  }
  build('services');build('notary');

  window.BILL={
    show:function(sec){
      cur=sec;query='';showPrice=false;
      ['svcQ','notQ'].forEach(function(id){var e=$(id);if(e)e.value=''});
      var go=function(){
        ['svcPb','notPb'].forEach(function(id){$(id).hidden=!isAdmin});
        syncChecks();render();
      };
      // свежие данные при каждом открытии вкладки
      return load0().then(go);
    },
    reset:function(){items=[];amounts={};pays={};notes={};clients=[];loaded=false;isAdmin=false;['svcTbl','notTbl'].forEach(function(id){$(id).innerHTML=''})},
    isDirty:function(){return false},
    _t:{eff:eff,total:total,debt:debt,afterPre:afterPre,set:function(d){items=d.items;amounts=d.amounts;pays=d.pays;clients=d.clients}}
  };
})();
