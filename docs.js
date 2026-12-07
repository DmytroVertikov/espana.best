/* Документы клиентов: сохранение сканов и других файлов в папки на компьютере.
   Работает через File System Access API (Chrome, Edge на компьютере): один раз выбирается общая папка,
   внутри неё для каждого человека создаётся папка вида «005 DMYTRO VERTIKOV» (члены семьи: «005.1 ИМЯ ФАМИЛИЯ»).
   Файлы никуда не загружаются: они лежат только на этом компьютере. Доступ к выбранной папке браузер запоминает,
   но после перезапуска просит разрешить его снова одним нажатием. */
(function(){
  'use strict';
  var C=window.CRM;
  if(!C)return;
  var SUP=typeof window.showDirectoryPicker==='function';
  var $=function(id){return document.getElementById(id)};
  var esc=C.esc,toast=C.toast;
  var root=null;      // выбранная общая папка (FileSystemDirectoryHandle)
  var perm='none';    // 'none' — папка не выбрана, 'ask' — нужно разрешение, 'ok' — можно писать
  var cache={};       // 'номер.человек' -> {st:'load'|'ok'|'err', dir:имя папки или null, handle, files:[], msg}
  var docM=0;         // кому добавляем файлы (номер человека в деле)
  var HIDDEN=/^(\.|thumbs\.db$|desktop\.ini$)/i;

  /* ---------- запоминание выбранной папки (IndexedDB) ---------- */
  function idb(){
    return new Promise(function(res,rej){
      var r=indexedDB.open('espana-docs',1);
      r.onupgradeneeded=function(){r.result.createObjectStore('kv')};
      r.onsuccess=function(){res(r.result)};
      r.onerror=function(){rej(r.error)};
    });
  }
  function idbGet(k){
    return idb().then(function(db){return new Promise(function(res,rej){
      var q=db.transaction('kv').objectStore('kv').get(k);
      q.onsuccess=function(){res(q.result)};q.onerror=function(){rej(q.error)};
    })});
  }
  function idbSet(k,v){
    return idb().then(function(db){return new Promise(function(res,rej){
      var t=db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);
      t.oncomplete=function(){res()};t.onerror=function(){rej(t.error)};
    })});
  }

  /* ---------- имена ---------- */
  function clean(s){return String(s).replace(/[\\\/:*?"<>|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().replace(/[. ]+$/,'')}
  function prefix(cn,m){var n=String(cn);while(n.length<3)n='0'+n;return m?n+'.'+m:n}
  function wantName(cn,m,row){return clean(prefix(cn,m)+' '+C.nameOf(row))}
  function fileName(n){
    var i=String(n).lastIndexOf('.'),ext=i>0?clean(String(n).slice(i)):'',base=clean(i>0?String(n).slice(0,i):n).slice(0,140);
    if(ext&&!/^\.[^.\s]{1,10}$/.test(ext))ext='';
    return (base||'файл')+ext;
  }
  function sizeText(b){
    if(b<1024)return b+' Б';
    if(b<1048576)return Math.round(b/1024)+' КБ';
    return (b/1048576).toFixed(1).replace('.',',')+' МБ';
  }
  function ctx(){return C.getCase()}
  function keyOf(cn,m){return cn+'.'+m}

  /* ---------- доступ к общей папке ---------- */
  function errMsg(e){
    if(!e)return 'Ошибка';
    if(e.name==='NotAllowedError'){perm='ask';paint();return 'Нет доступа к папке. Нажмите «Разрешить доступ к папке».'}
    if(e.name==='NotFoundError')return 'Папка не найдена: возможно, её переместили или удалили. Выберите папку заново.';
    if(e.name==='QuotaExceededError')return 'Не хватает места на диске';
    return 'Ошибка: '+(e.message||e.name);
  }
  async function chooseRoot(){
    if(!SUP)return false;
    var h;
    try{h=await window.showDirectoryPicker({id:'espana-docs',mode:'readwrite'})}
    catch(e){
      if(e&&e.name==='AbortError')return false;
      toast('Эту папку выбрать нельзя. Создайте отдельную папку (например, «Клиенты») и выберите её.');
      return false;
    }
    root=h;perm='ok';cache={};
    try{await idbSet('root',h)}catch(e){}
    paint();updateBtn();
    return true;
  }
  async function ensure(){
    if(!SUP){toast('Сохранение на компьютер работает в Chrome или Edge на компьютере');return false}
    if(root&&perm==='ok')return true;
    if(root){
      var p;
      try{p=await root.requestPermission({mode:'readwrite'})}catch(e){p='denied'}
      if(p==='granted'){perm='ok';paint();updateBtn();return true}
      toast('Без разрешения сохранить файлы нельзя');
      return false;
    }
    return chooseRoot();
  }

  /* ---------- папка человека ---------- */
  // Папку ищем по номеру в начале имени: если имя клиента потом поменялось, остаётся прежняя папка.
  async function findDir(cn,m,row,create){
    var want=wantName(cn,m,row),pf=prefix(cn,m),found=null;
    for await(var e of root.values()){
      if(e.kind!=='directory')continue;
      if(e.name===want){found=e;break}
      if((e.name===pf||e.name.indexOf(pf+' ')===0)&&!found)found=e;
    }
    if(found)return found;
    if(!create)return null;
    return root.getDirectoryHandle(want,{create:true});
  }
  async function listFiles(dir){
    var out=[];
    for await(var e of dir.values()){
      if(e.kind!=='file'||HIDDEN.test(e.name))continue;
      var f=await e.getFile();
      out.push({name:e.name,size:f.size});
    }
    out.sort(function(a,b){return a.name.localeCompare(b.name,'ru',{numeric:true})});
    return out;
  }
  async function load(cn,m){
    var c=ctx(),row=c.rows[m],k=keyOf(cn,m);
    if(!row||!root||perm!=='ok')return;
    if(!cache[k])cache[k]={st:'load'};
    var res;
    try{
      var d=await findDir(cn,m,row,false);
      res=d?{st:'ok',dir:d.name,handle:d,files:await listFiles(d)}:{st:'ok',dir:null,handle:null,files:[]};
    }catch(e){res={st:'err',msg:errMsg(e)}}
    cache[k]=res;
    if(ctx().cn===cn)paint();
  }
  async function nameFree(dir,name){
    try{await dir.getFileHandle(name);return false}
    catch(e){return e&&e.name==='NotFoundError'}
  }
  async function uniqueName(dir,name){
    if(await nameFree(dir,name))return name;
    var i=name.lastIndexOf('.'),base=i>0?name.slice(0,i):name,ext=i>0?name.slice(i):'';
    for(var n=2;n<1000;n++){
      var t=base+' ('+n+')'+ext;
      if(await nameFree(dir,t))return t;
    }
    return base+' ('+Date.now()+')'+ext;
  }

  /* ---------- сохранение файлов ---------- */
  var saving=false;
  async function saveFiles(m,files){
    files=Array.prototype.slice.call(files||[]);
    if(!files.length||saving)return;
    var c=ctx(),cn=c.cn,row=c.rows[m];
    if(!row){toast('Сначала сохраните карточку, потом добавляйте документы');return}
    if(!(await ensure()))return;
    saving=true;
    var ok=[],fail=[],dir;
    try{
      dir=await findDir(cn,m,row,true);
      for(var i=0;i<files.length;i++){
        var f=files[i];
        try{
          var name=await uniqueName(dir,fileName(f.name));
          var fh=await dir.getFileHandle(name,{create:true});
          var w=await fh.createWritable();
          await w.write(f);await w.close();
          ok.push(name);
        }catch(e){fail.push(f.name)}
      }
    }catch(e){saving=false;toast(errMsg(e));return}
    saving=false;
    await load(cn,m);
    if(ok.length&&!fail.length)toast(ok.length===1?'Сохранено в папку «'+dir.name+'»':'Сохранено файлов: '+ok.length+' (папка «'+dir.name+'»)');
    else if(ok.length)toast('Сохранено: '+ok.length+'. Не удалось сохранить: '+fail.join(', '));
    else toast('Не удалось сохранить: '+fail.join(', ')+'. Папки целиком добавлять нельзя, только файлы.');
  }
  async function openFile(m,i){
    var c=ctx(),e=cache[keyOf(c.cn,m)];
    if(!e||!e.handle||!e.files[i])return;
    try{
      var fh=await e.handle.getFileHandle(e.files[i].name);
      var f=await fh.getFile();
      var url=URL.createObjectURL(f);
      var a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(function(){URL.revokeObjectURL(url)},120000);
    }catch(err){toast(errMsg(err));load(c.cn,m)}
  }

  /* ---------- отрисовка блока «Документы» ---------- */
  function renderOne(el,m){
    var c=ctx(),row=c.rows[m],h='<div class="dx-h"><b>Документы</b>';
    if(!SUP){
      el.innerHTML=h+'</div><p class="dx-n">Сохранение документов на компьютер работает в Chrome или Edge на компьютере (не на телефоне, не в Safari и не в Firefox).</p>';
      return;
    }
    if(!row){
      el.innerHTML=h+'</div><p class="dx-n">Сначала сохраните карточку, потом можно добавлять документы.</p>';
      return;
    }
    if(!root){
      el.innerHTML=h+'<button class="btn small" type="button" data-dpick="1">Выбрать папку для документов</button></div>'
        +'<p class="dx-n">Один раз выберите папку на компьютере (лучше отдельную, например «Клиенты»). Внутри неё программа сама создаст папку «'+esc(wantName(c.cn,m,row))+'» и положит туда файлы.</p>';
      return;
    }
    if(perm!=='ok'){
      el.innerHTML=h+'<button class="btn small" type="button" data-dperm="1">Разрешить доступ к папке «'+esc(root.name)+'»</button>'
        +'<button class="btn small ghost" type="button" data-dpick="1">Выбрать другую папку</button></div>'
        +'<p class="dx-n">После перезапуска браузера доступ к папке нужно подтвердить один раз.</p>';
      return;
    }
    var k=keyOf(c.cn,m),e=cache[k];
    if(!e){load(c.cn,m);e=cache[k]}
    var want=wantName(c.cn,m,row);
    h+='<button class="btn small" type="button" data-dadd="'+m+'">+ Добавить файлы</button></div>';
    if(e&&e.st==='err'){
      el.innerHTML=h+'<p class="dx-n dx-bad">'+esc(e.msg)+'</p><button class="btn small ghost" type="button" data-dpick="1">Выбрать папку заново</button>';
      return;
    }
    if(!e||e.st==='load'){el.innerHTML=h+'<p class="dx-n">Загрузка списка файлов…</p>';return}
    var folder=e.dir?e.dir:want;
    h+='<div class="dx-f">'+(e.dir?'Папка: ':'Папка будет создана: ')+'<b>'+esc(folder)+'</b></div>';
    if(!e.files.length){
      el.innerHTML=h+'<p class="dx-n">Файлов пока нет. Перетащите файлы сюда или нажмите «Добавить файлы».</p>';
      return;
    }
    h+='<div class="dx-list">'+e.files.map(function(f,i){
      return '<div class="dx-row"><span class="dx-fn">'+esc(f.name)+'</span><span class="dx-fs">'+sizeText(f.size)+'</span>'
        +'<button class="btn small ghost" type="button" data-dopen="'+m+'" data-i="'+i+'">Открыть</button></div>';
    }).join('')+'</div><p class="dx-n">Можно перетащить сюда ещё файлы.</p>';
    el.innerHTML=h;
  }
  function paint(){
    Array.prototype.forEach.call(document.querySelectorAll('[data-docs]'),function(el){
      renderOne(el,Number(el.getAttribute('data-docs')));
    });
  }
  function updateBtn(){
    var b=$('docRoot');if(!b)return;
    b.hidden=!SUP;
    b.textContent='📁 '+(root?(root.name.length>20?root.name.slice(0,19)+'…':root.name):'Папка документов');
    b.title=!root?'Выбрать папку на компьютере, где будут храниться документы клиентов'
      :(perm==='ok'?'Папка для документов: '+root.name+'. Нажмите, чтобы выбрать другую.':'Нажмите, чтобы разрешить доступ к папке «'+root.name+'»');
  }

  /* ---------- события ---------- */
  var main=$('main');
  main.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-dpick')){chooseRoot();return}
    if(b.hasAttribute('data-dperm')){ensure();return}
    if(b.hasAttribute('data-dadd')){docM=Number(b.getAttribute('data-dadd'));$('docFile').click();return}
    if(b.hasAttribute('data-dopen')){openFile(Number(b.getAttribute('data-dopen')),Number(b.getAttribute('data-i')));return}
    if(b.hasAttribute('data-ssave')){
      var m=Number(b.getAttribute('data-ssave')),f=C.getPrevFile(m);
      if(!f)return;
      var x=/\.[A-Za-z0-9]{1,5}$/.exec(f.name||''),ext=x?x[0].toLowerCase():(/png/.test(f.type)?'.png':'.jpg');
      saveFiles(m,[new File([f],'Паспорт'+ext,{type:f.type})]);
    }
  });
  $('docFile').addEventListener('change',function(){
    var fs=Array.prototype.slice.call(this.files||[]);this.value='';
    saveFiles(docM,fs);
  });
  main.addEventListener('dragover',function(e){
    var d=e.target.closest&&e.target.closest('[data-docs]');
    if(!d||!e.dataTransfer||Array.prototype.indexOf.call(e.dataTransfer.types||[],'Files')<0)return;
    e.preventDefault();d.classList.add('dx-over');
  });
  main.addEventListener('dragleave',function(e){
    var d=e.target.closest&&e.target.closest('[data-docs]');
    if(d&&!d.contains(e.relatedTarget))d.classList.remove('dx-over');
  });
  main.addEventListener('drop',function(e){
    var d=e.target.closest&&e.target.closest('[data-docs]');
    if(!d)return;
    e.preventDefault();d.classList.remove('dx-over');
    saveFiles(Number(d.getAttribute('data-docs')),e.dataTransfer.files);
  });
  var rb=$('docRoot');
  if(rb)rb.addEventListener('click',function(){if(root&&perm!=='ok')ensure();else chooseRoot()});
  // Вернулись в окно: подтягиваем список файлов (мог измениться в проводнике)
  document.addEventListener('visibilitychange',function(){
    if(document.hidden||!root||perm!=='ok')return;
    var c=ctx();
    Array.prototype.forEach.call(document.querySelectorAll('[data-docs]'),function(el){load(c.cn,Number(el.getAttribute('data-docs')))});
  });

  window.DOCS={
    ok:SUP,
    paint:paint,
    reset:function(){cache={}}
  };

  /* ---------- запуск: вспоминаем выбранную папку ---------- */
  updateBtn();
  if(SUP)idbGet('root').then(function(h){
    if(!h)return;
    root=h;
    return (h.queryPermission?h.queryPermission({mode:'readwrite'}):Promise.resolve('prompt')).then(function(p){perm=p==='granted'?'ok':'ask'});
  }).catch(function(){}).then(function(){updateBtn();paint()});
})();
