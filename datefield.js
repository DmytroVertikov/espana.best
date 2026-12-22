/* Поле даты в формате ДД.ММ.ГГГГ. Обычный <input type="date"> показывает дату по настройкам браузера (бывает мм/дд/гггг),
   поэтому дата вводится в текстовое поле, а системный календарь открывается кнопкой рядом и заполняет то же поле. */
(function(){
  'use strict';
  var C=window.CRM;if(!C)return;
  var ICON='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  // iso: «ГГГГ-ММ-ДД» (или недописанный текст пользователя, он сохраняется как есть)
  function html(id,iso){
    return '<span class="dfld"><input class="inl dfi" id="'+id+'" type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="ДД.ММ.ГГГГ" value="'+C.esc(C.isoToRu(iso))+'">'
      +'<span class="dfcal" title="Выбрать в календаре">'+ICON+'<input type="date" class="dfp" data-dfor="'+id+'" tabindex="-1" aria-label="Выбрать дату в календаре"></span></span>';
  }
  // Значение для хранения: «ГГГГ-ММ-ДД», а если дата не дописана или неверна — текст как есть
  function read(v){return C.ruToIso(v)||v}
  // Дата и время окончания: null, если что-то введено неверно; пустое время = 23:59
  function at(date,time){
    var t=String(time||'').trim()||'23:59',m=/^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(t);
    if(!C.validIso(date)||!m||+m[1]>23||+(m[2]||0)>59)return null;
    var d=new Date(date+'T00:00');d.setHours(+m[1],+(m[2]||0),0,0);return d;
  }
  // перехват на фазе capture: маска применяется раньше, чем значение прочитают обработчики форм
  document.addEventListener('input',function(e){
    var el=e.target;
    if(el.classList&&el.classList.contains('dfi')&&!(e.inputType||'').indexOf('insert'))el.value=C.maskDate(el.value);
  },true);
  document.addEventListener('click',function(e){
    var p=e.target;
    if(!p.classList||!p.classList.contains('dfp'))return;
    p.value=C.ruToIso(document.getElementById(p.getAttribute('data-dfor')).value);
    try{p.showPicker()}catch(_){}
  },true);
  document.addEventListener('change',function(e){
    var p=e.target;
    if(!p.classList||!p.classList.contains('dfp')||!p.value)return;
    var t=document.getElementById(p.getAttribute('data-dfor'));
    t.value=C.isoToRu(p.value);
    t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));
  },true);
  window.DATEF={html:html,read:read,at:at};
})();
