(function(){
  'use strict';
  /* Список выбора клиента для вкладок комиссий.
     Стандартный <datalist> фильтрует по уже вписанному имени, поэтому в заполненной строке показывал только его.
     Здесь при открытии виден весь список, фильтр включается, только когда начинают печатать. */
  var box=null,input=null,list=[],shown=[],idx=-1;

  function name(c){return ((c.first_name||'')+' '+(c.last_name||'')).trim()}
  function no(c){return c.case_no+'.'+c.member_no}
  function numberInput(){return input.closest('tr').querySelector('input[data-f="case_no"]')}
  function close(){if(box){box.remove();box=null}input=null}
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
    shown=list.filter(function(c){return !q||name(c).toUpperCase().indexOf(q)>=0||no(c).indexOf(q)===0});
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
    var cur=numberInput().value;idx=q?(shown.length?0:-1):-1;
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
  }
  // выбор идёт через поле номера: так у тёзок подставляется именно выбранный человек
  function choose(c){
    var el=input,num=numberInput();
    el.value=name(c);num.value=no(c);
    close();
    num.dispatchEvent(new Event('change',{bubbles:true}));
    el.blur();
  }

  window.CLIENTPICK={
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
  window.addEventListener('scroll',function(e){if(box&&e.target!==box)close()},true);
  window.addEventListener('resize',close);
})();
