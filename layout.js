/* Поиск, который не зависит от раскладки клавиатуры: «Nhfycath» находит «Трансфер», «Вьнекщ» находит «Dmytro».
   LK.has(текст, запрос) — запрос ищется как есть, а также в переводе RU→EN и EN→RU по расположению клавиш (ЙЦУКЕН ↔ QWERTY). */
(function(){
  var EN="qwertyuiop[]asdfghjkl;'zxcvbnm,.`",RU="йцукенгшщзхъфывапролджэячсмитьбюё";
  var e2r={'{':'х','}':'ъ',':':'ж','"':'э','<':'б','>':'ю','~':'ё'},r2e={};
  for(var i=0;i<EN.length;i++){e2r[EN.charAt(i)]=RU.charAt(i);r2e[RU.charAt(i)]=EN.charAt(i)}
  function conv(s,m){return s.replace(/[\s\S]/g,function(c){return m[c]||c})}
  function variants(q){
    q=String(q==null?'':q).toLowerCase();
    var out=[q],a=conv(q,e2r),b=conv(q,r2e);
    if(a!==q)out.push(a);
    if(b!==q&&b!==a)out.push(b);
    return out;
  }
  function has(hay,q){
    hay=String(hay==null?'':hay).toLowerCase();
    return variants(q).some(function(v){return v&&hay.indexOf(v)>=0});
  }
  function starts(hay,q){
    hay=String(hay==null?'':hay).toLowerCase();
    return variants(q).some(function(v){return v&&hay.indexOf(v)===0});
  }
  window.LK={variants:variants,has:has,starts:starts};
})();
