(function(){
  'use strict';
  var SB_URL='https://hqvzrbsyxqjguzagbcgo.supabase.co',SB_KEY='sb_publishable_4C_FvEh_Yd2IoewrY8-Rmg_Pper16y2';
  var TABLE='clients',MAXP=20; // MAXP — наибольшее число человек в семье
  var COUNTRIES=["Rusia", "Ucrania", "Bielorrusia", "Azerbaiyán", "Turquía", "Israel", "España", "Venezuela", "Argentina", "Armenia", "Afganistán", "Albania", "Alemania", "Andorra", "Angola", "Anguila", "Antártida", "Antigua y Barbuda", "Arabia Saudí", "Argelia", "Aruba", "Australia", "Austria", "Bahamas", "Bangladés", "Barbados", "Baréin", "Bélgica", "Belice", "Benín", "Bermudas", "Bolivia", "Bosnia y Herzegovina", "Botsuana", "Brasil", "Brunéi", "Bulgaria", "Burkina Faso", "Burundi", "Bután", "Cabo Verde", "Camboya", "Camerún", "Canadá", "Caribe neerlandés", "Catar", "Chad", "Chequia", "Chile", "China", "Chipre", "Ciudad del Vaticano", "Colombia", "Comoras", "Congo", "Corea del Norte", "Corea del Sur", "Costa Rica", "Côte d’Ivoire", "Croacia", "Cuba", "Curazao", "Dinamarca", "Dominica", "Ecuador", "Egipto", "El Salvador", "Emiratos Árabes Unidos", "Eritrea", "Eslovaquia", "Eslovenia", "Estados Unidos", "Estonia", "Esuatini", "Etiopía", "Filipinas", "Finlandia", "Fiyi", "Francia", "Gabón", "Gambia", "Georgia", "Ghana", "Gibraltar", "Granada", "Grecia", "Groenlandia", "Guadalupe", "Guam", "Guatemala", "Guayana Francesa", "Guernesey", "Guinea", "Guinea Ecuatorial", "Guinea-Bisáu", "Guyana", "Haití", "Honduras", "Hungría", "India", "Indonesia", "Irak", "Irán", "Irlanda", "Isla Bouvet", "Isla de Man", "Isla de Navidad", "Isla Norfolk", "Islandia", "Islas Aland", "Islas Cocos", "Islas Cook", "Islas Feroe", "Islas Malvinas", "Islas Marianas del Norte", "Islas Marshall", "Islas menores alejadas de EE. UU.", "Islas Pitcairn", "Islas Salomón", "Islas Turcas y Caicos", "Islas Vírgenes Británicas", "Islas Vírgenes de EE. UU.", "Italia", "Jamaica", "Japón", "Jersey", "Jordania", "Kazajistán", "Kenia", "Kirguistán", "Kiribati", "Kuwait", "Laos", "Lesoto", "Letonia", "Líbano", "Liberia", "Libia", "Liechtenstein", "Lituania", "Luxemburgo", "Macedonia del Norte", "Madagascar", "Malasia", "Malaui", "Maldivas", "Mali", "Malta", "Marruecos", "Martinica", "Mauricio", "Mauritania", "Mayotte", "México", "Moldavia", "Mónaco", "Mongolia", "Montenegro", "Montserrat", "Mozambique", "Myanmar (Birmania)", "Namibia", "Nauru", "Nepal", "Nicaragua", "Níger", "Nigeria", "Niue", "Noruega", "Nueva Caledonia", "Nueva Zelanda", "Omán", "Países Bajos", "Pakistán", "Palaos", "Panamá", "Papúa Nueva Guinea", "Paraguay", "Perú", "Polinesia Francesa", "Polonia", "Portugal", "Puerto Rico", "RAE de Hong Kong (China)", "RAE de Macao (China)", "Reino Unido", "República Centroafricana", "República Democrática del Congo", "República Dominicana", "Reunión", "Ruanda", "Rumanía", "Sáhara Occidental", "Samoa", "Samoa Americana", "San Bartolomé", "San Cristóbal y Nieves", "San Marino", "San Martín", "San Pedro y Miquelón", "San Vicente y las Granadinas", "Santa Elena", "Santa Lucía", "Santo Tomé y Príncipe", "Senegal", "Serbia", "Seychelles", "Sierra Leona", "Singapur", "Sint Maarten", "Siria", "Somalia", "Sri Lanka", "Sudáfrica", "Sudán", "Sudán del Sur", "Suecia", "Suiza", "Surinam", "Svalbard y Jan Mayen", "Tailandia", "Taiwán", "Tanzania", "Tayikistán", "Territorios Australes Franceses", "Territorios Palestinos", "Timor-Leste", "Togo", "Tokelau", "Tonga", "Trinidad y Tobago", "Túnez", "Turkmenistán", "Tuvalu", "Uganda", "Uruguay", "Uzbekistán", "Vanuatu", "Vietnam", "Wallis y Futuna", "Yemen", "Yibuti", "Zambia", "Zimbabue"];
  var NIE_LET='TRWAGMYFPDXBNJZSQVHLCKE';
  var EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var FILLED=/\S/;

  // Поля вкладки «Данные клиентов» — в порядке таблицы клиентки (номер дела показывается отдельно, он автоматический).
  var FIELDS=[
    {k:'first_name',l:'Имя',t:'text',req:true,up:true},
    {k:'last_name',l:'Фамилия',t:'text',req:true,up:true},
    {k:'second_last_name',l:'Вторая фамилия',t:'text',up:true,more:true}, // пустое поле скрыто за ссылкой
    {k:'phone',l:'Телефон',t:'tel',pre:'+',wa:'phone_wa',extra:'phone_more'},
    {k:'phone_es',l:'Телефон испанский',t:'tel',pre:'+34',wa:'phone_es_wa',extra:'phone_es_more'},
    {k:'passport_no',l:'Паспорт',t:'text',up:true},
    {k:'passport_expires',l:'Срок действия паспорта «До»',t:'date',kind:'date'},
    {k:'birth_date',l:'Дата рождения',t:'date',kind:'date'},
    {k:'sex',l:'Пол',kind:'list',opts:['Мужской','Женский']},
    {k:'marital_status',l:'Семейное положение',kind:'list',opts:['Холост / не замужем','Женат / замужем','Pareja de hecho','Раздельное проживание','Разведён / разведена','Вдовец / вдова']},
    {k:'nie',l:'NIE',t:'text',up:true,kind:'nie'},
    // Адрес — как в испанских формах (EX-…): отдельные поля, всё заглавными.
    {k:'addr_type',l:'Tipo de vía',t:'text',up:true,grp:'addr',kind:'via',ac:'t'},
    {k:'addr_street',l:'Nombre de la vía pública',t:'text',up:true,grp:'addr',ac:'s'},
    {k:'addr_no',l:'Número',t:'text',up:true,grp:'addr',ac:'n'},
    {k:'addr_stair',l:'Escalera',t:'text',up:true,grp:'addr',ac:'n'},
    {k:'addr_floor',l:'Piso',t:'text',up:true,grp:'addr',ac:'n'},
    {k:'addr_door',l:'Puerta',t:'text',up:true,grp:'addr',ac:'n'},
    {k:'addr_city',l:'Municipio',t:'text',up:true,grp:'addr',ac:'c'},
    {k:'addr_province',l:'Provincia',t:'text',up:true,grp:'addr',kind:'prov',ac:'c'},
    {k:'addr_zip',l:'Código postal',t:'text',grp:'addr',kind:'cp',ac:'z'},
    {k:'addr_home',l:'Адрес в своей стране',t:'text',cls:'full',extra:'addr_home_more'},
    {k:'email',l:'E-mail',t:'text',kind:'email'},
    {k:'country',l:'Страна',kind:'country'},
    {k:'bank_account',l:'Номер счёта',t:'text',kind:'accounts'}, // блок: все счета с банками
    {k:'bank_name',l:'Банк',t:'text',kind:'bankname'},
    {k:'more_accounts',l:'Ещё счета',kind:'accmore'}, // в черновике — строка JSON [{no,bank}]
    {k:'mother',l:'Мама',t:'text',up:true,cls:'brk'},
    {k:'father',l:'Папа',t:'text',up:true},
    {k:'birth_place',l:'Место рождения',t:'text',up:true},
    // Необязательные: налоговый номер в стране проживания или гражданства (напр. украинский РНОКПП) и СНИЛС.
    {k:'tax_id',l:'Налоговый номер в своей стране',t:'text',up:true,kind:'tax',cls:'tax'},
    {k:'snils',l:'СНИЛС',t:'text'},
    {k:'residence_type',l:'Резиденция',kind:'residence'},
    {k:'residence_until',l:'Срок действия резиденции',t:'date',kind:'date',notify:'res'},
    {k:'residence_notify_stop',kind:'hidden'}, // = срок резиденции, по которому уведомления прекращены
    {k:'phone_wa',kind:'bool'},
    {k:'phone_es_wa',kind:'bool'},
    {k:'phone_more',kind:'phmore',of:'phone'}, // ещё телефоны: в черновике — строка JSON [{no,wa}]
    {k:'phone_es_more',kind:'phmore',of:'phone_es'},
    {k:'addr_more',kind:'admore'},      // ещё адреса: в черновике — строка JSON [{type,street,…,zip}]
    {k:'addr_home_more',kind:'homemore'} // ещё адреса в своей стране: строка JSON [строка]
  ];
  var F={};FIELDS.forEach(function(f){F[f.k]=f});
  // Категории данных (права группы во вкладке «Доступ»): поля закрытой категории не показываются и не отправляются.
  var CAT_KEYS={
    contacts:['phone','phone_wa','phone_more','phone_es','phone_es_wa','phone_es_more','email','country','addr_type','addr_street','addr_no','addr_stair','addr_floor','addr_door','addr_city','addr_province','addr_zip','addr_home','addr_more','addr_home_more'],
    personal:['passport_no','passport_expires','birth_date','sex','marital_status','nie','tax_id','snils','mother','father','birth_place'],
    bank:['bank_account','bank_name','more_accounts'],
    residence:['residence_type','residence_until','residence_notify_stop']
  };
  Object.keys(CAT_KEYS).forEach(function(c){CAT_KEYS[c].forEach(function(k){F[k].cat=c})});
  function fOk(f){return !f.cat||!window.ACL||ACL.cat(f.cat)}
  // «Страховки и уведомления»: блок страховок, тексты про уведомления в Telegram и ссылка на Справочник (отдельное право от вида и срока резиденции)
  function nOk(){return !window.ACL||ACL.cat('notices')}
  function canC(a){return !window.ACL||ACL.can('clients',a)}
  // Можно ли менять открытую карточку (у новой, ещё не сохранённой формы члена семьи — право «Добавление»)
  function editable(m){return saved[m]?canC('edit'):canC('add')}
  var ADDR_KEYS=FIELDS.filter(function(f){return f.grp==='addr'}).map(function(f){return f.k});
  // Провинция по первым двум цифрам почтового индекса (01–52).
  var PROV=['','ÁLAVA','ALBACETE','ALICANTE','ALMERÍA','ÁVILA','BADAJOZ','ILLES BALEARS','BARCELONA','BURGOS','CÁCERES','CÁDIZ','CASTELLÓN','CIUDAD REAL','CÓRDOBA','A CORUÑA','CUENCA','GIRONA','GRANADA','GUADALAJARA','GIPUZKOA','HUELVA','HUESCA','JAÉN','LEÓN','LLEIDA','LA RIOJA','LUGO','MADRID','MÁLAGA','MURCIA','NAVARRA','OURENSE','ASTURIAS','PALENCIA','LAS PALMAS','PONTEVEDRA','SALAMANCA','SANTA CRUZ DE TENERIFE','CANTABRIA','SEGOVIA','SEVILLA','SORIA','TARRAGONA','TERUEL','TOLEDO','VALENCIA','VALLADOLID','BIZKAIA','ZAMORA','ZARAGOZA','CEUTA','MELILLA'];
  function provOf(cp){var r=/^(\d{2})\d{3}$/.exec(cp||'');var n=r?+r[1]:0;return n>=1&&n<=52?PROV[n]:''}
  // Поля, которые у основного клиента выводятся не в карточке, а в верхнем зелёном блоке (у членов семьи остаются в карточке).
  var TOP_KEYS=['residence_type','residence_until'];
  function topFieldsHtml(m){
    var d=drafts[m];if(!d||!fOk(F.residence_type))return '';
    return TOP_KEYS.map(function(k){return fieldHtml(F[k],m,d[k])}).join('')+(nOk()?'<div class="insbox full" data-ins="'+m+'">'+insHtml(m)+'</div>':'');
  }
  // Виды резиденций из справочника: название и за сколько месяцев до конца срока прислать уведомление в Telegram.
  var resTypes=[],INS_MONTHS=2;
  // Страховки клиента берутся из вкладки «Комиссии компаний» (строки со страховкой), срок действия хранится в client_insurances.
  var INS_LABEL={health:'здоровья',home:'жилья',life:'смерти',car:'автомобиль'};
  var insFor=null,insList=[],insBase={},insDraft={};

  var $=function(id){return document.getElementById(id)};
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function norm(v){return v==null?'':String(v)}
  function clone(o){var r={};for(var k in o)r[k]=o[k];return r}
  function toast(m){var t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(function(){t.classList.remove('show')},3400)}

  var sb=window.supabase&&window.supabase.createClient(SB_URL,SB_KEY);
  // Состояние открытого дела (семьи): rows/saved/drafts/initial — по номеру человека в деле (0 — основной клиент).
  var clients=[],selCase=null,focusM=0,rows={},saved={},drafts={},initial={},touched={},warn={},busy=false,delM=null,scanM=0,scanBusy=false,prev={},prevFile={},prevKind={},dbg={};
  var sessionSeq=0;

  /* ---------- вход ---------- */
  function showLogin(msg){$('app').hidden=true;$('login').hidden=false;$('lErr').textContent=msg||'';}
  function showApp(){$('login').hidden=true;$('app').hidden=false;}
  $('loginForm').addEventListener('submit',function(e){
    e.preventDefault();$('lErr').textContent='';$('lBtn').disabled=true;
    sb.auth.signInWithPassword({email:$('lEmail').value.trim(),password:$('lPass').value}).then(function(r){
      $('lBtn').disabled=false;
      if(r.error){$('lErr').textContent='Неверный e-mail или пароль';return;}
      $('lPass').value='';start();
    });
  });
  $('outBtn').addEventListener('click',function(){
    if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
    sb.auth.signOut().then(function(){clients=[];selCase=null;rows={};saved={};drafts={};resetTabs();showLogin('')});
  });

  /* ---------- вспомогательное ---------- */
  // Телефон: префикс (+ или +34) всегда в поле, остальное — цифры, пробелы, дефисы, скобки.
  function cleanPhone(v){return v.replace(/[^\d\s()\-]/g,'')}
  function fixPre(v,pre){
    v=norm(v);
    var p=pre.trim(),rest;
    if(v.indexOf(p)===0)rest=v.slice(p.length);else rest=v.replace(/^\+/,'');
    return pre+cleanPhone(rest).replace(/^\s+/,'');
  }
  function blank(){var d={};FIELDS.forEach(function(f){d[f.k]=f.pre||''});return d}
  function fromRow(r){
    var d={};
    FIELDS.forEach(function(f){if(f.kind==='bool'){d[f.k]=r[f.k]===true?'1':'';return}if(f.kind==='accmore'){d[f.k]=accStr(r[f.k]);return}if(f.kind==='phmore'){d[f.k]=phStr(r[f.k],F[f.of].pre);return}if(f.kind==='admore'){d[f.k]=adStr(r[f.k]);return}if(f.kind==='homemore'){d[f.k]=homeStr(r[f.k]);return}var v=norm(r[f.k]);d[f.k]=f.pre?fixPre(v,f.pre):v});
    return d;
  }
  /* ---------- дополнительные телефоны ---------- */
  // Номер из одного префикса («+», «+34») считается пустым; порядок ключей один и тот же (для сравнения «изменено»).
  function phStr(list,pre){
    var a=(Array.isArray(list)?list:[]).map(function(x){return {no:String(x&&x.no||'').trim(),wa:!!(x&&x.wa)}}).filter(function(x){return x.no&&x.no!==pre.trim()});
    return a.length?JSON.stringify(a):'';
  }
  function phRow(m,f,no,wa){
    var l=esc(f.l)+', дополнительный';
    return '<div class="phx"><div class="phline"><input class="inl" type="text" inputmode="tel" data-phx="'+m+':'+f.k+'" value="'+esc(no)+'" autocomplete="off" aria-label="'+l+'">'
      +(editable(m)?'<button class="btn small ghost" type="button" data-phdel="1" title="Убрать этот телефон" aria-label="Убрать этот телефон">×</button>':'')+'</div>'
      +'<div class="wa-row"><label class="wa-chk"><input type="checkbox" data-phxwa="1"'+(wa?' checked':'')+'> WhatsApp на этом номере</label><a class="wa-link" target="_blank" rel="noopener"'
      +(wa&&waLink(no)?' href="'+waLink(no)+'"':' hidden')+'>Открыть чат</a></div></div>';
  }
  function phHtml(m,f){
    var x=F[f.extra];if(!x||!fOk(x))return '';
    return accList(drafts[m]&&drafts[m][x.k]).map(function(p){return phRow(m,f,p.no,p.wa)}).join('')
      +(editable(m)?'<button class="hlnk sm phadd" type="button" data-phadd="'+m+':'+f.k+'">+ Телефон</button>':'');
  }
  // Значения дополнительных строк одной ячейки переносятся в черновик.
  function phSync(cell){
    var id=cell.getAttribute('data-phcell').split(':'),m=Number(id[0]),f=F[id[1]],d=drafts[m];if(!d)return;
    d[f.extra]=phStr(Array.prototype.map.call(cell.querySelectorAll('.phx'),function(r){
      var no=r.querySelector('[data-phx]').value,wa=r.querySelector('[data-phxwa]').checked,a=r.querySelector('a'),wl=waLink(no);
      a.hidden=!(wa&&wl);if(wl)a.href=wl;else a.removeAttribute('href');
      return {no:no,wa:wa};
    }),f.pre);
    updateBar();
  }
  function onPhInput(el){
    if(!el.hasAttribute||!(el.hasAttribute('data-phx')||el.hasAttribute('data-phxwa')))return false;
    if(el.hasAttribute('data-phx')){
      var f=F[el.getAttribute('data-phx').split(':')[1]],nv=fixPre(el.value,f.pre);
      if(nv!==el.value){el.value=nv;try{el.setSelectionRange(nv.length,nv.length)}catch(_){}}
    }
    phSync(el.closest('[data-phcell]'));return true;
  }
  /* ---------- дополнительные адреса ---------- */
  // Пустые адреса не считаются; порядок ключей один и тот же (для сравнения «изменено»).
  function adKey(k){return k.slice(5)}
  function adStr(list){
    var a=(Array.isArray(list)?list:[]).map(function(x){var o={};ADDR_KEYS.forEach(function(k){o[adKey(k)]=String(x&&x[adKey(k)]||'').trim()});return o})
      .filter(function(o){return Object.keys(o).some(function(k){return o[k]})});
    return a.length?JSON.stringify(a):'';
  }
  function homeStr(list){
    var a=(Array.isArray(list)?list:[]).map(function(x){return String(x||'').trim()}).filter(Boolean);
    return a.length?JSON.stringify(a):'';
  }
  function zipBad(v){return !!v&&!provOf(v)}
  function adDel(m){return editable(m)?'<button class="btn small ghost addel" type="button" data-addel="1" title="Убрать этот адрес" aria-label="Убрать этот адрес">× Убрать</button>':''}
  function adBlock(m,o,n){
    return '<fieldset class="addr full adx"><legend>Адрес '+n+'</legend>'+ADDR_KEYS.map(function(k){
      var f=F[k],s=adKey(k),v=o[s]||'',at=' class="inl'+(f.kind==='cp'&&zipBad(v)?' bad':'')+'" data-adx="'+s+'" type="text" value="'+esc(v)+'" autocomplete="off"';
      if(f.kind==='cp')at+=' inputmode="numeric" maxlength="5" placeholder="03014"';
      if(f.kind==='via')at+=' list="viaList" placeholder="CALLE"';
      if(f.up)at+=' autocapitalize="characters" spellcheck="false"';
      return '<label class="a'+f.ac+'">'+esc(f.l)+'<input'+at+'></label>';
    }).join('')+adDel(m)+'</fieldset>';
  }
  function adHtml(m){
    if(!F.addr_more||!fOk(F.addr_more))return '';
    return accList(drafts[m]&&drafts[m].addr_more).map(function(o,i){return adBlock(m,o,i+2)}).join('')
      +(editable(m)?'<button class="hlnk sm phadd" type="button" data-adadd="'+m+'">+ Адрес</button>':'');
  }
  function homeRow(m,v){
    return '<div class="phline homex"><input class="inl" type="text" data-homex="1" value="'+esc(v)+'" autocomplete="off" aria-label="Ещё адрес в своей стране">'
      +(editable(m)?'<button class="btn small ghost" type="button" data-homedel="1" title="Убрать этот адрес" aria-label="Убрать этот адрес">×</button>':'')+'</div>';
  }
  function homeHtml(m,d){
    return '<div class="homecell" data-homecell="'+m+'">'+fieldHtml(F.addr_home,m,d.addr_home)+accList(d.addr_home_more).map(function(v){return homeRow(m,v)}).join('')
      +(editable(m)?'<button class="hlnk sm phadd" type="button" data-homeadd="'+m+'">+ Адрес</button>':'')+'</div>';
  }
  // Значения дополнительных адресов переносятся из полей в черновик.
  function adSync(box){
    var d=drafts[Number(box.getAttribute('data-adcell'))];if(!d)return;
    d.addr_more=adStr(Array.prototype.map.call(box.querySelectorAll('.adx'),function(r){
      var o={};Array.prototype.forEach.call(r.querySelectorAll('[data-adx]'),function(i){o[i.getAttribute('data-adx')]=i.value});return o}));
    updateBar();
  }
  function homeSync(box){
    var d=drafts[Number(box.getAttribute('data-homecell'))];if(!d)return;
    d.addr_home_more=homeStr(Array.prototype.map.call(box.querySelectorAll('[data-homex]'),function(i){return i.value}));
    updateBar();
  }
  function onAdInput(el){
    if(!el.hasAttribute)return false;
    var s=el.getAttribute('data-adx');
    if(!s&&!el.hasAttribute('data-homex'))return false;
    var f=s?F['addr_'+s]:F.addr_home_more,v=el.value;
    if(s&&f.up){var up=v.toUpperCase();if(up!==v){var p=el.selectionStart;el.value=up;try{el.setSelectionRange(p,p)}catch(_){}}}
    if(s==='zip'){
      var cv=el.value.replace(/\D/g,'').slice(0,5);if(cv!==el.value)el.value=cv;
      var pv=provOf(cv),pi=el.closest('.adx').querySelector('[data-adx="province"]');
      if(pv&&(!pi.value.trim()||pi.value===pi.getAttribute('data-auto'))){pi.value=pv;pi.setAttribute('data-auto',pv)}
      el.classList.toggle('bad',cv.length===5&&!pv);
    }
    if(s)adSync(el.closest('[data-adcell]'));else homeSync(el.closest('[data-homecell]'));
    return true;
  }
  /* ---------- банковские счета ---------- */
  // Список банков редактируется в Справочнике (таблица banks); этот — запасной, пока таблицы нет. Можно вписать и любой другой.
  var BANKS=['CaixaBank','Banco Santander','BBVA','Banco Sabadell','Bankinter','Unicaja','Abanca','Kutxabank','Ibercaja','Cajamar','Caja Rural','Eurocaja Rural','Laboral Kutxa','Caja de Ingenieros','Caixa Popular','Banca March','Arquia Banca','ING','Openbank','imagin','MyInvestor','Deutsche Bank','Banco Mediolanum','Triodos Bank',
    'Revolut','N26','Wise','bunq','Trade Republic','Vivid','Paysera','BNP Paribas','Société Générale','Crédit Agricole','Commerzbank','UniCredit','Intesa Sanpaolo','HSBC','Barclays','ABN AMRO','Rabobank','KBC','Erste Bank','Raiffeisen Bank','PKO Bank Polski','Nordea','Swedbank','SEB','Millennium BCP'];
  // Дополнительные счета: пустые строки не считаются, порядок ключей один и тот же (для сравнения «изменено»).
  function accStr(list){
    var a=(Array.isArray(list)?list:[]).map(function(x){return {no:String(x&&x.no||'').trim(),bank:String(x&&x.bank||'').trim()}}).filter(function(x){return x.no||x.bank});
    return a.length?JSON.stringify(a):'';
  }
  function accList(s){try{return JSON.parse(s||'[]')}catch(_){return []}}
  function accRow(m,no,bank,extra){
    var at=function(k){return extra?' data-accx="'+k+'"':' data-m="'+m+'" data-f="'+(k==='no'?'bank_account':'bank_name')+'"'};
    return '<div class="accrow'+(extra?' extra':'')+'"><input class="inl"'+at('no')+' value="'+esc(no)+'" autocomplete="off" aria-label="Номер счёта">'
      +'<input class="inl bank"'+at('bank')+' value="'+esc(bank)+'" data-banks="1" placeholder="Банк" autocomplete="off" aria-label="Банк">'
      +(extra&&editable(m)?'<button class="btn small ghost" type="button" data-accdel="'+m+'" title="Убрать этот счёт" aria-label="Убрать этот счёт">×</button>':'')+(canAddBank(m)?'<span class="newbank">'+newBankLink+'</span>':'')+'</div>';
  }
  // Новый банк прямо из карточки — как «+ Новый перевод в Справочник» (только администратор)
  var newBankLink='<button type="button" class="hlnk sm" data-newbank="1">+ Новый банк в Справочник</button>';
  function canAddBank(m){return !!(window.ACL&&ACL.isAdmin())&&editable(m)}
  function saveBank(btn){
    var row=btn.closest('.accrow'),box=btn.closest('.newbank'),name=box.querySelector('input').value.trim().replace(/\s+/g,' ');
    if(!name){toast('Введите название банка');return}
    function pick(v){
      var f=row.querySelector('input.bank');f.value=v;f.dispatchEvent(new Event('input',{bubbles:true}));
      box.innerHTML=newBankLink;
    }
    btn.disabled=true;
    sb.from('banks').select('name,sort_order').then(function(r){
      if(r.error){btn.disabled=false;toast('Не удалось добавить: '+r.error.message);return}
      var list=r.data||[],same=list.filter(function(x){return x.name.trim().toLowerCase()===name.toLowerCase()})[0];
      if(same){pick(same.name);toast('Такой банк уже есть в Справочнике — он выбран');return}
      var order=list.reduce(function(x,i){return Math.max(x,i.sort_order)},0)+1;
      return sb.from('banks').insert({name:name,sort_order:order}).then(function(r){
        if(r.error){btn.disabled=false;toast('Не удалось добавить: '+r.error.message);return}
        BANKS.push(name);pick(name);toast('Банк добавлен в Справочник');
      });
    });
  }
  function accHtml(m,d){
    var more=accList(d.more_accounts);
    return '<div class="accs" data-accs="'+m+'"><span class="acch">Номер счёта</span>'+accRow(m,d.bank_account||'',d.bank_name||'',false)
      +more.map(function(x){return accRow(m,x.no,x.bank,true)}).join('')
      +(editable(m)?'<button class="hlnk" type="button" data-accadd="'+m+'">+ '+(more.length?'Ещё номер счёта':'Второй номер счёта')+'</button>':'')+'</div>';
  }
  // Значения дополнительных строк переносятся из полей в черновик.
  function accSync(box){
    var m=Number(box.getAttribute('data-accs')),d=drafts[m];if(!d)return;
    d.more_accounts=accStr(Array.prototype.map.call(box.querySelectorAll('.accrow.extra'),function(r){
      return {no:r.querySelector('[data-accx="no"]').value,bank:r.querySelector('[data-accx="bank"]').value}}));
    updateBar();
  }
  // Подсказки банков: свой список вместо браузерного, чтобы находить банк и при неверной раскладке (LK).
  var bankMenu=null,bankInp=null,bankAt=-1;
  function bankNames(){
    var seen={},out=[];
    function add(b){b=norm(b).trim();if(b&&!seen[b.toUpperCase()]){seen[b.toUpperCase()]=1;out.push(b)}}
    BANKS.forEach(add);
    clients.forEach(function(c){add(c.bank_name);(c.more_accounts||[]).forEach(function(x){add(x.bank)})});
    return out;
  }
  function bankClose(){if(bankMenu)bankMenu.remove();bankMenu=bankInp=null;bankAt=-1}
  function bankOpen(inp,all){
    bankClose();
    var q=all?'':inp.value.trim(),l=bankNames().filter(function(b){return !q||LK.has(b,q)});
    if(!l.length)return;
    // сначала названия, которые начинаются с набранного
    if(q)l.sort(function(x,y){return LK.starts(y,q)-LK.starts(x,q)});
    bankInp=inp;bankMenu=document.createElement('div');bankMenu.className='bankmenu';
    bankMenu.innerHTML=l.map(function(b){return '<button type="button" tabindex="-1">'+esc(b)+'</button>'}).join('');
    var r=inp.getBoundingClientRect();
    bankMenu.style.left=r.left+'px';bankMenu.style.top=r.bottom+2+'px';bankMenu.style.minWidth=r.width+'px';
    bankMenu.addEventListener('mousedown',function(e){
      e.preventDefault();var b=e.target.closest('button');if(b)bankPick(b.textContent);
    });
    document.body.appendChild(bankMenu);
  }
  function bankSet(inp,v){inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}))}
  function bankPick(v){var inp=bankInp;if(!inp)return;bankSet(inp,v);bankClose()}
  // Название набрано целиком, но не в той раскладке: при выходе из поля заменяется на банк из списка
  function bankFix(inp){
    var v=inp.value.trim().toLowerCase();if(!v)return;
    var l=bankNames();
    function find(t){return l.filter(function(b){return b.toLowerCase()===t})[0]}
    var hit=find(v)||LK.variants(v).map(find).filter(Boolean)[0];
    if(hit&&hit!==inp.value)bankSet(inp,hit);
  }
  function isBank(el){return !!(el&&el.getAttribute&&el.getAttribute('data-banks'))}
  document.addEventListener('focusin',function(e){if(isBank(e.target))bankOpen(e.target,true)});
  document.addEventListener('input',function(e){if(isBank(e.target)&&e.isTrusted)bankOpen(e.target)});
  document.addEventListener('focusout',function(e){if(isBank(e.target)){bankClose();bankFix(e.target)}});
  document.addEventListener('scroll',function(e){if(e.target!==bankMenu)bankClose()},true);
  document.addEventListener('keydown',function(e){
    if(!bankMenu||e.target!==bankInp)return;
    var l=bankMenu.children;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      if(l[bankAt])l[bankAt].classList.remove('on');
      bankAt=bankAt<0?(e.key==='ArrowDown'?0:l.length-1):(bankAt+(e.key==='ArrowDown'?1:-1)+l.length)%l.length;
      l[bankAt].classList.add('on');l[bankAt].scrollIntoView({block:'nearest'});
    }else if(e.key==='Enter'&&l[bankAt]){e.preventDefault();bankPick(l[bankAt].textContent)}
    else if(e.key==='Escape')bankClose();
  });

  function nameOf(c){return (norm(c.first_name)+' '+norm(c.last_name)).trim()}

  function nieCheck(v){
    var m=/^([XYZ])(\d{7})([A-Z])$/.exec(v);
    if(!m)return 'Формат: буква X, Y или Z, 7 цифр и буква';
    var n=parseInt({X:'0',Y:'1',Z:'2'}[m[1]]+m[2],10),L=NIE_LET.charAt(n%23);
    return m[3]===L?'':'Неверная контрольная буква, должна быть '+L;
  }
  // Даты вводятся как ДД.ММ.ГГГГ (родной календарь браузера показывает месяц первым); в базе хранится ГГГГ-ММ-ДД.
  var ISO_RE=/^(\d{4})-(\d{2})-(\d{2})$/;
  function realDate(y,m,d){
    var t=new Date(Date.UTC(y,m-1,d));
    return y>=1900&&y<=2100&&t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d;
  }
  function validIso(v){var r=ISO_RE.exec(v);return !!r&&realDate(+r[1],+r[2],+r[3])}
  function isoToRu(v){var r=ISO_RE.exec(v||'');return r?r[3]+'.'+r[2]+'.'+r[1]:(v||'')}
  function maskDate(raw){
    var g=String(raw).replace(/\D/g,'').slice(0,8),o=g.slice(0,2);
    if(g.length>2)o+='.'+g.slice(2,4);
    if(g.length>4)o+='.'+g.slice(4);
    return o;
  }
  function ruToIso(v){
    var r=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(v);
    return r&&realDate(+r[3],+r[2],+r[1])?r[3]+'-'+r[2]+'-'+r[1]:'';
  }
  function errOf(f,v){
    v=norm(v).trim();
    if(f.req&&!FILLED.test(v))return 'Обязательное поле';
    if(f.kind==='nie'&&v)return nieCheck(v);
    if(f.kind==='email'&&v&&!EMAIL.test(v))return 'Проверьте формат e-mail';
    if(f.kind==='date'&&v&&!validIso(v))return 'Дата в формате ДД.ММ.ГГГГ';
    if(f.kind==='cp'&&v&&!provOf(v))return 'Индекс: 5 цифр, от 01001 до 52999';
    return '';
  }
  function hasHint(f){return f.req||f.kind==='nie'||f.kind==='email'||f.kind==='date'||f.kind==='residence'||f.kind==='cp'||f.kind==='tax'}
  // Дата уведомления: срок действия минус N месяцев (если такого дня в месяце нет, берётся последний день месяца).
  function minusMonths(iso,n){
    var r=ISO_RE.exec(iso);if(!r)return '';
    var y=+r[1],mo=+r[2]-n,d=+r[3];
    while(mo<1){mo+=12;y--}
    var last=new Date(Date.UTC(y,mo,0)).getUTCDate();if(d>last)d=last;
    return y+'-'+(mo<10?'0':'')+mo+'-'+(d<10?'0':'')+d;
  }
  function dayNo(iso){var r=ISO_RE.exec(iso);return r?Date.UTC(+r[1],+r[2]-1,+r[3])/864e5:NaN}
  function addDays(iso,n){return new Date((dayNo(iso)+n)*864e5).toISOString().slice(0,10)}
  function todayIso(){var t=new Date();return t.getFullYear()+'-'+('0'+(t.getMonth()+1)).slice(-2)+'-'+('0'+t.getDate()).slice(-2)}
  /* Дни уведомлений (то же правило в index.ts, функция отчёта в Telegram):
     резиденция — за N месяцев, затем каждый месяц, в последний месяц каждую неделю (за 21, 14, 7 дней),
                  в день окончания и далее каждый день просрочки;
     страховка  — за 2 месяца, затем каждые две недели, в день окончания и далее каждую неделю. */
  function isNoticeDay(kind,until,n,day){
    var left=dayNo(until)-dayNo(day);
    if(kind==='res'){
      if(left<=0)return true;
      for(var k=n;k>=1;k--)if(day===minusMonths(until,k))return true;
      return n>=1&&(left===21||left===14||left===7);
    }
    if(left===0)return true;
    if(left<0)return -left%7===0;
    var st=minusMonths(until,n);
    return day>=st&&(dayNo(day)-dayNo(st))%14===0;
  }
  function nextNotice(kind,until,n,from){
    for(var i=0;i<1200;i++){var d=addDays(from,i);if(isNoticeDay(kind,until,n,d))return d}
    return '';
  }
  // Текст под датой: следующее уведомление и кнопка «Прекратить уведомления» / «Возобновить уведомления»
  function noticeHtml(kind,until,n,stopped,attr){
    var td=todayIso(),left=dayNo(until)-dayNo(td);
    var st=left<0?'Срок истёк '+(-left)+' дн. назад. ':left===0?'Срок истекает сегодня. ':'';
    if(stopped)return esc(st)+'Уведомления прекращены. <button class="hlnk" type="button" '+attr+'>Возобновить уведомления</button>';
    var nx=nextNotice(kind,until,n,td);
    return esc(st)+'Следующее уведомление в Telegram: '+(nx===td?'сегодня':isoToRu(nx))+'. <button class="hlnk" type="button" '+attr+'>Прекратить уведомления</button>';
  }
  function resMonths(name){
    var t=resTypes.filter(function(x){return x.name===name})[0];
    return t?t.notify_months:null;
  }
  function notifyHint(f,m){
    var d=drafts[m];if(!d||!nOk())return '&nbsp;';
    var v=norm(d[f.k]);
    if(!validIso(v))return '&nbsp;';
    var n=resMonths(norm(d.residence_type));
    if(n==null)return 'Выберите вид резиденции, чтобы включить уведомления';
    return noticeHtml('res',v,n,norm(d.residence_notify_stop)===v,'data-rstop="'+m+'"');
  }
  function neutralHint(f,m){
    if(f.kind==='nie')return 'Формат: X1234567L';
    if(f.kind==='cp')return 'Провинция подставится по индексу';
    if(f.kind==='tax')return 'Страны проживания или гражданства, необязательно';
    if(f.kind==='residence')return !nOk()?'&nbsp;':'Варианты и сроки уведомлений редактируются в <button class="hlnk" type="button" data-opendict="1">Справочнике</button>';
    return f.notify?notifyHint(f,m):(f.k==='last_name'?'':'&nbsp;'); // у «Фамилии» пустая подсказка не занимает место: под полем стоит ссылка «Вторая фамилия»
  }
  function refreshHint(m,k){
    var f=F[k];if(!hasHint(f)||!drafts[m])return;
    var inp=document.querySelector('[data-m="'+m+'"][data-f="'+k+'"]'),h=document.querySelector('[data-hm="'+m+'"][data-hk="'+k+'"]');
    if(!inp||!h)return;
    var v=norm(drafts[m][k]).trim(),err=errOf(f,v);
    var show=err&&(touched[m+':'+k]||(f.kind==='nie'&&v.length>=9));
    inp.classList.toggle('bad',!!show);h.classList.toggle('bad',!!show);
    h.innerHTML=show?esc(err):neutralHint(f,m);
  }

  /* ---------- загрузка ---------- */
  function loadRes(){
    return sb.from('residence_types').select('id,name,notify_months,sort_order').order('sort_order').order('name').then(function(r){
      if(!r.error)resTypes=r.data||[];
    });
  }
  function loadBanks(){
    return sb.from('banks').select('name').order('sort_order').order('name').then(function(r){
      if(!r.error)BANKS=(r.data||[]).map(function(x){return x.name});
    });
  }
  function load(){
    // полная карточка только через clients_list(): закрытые группе категории приходят пустыми
    return Promise.all([sb.rpc('clients_list'),loadRes(),loadBanks()]).then(function(rs){
      var r=rs[0];
      if(r.error){toast('Не удалось загрузить клиентов: '+r.error.message);return false}
      clients=r.data||[];return true;
    });
  }
  function start(){
    var seq=++sessionSeq;
    ACL.load(sb).then(function(me){
      if(seq!==sessionSeq)return;
      if(!me){sb.auth.signOut();showLogin('У этого входа нет доступа к CRM или он отключён. Обратитесь к администратору.');return}
      showApp();ACL.applyTabs();ACL.watch();
      $('addBtn').hidden=!canC('add');
      if(window.ACCESS)ACCESS.refreshBadge();
      if(window.TASKS)TASKS.start();
      if(window.GRANTS)GRANTS.start();
      if(window.REVIEW)REVIEW.start();
      if(!canC('view')){setTab(ACL.firstTab());return}
      startData(seq);
    },function(e){if(seq===sessionSeq)showLogin('Не удалось проверить права: '+(e&&e.message||e))});
  }
  function startData(seq){
    seq=seq==null?sessionSeq:seq;
    load().then(function(ok){
      if(seq!==sessionSeq||!ok)return;
      if(selCase==null||!clients.some(function(c){return c.case_no===selCase}))selCase=clients.length?clients[0].case_no:null;
      openCase(selCase,0,true);
    });
  }
  function reload(cn,m){
    return load().then(function(ok){
      if(!ok)return;
      if(cn==null||!clients.some(function(c){return c.case_no===cn}))cn=clients.length?clients[0].case_no:null;
      openCase(cn,m||0,true);
    });
  }
  function openCase(cn,m,force){
    if(!force&&isDirty()){toast('Сначала сохраните или отмените изменения');return}
    if(selCase!==cn){clearPrev();if(window.DOCS)DOCS.reset()}
    if(cn!=null&&!listShown().some(function(c){return c.case_no===cn})){cdSel='';cdText=$('cdQ').value=''}
    selCase=cn;focusM=m||0;rows={};saved={};drafts={};initial={};touched={};warn={};
    clients.forEach(function(c){
      if(c.case_no===cn){rows[c.member_no]=c;saved[c.member_no]=fromRow(c);drafts[c.member_no]=clone(saved[c.member_no])}
    });
    insFor=null;insList=[];insBase={};insDraft={};
    renderList();renderCard();loadIns(cn);
    document.body.setAttribute('data-mv',rows[0]?'card':'list');
    if(focusM)showBox(focusM);
  }
  function showBox(m){var el=document.querySelector('[data-wrap="'+m+'"]')||document.querySelector('[data-box="'+m+'"]');if(el)el.scrollIntoView({block:'start'})}

  /* ---------- состав семьи ---------- */
  // Сохранённые карточки и новые, открытые кнопкой «Добавить члена семьи»
  function visibleNos(){
    if(!drafts[0])return [];
    return Object.keys(drafts).map(Number).sort(function(a,b){return a-b});
  }
  function formDirty(m){
    var d=drafts[m],base=saved[m]||initial[m];
    if(!d||!base)return false;
    return FIELDS.some(function(f){return norm(d[f.k])!==norm(base[f.k])});
  }
  function isDirty(){return visibleNos().some(formDirty)||insDirtyIds().length>0||!!(window.DOCS&&DOCS.hasStaged())}

  /* поиск и фильтр над списком. cdSel: '' — все, иначе {номер дела: true}; семья всегда показывается целиком */
  var cdSel='',cdText='',cdPick={},cdFq='',cdNone=false;
  var TR={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'iu','я':'ia'};
  // разные написания латиницей (Iuliia / Yulia, Dmitrii / Dmitry) приводим к одному виду
  function canon(s){return s.toLowerCase().replace(/[yj]/g,'i').replace(/i+/g,'i').replace(/kh/g,'h').replace(/x/g,'ks')}
  // имя совпало: как набрано, в другой раскладке или русскими буквами (в том числе набранными латинской раскладкой)
  function nameHit(name,q){
    return q.trim().split(/\s+/).every(function(t){
      if(LK.has(name,t))return true;
      return LK.variants(t).some(function(v,i){
        if(!/^[а-яё-]+$/.test(v)||(i&&v.length<3))return false;
        var l=canon(v.replace(/[а-яё]/g,function(c){return TR[c]}));
        return !!l&&canon(name).indexOf(l)>=0;
      });
    });
  }
  function famMatch(list,q){
    q=q.trim();
    if(!q)return list;
    var cases={};
    list.forEach(function(c){
      if(/^[\d.,]+$/.test(q)?(c.case_no+'.'+c.member_no).indexOf(q.replace(',','.'))===0:nameHit(nameOf(c),q))cases[c.case_no]=1;
    });
    return list.filter(function(c){return cases[c.case_no]});
  }
  function listShown(){return famMatch(clients.filter(function(c){return !cdSel||cdSel[c.case_no]}),cdText)}
  function cdDraw(){
    var box=$('cdList'),top=box.scrollTop,list=famMatch(clients,cdFq),q=cdFq.trim(),every=!cdNone&&!Object.keys(cdPick).length,head={};
    list.forEach(function(c){if(!c.member_no)head[c.case_no]=1});
    box.innerHTML=(q?'':'<label class="fltrow"><input type="checkbox" data-all'+(every?' checked':'')+'><span class="fn">Все</span></label>')
      +(list.map(function(c){return '<label class="fltrow'+(c.member_no>0&&head[c.case_no]?' fam':'')+'"><input type="checkbox" data-cc="'+c.case_no+'"'+(every&&!q||cdPick[c.case_no]?' checked':'')+'><span class="fn"><i class="cn">'+c.case_no+'.'+c.member_no+'</i> '+esc(nameOf(c))+'</span></label>'}).join('')||'<div class="hint">Никого не найдено</div>');
    box.scrollTop=top;
    var n=clients.filter(function(c){return cdPick[c.case_no]}).length,b=$('cdShow');
    b.disabled=cdNone&&!q;
    b.textContent=b.disabled?'Отметьте клиента':n?'Показать: '+n:(q?'Показать найденных: '+list.length:'Показать всех');
  }
  function cdApply(){cdSel=Object.keys(cdPick).length?Object.assign({},cdPick):'';renderList()}
  function cdClose(){$('cdPop').hidden=true}
  function cdDone(){
    if(!Object.keys(cdPick).length&&cdFq.trim()){
      famMatch(clients,cdFq).forEach(function(c){cdPick[c.case_no]=true});
      if(!Object.keys(cdPick).length)return;
    }
    cdClose();cdApply();
  }
  $('cdQ').addEventListener('input',function(){cdText=this.value;renderList();$('list').scrollTop=0});
  $('cdFlt').addEventListener('click',function(){
    var p=$('cdPop');if(!p.hidden){cdClose();return}
    cdPick=Object.assign({},cdSel||{});cdNone=false;cdFq=$('cdPopQ').value='';
    var b=this.getBoundingClientRect();
    p.hidden=false;cdDraw();$('cdList').scrollTop=0;
    p.style.left=Math.max(8,Math.min(b.left,window.innerWidth-p.offsetWidth-8))+'px';
    p.style.top=(b.bottom+4)+'px';
    $('cdList').style.maxHeight=Math.max(120,Math.min(300,window.innerHeight-b.bottom-100))+'px';
  });
  $('cdPopQ').addEventListener('input',function(){cdFq=this.value;cdDraw()});
  $('cdPopQ').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();cdDone()}});
  $('cdShow').addEventListener('click',cdDone);
  $('cdPop').addEventListener('change',function(e){
    var t=e.target,k=t.getAttribute('data-cc');
    if(t.hasAttribute('data-all')){cdPick={};cdNone=!t.checked}
    else if(k==null)return;
    else{
      if(!Object.keys(cdPick).length){cdPick={};cdPick[k]=true}
      else if(t.checked)cdPick[k]=true;
      else delete cdPick[k];
      cdNone=!Object.keys(cdPick).length;
    }
    cdApply();cdDraw();
  });
  document.addEventListener('click',function(e){if(e.target.isConnected&&e.target!==$('cdFlt')&&!$('cdPop').contains(e.target))cdClose()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')cdClose()});

  /* ---------- список слева ---------- */
  function renderList(){
    $('stat').textContent=clients.length?('Клиентов: '+clients.length):'';
    if(!clients.length){$('list').innerHTML='<div class="empty">Клиентов пока нет. Нажмите «+ Новый клиент».</div>';return}
    var cnt={},shown=listShown();
    $('cdFlt').textContent=(cdSel?'Выбрано: '+clients.filter(function(c){return cdSel[c.case_no]}).length:'Все клиенты')+' ▾';
    $('cdFlt').classList.toggle('has',!!cdSel);
    if(!shown.length){$('list').innerHTML='<div class="empty">Никого не найдено</div>';return}
    shown.forEach(function(c){cnt[c.case_no]=(cnt[c.case_no]||0)+1});
    $('list').innerHTML=shown.map(function(c,i){
      var on=c.case_no===selCase&&c.member_no===focusM;
      var fam=cnt[c.case_no]>1,nx=shown[i+1],last=!nx||nx.case_no!==c.case_no;
      return '<button class="item'+(fam?' fam':'')+(fam&&last?' flast':'')+(on?' active':'')+'" type="button" data-cn="'+c.case_no+'" data-mm="'+c.member_no+'"><span class="num">'+c.case_no+'.'+c.member_no+'</span><span class="nm">'+esc(nameOf(c))+'</span></button>';
    }).join('');
  }
  function pickItem(cn,m){
    if(cn===selCase){focusM=m;renderList();document.body.setAttribute('data-mv','card');if(m)showBox(m);else $('main').scrollTop=0;return}
    openCase(cn,m);
  }
  $('list').addEventListener('click',function(e){
    var b=e.target.closest('.item');if(!b)return;
    pickItem(Number(b.getAttribute('data-cn')),Number(b.getAttribute('data-mm')));
  });
  // Стрелки ↑/↓ (и Home/End): открывают предыдущую/следующую карточку. Слушаем на всей странице,
  // потому что после клика список перерисовывается и фокус с кнопки теряется. В полях ввода стрелки работают как обычно.
  document.addEventListener('keydown',function(e){
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown'&&e.key!=='Home'&&e.key!=='End')return;
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.defaultPrevented)return;
    var t=e.target,tag=t&&t.tagName;
    if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||(t&&t.isContentEditable))return;
    if($('app').hidden||!clients.length)return;
    var z=$('zoom');if(z&&!z.hidden)return;
    var i=-1,shown=listShown();
    if(!shown.length)return;
    shown.forEach(function(c,k){if(c.case_no===selCase&&c.member_no===focusM)i=k});
    var k=e.key==='Home'?0:e.key==='End'?shown.length-1:i+(e.key==='ArrowDown'?1:-1);
    if(i<0)k=0;
    e.preventDefault();
    if(k<0||k>=shown.length||k===i)return;
    var c=shown[k];
    pickItem(c.case_no,c.member_no);
    var el=$('list').querySelector('.item.active');
    if(el)el.scrollIntoView({block:'nearest'});
  });
  $('mList').addEventListener('click',function(){
    document.body.setAttribute('data-mv',document.body.getAttribute('data-mv')==='list'?'card':'list');
  });

  /* ---------- карточка ---------- */
  function fieldHtml(f,m,v){
    var a=' data-m="'+m+'" data-f="'+f.k+'"',inp;
    if(f.kind==='list'){
      var so='<option value="">—</option>';
      f.opts.forEach(function(x){so+='<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>'});
      inp='<select class="inl'+(warn[m+':'+f.k]?' chk':'')+'"'+a+'>'+so+'</select>';
    }else if(f.kind==='country'){
      var o='<option value="">—</option>',found=!v;
      COUNTRIES.forEach(function(c){if(c===v)found=true;o+='<option'+(c===v?' selected':'')+'>'+esc(c)+'</option>'});
      if(!found)o+='<option selected>'+esc(v)+'</option>';
      inp='<select class="inl'+(warn[m+':'+f.k]?' chk':'')+'"'+a+'>'+o+'</select>';
    }else if(f.kind==='residence'){
      var ro='<option value="">—</option>',hit=!v;
      resTypes.forEach(function(x){if(x.name===v)hit=true;ro+='<option'+(x.name===v?' selected':'')+'>'+esc(x.name)+'</option>'});
      if(!hit)ro+='<option selected>'+esc(v)+'</option>';
      inp='<select class="inl"'+a+'>'+ro+'</select>';
    }else{
      var at=' class="inl'+(warn[m+':'+f.k]?' chk':'')+'"'+a+' type="text" value="'+esc(f.kind==='date'?isoToRu(v):v)+'" autocomplete="off"';
      if(f.kind==='date')at+=' inputmode="numeric" placeholder="ДД.ММ.ГГГГ" maxlength="10"';
      if(f.kind==='cp')at+=' inputmode="numeric" maxlength="5" placeholder="03014"';
      if(f.kind==='via')at+=' list="viaList" placeholder="CALLE"';
      if(f.t==='tel')at+=' inputmode="tel"';
      if(f.up)at+=' autocapitalize="characters" spellcheck="false"';
      if(f.kind==='email')at+=' inputmode="email" autocapitalize="none" spellcheck="false"';
      inp='<input'+at+'>';
    }
    var hint=hasHint(f)?'<span class="hint" data-hm="'+m+'" data-hk="'+f.k+'">'+neutralHint(f,m)+'</span>':'';
    var lc=((f.full?'full ':'')+(f.cls||'')+(f.ac?' a'+f.ac:'')).trim();
    var lab='<label'+(lc?' class="'+lc+'"':'')+'>'+esc(f.l)+inp+hint+'</label>';
    if(f.more&&!v&&editable(m))return '<div class="more-slot"><button class="hlnk sm" type="button" data-more="'+m+':'+f.k+'">+ '+esc(f.l)+'</button><span hidden>'+lab+'</span></div>';
    if(!f.wa)return lab;
    // Телефон: под полем галочка «WhatsApp на этом номере» и ссылка «Открыть чат» (как в прототипе).
    return '<div class="pcell" data-phcell="'+m+':'+f.k+'"><label>'+esc(f.l)+inp+hint+'</label><div class="wa-row" data-warow="'+m+':'+f.k+'"><label class="wa-chk"><input type="checkbox" data-m="'+m+'" data-wak="'+f.wa+'" data-wap="'+f.k+'"'+(drafts[m]&&drafts[m][f.wa]?' checked':'')+'> WhatsApp на этом номере</label><a class="wa-link" target="_blank" rel="noopener" hidden>Открыть чат</a></div>'+phHtml(m,f)+'</div>';
  }
  // Ссылка на чат WhatsApp: цифры номера; без «+» 9 цифр считаются испанским номером.
  function waLink(ph){
    var t=String(ph||'').trim(),d=t.replace(/\D/g,'');
    if(!d)return '';
    if(t.charAt(0)!=='+'){if(d.indexOf('00')===0)d=d.slice(2);else if(d.length===9)d='34'+d}
    return d.length>=8&&d.length<=15?'https://wa.me/'+d:'';
  }
  function refreshWa(m,pk){
    var row=document.querySelector('[data-warow="'+m+':'+pk+'"]'),f=F[pk];
    if(!row||!f||!drafts[m])return;
    var a=row.querySelector('a'),wl=waLink(drafts[m][pk]),on=!!drafts[m][f.wa];
    a.hidden=!(on&&wl);if(wl)a.href=wl;else a.removeAttribute('href');
  }
  function refreshAllWa(){FIELDS.forEach(function(f){if(f.wa)Object.keys(drafts).forEach(function(m){refreshWa(m,f.k)})})}
  function onWaBox(e){
    var t=e.target;if(!t.hasAttribute||!t.hasAttribute('data-wak'))return false;
    var m=Number(t.getAttribute('data-m'));
    if(drafts[m]){drafts[m][t.getAttribute('data-wak')]=t.checked?'1':'';refreshWa(m,t.getAttribute('data-wap'));updateBar()}
    return true;
  }
  // Скан для сверки: показывается только на экране (blob-адрес в памяти браузера), никуда не отправляется и не сохраняется.
  function prevHtml(m){
    if(!prev[m])return '';
    return '<div class="scanprev" data-prev="'+m+'"><div class="sph"><span>'+(window.DOCS&&DOCS.ok?'Скан для сверки. Он только на экране, пока вы не сохраните его в папку клиента на компьютере.':'Скан для сверки. Он только на экране, нигде не сохраняется.')+' Нажмите на картинку, чтобы увеличить.</span>'
      +(window.DOCS&&DOCS.ok?'<button class="btn small" type="button" data-ssave="'+m+'">Сохранить в папку клиента</button>':'')
      +'<button class="btn small ghost" type="button" data-sclose="'+m+'">Скрыть</button></div>'+(dbg[m]?'<details class="dbg"><summary>Что прочитал распознаватель</summary><pre>'+esc(dbg[m])+'</pre></details>':'')+'<img src="'+prev[m]+'" alt="Скан паспорта" data-zoom="1"></div>';
  }
  // view — картинка для показа, если сам файл (PDF) в <img> не открывается; в папку клиента идёт исходный файл
  function setPrev(m,file,view){
    if(prev[m])URL.revokeObjectURL(prev[m]);
    prev[m]=URL.createObjectURL(view||file);prevFile[m]=file;
    var box=document.querySelector('[data-box="'+m+'"]');
    if(!box)return;
    var old=box.querySelector('.scanprev');if(old)old.remove();
    box.querySelector('.bh').insertAdjacentHTML('afterend',prevHtml(m));
  }
  function dropPrev(m){
    if(!prev[m])return;
    URL.revokeObjectURL(prev[m]);delete prev[m];delete prevFile[m];delete prevKind[m];
    var el=document.querySelector('[data-prev="'+m+'"]');if(el)el.remove();
  }
  function clearPrev(){Object.keys(prev).forEach(function(k){dropPrev(k)});closeZoom()}
  function closeZoom(){var z=$('zoom');if(z)z.hidden=true}
  function addrHtml(m,d){
    return '<div class="adwrap" data-adcell="'+m+'"><fieldset class="addr full"><legend>Адрес</legend>'+ADDR_KEYS.map(function(k){return fieldHtml(F[k],m,d[k])}).join('')+'</fieldset>'+adHtml(m)+'</div>';
  }
  // Зелёный блок над карточкой: у основного клиента и у каждого члена семьи.
  // Подачи, услуги и долг есть только у сохранённого человека.
  function topBoxHtml(m){
    var A=window.ACL,apOk=!!saved[m]&&(!A||A.can('apps','view')),billOk=!!saved[m]&&(!A||A.can('services','view')||A.can('notary','view')),top=topFieldsHtml(m);
    if(!apOk&&!billOk&&!top)return '';
    return '<div class="topbox">'+(apOk?'<div class="bl apl"><span class="bk">Подачи</span><button class="lnkb" type="button" data-showapps="'+m+'">Показать подачи клиента</button></div>':'')
      +(billOk?'<div class="billbox" data-billm="'+m+'"></div>':'')+(top?'<div class="g2 topf">'+top+'</div>':'')+'</div>';
  }
  function paintMemberBills(){
    if(!window.BILL||!BILL.paint)return;
    Array.prototype.forEach.call(document.querySelectorAll('#members [data-billm]'),function(el){BILL.paint(el,selCase,Number(el.getAttribute('data-billm')))});
  }
  function formHtml(m){
    var d=drafts[m],isMain=m===0,num=selCase+'.'+m;
    var h='<section class="box" data-box="'+m+'"><div class="bh"><h4>'+(isMain?'Данные клиентов':'Член семьи')+'</h4><span class="cn">№ '+num+'</span><span class="sp"></span>'
      +(editable(m)&&fOk(F.passport_no)&&(!window.ACL||ACL.cat('docs'))?'<button class="btn small scan" type="button" data-scan="'+m+'" title="Скан не загружается и не сохраняется: распознавание выполняется в вашем браузере">Скан паспорта (TIE)</button>':'')
      +'</div>'+prevHtml(m)+'<div class="g2">';
    h+='<label>Номер дела<input class="inl ro" value="'+num+'" readonly tabindex="-1"></label>';
    FIELDS.forEach(function(f){
      if(f.kind==='bool'||f.kind==='hidden'||TOP_KEYS.indexOf(f.k)>=0||!fOk(f))return;
      if(f.grp==='addr'){if(f.k===ADDR_KEYS[0])h+=addrHtml(m,d);return}
      // «Вторая фамилия» живёт в одной ячейке с «Фамилией»: ссылка под полем, а раскрытое поле растёт вниз и сдвигает нижние строки, а не соседей справа.
      if(f.k==='last_name'&&F.second_last_name&&fOk(F.second_last_name)){h+='<div class="pcell nm">'+fieldHtml(f,m,d[f.k])+fieldHtml(F.second_last_name,m,d.second_last_name)+'</div>';return}
      if(f.k==='second_last_name'&&F.last_name&&fOk(F.last_name))return;
      if(f.kind==='bankname'||f.kind==='accmore'||f.kind==='phmore'||f.kind==='admore'||f.kind==='homemore')return;
      if(f.k==='addr_home'){h+=homeHtml(m,d);return}
      if(f.kind==='accounts'){h+=accHtml(m,d);return}
      h+=fieldHtml(f,m,d[f.k]);
    });
    h+='</div>'+(!window.ACL||ACL.cat('docs')?'<div class="docs" data-docs="'+m+'"></div>':'')+'</section>';
    if(isMain)return h;
    // Член семьи: имя и фамилия — заголовком над карточкой, кнопка удаления — под карточкой.
    return '<div class="mwrap" data-wrap="'+m+'"><h2 class="client-title mt">'+esc(rows[m]?nameOf(rows[m]):'Новый член семьи')+'</h2>'+topBoxHtml(m)+h
      +(saved[m]?(canC('del')?'<div class="mdel"><button class="btn small danger" type="button" data-del="'+m+'">Удалить члена семьи</button></div>':'')
        :'<div class="mdel"><button class="btn small ghost" type="button" data-mcancel="'+m+'">Убрать новую карточку</button></div>')+'</div>';
  }
  /* ---------- страховки из «Комиссий» ---------- */
  function insHtml(m){
    if(insFor!==selCase)return '';
    var list=insList.filter(function(x){return x.member_no===m});
    var h='<h5 class="insh">Страховки</h5>';
    if(!list.length)return h+'<p class="hint">Страховок нет. Они подставляются из вкладки «Комиссии компаний» (строки со страховкой для этого клиента).</p>';
    h+='<div class="g2">';
    list.forEach(function(x){
      var id=x.commission_id,d=insDraft[id];
      var name='Страховка'+(x.insurance_company?' — '+x.insurance_company:x.company?' — '+x.company:'')+(x.policy_number?' · полис '+x.policy_number:'')+(x.deal_date?' (от '+isoToRu(x.deal_date)+')':'');
      h+='<label class="insl"><input class="inl" data-insid="'+id+'" value="'+esc(isoToRu(d.until))+'" inputmode="numeric" placeholder="Срок действия, ДД.ММ.ГГГГ" maxlength="10" autocomplete="off" aria-label="Срок действия: '+esc(name)+'"'+(canC('edit')?'':' disabled')+'>'
        +'<span class="insn">'+esc(name)+'</span><span class="hint" data-inshint="'+id+'">'+insHint(id)+'</span></label>';
    });
    return h+'</div>';
  }
  function insHint(id){
    var d=insDraft[id];if(!d)return '&nbsp;';
    if(!d.until)return 'Укажите срок действия, чтобы включить уведомления';
    if(!validIso(d.until))return '<span class="bad">Дата в формате ДД.ММ.ГГГГ</span>';
    return noticeHtml('ins',d.until,INS_MONTHS,d.notify_stop===d.until,'data-istop="'+id+'"');
  }
  function paintIns(){
    Array.prototype.forEach.call(document.querySelectorAll('[data-ins]'),function(b){b.innerHTML=insHtml(Number(b.getAttribute('data-ins')))});
  }
  var insLoadSeq=0;
  function loadIns(cn){
    var seq=++insLoadSeq;
    insFor=null;insList=[];insBase={};insDraft={};
    if(cn==null||!fOk(F.residence_type)||!nOk())return Promise.resolve();
    return sb.rpc('case_insurances',{p_case:cn}).then(function(r){
      if(seq!==insLoadSeq||selCase!==cn)return;
      if(r.error){toast('Не удалось загрузить страховки: '+r.error.message);return}
      insList=r.data||[];insFor=cn;
      insList.forEach(function(x){insBase[x.commission_id]={until:x.until||'',notify_stop:x.notify_stop||''};insDraft[x.commission_id]=clone(insBase[x.commission_id])});
      paintIns();updateBar();
    });
  }
  function insDirtyIds(){return Object.keys(insDraft).filter(function(id){var a=insDraft[id],b=insBase[id];return a.until!==b.until||a.notify_stop!==b.notify_stop})}
  function renderCard(){
    var m=$('main');
    if(!drafts[0]){m.innerHTML='<div class="empty">Выберите клиента слева или создайте нового.</div>';updateBar();return}
    var n=Object.keys(rows).length-1;
    var A=window.ACL,apOk=!A||A.can('apps','view'),billOk=!A||A.can('services','view')||A.can('notary','view'),histOk=!!window.HIST&&(!A||A.cat('history')),top=topFieldsHtml(0);
    var tail=canC('del')?'<button class="btn small danger" type="button" id="delBtn">'+(n>0?'Удалить клиента и семью ('+(n+1)+' чел.)':'Удалить клиента')+'</button>':'';
    if(A&&A.isAdmin()&&saved[0])tail+='<button class="btn small ghost" type="button" data-grant="1" title="Дать сотруднику доступ к этому клиенту на время">Доступ сотрудникам</button>';
    if(!canC('edit'))tail='<span class="rohint">Только просмотр: изменять данные может администратор.</span>'+tail;
    m.innerHTML='<div id="grBanner"></div><h1 class="client-title">'+esc(nameOf(rows[0]))+'</h1>'
      +(apOk||billOk||top?'<div class="topbox">'+(apOk?'<div class="bl apl"><span class="bk">Подачи</span><button class="lnkb" type="button" data-showapps="1">Показать подачи клиента</button></div>':'')+(billOk?'<div class="billbox" id="billBox"></div>':'')+(top?'<div class="g2 topf">'+top+'</div>':'')+'</div>':'')
      +(histOk?'<div class="histbox" id="histBox"></div>':'')+'<div id="mainForm">'+formHtml(0)+'</div><div id="members"></div>'
      +(canC('add')?'<div class="madd"><button class="btn" type="button" data-madd="1">+ Добавить члена семьи</button></div>':'')
      +'<div class="tail">'+tail+'</div>';
    if(window.GRANTS)GRANTS.paintBanner();
    renderMembers();
    refreshAllWa();
    if(billOk&&window.BILL&&BILL.paint)BILL.paint($('billBox'),selCase);
    if(histOk)HIST.paint($('histBox'),selCase);
  }
  // Формы членов семьи: сохранённые и добавленные кнопкой под карточкой.
  function renderMembers(){
    var box=$('members');if(!box||!drafts[0])return;
    var nos=visibleNos().filter(function(n){return n>0});
    box.innerHTML=nos.map(function(n){return formHtml(n)}).join('');
    refreshAllWa();
    paintMemberBills();
    if(window.DOCS&&(!window.ACL||ACL.cat('docs')))DOCS.paint();
    lockRO();
    updateBar();
  }
  // Новая карточка: страна и адреса переносятся из карточки клиента; номер — первый свободный в семье.
  function addMember(){
    if(!drafts[0]||!canC('add'))return;
    var n=1;while(drafts[n])n++;
    if(n>=MAXP){toast('В семье не может быть больше '+MAXP+' человек');return}
    var d=blank();
    ['country','addr_home','addr_home_more','addr_more'].concat(ADDR_KEYS).forEach(function(k){d[k]=drafts[0][k]});
    drafts[n]=d;initial[n]=clone(d);
    // остальные карточки не перерисовываются: в них могут быть открытые поля и скан
    $('members').insertAdjacentHTML('beforeend',formHtml(n));
    refreshAllWa();
    if(window.DOCS&&(!window.ACL||ACL.cat('docs')))DOCS.paint();
    lockRO();updateBar();
    showBox(n);
    var fn=document.querySelector('[data-m="'+n+'"][data-f="first_name"]');if(fn)fn.focus({preventScroll:true});
  }
  function cancelMember(m){
    if(saved[m])return;
    dropPrev(m);if(window.DOCS)DOCS.clearStaged(m);
    delete drafts[m];delete initial[m];
    Object.keys(touched).concat(Object.keys(warn)).forEach(function(k){if(k.indexOf(m+':')===0){delete touched[k];delete warn[k]}});
    var w=document.querySelector('[data-wrap="'+m+'"]');if(w)w.remove();
    updateBar();
  }
  // Без права «Изменение» поля карточки только для чтения (новая форма члена семьи — по праву «Добавление»)
  function lockRO(){
    Array.prototype.forEach.call(document.querySelectorAll('#main [data-box]'),function(box){
      var m=Number(box.getAttribute('data-box'));if(editable(m))return;
      Array.prototype.forEach.call(box.querySelectorAll('input,select,textarea'),function(el){if(!el.classList.contains('ro'))el.disabled=true});
    });
    if(!canC('edit'))Array.prototype.forEach.call(document.querySelectorAll('#main .topf input,#main .topf select,#main .topf button[data-rstop],#main [data-istop]'),function(el){
      var w=el.closest('[data-wrap]');if(w&&!el.hasAttribute('data-istop')&&editable(Number(w.getAttribute('data-wrap'))))return;
      el.disabled=true});
    Array.prototype.forEach.call(document.querySelectorAll('#members [data-wrap] .topf input,#members [data-wrap] .topf select,#members [data-wrap] .topf button[data-rstop]'),function(el){
      if(!editable(Number(el.closest('[data-wrap]').getAttribute('data-wrap'))))el.disabled=true});
  }
  function updateBar(){
    var d=isDirty();
    $('savebar').hidden=!d;$('tabDot').hidden=!d;
    $('saveBtn').disabled=busy;
  }
  function sync(el){
    var k=el.getAttribute('data-f');if(!k||!drafts[0])return false;
    var m=Number(el.getAttribute('data-m')),f=F[k],d=drafts[m];if(!d)return false;
    var v=el.value;
    if(f.up){
      var up=v.toUpperCase();
      if(up!==v){var p=el.selectionStart;el.value=up;v=up;try{el.setSelectionRange(p,p)}catch(_){}}
    }
    if(f.kind==='date'){
      var mv=maskDate(v);
      if(mv!==v){el.value=mv;try{el.setSelectionRange(mv.length,mv.length)}catch(_){}}
      v=ruToIso(mv)||mv;
    }
    if(f.kind==='cp'){
      var cv=v.replace(/\D/g,'').slice(0,5);
      if(cv!==v){el.value=cv;v=cv}
      var pv=provOf(cv);
      if(pv&&(!norm(d.addr_province).trim()||d.addr_province===d._autoProv)){
        d.addr_province=pv;d._autoProv=pv;
        var pi=document.querySelector('[data-m="'+m+'"][data-f="addr_province"]');if(pi)pi.value=pv;
      }
    }
    if(f.pre){
      var nv=fixPre(v,f.pre);
      if(nv!==v){el.value=nv;v=nv;try{el.setSelectionRange(nv.length,nv.length)}catch(_){}}
    }
    d[k]=v;
    if(f.wa)refreshWa(m,k);
    if(warn[m+':'+k]){delete warn[m+':'+k];el.classList.remove('chk')}
    refreshHint(m,k);
    if(k==='residence_type'||k==='residence_notify_stop')refreshHint(m,'residence_until');
    return true;
  }
  function onInsInput(el){
    var id=el.getAttribute&&el.getAttribute('data-insid');if(!id||!insDraft[id])return false;
    var mv=maskDate(el.value);if(mv!==el.value){el.value=mv;try{el.setSelectionRange(mv.length,mv.length)}catch(_){}}
    insDraft[id].until=ruToIso(mv)||mv;
    var h=document.querySelector('[data-inshint="'+id+'"]');if(h)h.innerHTML=insHint(id);
    updateBar();return true;
  }
  $('main').addEventListener('input',function(e){
    if(onInsInput(e.target))return;
    if(onPhInput(e.target))return;
    if(onAdInput(e.target))return;
    if(e.target.hasAttribute&&e.target.hasAttribute('data-accx')){accSync(e.target.closest('.accs'));return}
    if(onWaBox(e))return;
    if(!sync(e.target))return;
    updateBar();
  });
  $('main').addEventListener('change',function(e){
    if(e.target.hasAttribute&&e.target.hasAttribute('data-insid'))return;
    if(onPhInput(e.target))return;
    if(onAdInput(e.target))return;
    if(onWaBox(e))return;
    if(!sync(e.target))return;
    updateBar();
  });
  $('main').addEventListener('focusout',function(e){
    var k=e.target.getAttribute('data-f');if(!k)return;
    var m=Number(e.target.getAttribute('data-m'));
    touched[m+':'+k]=1;refreshHint(m,k);
  });
  // «Показать подачи клиента»: переход на вкладку «Подачи в процессе», отфильтрованную по этому клиенту
  $('main').addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-showapps]');if(!b)return;
    var who=rows[Number(b.getAttribute('data-showapps'))||0];if(!who)return;
    if(!setTab('apps'))return;
    if(window.APPS)APPS.filter(nameOf(who));
  });
  $('main').addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-more')){
      // ссылка заменяется самим полем на том же месте сетки
      var cell=b.parentNode,fl=cell.querySelector('label');
      cell.parentNode.replaceChild(fl,cell);fl.querySelector('input').focus();return;
    }
    if(b.hasAttribute('data-phadd')){
      var pa=b.getAttribute('data-phadd').split(':'),pf=F[pa[1]];
      b.insertAdjacentHTML('beforebegin',phRow(Number(pa[0]),pf,pf.pre,false));
      b.previousElementSibling.querySelector('input').focus();return;
    }
    if(b.hasAttribute('data-phdel')){
      var pc=b.closest('[data-phcell]');b.closest('.phx').remove();phSync(pc);return;
    }
    if(b.hasAttribute('data-madd')){addMember();return}
    if(b.hasAttribute('data-mcancel')){cancelMember(Number(b.getAttribute('data-mcancel')));return}
    if(b.hasAttribute('data-adadd')){
      var am=Number(b.getAttribute('data-adadd'));
      b.insertAdjacentHTML('beforebegin',adBlock(am,{},b.parentNode.querySelectorAll('.adx').length+2));
      b.previousElementSibling.querySelector('input').focus();return;
    }
    if(b.hasAttribute('data-addel')){
      var aw=b.closest('[data-adcell]');b.closest('.adx').remove();
      Array.prototype.forEach.call(aw.querySelectorAll('.adx legend'),function(l,i){l.textContent='Адрес '+(i+2)});
      adSync(aw);return;
    }
    if(b.hasAttribute('data-homeadd')){
      b.insertAdjacentHTML('beforebegin',homeRow(Number(b.getAttribute('data-homeadd')),''));
      b.previousElementSibling.querySelector('input').focus();return;
    }
    if(b.hasAttribute('data-homedel')){
      var hc=b.closest('[data-homecell]');b.parentNode.remove();homeSync(hc);return;
    }
    if(b.hasAttribute('data-newbank')){
      var nb=b.parentNode;
      if(b.getAttribute('data-newbank')==='0'){nb.innerHTML=newBankLink;return}
      nb.innerHTML='<input class="inl" type="text" autocomplete="off" placeholder="название нового банка" aria-label="Название нового банка">'
        +'<button type="button" class="btn small" data-banksave="1">Добавить в Справочник</button><button type="button" class="btn small ghost" data-newbank="0">Отмена</button>';
      nb.querySelector('input').focus();return;
    }
    if(b.hasAttribute('data-banksave')){saveBank(b);return}
    if(b.hasAttribute('data-accadd')){
      b.insertAdjacentHTML('beforebegin',accRow(Number(b.getAttribute('data-accadd')),'','',true));
      b.textContent='+ Ещё номер счёта';b.previousElementSibling.querySelector('input').focus();return;
    }
    if(b.hasAttribute('data-accdel')){
      var box=b.closest('.accs');b.parentNode.remove();accSync(box);
      if(!box.querySelector('.accrow.extra'))box.querySelector('[data-accadd]').textContent='+ Второй номер счёта';
      return;
    }
    if(b.hasAttribute('data-opendict')){if(window.DICT)DICT.goRes();setTab('dict');return}
    if(b.hasAttribute('data-rstop')){
      var rm=Number(b.getAttribute('data-rstop')),rd=drafts[rm];if(!rd||!editable(rm))return;
      rd.residence_notify_stop=norm(rd.residence_notify_stop)===norm(rd.residence_until)?'':rd.residence_until;
      refreshHint(rm,'residence_until');updateBar();return;
    }
    if(b.hasAttribute('data-istop')){
      var iid=b.getAttribute('data-istop'),idd=insDraft[iid];if(!idd||!canC('edit'))return;
      idd.notify_stop=idd.notify_stop===idd.until?'':idd.until;
      var ih=document.querySelector('[data-inshint="'+iid+'"]');if(ih)ih.innerHTML=insHint(iid);
      updateBar();return;
    }
    if(b.hasAttribute('data-sclose')){dropPrev(Number(b.getAttribute('data-sclose')));updateBar();return}
    if(b.hasAttribute('data-scan')){scanM=Number(b.getAttribute('data-scan'));if(!scanBusy)$('scanFile').click();return}
    if(!(b.id==='delBtn'||b.hasAttribute('data-del')))return;
    askDelete(b.id==='delBtn'?0:Number(b.getAttribute('data-del')));
  });

  /* ---------- удаление: всплывающее окно с предупреждением ---------- */
  function askDelete(m){
    if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
    if(!rows[m])return;
    var n=Object.keys(rows).length,nm=nameOf(rows[m]);
    delM=m;
    if(m===0){
      $('cfTitle').textContent=n>1?'Удалить клиента и семью?':'Удалить клиента?';
      $('cfText').textContent=(n>1?'Клиент '+nm+' и все члены семьи ('+n+' чел.) будут удалены':'Клиент '+nm+' будет удалён')+' вместе со всеми данными. Это действие нельзя будет отменить.';
      $('cfYes').textContent=n>1?'Удалить клиента и семью':'Удалить клиента';
    }else{
      $('cfTitle').textContent='Удалить члена семьи?';
      $('cfText').textContent='Член семьи '+nm+' (№ '+selCase+'.'+m+') будет удалён вместе со всеми данными. Это действие нельзя будет отменить.';
      $('cfYes').textContent='Удалить члена семьи';
    }
    $('cfYes').disabled=false;
    $('confirm').hidden=false;
    $('cfNo').focus();
  }
  function closeConfirm(){$('confirm').hidden=true;delM=null}
  $('cfNo').addEventListener('click',closeConfirm);
  $('confirm').addEventListener('click',function(e){if(e.target.id==='confirm')closeConfirm()});
  $('cfYes').addEventListener('click',function(){
    var m=delM;if(m==null||!rows[m])return;
    var b=$('cfYes');b.disabled=true;
    if(m===0){
      sb.from(TABLE).delete().eq('case_no',selCase).then(function(r){
        if(r.error){b.disabled=false;closeConfirm();toast(errText(r.error));return}
        closeConfirm();toast('Удалено');reload(null,0);
        document.body.setAttribute('data-mv','list');
      });
    }else{
      sb.from(TABLE).delete().eq('id',rows[m].id).then(function(r){
        if(r.error){b.disabled=false;closeConfirm();toast(errText(r.error));return}
        closeConfirm();toast('Член семьи удалён');return reload(selCase,0);
      });
    }
  });
  $('cancelBtn').addEventListener('click',function(){if(window.DOCS)DOCS.clearStaged();openCase(selCase,focusM,true)});
  $('saveBtn').addEventListener('click',save);


  /* ---------- скан паспорта: распознавание целиком в браузере, скан нигде не сохраняется ---------- */
  function status(msg){var t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast._t)}
  function setScanBtns(off){Array.prototype.forEach.call(document.querySelectorAll('[data-scan]'),function(b){b.disabled=off})}
  var TESS_URL='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  var TESSDATA=new URL('tessdata',location.href).href; // сюда кладётся mrz.traineddata (см. README)
  var Tess=null;
  function loadTess(){
    if(window.Tesseract)return Promise.resolve(window.Tesseract);
    return new Promise(function(res,rej){
      var s=document.createElement('script');s.src=TESS_URL;
      s.onload=function(){res(window.Tesseract)};
      s.onerror=function(){rej(new Error('Не удалось загрузить модуль распознавания. Проверьте интернет.'))};
      document.head.appendChild(s);
    });
  }
  // Нижняя часть изображения (где МЧЗ), увеличение до ~2000 px по ширине, оттенки серого и растяжение контраста.
  function prepare(bmp,frac){
    var sw=bmp.width,sh=bmp.height,sy=Math.round(sh*(1-frac)),ch=sh-sy;
    var scale=Math.min(3,Math.max(1,2000/sw));
    var w=Math.round(sw*scale),h=Math.round(ch*scale);
    while(w*h>20000000){scale*=0.8;w=Math.round(sw*scale);h=Math.round(ch*scale)}
    var cv=document.createElement('canvas');cv.width=w;cv.height=h;
    var cx=cv.getContext('2d',{willReadFrequently:true});
    cx.fillStyle='#fff';cx.fillRect(0,0,w,h);
    cx.drawImage(bmp,0,sy,sw,ch,0,0,w,h);
    var img=cx.getImageData(0,0,w,h),d=img.data,hist=new Uint32Array(256),i,g;
    for(i=0;i<d.length;i+=4){g=(d[i]*299+d[i+1]*587+d[i+2]*114)/1000|0;d[i]=g;hist[g]++}
    var n=w*h,lo=0,hi=255,acc=0;
    for(i=0;i<256;i++){acc+=hist[i];if(acc>=n*0.01){lo=i;break}}
    acc=0;
    for(i=255;i>=0;i--){acc+=hist[i];if(acc>=n*0.01){hi=i;break}}
    if(hi-lo<30){lo=0;hi=255}
    var k=255/(hi-lo);
    for(i=0;i<d.length;i+=4){g=(d[i]-lo)*k;g=g<0?0:g>255?255:g;d[i]=d[i+1]=d[i+2]=g;d[i+3]=255}
    cx.putImageData(img,0,0);
    return cv;
  }
  function decode(file){
    if(window.createImageBitmap)return createImageBitmap(file,{imageOrientation:'from-image'}).catch(function(){return createImageBitmap(file)});
    return Promise.reject(new Error('Браузер не поддерживает обработку изображений'));
  }
  function runScan(file,m){
    if(scanBusy||(m>=0&&!drafts[m]))return;
    var pdf=!!window.ScanPDF&&ScanPDF.isPdf(file),view=file;
    if(!pdf&&!/^image\//.test(file.type)){toast('Загрузите фото или скан в формате PDF, JPG или PNG');return}
    if(m>=0&&!pdf)setPrev(m,file);
    scanBusy=true;setScanBtns(true);
    status(pdf?'Открываю PDF…':'Загружаю модуль распознавания…');
    var best=null,worker=null,all=[];
    function key(p){return p.last_name+'|'+p.first_name}
    // Согласование имён между проходами: лишние 1-3 буквы в начале или в конце (мусор по краю карты)
    // не считаются отличием, берётся вариант, которого придерживается больше проходов.
    function vote(list){
      var best=null,bs=0;
      list.forEach(function(x){
        var sup=0;
        list.forEach(function(y){
          if(y===x||(y.length-x.length<=3&&y.length>x.length&&(y.slice(-x.length)===x||y.slice(0,x.length)===x)))sup++;
        });
        if(sup>bs||(sup===bs&&best&&x.length<best.length)){bs=sup;best=x}
      });
      return bs>=2?best:null;
    }
    function agreed(){
      var ok=all.filter(function(p){
        return p.last_name&&p.first_name&&!(p.last_name+' '+p.first_name).split(' ').some(function(t){return t.length<2});
      });
      if(ok.length<2)return null;
      var l=vote(ok.map(function(p){return p.last_name})),f=vote(ok.map(function(p){return p.first_name}));
      return l&&f?{last_name:l,first_name:f}:null;
    }
    (pdf?ScanPDF.toImage(file):Promise.resolve(file)).then(function(img){
      view=img;
      if(pdf&&m>=0&&drafts[m])setPrev(m,file,view);
      status('Загружаю модуль распознавания…');
      return loadTess();
    }).then(function(T){
      Tess=T;
      return T.createWorker('eng',1,{logger:function(x){
        if(x&&x.status==='recognizing text')status('Распознаю… '+Math.round(x.progress*100)+'%');
        else if(x&&/load|init/.test(x.status||''))status('Загружаю модуль распознавания…');
      }});
    }).then(function(w){
      worker=w;
      return worker.setParameters({tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',tessedit_pageseg_mode:'6',preserve_interword_spaces:'0'});
    }).then(function(){return decode(view)}).then(function(bmp){
      // МЧЗ нашлась на повёрнутом снимке: дальше работаем с ровным и показываем его же
      function upright(){
        var turn=window.MRZScan&&MRZScan.lastInfo&&MRZScan.lastInfo.turn;
        if(!best||!turn)return;
        var cv=document.createElement('canvas'),side=turn!==2;
        cv.width=side?bmp.height:bmp.width;cv.height=side?bmp.width:bmp.height;
        var cx=cv.getContext('2d');
        cx.translate(cv.width/2,cv.height/2);cx.rotate(turn*Math.PI/2);cx.drawImage(bmp,-bmp.width/2,-bmp.height/2);
        return new Promise(function(res){cv.toBlob(res,'image/jpeg',0.92)}).then(function(blob){
          if(!blob)return;
          view=blob;
          if(m>=0&&drafts[m])setPrev(m,file,view);
          return createImageBitmap(cv).then(function(b){bmp.close();bmp=b});
        });
      }
      var chain=Promise.resolve();
      // Проход 0: найти строки МЧЗ на снимке (наклон, полосы текста), прочитать каждую строку отдельно моделью МЧЗ
      // (если mrz.traineddata недоступна, обычной «eng»). Остальные проходы ниже — запасные.
      chain=chain.then(function(){
        if(!window.MRZScan||!Tess)return;
        status('Ищу строки МЧЗ…');
        return Tess.createWorker('mrz',1,{langPath:TESSDATA,gzip:false}).then(null,function(){return null}).then(function(mw){
          return MRZScan.read(bmp,mw||worker,function(text,meta){
            var p=parseMRZ(text);
            if(!p)return false;
            p.local=1;p.loc=MRZScan.lastInfo;p.box=meta.box;p.model=mw?'mrz':'eng';
            // у строки имён нет контрольной цифры: уверены, только если все размеры прочитали её одинаково
            if(!meta.unanimous)p.namesSure=false;
            all.push(p);
            if(!best||p.total>best.total)best=p;
            return p.score>=3&&p.namesSure?true:p.score>=2?'found':false;
          },status).then(function(){return mw?mw.terminate():null}).then(upright,function(e){
            try{if(mw)mw.terminate()}catch(_){}
            if(window.console)console.warn('MRZScan:',e);
          });
        });
      });
      // Сначала нижняя часть снимка и только МЧЗ-символы. Если ничего не найдено (например, карта TIE лежит
      // посреди фотографии), читаем половину и весь снимок без ограничения символов.
      var WL='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';
      [[0.3,WL],[0.5,WL],[1,WL],[0.5,''],[1,'']].forEach(function(st,n){
        chain=chain.then(function(){
          if(best&&best.local&&best.score>=3)return; // МЧЗ найдена и сошлись контрольные цифры; имена, если нужно, сверит шаг ниже
          if(n<3?(best&&best.score>=3&&agreed()):(best&&(best.namesSure||agreed())))return;
          return worker.setParameters({tessedit_char_whitelist:st[1],tessedit_pageseg_mode:'6'})
            .then(function(){return worker.recognize(prepare(bmp,st[0]))})
            .then(function(r){
              var p=parseMRZ(r&&r.data&&r.data.text);
              if(!p)return;
              all.push(p);
              if(!best||p.total>best.total)best=p;
            });
        });
      });
      // Имена в МЧЗ часто искажаются («<<» читается буквами). Если уверенности нет, читаем весь разворот
      // и сверяем с латинскими фамилией и именем в видимой части паспорта.
      chain=chain.then(function(){
        var a=agreed();
        if(best&&a){best.last_name=a.last_name;best.first_name=a.first_name;best.namesSure=true}
      });
      chain=chain.then(function(){
        if(!best||best.namesSure)return;
        var good=all.filter(function(q){return q.namesSure&&q.last_name&&q.first_name})[0];
        if(good){best.last_name=good.last_name;best.first_name=good.first_name;best.namesSure=true;return}
        status('Сверяю имя и фамилию…');
        return worker.setParameters({tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ/ ',tessedit_pageseg_mode:'11'})
          .then(function(){return worker.recognize(prepare(bmp,1))})
          .then(function(r){
            var p=parseMRZ(best.src,r&&r.data&&r.data.text);
            if(p&&p.score>=best.score)best=p;
          });
      });
      // Если видимая часть не помогла, но разные проходы распознавания дали одни и те же имена, берём их.
      chain=chain.then(function(){
        if(!best||best.namesSure)return;
        var a=agreed();
        if(a){best.last_name=a.last_name;best.first_name=a.first_name;best.namesSure=true}
      });
      // У карты TIE над МЧЗ напечатан адрес: читаем его отдельно, моделью испанского языка. Если нижние строки
      // «<<<» не видны или адрес от них не нашёлся, ищем по всему снимку подпись «DOMICILIO / ADDRESS».
      chain=chain.then(function(){
        if(!window.TieAddr||!Tess||(best&&best.kind!=='tie'))return;
        status('Читаю адрес…');
        return Tess.createWorker('spa',1).then(function(sw){
          var found={addr:null,text:'',sc:0};
          // несколько проходов с разной отсечкой фона, берётся самый полный разбор; cut(порог, только провинция)
          function passes(cut,levels,lineLevels){
            var chain=sw.setParameters({tessedit_pageseg_mode:'6'});
            levels.forEach(function(th){
              chain=chain.then(function(){
                if(found.sc>=7)return;
                return sw.recognize(cut(th)).then(function(r){
                  var text=r&&r.data&&r.data.text,ad=TieAddr.parse(text,PROV),sc=TieAddr.score(ad);
                  if(!found.text||sc>found.sc)found.text=text;
                  if(sc>found.sc){found.sc=sc;found.addr=ad}
                });
              });
            });
            // провинция не прочиталась вместе с блоком: читаем её строку отдельно
            chain=chain.then(function(){return sw.setParameters({tessedit_pageseg_mode:'7'})});
            lineLevels.forEach(function(th){
              chain=chain.then(function(){
                if(!found.addr||found.addr.addr_province)return;
                return sw.recognize(cut(th,true)).then(function(r){
                  found.addr.addr_province=TieAddr.parseProvince(r&&r.data&&r.data.text,PROV);
                });
              });
            });
            return chain;
          }
          // Подпись ищется на всём снимке; если карта лежит «на боку» или вверх ногами, снимок поворачивается.
          function byLabel(){
            var tries=Promise.resolve(),done=false;
            // [поворот, ширина увеличенного снимка]: мелкая подпись находится не при всяком размере
            [[0,2200],[0,1600],[0,2600],[1,2200],[-1,2200],[2,2200]].forEach(function(step){
              var turn=step[0];
              tries=tries.then(function(){
                if(done)return;
                var side=turn===1||turn===-1,pic=document.createElement('canvas');
                pic.width=side?bmp.height:bmp.width;pic.height=side?bmp.width:bmp.height;
                var px=pic.getContext('2d');
                px.translate(pic.width/2,pic.height/2);px.rotate(turn*Math.PI/2);px.drawImage(bmp,-bmp.width/2,-bmp.height/2);
                var scale=Math.min(3,Math.max(1,step[1]/pic.width));
                while(pic.width*pic.height*scale*scale>12000000)scale*=0.8;
                var whole={x:0,y:0,w:pic.width*scale,h:pic.height*scale,scale:scale,angle:0},lab=null,look=Promise.resolve();
                // разреженный текст и обычная разметка страницы находят подпись на разных снимках
                [['11',0],['3',0],['11','flat'],['11',0.7]].forEach(function(v){
                  look=look.then(function(){
                    if(lab)return;
                    return sw.setParameters({tessedit_pageseg_mode:v[0]})
                      .then(function(){return sw.recognize(TieAddr.region(pic,whole,v[1],Math.round(whole.w)))})
                      .then(function(r){
                        lab=TieAddr.findLabel(r&&r.data&&r.data.words);
                        if(lab){lab.cx-=30;lab.cy-=30} // белое поле вокруг вырезки
                      });
                  });
                });
                return look.then(function(){
                  if(!lab)return;
                  done=true;
                  return passes(function(th,line){return TieAddr.cropLabel(pic,lab,scale,th,line)},
                    ['flat',0.75,0.65,0,150,170],['flat',0.75,0.65,150,0]);
                });
              });
            });
            return tries;
          }
          var run=best&&best.box?passes(function(th,line){return TieAddr.crop(bmp,best.box,th,line)},[0,150,170],[150,130]):Promise.resolve();
          run=run.then(function(){
            if(found.sc<7){status('Ищу адрес на карте…');return byLabel()}
          }).then(function(){
            if(!found.addr)return;
            if(!best)best={kind:'tie',addrOnly:true,ok:{},first_name:'',last_name:''};
            best.addr=found.addr;
          }).then(function(){if(best)best.addrText=found.text});
          return run.then(function(){return sw.terminate()},function(e){sw.terminate();throw e});
        }).catch(function(e){if(window.console)console.warn('TieAddr:',e)}); // без адреса остальные поля всё равно заполняются
      });
      return chain.then(function(){try{bmp.close()}catch(_){}},function(e){try{bmp.close()}catch(_){}throw e});
    }).then(function(){
      return worker?worker.terminate():null;
    },function(e){
      try{if(worker)worker.terminate()}catch(_){}
      throw e;
    }).then(function(){
      if(!best){toast('Не нашёл ни строк «<<<», ни адреса. Сфотографируйте разворот паспорта или обратную сторону карты TIE целиком, ровно и без бликов.');return}
      if(!best.addrOnly)best.passes=all.map(function(q){return q.l1}).join(' / ');
      if(m<0){
        dropPending();
        pending={file:file,view:view,p:best,url:URL.createObjectURL(view)};
        showNew();
        toast(best.addrOnly?'Прочитан только адрес. Введите имя и фамилию и нажмите «Создать».':'Распознано. Проверьте имя и фамилию и нажмите «Создать».');
        return;
      }
      applyScan(m,best);
    }).catch(function(e){
      toast(e&&e.message?e.message:'Не удалось распознать скан');
    }).then(function(){scanBusy=false;setScanBtns(false)});
  }
  function setField(m,k,v){
    var d=drafts[m];if(!d||v==null||v==='')return false;
    var el=document.querySelector('[data-m="'+m+'"][data-f="'+k+'"]');
    if(norm(d[k])===v)return false;
    d[k]=v;
    if(el){
      if(el.tagName==='SELECT'&&!Array.prototype.some.call(el.options,function(o){return o.value===v})){
        var op=document.createElement('option');op.textContent=v;el.appendChild(op);
      }
      el.value=F[k].kind==='date'?isoToRu(v):v;
    }
    touched[m+':'+k]=1;refreshHint(m,k);
    return true;
  }
  function dbgText(p){
    if(p.addrOnly)return 'Строки «<<<» не прочитаны, адрес найден по подписи на карте.'+(p.addrText?'\nАдрес на карте:\n'+p.addrText.trim():'');
    return (p.loc?'Поиск МЧЗ: угол '+p.loc.angle+'°, групп '+p.loc.groups+', строк '+p.loc.lines.join('+')+', модель '+(p.model||'')+'\n':'')+'МЧЗ, строка с именами: '+(p.l1||'')+(p.passes?'\nВсе проходы: '+p.passes:'')+'\nМЧЗ, строка с датами: '+(p.l2||'')+'\nСлова с видимой части: '+(p.vis||'(нет)')+(p.addrText?'\nАдрес на карте:\n'+p.addrText.trim():'');
  }
  function applyScan(m,p){
    dbg[m]=dbgText(p);prevKind[m]=p.kind;
    var pv=document.querySelector('[data-prev="'+m+'"]');
    if(pv){var o=pv.querySelector('.dbg');if(o)o.remove();pv.querySelector('.sph').insertAdjacentHTML('afterend','<details class="dbg"><summary>Что прочитал распознаватель</summary><pre>'+esc(dbg[m])+'</pre></details>')}
    var got=[],bad=[];
    function put(k,v,label,okFlag){
      if(!v)return;
      setField(m,k,v);got.push(label);
      if(okFlag===false){warn[m+':'+k]=1;bad.push(label);
        var el=document.querySelector('[data-m="'+m+'"][data-f="'+k+'"]');if(el)el.classList.add('chk')}
    }
    put('first_name',p.first_name,'имя',p.namesSure);
    put('last_name',p.last_name,'фамилия',p.namesSure);
    put('nie',p.nie,'NIE',p.ok.nie);
    put('passport_no',p.passport_no,'паспорт',p.ok.doc);
    put('passport_expires',p.passport_expires,'срок паспорта',p.ok.exp);
    put('birth_date',p.birth_date,'дата рождения',p.ok.dob);
    put('sex',{M:'Мужской',F:'Женский'}[p.sex],'пол');
    put('country',p.country,'страна');
    if(p.addr&&FIELDS.some(function(f){return f.k==='addr_street'&&fOk(f)}))putAddr();
    // Адрес заменяется целиком, чтобы не смешать части старого и нового; у адреса нет контрольных цифр, поэтому поля жёлтые.
    function putAddr(){
      var ad=p.addr,d=drafts[m];if(!d)return;
      var moved=['addr_street','addr_no','addr_city'].some(function(k){return norm(d[k]).toUpperCase()!==ad[k]});
      var keys=['addr_type','addr_street','addr_no','addr_stair','addr_floor','addr_door','addr_city','addr_province'];
      if(moved&&norm(d.addr_zip))keys.push('addr_zip'); // индекса на TIE нет, а старый относится к прежнему адресу
      keys.forEach(function(k){
        if(k==='addr_province'&&!ad[k]&&norm(d.addr_city).toUpperCase()===ad.addr_city)return;
        var v=ad[k]||'',el=document.querySelector('[data-m="'+m+'"][data-f="'+k+'"]');
        if(v)setField(m,k,v);
        else if(norm(d[k])){d[k]='';if(el)el.value='';touched[m+':'+k]=1;refreshHint(m,k)}
        else return;
        warn[m+':'+k]=1;if(el)el.classList.add('chk');
      });
      got.push('адрес');bad.push(ad.split?'адрес':'адрес (не разделён на номер, этаж и дверь)');
    }
    updateBar();
    var msg=(p.addrOnly?'Строки «<<<» не видны, с карты TIE прочитан только ':p.kind==='tie'?'Карта TIE распознана: ':'Распознано: ')+got.join(', ')+'.';
    if(bad.length)msg+=' Сверьте с документом: '+bad.join(', ')+' (жёлтые поля).';
    else msg+=' Сверьте с документом и нажмите «Сохранить».';
    toast(msg);
  }
  document.addEventListener('click',function(e){
    var im=e.target.closest&&e.target.closest('img[data-zoom]');
    if(im){$('zoomImg').src=im.src;$('zoom').hidden=false;return}
    if(e.target.id==='zoom'||e.target.id==='zoomImg')closeZoom();
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){closeZoom();if(!$('confirm').hidden)closeConfirm()}});
  $('scanFile').addEventListener('change',function(){
    var f=this.files&&this.files[0];this.value='';
    if(f)runScan(f,scanM);
  });

  /* ---------- сохранение ---------- */
  function errText(e){
    if(e&&e.code==='42501')return 'Нет доступа: этот пользователь не добавлен в сотрудники';
    if(e&&e.code==='23505')return 'Такой номер уже существует, обновите страницу';
    if(e&&e.code==='23514')return 'Проверьте поля: имя и фамилия не могут быть пустыми';
    return 'Ошибка: '+(e&&e.message||'не удалось сохранить');
  }
  function payloadOf(m){
    var d=drafts[m],o={};
    FIELDS.forEach(function(f){
      if(!fOk(f))return; // закрытые категории не отправляются (база их всё равно не примет)
      if(f.kind==='bool'){o[f.k]=!!d[f.k];return}
      if(f.kind==='hidden'){var hv=norm(d[f.k]);o[f.k]=hv&&hv===norm(d.residence_until)?hv:null;return}
      if(f.kind==='accmore'||f.kind==='phmore'||f.kind==='admore'||f.kind==='homemore'){var al=accList(d[f.k]);o[f.k]=al.length?al:null;return}
      var v=norm(d[f.k]).trim();
      if(f.up)v=v.toUpperCase();
      if(f.req)v=v.replace(/\s+/g,' ');
      if(f.pre){v=v.replace(/\s+/g,' ');if(v.replace(/\s/g,'')===f.pre.trim())v=''}
      o[f.k]=v===''?null:v;
    });
    return o;
  }
  function saveOne(m){
    var p=payloadOf(m),q=saved[m]?sb.from(TABLE).update(p).eq('id',rows[m].id):sb.from(TABLE).insert(Object.assign({case_no:selCase,member_no:m},p));
    return q.then(function(r){if(r.error)throw r.error});
  }
  function save(){
    if(busy||!drafts[0])return;
    var nos=visibleNos().filter(formDirty),insIds=insDirtyIds();
    if(!nos.length&&!insIds.length&&!(window.DOCS&&DOCS.hasStaged()))return;
    var bad=false;
    nos.forEach(function(m){
      FIELDS.forEach(function(f){
        if(errOf(f,drafts[m][f.k])){bad=true;touched[m+':'+f.k]=1;refreshHint(m,f.k)}
      });
    });
    nos.forEach(function(m){
      if(accList(drafts[m].addr_more).some(function(o){return zipBad(o.zip)}))bad=true;
    });
    insIds.forEach(function(id){var u=insDraft[id].until;if(u&&!validIso(u))bad=true});
    if(bad){toast('Проверьте выделенные поля');return}
    busy=true;updateBar();
    var chain=Promise.resolve();
    nos.forEach(function(m){chain=chain.then(function(){return saveOne(m)})});
    if(insIds.length)chain=chain.then(function(){
      var up=insIds.map(function(id){var d=insDraft[id];return {commission_id:+id,until:d.until||null,notify_stop:d.notify_stop&&d.notify_stop===d.until?d.notify_stop:null}});
      return sb.from('client_insurances').upsert(up).then(function(r){if(r.error)throw r.error});
    });
    var okSave=false;
    chain.then(function(){okSave=true;toast('Сохранено')},function(err){toast(errText(err))}).then(function(){busy=false;clearClientLabelCache();return reload(selCase,focusM)})
      .then(function(){if(okSave&&window.DOCS)return DOCS.afterSave(nos)});
  }

  /* ---------- новый клиент ---------- */
  var pending=null; // распознанный скан, ожидающий создания клиента: {file,p,url}
  function dropPending(){if(pending){URL.revokeObjectURL(pending.url);pending=null}}
  function showNew(){
    var nb=$('newBox');
    nb.innerHTML='<div class="newrow"><button class="btn scan scanbtn" id="nScan" type="button" data-scan="-1" title="Скан не загружается и не сохраняется: распознавание выполняется в вашем браузере"'+(scanBusy?' disabled':'')+'>Скан паспорта (TIE)</button>'
      +(pending?'<img class="npv" src="'+pending.url+'" alt="Скан паспорта" data-zoom="1">':'')
      +(pending?'<details class="dbg newdbg"><summary>Что прочитал распознаватель</summary><pre>'+esc(dbgText(pending.p))+'</pre></details>':'')
      +'<label>Имя<input id="nFirst" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>'
      +'<label>Фамилия<input id="nLast" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>'
      +'<span class="hint" id="nHint">Имя и фамилия обязательны</span>'
      +'<div class="newbtns"><button class="btn" type="button" id="nOk">Создать</button><button class="btn ghost" type="button" id="nNo">Отмена</button></div></div>';
    nb.hidden=false;
    if(pending){
      $('nFirst').value=pending.p.first_name||'';$('nLast').value=pending.p.last_name||'';
      var h=$('nHint');
      if(pending.p.addrOnly){h.textContent='Прочитан только адрес: введите имя и фамилию. Адрес подставится после создания.'}
      else if(pending.p.namesSure){h.textContent='Сверьте имя и фамилию со сканом. Остальные данные подставятся после создания.'}
      else{h.textContent='Имя или фамилия могли распознаться неточно: сверьте со сканом. Остальные данные подставятся после создания.';h.className='hint bad';
        $('nFirst').classList.add('chk');$('nLast').classList.add('chk')}
    }
    $('nFirst').focus();
  }
  $('addBtn').addEventListener('click',function(){
    if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
    var nb=$('newBox');
    if(!nb.hidden){nb.hidden=true;dropPending();return}
    dropPending();showNew();
  });
  $('newBox').addEventListener('input',function(e){if(e.target.id==='nLast'||e.target.id==='nFirst')e.target.value=e.target.value.toUpperCase()});
  $('newBox').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();create()}});
  $('newBox').addEventListener('click',function(e){
    if(e.target.id==='nScan'){
      if(scanBusy)return;
      if(isDirty()){toast('Сначала сохраните или отмените изменения');return}
      scanM=-1;$('scanFile').click();return;
    }
    if(e.target.id==='nNo'){$('newBox').hidden=true;dropPending()}
    if(e.target.id==='nOk')create();
  });
  function create(){
    var l=$('nLast').value.trim().replace(/\s+/g,' ').toUpperCase(),f=$('nFirst').value.trim().replace(/\s+/g,' ').toUpperCase();
    if(!FILLED.test(l)||!FILLED.test(f)){$('nHint').textContent='Заполните и имя, и фамилию';$('nHint').className='hint bad';return}
    $('nOk').disabled=true;
    sb.from(TABLE).insert({first_name:f,last_name:l}).select('id,case_no').single().then(function(r){
      $('nOk').disabled=false;
      if(r.error){toast(errText(r.error));return}
      clearClientLabelCache();
      var pend=pending;pending=null;
      $('newBox').hidden=true;toast('Клиент создан');
      reload(r.data.case_no,0).then(function(){
        if(!pend)return;
        // скан остаётся только на экране; имя и фамилию не трогаем, их уже ввели в форме создания
        setPrev(0,pend.file,pend.view);URL.revokeObjectURL(pend.url);
        applyScan(0,Object.assign({},pend.p,{first_name:'',last_name:''}));
      });
    });
  }

  /* ---------- вкладки: «Данные клиентов» и «Подачи в процессе» ---------- */
  var tab='data';
  var TABPANE={data:'main',apps:'appsPane',svc:'svcPane',not:'notPane',com:'comPane',med:'medPane',dict:'dictPane',acc:'accPane',todo:'todoPane'},TABBTN={data:'tabData',apps:'tabApps',svc:'tabSvc',not:'tabNot',com:'tabCom',med:'tabMed',dict:'tabDict',acc:'tabAcc',todo:'tabTodo'};
  function tabBusy(t){
    if(t==='data'&&isDirty())return 'Сначала сохраните или отмените изменения';
    if(t==='apps'&&window.APPS&&APPS.isDirty())return 'Сначала сохраните или закройте изменения подачи';
    if((t==='svc'||t==='not')&&window.BILL&&BILL.isDirty())return 'Сначала сохраните или отмените изменения таблицы';
    if(t==='com'&&window.COMM&&COMM.isDirty())return 'Сначала сохраните или отмените изменения комиссий';
    if(t==='med'&&window.MED&&MED.isDirty())return 'Сначала сохраните или отмените изменения выплат';
    if(t==='dict'&&window.DICT&&DICT.isDirty())return 'Сначала сохраните или отмените изменения справочника';
    if(t==='acc'&&window.ACCESS&&ACCESS.isDirty())return 'Сначала сохраните или отмените изменения в разделе «Управление»';
    return '';
  }
  function setTab(t){
    if(t===tab)return true;
    var why=tabBusy(tab);
    if(why){toast(why);return false}
    tab=t;
    document.body.setAttribute('data-tab',t);
    Object.keys(TABPANE).forEach(function(k){
      $(TABPANE[k]).hidden=k!==t;
      $(TABBTN[k]).setAttribute('aria-selected',k===t?'true':'false');
    });
    // «Справочник» и «Доступ сотрудников» открываются кнопками в шапке, в ряду вкладок не показываются
    $('dictBtn').classList.toggle('on',t==='dict');$('accBtn').classList.toggle('on',t==='acc');
    if(t==='data'){if(!clients.length&&canC('view'))startData();updateBar();document.body.setAttribute('data-mv',rows[0]?'card':'list')}
    else{
      $('savebar').hidden=true;document.body.setAttribute('data-mv','card');
      if(t==='apps'&&window.APPS)APPS.show();
      if(t==='dict'&&window.DICT)DICT.show();
      if(t==='svc'&&window.BILL)BILL.show('services');
      if(t==='not'&&window.BILL)BILL.show('notary');
      if(t==='com'&&window.COMM)COMM.show();
      if(t==='med'&&window.MED)MED.show();
      if(t==='acc'&&window.ACCESS)ACCESS.show('acc');
      if(t==='todo'&&window.ACCESS)ACCESS.show('todo');
    }
    return true;
  }
  function resetTabs(){
    sessionSeq++;
    clearClientLabelCache();
    clearPriceItemCache();
    if(window.DOCS)DOCS.reset();
    if(window.APPS)APPS.reset();
    if(window.DICT)DICT.reset();
    if(window.BILL)BILL.reset();if(window.HIST)HIST.reset();
    if(window.COMM)COMM.reset();
    if(window.MED)MED.reset();
    if(window.ACCESS)ACCESS.reset();
    if(window.ACL)ACL.reset();
    clients=[];
    tab='data';document.body.setAttribute('data-tab','data');
    Object.keys(TABPANE).forEach(function(k){
      $(TABPANE[k]).hidden=k!=='data';
      $(TABBTN[k]).setAttribute('aria-selected',k==='data'?'true':'false');
    });
    $('dictBtn').classList.remove('on');$('accBtn').classList.remove('on');
  }
  $('tabData').addEventListener('click',function(){setTab('data')});
  $('tabApps').addEventListener('click',function(){setTab('apps')});
  $('tabSvc').addEventListener('click',function(){setTab('svc')});
  $('tabNot').addEventListener('click',function(){setTab('not')});
  $('tabCom').addEventListener('click',function(){setTab('com')});
  $('tabMed').addEventListener('click',function(){setTab('med')});
  $('tabDict').addEventListener('click',function(){setTab('dict')});
  $('tabAcc').addEventListener('click',function(){setTab('acc')});
  $('tabTodo').addEventListener('click',function(){setTab('todo')});
  $('accBtn').addEventListener('click',function(){setTab('acc')});
  $('dictBtn').addEventListener('click',function(){setTab('dict')});
  var clientLabelCache=null,clientLabelCacheAt=0;
  var priceItemCache=null,priceItemCacheAt=0;
  function clearClientLabelCache(){clientLabelCache=null;clientLabelCacheAt=0}
  function clearPriceItemCache(){priceItemCache=null;priceItemCacheAt=0}
  function copyRows(p){return p.then(function(a){return a.map(function(x){return Object.assign({},x)})})}
  function getClientLabels(){
    if(!clientLabelCache||Date.now()-clientLabelCacheAt>=60000){
      clientLabelCache=sb.from('clients').select('id,case_no,member_no,first_name,last_name').order('case_no').order('member_no').then(function(r){
        if(r.error)throw r.error;
        clientLabelCacheAt=Date.now();return r.data||[];
      }).catch(function(e){clientLabelCache=null;throw e});
    }
    return copyRows(clientLabelCache);
  }
  function getPriceItems(){
    if(!priceItemCache||Date.now()-priceItemCacheAt>=60000){
      priceItemCache=sb.from('price_items').select('*').order('section').order('sort_order').order('id').then(function(r){
        if(r.error)throw r.error;
        priceItemCacheAt=Date.now();return r.data||[];
      }).catch(function(e){priceItemCache=null;throw e});
    }
    return copyRows(priceItemCache);
  }
  // Что нужно вкладке «Подачи в процессе» от основного кода
  window.CRM={
    nameHit:nameHit,
    sb:sb,esc:esc,toast:toast,isoToRu:isoToRu,ruToIso:ruToIso,maskDate:maskDate,validIso:validIso,nameOf:nameOf,
    notice:{minusMonths:minusMonths},
    getClients:function(){return clients},
    getClientLabels:getClientLabels,
    clearClientLabelCache:clearClientLabelCache,
    getPriceItems:getPriceItems,
    clearPriceItemCache:clearPriceItemCache,
    // справочник резиденций: после сохранения перечитать виды и названия у клиентов
    reloadClients:function(){return isDirty()?Promise.all([loadRes(),loadBanks()]):reload(selCase,focusM)},
    showTab:function(t){return setTab(t)},
    openClient:function(cn,m){setTab('data');openCase(cn,m||0,false)},
    refreshBar:function(){updateBar()},
    getCase:function(){return {cn:selCase,rows:rows}},
    getPrevFile:function(m){return prevFile[m]},
    getPrevKind:function(m){return prevKind[m]}
  };

  window.addEventListener('beforeunload',function(e){if(isDirty()){e.preventDefault();e.returnValue=''}});

  /* ---------- запуск ---------- */
  if(!sb){showLogin('Не загрузилась библиотека Supabase. Проверьте интернет и обновите страницу.');return}
  sb.auth.getSession().then(function(r){
    if(r.data&&r.data.session)start();else showLogin('');
  });
  sb.auth.onAuthStateChange(function(ev){if(ev==='SIGNED_OUT'){resetTabs();showLogin('')}});
})();
