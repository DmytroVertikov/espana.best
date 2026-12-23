(function(){
  'use strict';
  /* Список выбора клиента для вкладок комиссий.
     Стандартный <datalist> фильтрует по уже вписанному имени, поэтому в заполненной строке показывал только его.
     Здесь при открытии виден весь список, фильтр включается, только когда начинают печатать. */
  var box=null,input=null,list=[],shown=[],idx=-1,timer=null;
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
  function close(){clearTimeout(timer);if(box){box.remove();box=null}input=null}
  function place(){
    // видимая часть экрана: на телефоне клавиатура закрывает низ, window.innerHeight этого не учитывает
    var top=vv?vv.offsetTop:0,bottom=vv?vv.offsetTop+vv.height:window.innerHeight;
    var r=input.getBoundingClientRect(),w=Math.max(r.width,280),below=bottom-r.bottom-8,above=r.top-top-8;
    var up=below<(phone()?130:220)&&above>below;
    box.style.width=w+'px';
    box.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';
    box.style.maxHeight=Math.max(80,Math.min(300,up?above:below))+'px';
    box.style.top=up?'auto':(r.bottom+2)+'px';
    box.style.bottom=up?(window.innerHeight-r.top+2)+'px':'auto';
  }
  // телефон: поднять поле к верху, когда клавиатура уже открылась
  function reveal(){
    if(!box||!phone())return;
    input.scrollIntoView({block:'start'});place();
  }
  function moved(){if(!box)return;if(phone())place();else close()}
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
    if(!shown.length){var e=document.createElement('div');e.className='cbnone';e.textContent='Никого не найдено';box.appendChild(e)}
    // подсвечиваем уже выбранного клиента
    var cur=input.value.split(' ')[0];idx=q?(shown.length?0:-1):-1;
    if(!q)shown.forEach(function(c,i){if(no(c)===cur)idx=i});
    mark();
  }
  function open(el,clients){
    if(input===el&&box)return;
    close();input=el;list=clients;
    box=document.createElement('div');box.className='cblist cbfloat';box.setAttribute('role','listbox');
    box.addEventListener('mousedown',function(e){e.preventDefault()}); // поле не теряет фокус до выбора
    box.addEventListener('click',function(e){var o=e.target.closest('.cbopt');if(o)choose(shown[+o.getAttribute('data-i')])});
    document.body.appendChild(box);
    place();draw('');el.select();
    if(phone())timer=setTimeout(reveal,350);
  }
  // номер стоит в начале значения, поэтому у тёзок подставляется именно выбранный человек
  function choose(c){
    var el=input;
    el.value=full(c);
    close();
    el.dispatchEvent(new Event('change',{bubbles:true}));
    el.blur();
  }

  window.CLIENTPICK={
    parse:parse,label:label,
    attach:function(root,getClients){
      function is(el){return el.matches&&el.matches('input[data-f="client_name"]')}
      root.addEventListener('focusin',function(e){if(is(e.target))open(e.target,getClients())});
      root.addEventListener('click',function(e){if(is(e.target))open(e.target,getClients())});
      root.addEventListener('focusout',function(e){if(e.target===input)close()});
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
  // на компьютере прокрутка и смена размера закрывают список, на телефоне он переезжает вслед за полем
  window.addEventListener('scroll',function(e){if(e.target!==box)moved()},true);
  window.addEventListener('resize',moved);
  if(vv){
    vv.addEventListener('resize',function(){if(box&&phone()){clearTimeout(timer);timer=setTimeout(reveal,60)}});
    vv.addEventListener('scroll',function(){if(box&&phone())place()});
  }
})();
