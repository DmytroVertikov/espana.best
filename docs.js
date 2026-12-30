/* Документы клиентов: сохранение сканов и других файлов в папки на компьютере.
   Работает через File System Access API (Chrome, Edge на компьютере): один раз выбирается общая папка,
   внутри неё для каждого человека создаётся папка вида «5 DMYTRO VERTIKOV» (члены семьи: «5.1 ИМЯ ФАМИЛИЯ»).
   Ранее созданные папки с нулями впереди («005 …») тоже находятся.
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
  var staged={};      // человек -> файлы, ожидающие создания папки (сохранятся после «Сохранить»)
  var declined={};    // 'номер.человек' -> отказались создавать папку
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
  function prefix(cn,m){return m?cn+'.'+m:String(cn)}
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
      var nm=e.name.replace(/^0+(?=\d)/,''); // старые папки: «005 …» = «5 …»
      if((nm===pf||nm.indexOf(pf+' ')===0)&&!found)found=e;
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
  async function saveFiles(m,files,create){
    files=Array.prototype.slice.call(files||[]);
    if((!files.length&&!create)||saving)return;
    var c=ctx(),cn=c.cn,row=c.rows[m];
    if(!row){toast('Сначала сохраните карточку');return false}
    if(!(await ensure()))return false;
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
          if(f._src)scanDone.push(f._src);
        }catch(e){fail.push(f.name)}
      }
    }catch(e){saving=false;toast(errMsg(e));return false}
    saving=false;
    await load(cn,m);
    if(!files.length)toast('Папка «'+dir.name+'» создана');
    else if(ok.length&&!fail.length)toast(ok.length===1?'Сохранено в папку «'+dir.name+'»':'Сохранено файлов: '+ok.length+' (папка «'+dir.name+'»)');
    else if(ok.length)toast('Сохранено: '+ok.length+'. Не удалось сохранить: '+fail.join(', '));
    else toast('Не удалось сохранить: '+fail.join(', ')+'. Папки целиком добавлять нельзя, только файлы.');
  }
  // В новой вкладке открываются только PDF, картинки и текст. Остальное (.html, .svg и т.п.) скачивается:
  // открытый из CRM такой файл выполнил бы свой код с правами сайта.
  var VIEW={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',txt:'text/plain;charset=utf-8'};
  function showFile(f){
    var ext=String(f.name).split('.').pop().toLowerCase(),type=VIEW.hasOwnProperty(ext)?VIEW[ext]:'';
    var url=URL.createObjectURL(new Blob([f],{type:type||'application/octet-stream'}));
    var a=document.createElement('a');a.href=url;
    if(type){a.target='_blank';a.rel='noopener'}else a.download=f.name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url)},120000);
  }
  async function openFile(m,i){
    var c=ctx(),e=cache[keyOf(c.cn,m)];
    if(!e||!e.handle||!e.files[i])return;
    try{
      var fh=await e.handle.getFileHandle(e.files[i].name);
      var f=await fh.getFile();
      showFile(f);
    }catch(err){toast(errMsg(err));load(c.cn,m)}
  }

  /* ---------- переименование файла и открытие папки ---------- */
  var renaming=null; // {m,i,val}
  function startRename(m,i){
    var c=ctx(),e=cache[keyOf(c.cn,m)];
    if(!e||!e.files[i])return;
    renaming={m:m,i:i,val:e.files[i].name};paint();
    var inp=document.querySelector('.dx-in');
    if(inp){
      inp.focus();
      var d=inp.value.lastIndexOf('.');inp.setSelectionRange(0,d>0?d:inp.value.length);
    }
  }
  function stopRename(){renaming=null;paint()}
  async function doRename(){
    if(!renaming)return;
    var inp=document.querySelector('.dx-in'),m=renaming.m,i=renaming.i;
    var c=ctx(),e=cache[keyOf(c.cn,m)];
    if(!e||!e.handle||!e.files[i]){stopRename();return}
    var old=e.files[i].name,v=inp?inp.value:renaming.val;
    var oi=old.lastIndexOf('.'),oext=oi>0?old.slice(oi):'';
    var nn=fileName(v);
    if(oext&&nn.lastIndexOf('.')<=0)nn+=oext;
    if(nn===old){stopRename();return}
    if(!(await nameFree(e.handle,nn))){toast('Файл с таким именем уже есть в папке');return}
    try{
      var fh=await e.handle.getFileHandle(old),done=false;
      if(typeof fh.move==='function'){
        try{await fh.move(nn);done=true}catch(err){done=false}
      }
      if(!done){ // браузер не умеет переименовывать на месте: копия под новым именем, затем удаление старого
        var f=await fh.getFile();
        var nf=await e.handle.getFileHandle(nn,{create:true});
        var w=await nf.createWritable();await w.write(f);await w.close();
        await e.handle.removeEntry(old);
      }
      renaming=null;
      toast('Файл переименован');
      await load(c.cn,m);
    }catch(err){toast(errMsg(err))}
  }
  async function openFolder(m){
    var c=ctx(),e=cache[keyOf(c.cn,m)];
    if(!e||!e.handle)return;
    if(typeof window.showOpenFilePicker!=='function'){toast('Браузер не умеет открывать папку');return}
    try{
      var hs=await window.showOpenFilePicker({startIn:e.handle,multiple:false});
      showFile(await hs[0].getFile());
    }catch(err){if(!err||err.name!=='AbortError')toast(errMsg(err))}
  }

  /* ---------- предложение создать папку, файлы «в ожидании» ---------- */
  var scanDone=[];    // сканы с экрана, которые уже сохранены или от которых отказались
  function pendingScan(m){var f=C.getPrevFile(m);return f&&scanDone.indexOf(f)<0?f:null}
  function pendingScans(){return Object.keys(ctx().rows).map(Number).filter(function(m){return pendingScan(m)})}
  function hasStaged(){return Object.keys(staged).some(function(m){return staged[m]&&staged[m].length})||pendingScans().length>0}
  function bar(){if(C.refreshBar)C.refreshBar()}
  async function folderOf(cn,m,row){
    if(!root||perm!=='ok')return null;
    try{return await findDir(cn,m,row,false)}catch(e){return null}
  }
  function scanTitle(m){return C.getPrevKind&&C.getPrevKind(m)==='tie'?'TIE':'Паспорт'}
  function scanFile(m){
    var f=pendingScan(m);if(!f)return null;
    var nm=f.name||('скан'+(/png/.test(f.type)?'.png':'.jpg'));
    var nf=new File([f],nm,{type:f.type});nf._src=f;
    return nf;
  }
  function scanStaged(m){return (staged[m]||[]).some(function(f){return !!f._src})}
  var askRes=null;
  function ask(ms,scanOnly){
    var c=ctx(),names=ms.map(function(m){return wantName(c.cn,m,c.rows[m])});
    var files=0,scan=false;
    ms.forEach(function(m){files+=(staged[m]||[]).length;if(pendingScan(m)&&!scanStaged(m))scan=true});
    var sl=ms.length===1&&scanTitle(ms[0])==='TIE'?'скан карты TIE':'скан паспорта';
    if(scanOnly){
      $('daT').textContent='Сохранить скан в папку клиента?';
      $('daX').textContent='Скан ('+(sl==='скан карты TIE'?'карта TIE':'паспорт')+') будет сохранён в папку «'+names.join('», «')+'».';
      $('daYes').textContent='Сохранить скан';
      $('docAsk').hidden=false;$('daYes').focus();
      return new Promise(function(res){askRes=res});
    }
    var tx=(names.length>1?'Будут созданы папки на компьютере: ':'Будет создана папка на компьютере: ')+names.map(function(n){return '«'+n+'»'}).join(', ')+'.';
    if(files||scan){
      var parts=[];
      if(files)parts.push('добавленные документы ('+files+')');
      if(scan)parts.push(sl);
      tx+=' Туда сохранятся: '+parts.join(' и ')+'.';
    }
    $('daT').textContent=names.length>1?'Создать папки клиентов?':'Создать папку клиента?';
    $('daX').textContent=tx;
    $('daYes').textContent=names.length>1?'Создать папки':'Создать папку';
    $('docAsk').hidden=false;$('daYes').focus();
    return new Promise(function(res){askRes=res});
  }
  function askDone(v){
    $('docAsk').hidden=true;
    var r=askRes;askRes=null;if(r)r(v);
  }
  $('daYes').addEventListener('click',function(){askDone(true)});
  $('daNo').addEventListener('click',function(){askDone(false)});
  $('docAsk').addEventListener('click',function(e){if(e.target.id==='docAsk')askDone(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$('docAsk').hidden)askDone(false)});

  // Создаёт папку (если нет) и кладёт в неё файлы из очереди; при создании папки добавляет и скан паспорта с экрана.
  async function commit(m,withScan){
    var c=ctx(),cn=c.cn,row=c.rows[m];
    if(!row)return false;
    if(!(await ensure()))return false;
    var list=(staged[m]||[]).slice(),existed=!!(await folderOf(cn,m,row));
    if(withScan&&!scanStaged(m)){var sf=scanFile(m);if(sf)list.push(sf)}
    staged[m]=[];bar();
    var r=await saveFiles(m,list,true);
    return r!==false;
  }
  async function decline(ms){
    var c=ctx();
    ms.forEach(function(m){declined[keyOf(c.cn,m)]=1;staged[m]=[];var f=pendingScan(m);if(f)scanDone.push(f)});
    bar();paint();
    toast('Папка клиента не создана, документы не сохранены');
  }
  // Вызывается после «Сохранить» в карточке: nos — кто сохранялся.
  async function afterSave(nos){
    if(!SUP)return;
    var c=ctx(),set={};
    (nos||[]).forEach(function(m){set[m]=1});
    Object.keys(staged).forEach(function(m){if(staged[m]&&staged[m].length)set[m]=1});
    pendingScans().forEach(function(m){set[m]=1});
    var ms=Object.keys(set).map(Number).sort(function(a,b){return a-b}),need=[],needScan=[];
    for(var i=0;i<ms.length;i++){
      var m=ms[i],row=c.rows[m];
      if(!row){
        if(staged[m]&&staged[m].length){staged[m]=[];toast('Документы не сохранены: сначала заполните имя и фамилию и сохраните карточку')}
        continue;
      }
      if(declined[keyOf(c.cn,m)]){staged[m]=[];var df=pendingScan(m);if(df)scanDone.push(df);continue}
      if(await folderOf(c.cn,m,row)){
        if(staged[m]&&staged[m].length)await commit(m,false);
        if(pendingScan(m))needScan.push(m);
        continue;
      }
      need.push(m);
    }
    for(var q=0;q<needScan.length;q++){
      var sm=needScan[q];
      if(await ask([sm],true))await commit(sm,true);
      else{var sf0=pendingScan(sm);if(sf0)scanDone.push(sf0)}
    }
    if(need.length){
      if(await ask(need)){for(var j=0;j<need.length;j++)await commit(need[j],true)}
      else await decline(need);
    }
    bar();paint();
  }
  // Файлы добавили (кнопкой, перетаскиванием или кнопкой у скана)
  async function handleAdd(m,files){
    files=Array.prototype.slice.call(files||[]);
    if(!files.length)return;
    var c=ctx(),row=c.rows[m],k=keyOf(c.cn,m);
    delete declined[k];
    if(row&&await folderOf(c.cn,m,row)){await saveFiles(m,files);return}
    staged[m]=(staged[m]||[]).concat(files);
    bar();paint();
    if(!row)return; // файлы сохранятся после «Сохранить»
    if(await ask([m])){await commit(m,true)}else await decline([m]);
  }

  /* ---------- отрисовка блока «Документы» ---------- */
  function renderOne(el,m){
    var c=ctx(),row=c.rows[m],k=keyOf(c.cn,m),e=cache[k],st=staged[m]||[],h='<div class="dx-h"><b>Документы</b>';
    if(!SUP){
      el.innerHTML=h+'</div><p class="dx-n">Сохранение документов на компьютер работает в Chrome или Edge на компьютере (не на телефоне, не в Safari и не в Firefox).</p>';
      return;
    }
    h+='<button class="btn small" type="button" data-dadd="'+m+'">+ Добавить файлы</button>';
    if(row&&root&&perm==='ok'&&e&&e.st==='ok'&&e.dir)h+='<button class="btn small ghost" type="button" data-dfold="'+m+'" title="Откроется окно системы с содержимым папки клиента">Открыть папку</button>';
    if(!root)h+='<button class="btn small ghost" type="button" data-dpick="1">Выбрать папку для документов</button>';
    else if(perm!=='ok')h+='<button class="btn small ghost" type="button" data-dperm="1">Разрешить доступ к папке «'+esc(root.name)+'»</button>';
    h+='</div>';
    if(!row){
      h+='<p class="dx-n">Папка клиента будет предложена после сохранения карточки, документы сохранятся в неё.</p>';
    }else if(root&&perm==='ok'){
      if(!e){load(c.cn,m);e=cache[k]}
      if(e.st==='err'){
        h+='<p class="dx-n dx-bad">'+esc(e.msg)+'</p><button class="btn small ghost" type="button" data-dpick="1">Выбрать папку заново</button>';
      }else if(e.st==='load'){
        h+='<p class="dx-n">Загрузка списка файлов…</p>';
      }else{
        var want=wantName(c.cn,m,row);
        h+='<div class="dx-f">'+(e.dir?'Папка: ':'Папка ещё не создана. Будет создана: ')+'<b>'+esc(e.dir?e.dir:want)+'</b></div>';
        if(e.files.length){
          h+='<div class="dx-list">'+e.files.map(function(f,i){
            if(renaming&&renaming.m===m&&renaming.i===i){
              return '<div class="dx-row"><input class="inl dx-in" data-dri="1" value="'+esc(renaming.val)+'" autocomplete="off" spellcheck="false">'
                +'<button class="btn small" type="button" data-drok="1">Сохранить</button><button class="btn small ghost" type="button" data-drno="1">Отмена</button></div>';
            }
            return '<div class="dx-row"><span class="dx-fn">'+esc(f.name)+'</span><span class="dx-fs">'+sizeText(f.size)+'</span>'
              +'<button class="btn small ghost" type="button" data-dren="'+m+'" data-i="'+i+'">Переименовать</button>'
              +'<button class="btn small ghost" type="button" data-dopen="'+m+'" data-i="'+i+'">Открыть</button></div>';
          }).join('')+'</div>';
        }else if(!st.length){
          h+='<p class="dx-n">Файлов пока нет. Перетащите файлы сюда или нажмите «Добавить файлы».</p>';
        }
      }
    }else{
      h+='<p class="dx-n">Папка «'+esc(wantName(c.cn,m,row))+'» будет создана на компьютере (программа предложит это при сохранении).</p>';
    }
    if(st.length){
      h+='<div class="dx-list dx-st">'+st.map(function(f,i){
        return '<div class="dx-row"><span class="dx-fn">'+esc(f.name)+'</span><span class="dx-fs">'+sizeText(f.size)+'</span>'
          +'<button class="btn small ghost" type="button" data-dunst="'+m+'" data-i="'+i+'" title="Убрать из списка">✕</button></div>';
      }).join('')+'</div><p class="dx-n">Ждут сохранения: попадут в папку клиента после нажатия «Сохранить».</p>';
    }
    el.innerHTML=h;
  }
  function paint(){
    var cur=document.querySelector('.dx-in');if(cur&&renaming)renaming.val=cur.value;
    Array.prototype.forEach.call(document.querySelectorAll('[data-docs]'),function(el){
      renderOne(el,Number(el.getAttribute('data-docs')));
    });
  }
  function updateBtn(){
    var b=$('docRoot');if(!b)return;
    b.hidden=!SUP||!!(window.ACL&&ACL.me()&&!ACL.cat('docs'));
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
    if(b.hasAttribute('data-dunst')){
      var um=Number(b.getAttribute('data-dunst'));
      (staged[um]||[]).splice(Number(b.getAttribute('data-i')),1);bar();paint();return;
    }
    if(b.hasAttribute('data-dren')){startRename(Number(b.getAttribute('data-dren')),Number(b.getAttribute('data-i')));return}
    if(b.hasAttribute('data-drok')){doRename();return}
    if(b.hasAttribute('data-drno')){stopRename();return}
    if(b.hasAttribute('data-dfold')){openFolder(Number(b.getAttribute('data-dfold')));return}
    if(b.hasAttribute('data-dopen')){openFile(Number(b.getAttribute('data-dopen')),Number(b.getAttribute('data-i')));return}
    if(b.hasAttribute('data-ssave')){
      var m=Number(b.getAttribute('data-ssave')),sf=scanFile(m);
      if(sf)handleAdd(m,[sf]);
    }
  });
  main.addEventListener('keydown',function(e){
    if(!e.target.classList||!e.target.classList.contains('dx-in'))return;
    if(e.key==='Enter'){e.preventDefault();doRename()}
    if(e.key==='Escape'){e.preventDefault();stopRename()}
  });
  $('docFile').addEventListener('change',function(){
    var fs=Array.prototype.slice.call(this.files||[]);this.value='';
    handleAdd(docM,fs);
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
    handleAdd(Number(d.getAttribute('data-docs')),e.dataTransfer.files);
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
    reset:function(){cache={};staged={};declined={};scanDone=[];renaming=null},
    hasStaged:hasStaged,
    clearStaged:function(one){ // без номера — у всех карточек
      if(one!=null){delete staged[one];var f=pendingScan(one);if(f)scanDone.push(f)}
      else{staged={};pendingScans().forEach(function(m){scanDone.push(pendingScan(m))})}
      paint()},
    afterSave:afterSave
  };

  /* ---------- запуск: вспоминаем выбранную папку ---------- */
  updateBtn();
  if(SUP)idbGet('root').then(function(h){
    if(!h)return;
    root=h;
    return (h.queryPermission?h.queryPermission({mode:'readwrite'}):Promise.resolve('prompt')).then(function(p){perm=p==='granted'?'ok':'ask'});
  }).catch(function(){}).then(function(){updateBtn();paint()});
})();
