(function(){
  'use strict';
  /* Справочник (вкладка открывается кнопкой «Справочник» вверху, как в прототипе):
     «Виды услуг» — варианты для поля «Вид услуги» в подаче,
     «Праздники» — даты, которые не считаются рабочими днями при расчёте срока ответа на дозапрос,
     «Резиденции» — варианты поля «Резиденция» в карточке клиента и за сколько месяцев до конца срока присылать уведомление в Telegram,
     «Ставки комиссий» — компании и ставка по каждой услуге (процент или фиксированная сумма); подставляется во вкладке «Комиссии компаний» в новую строку.
     Правки копятся в черновике и применяются кнопкой «Сохранить». Менять справочник может только администратор. */
  var C=window.CRM;if(!C)return;
  var sb=C.sb,esc=C.esc,toast=C.toast,isoToRu=C.isoToRu,ruToIso=C.ruToIso,maskDate=C.maskDate,validIso=C.validIso;
  var $=function(id){return document.getElementById(id)};
  var SCOPES=[['local','Местный'],['region','Региональный'],['national','Национальный']];

  var seg='services',dS=null,dH=null,dR=null,dC=null,dM=null,baseS='',baseH='',baseR='',baseC='',baseM='',admin=false,canComm=false,editC=false,canMed=false,editM=false,dP=null,baseP='',canTr=false,editP=false,showPast=false,busy=false,apps=[],dB=null,baseB='',bankErr=false;
  function todayIso(){var t=new Date(),p=function(n){return n<10?'0'+n:''+n};return t.getFullYear()+'-'+p(t.getMonth()+1)+'-'+p(t.getDate())}

  // ставки комиссий лежат в таблицах раздела «Комиссии компаний», поэтому нужны и его права
  function setPerms(){
    var a=window.ACL;
    admin=!!(a&&a.can('dict','edit'));
    canComm=!!(a&&a.can('commissions','view'));
    editC=admin&&!!(a&&a.can('commissions','edit')&&a.can('commissions','add')&&a.can('commissions','del'));
    canMed=!!(a&&a.can('mediators','view'));
    editM=admin&&!!(a&&a.can('mediators','edit')&&a.can('mediators','add'));
    canTr=!!(a&&a.can('notary','view'));
    editP=admin&&!!(a&&a.isAdmin()); // прайс в базе меняет только администратор
  }
  function init(){
    var r=APPS.refs();setPerms();apps=r.apps;
    dS=r.services.map(function(x){return {id:x.id,name:x.name,orig:x.name,
      docs:(x.docs||[]).map(function(d){return {id:d.id,name:d.name,extra:!!d.extra}})}});
    dH=r.holidays.map(function(h){return {key:h.day,day:h.day,name:h.name,scope:h.scope}});
    baseS=JSON.stringify(dS);baseH=JSON.stringify(dH);
  }
  function loadRes(){
    return sb.from('residence_types').select('id,name,notify_months,sort_order').order('sort_order').order('name').then(function(r){
      if(r.error){toast('Не удалось загрузить резиденции: '+r.error.message);dR=[]}
      else dR=(r.data||[]).map(function(x){return {id:x.id,name:x.name,months:String(x.notify_months),orig:x.name}});
      baseR=JSON.stringify(dR);
    });
  }
  /* ---------- банки ---------- */
  function loadBanks(){
    return sb.from('banks').select('id,name,sort_order').order('sort_order').order('name').then(function(r){
      bankErr=!!r.error;
      if(r.error){toast('Не удалось загрузить банки: '+r.error.message);dB=[]}
      else dB=(r.data||[]).map(function(x){return {id:x.id,name:x.name}});
      baseB=JSON.stringify(dB);
    });
  }
  function dirtyB(){return !!dB&&JSON.stringify(dB)!==baseB}
  function bankUsage(name){
    var n=name.toUpperCase();
    return C.getClients().filter(function(c){
      return [{bank:c.bank_name}].concat(c.more_accounts||[]).some(function(x){return String(x.bank||'').toUpperCase()===n});
    }).length;
  }
  function banksHtml(ro){
    if(bankErr)return '<div class="dempty">Список банков не загрузился. Если он ещё не создан в базе, выполните banks.sql.</div>';
    var h='<div class="dtools">'+(admin?'<button class="btn small" type="button" data-act="addB">+ Добавить банк</button>':'')+'</div>'
      +'<p class="dnote">Эти банки подсказываются в поле «Банк» в карточке клиента; можно вписать и любой другой. Переименование и удаление не меняют уже заполненные карточки.</p>';
    if(!dB.length)h+='<div class="dempty">В списке пока нет банков.</div>';
    else h+='<div class="drow dhead res"><span>Порядок</span><span>Название</span><span></span><span>Клиентов</span><span></span></div>';
    dB.forEach(function(o,i){
      h+='<div class="drow res"><span class="dmv"><button type="button" class="ib" data-bup="'+i+'" aria-label="Выше"'+(i&&admin?'':' disabled')+'>↑</button><button type="button" class="ib" data-bdown="'+i+'" aria-label="Ниже"'+(i<dB.length-1&&admin?'':' disabled')+'>↓</button></span>'
        +'<input class="inl" data-f="bname" data-i="'+i+'" value="'+esc(o.name)+'" aria-label="Название банка" placeholder="Название" autocomplete="off"'+ro+'><span></span>'
        +'<span class="du">'+((o.name&&bankUsage(o.name))||'—')+'</span>'
        +'<button type="button" class="ib del" data-bdel="'+i+'" aria-label="Удалить"'+ro+'>×</button></div>';
    });
    return h;
  }
  function saveBanks(){
    var base=JSON.parse(baseB),keep={},chain=Promise.resolve();
    dB.forEach(function(o){if(o.id!=null)keep[o.id]=1});
    var gone=base.filter(function(o){return !keep[o.id]}).map(function(o){return o.id});
    if(gone.length)chain=chain.then(function(){return sb.from('banks').delete().in('id',gone).then(chk)});
    dB.forEach(function(o,idx){
      if(o.id!=null)chain=chain.then(function(){return sb.from('banks').update({name:o.name,sort_order:idx}).eq('id',o.id).then(chk)});
    });
    var fresh=[];dB.forEach(function(o,idx){if(o.id==null)fresh.push({name:o.name,sort_order:idx})});
    if(fresh.length)chain=chain.then(function(){return sb.from('banks').insert(fresh).then(chk)});
    return chain;
  }
  /* ---------- ставки комиссий ---------- */
  function prodInfo(){return window.COMM&&COMM.GROUPS?COMM:{GROUPS:[],PROD:{}}}
  function numStr(v){return v==null?'':String(+v)}
  function num(s){return Number(String(s).replace(/\s/g,'').replace(',','.'))}
  function loadComm(){
    setPerms();
    if(!canComm){dC=[];baseC=JSON.stringify(dC);return Promise.resolve()}
    return Promise.all([
      sb.from('commission_companies').select('id,number,name').order('number'),
      sb.from('commission_rates').select('company_id,product,rate_type,rate')
    ]).then(function(rs){
      var bad=rs[0].error||rs[1].error;
      if(bad){toast('Не удалось загрузить ставки комиссий: '+bad.message);dC=[]}
      else{
        var order=Object.keys(prodInfo().PROD),by={};
        (rs[1].data||[]).forEach(function(x){(by[x.company_id]=by[x.company_id]||[]).push({product:x.product,type:x.rate_type,rate:numStr(x.rate)})});
        dC=(rs[0].data||[]).map(function(c){
          var l=(by[c.id]||[]).sort(function(a,b){return order.indexOf(a.product)-order.indexOf(b.product)});
          return {id:c.id,number:c.number,name:c.name||'',rates:l};
        });
      }
      baseC=JSON.stringify(dC);
    });
  }
  function dirtyC(){return !!dC&&JSON.stringify(dC)!==baseC}
  function compCount(){return dC?dC.length:0}
  function firstFree(c){
    var used={};c.rates.forEach(function(x){used[x.product]=1});
    var all=Object.keys(prodInfo().PROD);
    for(var k=0;k<all.length;k++)if(!used[all[k]])return all[k];
    return null;
  }
  /* ---------- посредники (таблица mediators; несколько телефонов хранятся в колонке phone через запятую) ---------- */
  function splitPhones(v){return String(v||'').split(/[;,\n]+/).map(function(x){return x.trim()}).filter(Boolean)}
  function joinPhones(l){return l.map(function(x){return x.trim()}).filter(Boolean).join(', ')||null}
  // Номера с WhatsApp хранятся в колонке phone_wa тем же списком через запятую; в окне это m.wa[k] рядом с m.phones[k]
  var waCol=true;
  // Ссылка на чат WhatsApp — как в карточке клиента: без «+» 9 цифр считаются испанским номером
  function waLink(ph){
    var t=String(ph||'').trim(),d=t.replace(/\D/g,'');
    if(!d)return '';
    if(t.charAt(0)!=='+'){if(d.indexOf('00')===0)d=d.slice(2);else if(d.length===9)d='34'+d}
    return d.length>=8&&d.length<=15?'https://wa.me/'+d:'';
  }
  function waPhones(m){return joinPhones(m.phones.filter(function(x,k){return m.wa[k]}))}
  function loadMed(){
    setPerms();
    if(!canMed){dM=[];baseM=JSON.stringify(dM);return Promise.resolve()}
    var q=function(cols){return sb.from('mediators').select(cols).order('name')};
    // пока колонки phone_wa нет в базе, посредники загружаются и сохраняются без галочки
    return q('id,name,phone,phone_wa').then(function(r){
      waCol=!r.error;
      return r.error?q('id,name,phone'):r;
    }).then(function(r){
      if(r.error){toast('Не удалось загрузить посредников: '+r.error.message);dM=[]}
      else dM=(r.data||[]).map(function(m){var ph=splitPhones(m.phone),on=splitPhones(m.phone_wa);
        return {id:m.id,name:m.name||'',phones:ph,wa:ph.map(function(x){return on.indexOf(x)>=0})}});
      baseM=JSON.stringify(dM);
    });
  }
  /* ---------- прайс переводов ---------- */
  function loadTr(){
    setPerms();
    if(!canTr){dP=[];baseP=JSON.stringify(dP);return Promise.resolve()}
    return sb.from('price_items').select('id,code,name,price,qty_label,sort_order').eq('section','notary').order('sort_order').order('id').then(function(r){
      if(r.error){toast('Не удалось загрузить прайс переводов: '+r.error.message);dP=[]}
      else dP=(r.data||[]).map(function(x){return {id:x.id,name:x.name||'',code:x.code||'',price:x.price==null?'':String(+x.price).replace('.',','),qty:x.qty_label||''}});
      baseP=JSON.stringify(dP);
    });
  }
  function dirtyP(){return !!dP&&JSON.stringify(dP)!==baseP}
  function transHtml(){
    var ro=editP?'':' disabled';
    var h='<div class="dtools">'+(editP?'<button class="btn small" type="button" data-act="addP">+ Новый перевод</button>':'')+'</div>'
      +'<p class="dnote">Эти переводы выбираются во вкладке «Нотариальные переводы». Цена подставляется в новую строку.</p>'
      +(editP?'':'<p class="dnote">Менять прайс может только администратор.</p>');
    if(!dP.length)return h+'<div class="dempty">Переводов в прайсе пока нет.</div>';
    h+='<div class="drow dhead tr"><span>Порядок</span><span>Название перевода</span><span>Код</span><span>Цена, €</span><span>Подпись количества</span><span></span></div>';
    dP.forEach(function(o,i){
      function inp(f,v,label,mode){return '<input class="inl" type="text"'+(mode?' inputmode="decimal"':'')+' autocomplete="off" data-f="'+f+'" data-i="'+i+'" value="'+esc(v)+'" aria-label="'+label+'" placeholder="'+label+'"'+ro+'>'}
      h+='<div class="drow tr"><span class="dmv"><button type="button" class="ib" data-pup="'+i+'" aria-label="Выше"'+(i&&editP?'':' disabled')+'>↑</button><button type="button" class="ib" data-pdown="'+i+'" aria-label="Ниже"'+(i<dP.length-1&&editP?'':' disabled')+'>↓</button></span>'
        +inp('pname',o.name,'Название')+inp('pcode',o.code,'Код')+inp('pprice',o.price,'Цена',1)+inp('pqty',o.qty,'Подпись количества')
        +'<button type="button" class="ib del" data-pdel="'+i+'" aria-label="Удалить"'+ro+'>×</button></div>';
    });
    return h;
  }
  // удаление позиции убирает и суммы клиентов по ней — спрашиваем, зная, сколько их
  function delTr(i){
    var o=dP[i];
    if(o.id==null){dP.splice(i,1);rerender();return}
    sb.from('client_amounts').select('client_id').eq('item_id',o.id).then(function(r){
      if(r.error){toast('Ошибка: '+r.error.message);return}
      var n={};(r.data||[]).forEach(function(x){n[x.client_id]=1});n=Object.keys(n).length;
      if(!window.confirm('Удалить «'+o.name+'» из прайса?'+(n?' Суммы у клиентов ('+n+') по этому переводу тоже удалятся после сохранения.':'')))return;
      var at=dP.indexOf(o);if(at>=0){dP.splice(at,1);rerender()}
    });
  }
  function saveTrans(){
    var base=JSON.parse(baseP),was={},keep={},chain=Promise.resolve(),fresh=[];
    base.forEach(function(b,i){was[b.id]={o:b,i:i}});
    dP.forEach(function(o){if(o.id!=null)keep[o.id]=1});
    var gone=base.filter(function(b){return !keep[b.id]}).map(function(b){return b.id});
    if(gone.length)chain=chain.then(function(){return sb.from('price_items').delete().in('id',gone).then(chk)});
    dP.forEach(function(o,idx){
      var row={name:o.name,code:o.code||null,price:o.price===''?null:num(o.price),qty_label:o.qty||null,sort_order:idx+1};
      if(o.id==null){row.section='notary';fresh.push(row);return}
      var w=was[o.id];
      if(w.i===idx&&JSON.stringify(w.o)===JSON.stringify(o))return;
      chain=chain.then(function(){return sb.from('price_items').update(row).eq('id',o.id).then(chk)});
    });
    if(fresh.length)chain=chain.then(function(){return sb.from('price_items').insert(fresh).then(chk)});
    return chain;
  }
  function dirtyM(){return !!dM&&JSON.stringify(dM)!==baseM}
  function medsHtml(){
    var ro=editM?'':' disabled';
    var h='<div class="dtools">'+(editM?'<button class="btn small" type="button" data-act="addM">+ Новый посредник</button>':'')+'</div>'
      +'<p class="dnote">Посредники выбираются во вкладке «Комиссии посредникам». Телефонов у посредника может быть несколько. Посредников удалить нельзя, чтобы не потерять выплаты.</p>'
      +(editM||!canMed?'':'<p class="dnote">Менять посредников может администратор с правом изменения раздела «Комиссии посредникам».</p>');
    if(!dM.length)return h+'<div class="dempty">Посредников пока нет.</div>';
    h+='<div class="mdrow dhead"><span>Имя посредника</span><span>Телефоны</span></div>';
    dM.forEach(function(m,i){
      h+='<div class="mdrow"><input class="inl" data-f="mname" data-i="'+i+'" value="'+esc(m.name)+'" placeholder="Имя посредника" aria-label="Имя посредника" autocomplete="off"'+ro+'><div class="mph">';
      m.phones.forEach(function(ph,k){
        h+='<div class="mpl"><input class="inl" type="tel" data-f="mphone" data-i="'+i+'" data-k="'+k+'" value="'+esc(ph)+'" placeholder="Телефон" aria-label="Телефон '+(k+1)+'" autocomplete="off"'+ro+'>'
          +(editM?'<button type="button" class="ib del" data-mpdel="'+i+':'+k+'" aria-label="Удалить телефон">×</button>':'')+'</div>';
        if(waCol){
          var wl=m.wa[k]?waLink(ph):'';
          h+='<div class="mwa"><label><input type="checkbox" data-f="mwa" data-i="'+i+'" data-k="'+k+'"'+(m.wa[k]?' checked':'')+ro+'> WhatsApp на этом номере</label>'
            +'<a class="wa-link" target="_blank" rel="noopener"'+(wl?' href="'+wl+'"':' hidden')+'>Открыть чат</a></div>';
        }
      });
      if(!m.phones.length&&!editM)h+='<span class="du">—</span>';
      if(editM)h+='<button type="button" class="btn small ghost cadd" data-mpadd="'+i+'">+ Телефон</button>';
      h+='</div></div>';
    });
    return h;
  }
  function compLabel(c){return c.name||'Без названия'}
  function ratesHtml(){
    var ro=editC?'':' disabled',I=prodInfo();
    var h='<div class="dtools">'+(editC?'<button class="btn small" type="button" data-act="addC">+ Новая компания</button>':'')+'</div>'
      +'<p class="dnote">Ставка подставляется в новую строку во вкладке «Комиссии компаний», когда выбраны компания и услуга. Старые строки не пересчитываются. Процент считается от суммы договора, «€ фикс.» — фиксированная сумма комиссии (значок рядом со ставкой переключает вид). Название компании меняется в блоке «Компании» и сразу обновляется во всех услугах.</p>'
      +(editC||!canComm?'':'<p class="dnote">Менять ставки может администратор с правом изменения раздела «Комиссии компаний».</p>');
    h+='<h4 class="dgh">Компании</h4>';
    if(!dC.length)h+='<div class="dempty">Компаний пока нет.</div>';
    dC.forEach(function(c,i){
      h+='<div class="drow cn"><input class="inl" data-f="cname" data-i="'+i+'" value="'+esc(c.name)+'" placeholder="Название компании" aria-label="Название компании" autocomplete="off"'+ro+'></div>';
    });
    h+='<h4 class="dgh">Ставки по услугам</h4><div class="drow dhead rt"><span>Название</span><span>Ставка</span><span></span></div>';
    I.GROUPS.forEach(function(g){g.p.forEach(function(pr){
      var prod=pr[0],rows=[];
      dC.forEach(function(c,i){c.rates.forEach(function(x,k){if(x.product===prod)rows.push({c:c,i:i,x:x,k:k})})});
      h+='<div class="cgrp"><div class="cgt">'+esc(I.PROD[prod].l)+'</div>';
      rows.forEach(function(r){
        var fix=r.x.type==='fix';
        h+='<div class="drow rt"><select class="inl" data-f="rcomp" data-i="'+r.i+'" data-k="'+r.k+'" aria-label="Компания"'+ro+'>'
          +dC.map(function(c,j){
            var busyC=j!==r.i&&c.rates.some(function(y){return y.product===prod});
            return '<option value="'+j+'"'+(j===r.i?' selected':'')+(busyC?' disabled':'')+'>'+esc(compLabel(c))+'</option>';
          }).join('')+'</select>'
          +'<span class="cmrate'+(fix?' fix':'')+'"><input class="inl rt" type="text" inputmode="decimal" data-f="crate" data-i="'+r.i+'" data-k="'+r.k+'" value="'+esc(r.x.rate)+'" aria-label="Ставка" placeholder="0"'+ro+'>'
          +(editC?'<button type="button" class="cmunit" data-cunit="'+r.i+':'+r.k+'" title="'+(fix?'Фиксированная сумма. Нажмите, чтобы считать процентом':'Процент. Нажмите, чтобы указать фиксированную сумму')+'">'+(fix?'€ фикс.':'%')+'</button>':'<span class="cmunit">'+(fix?'€ фикс.':'%')+'</span>')+'</span>'
          +'<button type="button" class="ib del" data-cdel="'+r.i+':'+r.k+'" aria-label="Удалить ставку"'+ro+'>×</button></div>';
      });
      if(!rows.length)h+='<div class="drow rt"><span class="du">ставок пока нет</span></div>';
      if(editC){
        var free=dC.some(function(c){return !c.rates.some(function(y){return y.product===prod})});
        h+='<div class="drow rt"><button type="button" class="btn small ghost cadd" data-padd="'+prod+'"'+(free?'':' disabled')+'>+ Компания</button></div>';
      }
      h+='</div>';
    })});
    return h;
  }
  function dirtyR(){return !!dR&&JSON.stringify(dR)!==baseR}
  function resUsage(name){return C.getClients().filter(function(c){return c.residence_type===name}).length}
  function dirtyS(){return !!dS&&JSON.stringify(dS)!==baseS}
  function dirtyH(){return !!dH&&JSON.stringify(dH)!==baseH}
  function isDirty(){return dirtyS()||dirtyH()||dirtyR()||dirtyC()||dirtyM()||dirtyP()||dirtyB()}
  function usage(name){return apps.filter(function(a){return a.service===name}).length}

  /* ---------- документы вида услуги: основной и дополнительный списки ---------- */
  var drag=null,docSeq=0;
  function newDocId(){return 'd'+Date.now().toString(36)+(++docSeq)+Math.random().toString(36).slice(2,6)}
  function docsPanel(o,i,ro){
    var h='<div class="dpanel" data-s="'+i+'">';
    [[false,'Основной список'],[true,'Дополнительный список']].forEach(function(g){
      h+='<div class="dcol" data-s="'+i+'" data-extra="'+(g[0]?1:0)+'"><h5>'+g[1]+'</h5>';
      o.docs.forEach(function(d,k){
        if(d.extra!==g[0])return;
        h+='<div class="ditem" data-s="'+i+'" data-k="'+k+'"><span class="dgrip"'+(admin?' draggable="true" title="Перетащите в нужное место или список"':'')+'>⠿</span>'
          +'<input class="inl" data-f="doc" data-s="'+i+'" data-k="'+k+'" value="'+esc(d.name)+'" placeholder="Название документа" aria-label="Название документа" autocomplete="off"'+ro+'>'
          +(admin?'<button type="button" class="ib" data-dmove="'+i+':'+k+'" title="Перенести в '+(g[0]?'основной':'дополнительный')+' список" aria-label="Перенести в '+(g[0]?'основной':'дополнительный')+' список">'+(g[0]?'←':'→')+'</button>'
          +'<button type="button" class="ib del" data-ddel="'+i+':'+k+'" aria-label="Удалить документ">×</button>':'')+'</div>';
      });
      if(admin)h+='<button type="button" class="btn small ghost" data-dadd="'+i+':'+(g[0]?1:0)+'">+ Добавить документ</button>';
      h+='</div>';
    });
    return h+'</div>';
  }
  function addDoc(i,extra){
    dS[i].docs.push({id:newDocId(),name:'',extra:extra});rerender();
    var el=document.querySelector('#dictBody [data-f="doc"][data-s="'+i+'"][data-k="'+(dS[i].docs.length-1)+'"]');if(el)el.focus();
  }
  // перенос в список extra; before — документ, перед которым поставить (иначе в конец)
  function moveDoc(i,d,extra,before){
    var l=dS[i].docs;if(d===before)return;
    l.splice(l.indexOf(d),1);d.extra=extra;
    var at=before?l.indexOf(before):-1;
    l.splice(at<0?l.length:at,0,d);rerender();
  }

  /* ---------- вывод ---------- */
  function render(){
    var m=$('dictBody');if(!m||!dS||!dR||!dC||!dM||!dP||!dB)return;
    if(seg==='rates'&&!canComm)seg='services';
    if(seg==='meds'&&!canMed)seg='services';
    if(seg==='trans'&&!canTr)seg='services';
    var ro=admin?'':' disabled';
    var h='<h2 class="dh">Справочник</h2><p class="dsub">'+(admin?'Изменения применяются после нажатия «Сохранить».':'Справочник может менять только администратор.')+'</p>'
      +'<div class="dseg" role="tablist"><button type="button" class="dsb" role="tab" data-seg="services" aria-selected="'+(seg==='services')+'">Виды услуг <span class="dn">'+dS.length+'</span></button>'
      +(canTr?'<button type="button" class="dsb" role="tab" data-seg="trans" aria-selected="'+(seg==='trans')+'">Переводы <span class="dn">'+dP.length+'</span></button>':'')
      +'<button type="button" class="dsb" role="tab" data-seg="res" aria-selected="'+(seg==='res')+'">Резиденции <span class="dn">'+dR.length+'</span></button>'
      +'<button type="button" class="dsb" role="tab" data-seg="banks" aria-selected="'+(seg==='banks')+'">Банки <span class="dn">'+dB.length+'</span></button>'
      +(canComm?'<button type="button" class="dsb" role="tab" data-seg="rates" aria-selected="'+(seg==='rates')+'">Ставки комиссий <span class="dn">'+compCount()+'</span></button>':'')
      +(canMed?'<button type="button" class="dsb" role="tab" data-seg="meds" aria-selected="'+(seg==='meds')+'">Посредники <span class="dn">'+dM.length+'</span></button>':'')
      +'<button type="button" class="dsb" role="tab" data-seg="holidays" aria-selected="'+(seg==='holidays')+'">Праздники <span class="dn">'+dH.length+'</span></button></div>';
    h+='<div class="card dcard'+(seg==='services'||seg==='trans'?' wide':'')+'">'+(seg==='services'?servicesHtml(ro):seg==='res'?resHtml(ro):seg==='banks'?banksHtml(ro):seg==='rates'?ratesHtml():seg==='meds'?medsHtml():seg==='trans'?transHtml():holidaysHtml(ro))+'</div>';
    m.innerHTML=h;
    var bar=$('dictBar');bar.hidden=!(admin&&isDirty());
  }
  function servicesHtml(ro){
    var h='<div class="dtools">'+(admin?'<button class="btn small" type="button" data-act="addS">+ Добавить вид услуги</button><span class="dsortl">Сортировать:</span><button class="btn small ghost" type="button" data-act="sortaz">А–Я</button><button class="btn small ghost" type="button" data-act="sortza">Я–А</button>':'')+'</div>'
      +'<p class="dnote">Справа от каждой услуги — основной и дополнительный списки документов: их видно в таблице «Подачи в процессе». Документ переносится из списка в список стрелкой или перетаскиванием за значок ⠿.</p>'
      +'<p class="dnote">Эти варианты выбираются в поле «Вид услуги» в подаче. Переименование меняет название у всех подач, где вариант выбран. Если удалить вариант, у подач значение останется обычным текстом.</p>';
    if(!dS.length)h+='<div class="dempty">В списке пока нет видов услуг.</div>';
    else h+='<div class="svcblock dheadb"><div class="drow dhead svc"><span>Порядок</span><span>Название</span><span>Используется</span><span></span></div><div class="drow dhead"><span>Документы для подачи</span></div></div>';
    dS.forEach(function(o,i){
      var u=o.orig?usage(o.orig):0;
      h+='<div class="svcblock"><div class="drow svc" data-i="'+i+'"><span class="dmv"><button type="button" class="ib" data-up="'+i+'" aria-label="Выше"'+(i&&admin?'':' disabled')+'>↑</button><button type="button" class="ib" data-down="'+i+'" aria-label="Ниже"'+(i<dS.length-1&&admin?'':' disabled')+'>↓</button></span>'
        +'<input class="inl" data-f="name" data-i="'+i+'" value="'+esc(o.name)+'" aria-label="Название вида услуги" placeholder="Название" autocomplete="off"'+ro+'>'
        +'<span class="du">'+(u?u+' подач':'—')+'</span>'
        +'<button type="button" class="ib del" data-del="'+i+'" aria-label="Удалить"'+ro+'>×</button></div>';
      h+=docsPanel(o,i,ro)+'</div>';
    });
    return h;
  }
  function resHtml(ro){
    var h='<div class="dtools">'+(admin?'<button class="btn small" type="button" data-act="addR">+ Добавить резиденцию</button>':'')+'</div>'
      +'<p class="dnote">Эти варианты выбираются в поле «Резиденция» в карточке клиента. «Уведомить за» — за сколько месяцев до конца «Срока действия резиденции» придёт первое уведомление в Telegram. Дальше уведомления приходят каждый месяц, в последний месяц каждую неделю, в день окончания срока и затем каждый день, пока срок не обновят или не нажмут «Прекратить уведомления» в карточке клиента. Переименование меняет название у всех клиентов, где вариант выбран. Страховки: за 2 месяца, затем каждые две недели, в день окончания и затем каждую неделю.</p>';
    if(!dR.length)h+='<div class="dempty">В списке пока нет видов резиденций.</div>';
    else h+='<div class="drow dhead res"><span>Порядок</span><span>Название</span><span>Уведомить за, мес.</span><span>Клиентов</span><span></span></div>';
    dR.forEach(function(o,i){
      var u=o.orig?resUsage(o.orig):0;
      h+='<div class="drow res" data-i="'+i+'"><span class="dmv"><button type="button" class="ib" data-rup="'+i+'" aria-label="Выше"'+(i&&admin?'':' disabled')+'>↑</button><button type="button" class="ib" data-rdown="'+i+'" aria-label="Ниже"'+(i<dR.length-1&&admin?'':' disabled')+'>↓</button></span>'
        +'<input class="inl" data-f="rname" data-i="'+i+'" value="'+esc(o.name)+'" aria-label="Название резиденции" placeholder="Название" autocomplete="off"'+ro+'>'
        +'<input class="inl" data-f="rmonths" data-i="'+i+'" value="'+esc(o.months)+'" aria-label="Уведомить за, месяцев" placeholder="мес." inputmode="numeric" maxlength="2" autocomplete="off"'+ro+'>'
        +'<span class="du">'+(u||'—')+'</span>'
        +'<button type="button" class="ib del" data-rdel="'+i+'" aria-label="Удалить"'+ro+'>×</button></div>';
    });
    return h;
  }
  function holidaysHtml(ro){
    var today=todayIso();
    var h='<div class="dtools">'+(admin?'<button class="btn small" type="button" data-act="addH">+ Добавить праздник</button><button class="btn small ghost" type="button" data-act="sortH">Сортировать по дате</button>':'')
      +'<label class="chk2"><input type="checkbox" id="dPast"'+(showPast?' checked':'')+'> Показывать прошедшие</label></div>'
      +'<p class="dnote">Эти дни не считаются рабочими при расчёте срока ответа на дозапрос (10 рабочих дней). Субботы и воскресенья пропускаются всегда. Заполнен календарь Аликанте: национальные и региональные праздники на 2026–2027 годы и местные на 2026 год. Местные праздники на 2027 год добавьте, когда их опубликуют.</p>';
    var rows=dH.map(function(o,i){return {o:o,i:i}}).filter(function(r){return showPast||!validIso(r.o.day)||r.o.day>=today||!r.o.key});
    if(!rows.length)h+='<div class="dempty">Нет праздников для показа.</div>';
    else h+='<div class="drow dhead hol"><span>Дата</span><span>Название</span><span>Вид</span><span></span></div>';
    rows.forEach(function(r){
      var o=r.o,i=r.i,past=validIso(o.day)&&o.day<today;
      h+='<div class="drow hol'+(past?' past':'')+'" data-i="'+i+'">'
        +'<input class="inl" data-f="day" data-i="'+i+'" value="'+esc(isoToRu(o.day))+'" placeholder="ДД.ММ.ГГГГ" maxlength="10" inputmode="numeric" aria-label="Дата" autocomplete="off"'+ro+'>'
        +'<input class="inl" data-f="hname" data-i="'+i+'" value="'+esc(o.name)+'" placeholder="Название" aria-label="Название праздника" autocomplete="off"'+ro+'>'
        +'<select class="inl" data-f="scope" data-i="'+i+'" aria-label="Вид праздника"'+ro+'>'+SCOPES.map(function(s){return '<option value="'+s[0]+'"'+(o.scope===s[0]?' selected':'')+'>'+s[1]+'</option>'}).join('')+'</select>'
        +'<button type="button" class="ib del" data-hdel="'+i+'" aria-label="Удалить"'+ro+'>×</button></div>';
    });
    return h;
  }

  /* ---------- действия ---------- */
  function rerender(){var m=$('dictPane'),st=m.scrollTop;render();m.scrollTop=st}
  $('dictBody').addEventListener('click',function(e){
    var t=e.target.closest('button');if(!t)return;
    if(t.hasAttribute('data-seg')){seg=t.getAttribute('data-seg');rerender();return}
    if(!admin)return;
    var act=t.getAttribute('data-act');
    var pr=(t.getAttribute('data-dmove')||t.getAttribute('data-ddel')||t.getAttribute('data-dadd')||'').split(':').map(Number);
    if(t.hasAttribute('data-dadd')){addDoc(pr[0],!!pr[1]);return}
    if(t.hasAttribute('data-dmove')){var md=dS[pr[0]].docs[pr[1]];moveDoc(pr[0],md,!md.extra);return}
    if(t.hasAttribute('data-ddel')){dS[pr[0]].docs.splice(pr[1],1);rerender();return}
    if(act==='addS'){dS.push({id:null,name:'',orig:'',docs:[]});rerender();var l=document.querySelectorAll('#dictBody [data-f="name"]');if(l.length)l[l.length-1].focus();return}
    if(act==='sortaz'||act==='sortza'){dS.sort(function(a,b){return (act==='sortaz'?1:-1)*a.name.localeCompare(b.name,'ru')});rerender();return}
    if(act==='addH'){dH.unshift({key:null,day:'',name:'',scope:'local'});showPast=true;rerender();var f=document.querySelector('#dictBody [data-f="day"]');if(f)f.focus();return}
    if(act==='addB'){dB.push({id:null,name:''});rerender();var bn=document.querySelectorAll('#dictBody [data-f="bname"]');if(bn.length)bn[bn.length-1].focus();return}
    if(t.hasAttribute('data-bup')||t.hasAttribute('data-bdown')){
      var x=+(t.getAttribute('data-bup')||t.getAttribute('data-bdown')),y=t.hasAttribute('data-bup')?x-1:x+1;
      if(y<0||y>=dB.length)return;
      dB.splice(y,0,dB.splice(x,1)[0]);rerender();return;
    }
    if(t.hasAttribute('data-bdel')){dB.splice(+t.getAttribute('data-bdel'),1);rerender();return}
    if(act==='addR'){dR.push({id:null,name:'',months:'2',orig:''});rerender();var r=document.querySelectorAll('#dictBody [data-f="rname"]');if(r.length)r[r.length-1].focus();return}
    if(t.hasAttribute('data-rup')||t.hasAttribute('data-rdown')){
      var a=+(t.getAttribute('data-rup')||t.getAttribute('data-rdown')),b=t.hasAttribute('data-rup')?a-1:a+1;
      if(b<0||b>=dR.length)return;
      dR.splice(b,0,dR.splice(a,1)[0]);rerender();return;
    }
    if(t.hasAttribute('data-rdel')){
      var k=+t.getAttribute('data-rdel'),ro=dR[k],ru=ro.orig?resUsage(ro.orig):0;
      if(ru&&!window.confirm('Резиденция «'+ro.name+'» выбрана у клиентов: '+ru+'. После удаления у них останется обычный текст, уведомления по ним приходить не будут. Удалить?'))return;
      dR.splice(k,1);rerender();return;
    }
    if(act==='addP'&&editP){
      dP.push({id:null,name:'',code:'',price:'',qty:''});rerender();
      var pn=document.querySelectorAll('#dictBody [data-f="pname"]');if(pn.length)pn[pn.length-1].focus();return;
    }
    if((t.hasAttribute('data-pup')||t.hasAttribute('data-pdown'))&&editP){
      var x=+(t.getAttribute('data-pup')||t.getAttribute('data-pdown')),y=t.hasAttribute('data-pup')?x-1:x+1;
      if(y<0||y>=dP.length)return;
      dP.splice(y,0,dP.splice(x,1)[0]);rerender();return;
    }
    if(t.hasAttribute('data-pdel')&&editP){delTr(+t.getAttribute('data-pdel'));return}
    if(act==='addM'&&editM){
      dM.push({id:null,name:'',phones:[''],wa:[false]});rerender();
      var mn=document.querySelectorAll('#dictBody [data-f="mname"]');if(mn.length)mn[mn.length-1].focus();return;
    }
    if(t.hasAttribute('data-mpadd')&&editM){
      var mi=+t.getAttribute('data-mpadd');dM[mi].phones.push('');dM[mi].wa.push(false);rerender();
      var pf=document.querySelector('#dictBody [data-f="mphone"][data-i="'+mi+'"][data-k="'+(dM[mi].phones.length-1)+'"]');if(pf)pf.focus();return;
    }
    if(t.hasAttribute('data-mpdel')&&editM){
      var md=t.getAttribute('data-mpdel').split(':').map(Number);dM[md[0]].phones.splice(md[1],1);dM[md[0]].wa.splice(md[1],1);rerender();return;
    }
    if(act==='addC'&&editC){
      var nn=dC.reduce(function(m,c){return Math.max(m,c.number)},0)+1;
      dC.push({id:null,number:nn,name:'',rates:[]});rerender();
      var cn=document.querySelectorAll('#dictBody [data-f="cname"]');if(cn.length)cn[cn.length-1].focus();return;
    }
    if(t.hasAttribute('data-padd')&&editC){
      var pp=t.getAttribute('data-padd'),pi=-1;
      dC.forEach(function(c,j){if(pi<0&&!c.rates.some(function(y){return y.product===pp}))pi=j});
      if(pi<0)return;
      dC[pi].rates.push({product:pp,type:pp==='electricity'?'fix':'pct',rate:''});rerender();
      var rf=document.querySelector('#dictBody [data-f="crate"][data-i="'+pi+'"][data-k="'+(dC[pi].rates.length-1)+'"]');if(rf)rf.focus();return;
    }
    if(t.hasAttribute('data-cunit')&&editC){
      var cu=t.getAttribute('data-cunit').split(':').map(Number),cx=dC[cu[0]].rates[cu[1]];
      cx.type=cx.type==='fix'?'pct':'fix';rerender();return;
    }
    if(t.hasAttribute('data-cdel')&&editC){
      var cd=t.getAttribute('data-cdel').split(':').map(Number);
      dC[cd[0]].rates.splice(cd[1],1);rerender();return;
    }
    if(act==='sortH'){dH.sort(function(a,b){return a.day<b.day?-1:a.day>b.day?1:0});rerender();return}
    var i;
    if(t.hasAttribute('data-up')||t.hasAttribute('data-down')){
      i=+(t.getAttribute('data-up')||t.getAttribute('data-down'));var j=t.hasAttribute('data-up')?i-1:i+1;
      if(j<0||j>=dS.length)return;
      dS.splice(j,0,dS.splice(i,1)[0]);rerender();return;
    }
    if(t.hasAttribute('data-del')){
      i=+t.getAttribute('data-del');var o=dS[i],u=o.orig?usage(o.orig):0;
      if(u&&!window.confirm('Вид услуги «'+o.name+'» выбран у подач: '+u+'. После удаления у них останется обычный текст. Удалить?'))return;
      dS.splice(i,1);rerender();return;
    }
    if(t.hasAttribute('data-hdel')){dH.splice(+t.getAttribute('data-hdel'),1);rerender();return}
  });
  $('dictBody').addEventListener('input',function(e){
    var el=e.target,f=el.getAttribute('data-f');if(!f||!admin)return;
    var i=+el.getAttribute('data-i');
    if(f==='doc')dS[+el.getAttribute('data-s')].docs[+el.getAttribute('data-k')].name=el.value;
    else if(f==='name')dS[i].name=el.value;
    else if(f==='hname')dH[i].name=el.value;
    else if(f==='rname')dR[i].name=el.value;
    else if(f==='bname')dB[i].name=el.value;
    else if(f==='mname'&&editM)dM[i].name=el.value;
    else if((f==='mphone'||f==='mwa')&&editM){
      var pk=+el.getAttribute('data-k');
      if(f==='mphone')dM[i].phones[pk]=el.value;else dM[i].wa[pk]=el.checked;
      var a=(f==='mphone'?el.parentNode.nextElementSibling:el.closest('.mwa'));
      if(a&&(a=a.querySelector('a'))){
        var wl=dM[i].wa[pk]?waLink(dM[i].phones[pk]):'';
        a.hidden=!wl;if(wl)a.href=wl;else a.removeAttribute('href');
      }
    }
    else if(f==='pname'&&editP)dP[i].name=el.value;
    else if(f==='pcode'&&editP)dP[i].code=el.value;
    else if(f==='pqty'&&editP)dP[i].qty=el.value;
    else if(f==='pprice'&&editP){var pv=el.value.replace(/[^\d.,]/g,'');if(pv!==el.value)el.value=pv;dP[i].price=pv}
    else if(f==='cname'&&editC)dC[i].name=el.value;
    else if(f==='crate'&&editC){var cv=el.value.replace(/[^\d.,]/g,'');if(cv!==el.value)el.value=cv;dC[i].rates[+el.getAttribute('data-k')].rate=cv}
    else if(f==='rmonths'){var dv=el.value.replace(/\D/g,'').slice(0,2);if(dv!==el.value)el.value=dv;dR[i].months=dv}
    else if(f==='day'){var mv=maskDate(el.value);if(mv!==el.value){el.value=mv}dH[i].day=ruToIso(mv)||mv}
    $('dictBar').hidden=!isDirty();
  });
  // Enter в названии документа добавляет следующий в тот же список
  $('dictBody').addEventListener('keydown',function(e){
    var el=e.target;if(e.key!=='Enter'||!admin||el.getAttribute('data-f')!=='doc')return;
    e.preventDefault();var i=+el.getAttribute('data-s');
    if(el.value.trim())addDoc(i,dS[i].docs[+el.getAttribute('data-k')].extra);
  });
  $('dictBody').addEventListener('dragstart',function(e){
    var it=e.target.closest&&e.target.closest('.ditem');if(!it||!admin)return;
    drag={s:+it.getAttribute('data-s'),d:dS[+it.getAttribute('data-s')].docs[+it.getAttribute('data-k')]};
    e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',drag.d.name);e.dataTransfer.setDragImage(it,10,10);
  });
  function dropCol(e){var c=drag&&e.target.closest&&e.target.closest('.dcol');return c&&+c.getAttribute('data-s')===drag.s?c:null}
  function unmark(){Array.prototype.forEach.call(document.querySelectorAll('#dictBody .dcol.over'),function(c){c.classList.remove('over')})}
  $('dictBody').addEventListener('dragover',function(e){
    var c=dropCol(e);if(!c)return;
    e.preventDefault();if(!c.classList.contains('over')){unmark();c.classList.add('over')}
  });
  $('dictBody').addEventListener('drop',function(e){
    var c=dropCol(e);if(!c)return;
    e.preventDefault();
    var it=e.target.closest('.ditem'),d=drag.d,i=drag.s;drag=null;
    moveDoc(i,d,c.getAttribute('data-extra')==='1',it?dS[i].docs[+it.getAttribute('data-k')]:null);
  });
  $('dictBody').addEventListener('dragend',function(){drag=null;unmark()});
  $('dictBody').addEventListener('change',function(e){
    var el=e.target;
    if(el.id==='dPast'){showPast=el.checked;rerender();return}
    if(el.getAttribute('data-f')==='rcomp'&&editC){
      var fi=+el.getAttribute('data-i'),fk=+el.getAttribute('data-k'),ti=+el.value;
      var mv=dC[fi].rates.splice(fk,1)[0];dC[ti].rates.push(mv);rerender();return;
    }
    if(el.getAttribute('data-f')==='scope'&&admin){dH[+el.getAttribute('data-i')].scope=el.value;$('dictBar').hidden=!isDirty()}
  });
  $('dictCancel').addEventListener('click',function(){init();Promise.all([loadRes(),loadComm(),loadMed(),loadTr(),loadBanks()]).then(function(){render();toast('Изменения отменены')})});
  $('dictSave').addEventListener('click',save);

  /* ---------- сохранение ---------- */
  function fail(msg,sel){toast(msg);if(sel){var el=document.querySelector(sel);if(el)el.focus()}}
  function chk(r){if(r&&r.error)throw r.error}
  function save(){
    if(busy||!admin)return;
    var i,seen={};
    if(dirtyS()){
      for(i=0;i<dS.length;i++){
        var nm=dS[i].name.trim().replace(/\s+/g,' ');dS[i].name=nm;
        if(!nm){seg='services';rerender();return fail('Заполните название у каждого вида услуги','[data-f="name"][data-i="'+i+'"]')}
        if(seen[nm.toLowerCase()]){seg='services';rerender();return fail('Названия видов услуг не должны повторяться: «'+nm+'»','[data-f="name"][data-i="'+i+'"]')}
        seen[nm.toLowerCase()]=1;
        // пустые строки документов не сохраняются
        dS[i].docs.forEach(function(d){d.name=d.name.trim().replace(/\s+/g,' ')});
        dS[i].docs=dS[i].docs.filter(function(d){return d.name});
      }
    }
    if(dirtyH()){
      seen={};
      for(i=0;i<dH.length;i++){
        var o=dH[i];o.name=o.name.trim();
        if(!validIso(o.day)){seg='holidays';showPast=true;rerender();return fail('Дата праздника в формате ДД.ММ.ГГГГ','[data-f="day"][data-i="'+i+'"]')}
        if(!o.name){seg='holidays';showPast=true;rerender();return fail('Заполните название праздника','[data-f="hname"][data-i="'+i+'"]')}
        if(seen[o.day]){seg='holidays';showPast=true;rerender();return fail('Дата '+isoToRu(o.day)+' указана дважды','[data-f="day"][data-i="'+i+'"]')}
        seen[o.day]=1;
      }
    }
    if(dirtyR()){
      seen={};
      for(i=0;i<dR.length;i++){
        var rn=dR[i].name.trim().replace(/\s+/g,' ');dR[i].name=rn;
        if(!rn){seg='res';rerender();return fail('Заполните название у каждой резиденции','[data-f="rname"][data-i="'+i+'"]')}
        if(seen[rn.toLowerCase()]){seg='res';rerender();return fail('Названия резиденций не должны повторяться: «'+rn+'»','[data-f="rname"][data-i="'+i+'"]')}
        seen[rn.toLowerCase()]=1;
        var mo=parseInt(dR[i].months,10);
        if(isNaN(mo)||mo<0||mo>24){seg='res';rerender();return fail('«Уведомить за» — число месяцев от 0 до 24','[data-f="rmonths"][data-i="'+i+'"]')}
      }
    }
    if(dirtyB()){
      seen={};
      for(i=0;i<dB.length;i++){
        var bk=dB[i].name.trim().replace(/\s+/g,' ');dB[i].name=bk;
        if(!bk){seg='banks';rerender();return fail('Заполните название у каждого банка','[data-f="bname"][data-i="'+i+'"]')}
        if(seen[bk.toLowerCase()]){seg='banks';rerender();return fail('Банки не должны повторяться: «'+bk+'»','[data-f="bname"][data-i="'+i+'"]')}
        seen[bk.toLowerCase()]=1;
      }
    }
    if(dirtyM()){
      for(i=0;i<dM.length;i++){
        dM[i].name=dM[i].name.trim().replace(/\s+/g,' ');
        if(!dM[i].name){seg='meds';rerender();return fail('Заполните имя посредника','[data-f="mname"][data-i="'+i+'"]')}
        var md=dM[i];
        md.wa=md.wa.filter(function(x,k){return md.phones[k].trim()});
        md.phones=md.phones.map(function(x){return x.trim()}).filter(Boolean);
      }
    }
    if(dirtyC()){
      for(i=0;i<dC.length;i++){
        var cc=dC[i];cc.name=cc.name.trim().replace(/\s+/g,' ');
        if(!cc.id&&!cc.name){seg='rates';rerender();return fail('Заполните название компании','[data-f="cname"][data-i="'+i+'"]')}
        // пустые строки ставок не сохраняются
        cc.rates=cc.rates.filter(function(x){return x.product||x.rate!==''});
        seen={};
        for(var k=0;k<cc.rates.length;k++){
          var cx=cc.rates[k],cn=num(cx.rate);
          if(seen[cx.product]){seg='rates';rerender();return fail('Услуга у компании указана дважды','[data-f="crate"][data-i="'+i+'"][data-k="'+k+'"]')}
          seen[cx.product]=1;
          if(cx.rate===''||!isFinite(cn)||cn<0){seg='rates';rerender();return fail('Укажите ставку числом','[data-f="crate"][data-i="'+i+'"][data-k="'+k+'"]')}
          if(cx.type==='pct'&&cn>100){seg='rates';rerender();return fail('Процент не может быть больше 100','[data-f="crate"][data-i="'+i+'"][data-k="'+k+'"]')}
        }
      }
    }
    if(dirtyP()){
      seen={};
      for(i=0;i<dP.length;i++){
        var tn=dP[i].name.trim().replace(/\s+/g,' ');dP[i].name=tn;dP[i].code=dP[i].code.trim();dP[i].qty=dP[i].qty.trim();
        if(!tn){seg='trans';rerender();return fail('Заполните название у каждого перевода','[data-f="pname"][data-i="'+i+'"]')}
        if(seen[tn.toLowerCase()]){seg='trans';rerender();return fail('Названия переводов не должны повторяться: «'+tn+'»','[data-f="pname"][data-i="'+i+'"]')}
        seen[tn.toLowerCase()]=1;
        if(dP[i].price!==''&&!isFinite(num(dP[i].price))){seg='trans';rerender();return fail('Цена вводится числом','[data-f="pprice"][data-i="'+i+'"]')}
      }
    }
    busy=true;$('dictSave').disabled=true;
    var chain=Promise.resolve();
    if(dirtyS())chain=chain.then(saveServices);
    if(dirtyH())chain=chain.then(saveHolidays);
    var resChanged=dirtyR();
    if(resChanged)chain=chain.then(saveRes);
    var banksChanged=dirtyB();
    if(banksChanged)chain=chain.then(saveBanks);
    if(dirtyC())chain=chain.then(saveComm);
    if(dirtyM())chain=chain.then(saveMed);
    if(dirtyP())chain=chain.then(saveTrans);
    chain.then(function(){toast('Справочник сохранён')},function(err){
      toast('Ошибка: '+(err&&err.code==='23505'?'такое значение уже есть':(err&&err.message||'не удалось сохранить')));
    }).then(function(){
      busy=false;$('dictSave').disabled=false;
      if(C.clearPriceItemCache)C.clearPriceItemCache();
      return Promise.all([APPS.refreshRefs(),loadRes(),loadComm(),loadMed(),loadTr(),loadBanks(),window.REVIEW&&REVIEW.refreshLook?REVIEW.refreshLook():null,(resChanged||banksChanged)&&C.reloadClients?C.reloadClients():null]).then(function(){
        init();render();
      });
    });
  }
  function saveMed(){
    var base=JSON.parse(baseM),was={},chain=Promise.resolve(),fresh=[];
    base.forEach(function(b){was[b.id]=b});
    dM.forEach(function(m){
      var b=m.id!=null?was[m.id]:null,row={name:m.name,phone:joinPhones(m.phones)};
      if(waCol)row.phone_wa=waPhones(m);
      if(!b){fresh.push(row);return}
      if(b.name!==m.name||joinPhones(b.phones)!==row.phone||(waCol&&waPhones(b)!==row.phone_wa))chain=chain.then(function(){return sb.from('mediators').update(row).eq('id',m.id).then(chk)});
    });
    if(fresh.length)chain=chain.then(function(){return sb.from('mediators').insert(fresh).then(chk)});
    return chain;
  }
  function rateMap(c){var m={};c.rates.forEach(function(x){m[x.product]=x});return m}
  function saveComm(){
    var base=JSON.parse(baseC),was0={},chain=Promise.resolve();
    base.forEach(function(b){was0[b.id]=b});
    dC.forEach(function(c){
      chain=chain.then(function(){
        var b=c.id!=null?was0[c.id]:null,nm=c.name||null,step;
        if(!b)step=sb.from('commission_companies').insert({number:c.number,name:nm}).select('id').single().then(function(r){chk(r);c.id=r.data.id});
        else if((b.name||'')!==(nm||''))step=sb.from('commission_companies').update({name:nm}).eq('id',c.id).then(chk);
        else step=Promise.resolve();
        return step.then(function(){
          var was=b?rateMap(b):{},now=rateMap(c),up=[],gone=[],s=Promise.resolve();
          Object.keys(now).forEach(function(p){
            var x=now[p],w=was[p];
            if(!w||w.type!==x.type||num(w.rate)!==num(x.rate))up.push({company_id:c.id,product:p,rate_type:x.type,rate:num(x.rate)});
          });
          Object.keys(was).forEach(function(p){if(!now[p])gone.push(p)});
          if(gone.length)s=s.then(function(){return sb.from('commission_rates').delete().eq('company_id',c.id).in('product',gone).then(chk)});
          if(up.length)s=s.then(function(){return sb.from('commission_rates').upsert(up).then(chk)});
          return s;
        });
      });
    });
    return chain;
  }
  function saveRes(){
    var base=JSON.parse(baseR),keep={},chain=Promise.resolve();
    dR.forEach(function(o){if(o.id!=null)keep[o.id]=1});
    var gone=base.filter(function(o){return !keep[o.id]}).map(function(o){return o.id});
    if(gone.length)chain=chain.then(function(){return sb.from('residence_types').delete().in('id',gone).then(chk)});
    dR.forEach(function(o,idx){
      if(o.id==null)return;
      var b=base.filter(function(x){return x.id===o.id})[0];
      if(o.name===b.name&&o.months===b.months&&base.indexOf(b)===idx)return;
      chain=chain.then(function(){return sb.from('residence_types').update({name:o.name,notify_months:+o.months,sort_order:idx}).eq('id',o.id).then(chk)});
      // новое название в карточках клиентов проставляет сама база (триггер residence_types_rename)
    });
    var fresh=[];dR.forEach(function(o,idx){if(o.id==null)fresh.push({name:o.name,notify_months:+o.months,sort_order:idx})});
    if(fresh.length)chain=chain.then(function(){return sb.from('residence_types').insert(fresh).then(chk)});
    return chain;
  }
  function saveServices(){
    var base=JSON.parse(baseS),keep={},chain=Promise.resolve();
    dS.forEach(function(o){if(o.id!=null)keep[o.id]=1});
    var gone=base.filter(function(o){return !keep[o.id]}).map(function(o){return o.id});
    if(gone.length)chain=chain.then(function(){return sb.from('services').delete().in('id',gone).then(chk)});
    dS.forEach(function(o,idx){
      if(o.id==null)return;
      var b=base.filter(function(x){return x.id===o.id})[0];
      var orderChanged=base.indexOf(b)!==idx;
      var docsChanged=JSON.stringify(o.docs)!==JSON.stringify(b.docs);
      if(o.name!==b.name){
        chain=chain.then(function(){return sb.from('services').update({name:o.name,sort_order:idx,docs:o.docs}).eq('id',o.id).then(chk)})
          .then(function(){return sb.from('applications').update({service:o.name}).eq('service',b.name).then(chk)});
      }else if(orderChanged||docsChanged)chain=chain.then(function(){return sb.from('services').update({sort_order:idx,docs:o.docs}).eq('id',o.id).then(chk)});
    });
    var fresh=[];dS.forEach(function(o,idx){if(o.id==null)fresh.push({name:o.name,sort_order:idx,docs:o.docs})});
    if(fresh.length)chain=chain.then(function(){return sb.from('services').insert(fresh).then(chk)});
    return chain;
  }
  function saveHolidays(){
    var base=JSON.parse(baseH),chain=Promise.resolve(),now={};
    dH.forEach(function(o){if(o.key!=null)now[o.key]=o});
    // удалить: убранные и те, у которых изменилась дата (дата — ключ записи)
    var gone=base.filter(function(b){return !now[b.key]||now[b.key].day!==b.key}).map(function(b){return b.key});
    if(gone.length)chain=chain.then(function(){return sb.from('holidays').delete().in('day',gone).then(chk)});
    var up=dH.filter(function(o){
      if(o.key==null||o.day!==o.key)return true;
      var b=base.filter(function(x){return x.key===o.key})[0];
      return !b||b.name!==o.name||b.scope!==o.scope;
    }).map(function(o){return {day:o.day,name:o.name,scope:o.scope}});
    if(up.length)chain=chain.then(function(){return sb.from('holidays').upsert(up).then(chk)});
    return chain;
  }

  window.DICT={
    show:function(){
      return Promise.all([APPS.refreshRefs(),loadRes(),loadComm(),loadMed(),loadTr(),loadBanks()]).then(function(){init();render()});
    },
    goRates:function(){seg='rates'},
    goRes:function(){seg='res'},
    goMeds:function(){seg='meds'},
    goTrans:function(){seg='trans'},
    isDirty:isDirty,
    reset:function(){dB=null;baseB='';dS=null;dH=null;dR=null;dC=null;dM=null;dP=null;baseS=baseH=baseR=baseC=baseM=baseP='';seg='services';showPast=false;$('dictBody').innerHTML='';$('dictBar').hidden=true}
  };
})();
