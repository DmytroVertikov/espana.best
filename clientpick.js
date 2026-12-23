(function(){
  'use strict';
  /* Список выбора клиента для вкладок комиссий.
     Стандартный <datalist> фильтрует по уже вписанному имени, поэтому в заполненной строке показывал только его.
     Здесь при открытии виден весь список, фильтр включается, только когда начинают печатать. */
  var box=null,input=null,list=[],shown=[],idx=-1,sheet=null;
  var vv=window.visualViewport;
  function phone(){return !!(window.matchMedia&&matchMedia('(max-width:760px)').matches)}

  function name(c){return ((c.first_name||'')+' '+(c.last_name||'')).trim()}
  function no(c){return c.case_no+'.'+c.member_no}
  function full(c){return no(c)+' '+name(c)}
  // Номер и имя в одном поле «Клиент»: что записать в строку (case_no, member_no, client_name) по введённому тексту
  function parse(v,clients,row){
    v=String(v||'').trim().replace(/\s+/g,' ');
    if(!v)return {case_no:null,member_no:0,client_name:null};
    var m=/^(\d{1,6})(?:[.,](\d{1,3}))?(?![\d.,])\s*(.*)$/.exec(v),text=m?m[3]:v,up=text.toUpperCase();
    var found=up?clients.filter(function(c){return name(c).toUpperCase()===up}):[];
    var cn=m?+m[1]:null,mn=m&&m[2]?+m[2]:0;
    var byNo=m?clients.filter(function(c){return c.case_no===cn&&c.member_no===mn})[0]:null;
    // имя заменили, а старый номер остался: верим имени
    var hit=found.filter(function(c){return m?c.case_no===cn&&c.member_no===mn:c.case_no===row.case_no&&c.member_no===row.member_no})[0]||found[0]||byNo;
    if(hit)return {case_no:hit.case_no,member_no:hit.member_no,client_name:name(hit),same:!m&&found.length>1};
    return {case_no:cn,member_no:mn,client_name:text||null};
  }
  // Что показать в поле
  function label(r){return ((r.case_no==null?'':r.case_no+'.'+(r.member_no||0))+' '+(r.client_name||'')).trim()}
  function close(){if(box){box.remove();box=null}if(sheet){sheet.remove();sheet=null}input=null}
  function place(){
    var r=input.getBoundingClientRect(),w=Math.max(r.width,280),below=window.innerHeight-r.bottom-8;
    var up=below<220&&r.top>below;
    box.style.width=w+'px';
    box.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';
    box.style.maxHeight=Math.min(300,up?r.top-8:below)+'px';
    box.style.top=up?'auto':(r.bottom+2)+'px';
    box.style.bottom=up?(window.innerHeight-r.top+2)+'px':'auto';
  }
  function mark(){
    Array.prototype.forEach.call(box.children,function(el,i){el.classList.toggle('on',i===idx)});
    if(box.children[idx])box.children[idx].scrollIntoView({block:'nearest'});
  }
  function draw(q){
    q=q.trim().toUpperCase();
    shown=list.filter(function(c){return !q||LK.has(full(c),q)||no(c).indexOf(q)===0});
    box.innerHTML='';
    shown.forEach(function(c,i){
      var d=document.createElement('div'),n=document.createElement('span');
      d.className='cbopt';d.setAttribute('role','option');d.setAttribute('data-i',i);
      n.className='cbno';n.textContent=no(c);
      d.appendChild(n);d.appendChild(document.createTextNode(' '+name(c)));
      box.appendChild(d);
    });
    if(!shown.length&&!sheet){var e=document.createElement('div');e.className='cbnone';e.textContent='Никого не найдено';box.appendChild(e)}
    // подсвечиваем уже выбранного клиента
    var cur=input.value.split(' ')[0];idx=q?(shown.length?0:-1):-1;
    if(!q)shown.forEach(function(c,i){if(no(c)===cur)idx=i});
    // в окне на телефоне само поле не редактируется: свободный текст и очистка — отдельными строками
    if(sheet){
      var raw=sheet.querySelector('input').value.trim();
      if(raw&&!shown.length)extra('Записать «'+raw+'»',raw);
      else if(!raw&&input.value)extra('Очистить поле','');
    }
    mark();
  }
  function extra(text,value){
    var d=document.createElement('div');d.className='cbopt cbextra';d.textContent=text;d.setAttribute('data-v',value);box.appendChild(d);
  }
  // Телефон: выбор клиента в отдельном окне поверх страницы. Страница не сдвигается, клавиатура не закрывает список
  function fit(){
    if(!sheet||!vv)return;
    sheet.style.top=vv.offsetTop+'px';sheet.style.height=vv.height+'px';
  }
  function openSheet(el,clients){
    close();input=el;list=clients;
    var row=el.closest('tr'),who=row&&row.querySelector('.cmco .selt, .mdmd select');
    who=who?(who.options?who.options[who.selectedIndex].text:who.textContent).trim():'';
    sheet=document.createElement('div');sheet.className='cbsheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-label','Выбор клиента');
    sheet.innerHTML='<div class="cbsh"><div class="cbst"><b>Выбор клиента</b><button type="button" class="btn small ghost">Закрыть</button></div>'
      +'<div class="cbsw"></div><input class="inl" type="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Номер или имя"></div><div class="cbin" role="listbox"></div>';
    sheet.querySelector('.cbsw').textContent=[who,el.value?'сейчас: '+el.value:'клиент не выбран'].filter(Boolean).join(' · ');
    box=sheet.querySelector('.cbin');
    var q=sheet.querySelector('input');
    sheet.querySelector('button').addEventListener('click',close);
    q.addEventListener('input',function(){draw(q.value)});
    q.addEventListener('keydown',function(e){
      if(e.key!=='Enter')return;
      e.preventDefault();
      var o=box.children[idx>=0?idx:0];
      if(q.value.trim()&&o)o.click();else q.blur();
    });
    box.addEventListener('click',function(e){
      var o=e.target.closest('.cbopt');if(!o)return;
      if(o.hasAttribute('data-v'))put(o.getAttribute('data-v'));else choose(shown[+o.getAttribute('data-i')]);
    });
    document.body.appendChild(sheet);
    fit();draw('');q.focus();
  }
  function open(el,clients){
    if(input===el&&box)return;
    close();input=el;list=clients;
    box=document.createElement('div');box.className='cblist cbfloat';box.setAttribute('role','listbox');
    box.addEventListener('mousedown',function(e){e.preventDefault()}); // поле не теряет фокус до выбора
    box.addEventListener('click',function(e){var o=e.target.closest('.cbopt');if(o)choose(shown[+o.getAttribute('data-i')])});
    document.body.appendChild(box);
    place();draw('');el.select();
  }
  // номер стоит в начале значения, поэтому у тёзок подставляется именно выбранный человек
  function choose(c){put(full(c))}
  function put(value){
    var el=input;
    el.value=value;
    close();
    el.dispatchEvent(new Event('change',{bubbles:true}));
    el.blur();
  }

  window.CLIENTPICK={
    parse:parse,label:label,
    attach:function(root,getClients){
      function is(el){return el.matches&&el.matches('input[data-f="client_name"]')}
      // на телефоне поле только для чтения: касание не поднимает клавиатуру и не прокручивает страницу
      function arm(e){if(is(e.target))e.target.readOnly=phone()}
      root.addEventListener('pointerdown',arm,true);
      root.addEventListener('touchstart',arm,{capture:true,passive:true});
      root.addEventListener('focusin',function(e){if(is(e.target)&&!phone())open(e.target,getClients())});
      root.addEventListener('click',function(e){if(is(e.target))(phone()?openSheet:open)(e.target,getClients())});
      root.addEventListener('focusout',function(e){if(e.target===input&&!sheet)close()});
      root.addEventListener('input',function(e){
        if(!is(e.target))return;
        if(!box)open(e.target,getClients());
        draw(e.target.value);
      });
      root.addEventListener('keydown',function(e){
        if(!box||e.target!==input)return;
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault();
          if(shown.length){idx=(idx+(e.key==='ArrowDown'?1:-1)+shown.length)%shown.length;mark()}
        }else if(e.key==='Enter'&&shown[idx]){e.preventDefault();e.stopImmediatePropagation();choose(shown[idx])}
        else if(e.key==='Escape')close();
      },true);
    }
  };
  window.addEventListener('scroll',function(e){if(box&&!sheet&&e.target!==box)close()},true);
  window.addEventListener('resize',function(){if(sheet)fit();else close()});
  if(vv){vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit)}
})();
