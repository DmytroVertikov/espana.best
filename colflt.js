/* Фильтры в шапке таблиц (комиссии): поиск, «Все», галочки, кнопка с числом.
   Значение фильтра: '' — все, иначе {ключ: true}. Пункт: {k, label, no?, sub?} */
(function(){
  'use strict';
  var defs={},cur=null,btn=null,pick={},fq='',none=false,pop=null;
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function $(s){return pop.querySelector(s)}
  function count(items,sel){return items.filter(function(x){return sel[x.k]}).length}
  function hit(x,q){return (x.no&&x.no.indexOf(q.replace(',','.'))===0)||window.CRM.nameHit(x.label,q)}
  function found(){
    var all=cur.items(),q=fq.trim(),keys={};
    if(!q)return all;
    all.forEach(function(x){if(hit(x,q))keys[x.k]=1});
    return all.filter(function(x){return keys[x.k]});
  }
  function draw(){
    var box=$('.fltlist'),top=box.scrollTop,list=found(),q=fq.trim(),every=!none&&!Object.keys(pick).length,head={};
    list.forEach(function(x){if(x.sub===0)head[x.k]=1});
    box.innerHTML=(q?'':'<label class="fltrow"><input type="checkbox" data-all'+(every?' checked':'')+'><span class="fn">Все</span></label>')
      +(list.map(function(x){return '<label class="fltrow'+(x.sub>0&&head[x.k]?' fam':'')+'"><input type="checkbox" data-cc="'+esc(x.k)+'"'+(every&&!q||pick[x.k]?' checked':'')+'><span class="fn">'+(x.no?'<i class="cn">'+esc(x.no)+'</i> ':'')+esc(x.label)+'</span></label>'}).join('')||'<div class="hint">Ничего не найдено</div>');
    box.scrollTop=top;
    var n=count(cur.items(),pick),b=$('button');
    b.disabled=none&&!q;
    b.textContent=b.disabled?'Отметьте пункт':n?'Показать: '+n:(q?'Показать найденные: '+list.length:'Показать всё');
  }
  function apply(){cur.set(Object.keys(pick).length?Object.assign({},pick):'')}
  function close(){if(pop)pop.hidden=true}
  function done(){
    if(!Object.keys(pick).length&&fq.trim()){
      found().forEach(function(x){pick[x.k]=true});
      if(!Object.keys(pick).length)return;
    }
    close();apply();
  }
  function make(){
    pop=document.createElement('div');pop.id='colPop';pop.hidden=true;
    pop.innerHTML='<input class="inl" type="search" placeholder="Поиск" autocomplete="off" style="width:100%;box-sizing:border-box;margin-bottom:6px"><div class="fltlist"></div><button type="button" class="btn small fltgo"></button>';
    document.body.appendChild(pop);
    $('input').addEventListener('input',function(){fq=this.value;draw()});
    $('input').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();done()}});
    $('button').addEventListener('click',done);
    pop.addEventListener('change',function(e){
      var t=e.target,k=t.getAttribute('data-cc');
      if(t.hasAttribute('data-all')){pick={};none=!t.checked}
      else if(k==null)return;
      else{
        // пока выбрано всё, нажатие на пункт оставляет только его
        if(!Object.keys(pick).length){pick={};pick[k]=true}
        else if(t.checked)pick[k]=true;
        else delete pick[k];
        none=!Object.keys(pick).length;
      }
      apply();draw();
    });
  }
  function open(b){
    if(!pop)make();
    btn=b.getAttribute('data-cf');cur=defs[btn];
    pick=Object.assign({},cur.get()||{});none=false;fq=$('input').value='';
    var r=b.getBoundingClientRect();
    pop.hidden=false;draw();$('.fltlist').scrollTop=0;
    pop.style.left=Math.max(8,Math.min(r.left,window.innerWidth-pop.offsetWidth-8))+'px';
    pop.style.top=(r.bottom+4)+'px';
    $('.fltlist').style.maxHeight=Math.max(120,Math.min(260,window.innerHeight-r.bottom-100))+'px';
    if(window.innerWidth>760)$('input').focus();
  }
  window.COLFLT={
    // кнопка для шапки; def: {items(), get(), set(v)}
    button:function(id,title,def){
      defs[id]=def;
      var sel=def.get();
      return '<button type="button" class="inl cmsel hflt cliflt'+(sel?' has':'')+'" data-cf="'+id+'" aria-label="Фильтр: '+title+'">'+(sel?'Выбрано: '+count(def.items(),sel):'Все')+' ▾</button>';
    }
  };
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-cf]');
    if(b){if(pop&&!pop.hidden&&btn===b.getAttribute('data-cf'))close();else open(b);return}
    if(pop&&e.target.isConnected&&!pop.contains(e.target))close();
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
  window.addEventListener('wheel',function(e){if(pop&&!pop.hidden&&!pop.contains(e.target))close()},{capture:true,passive:true});
})();
