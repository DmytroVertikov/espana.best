(function(root){
  'use strict';
  /* ---------- Адрес с оборотной стороны карты TIE ----------
     Адрес напечатан обычным текстом над МЧЗ (не в ней): «DOMICILIO / ADDRESS», улица с номером,
     муниципалитет, «провинция - ESP». Место на карте отсчитывается от строк МЧЗ. Почтового индекса на TIE нет. */
  var VIA={C:'CALLE',CL:'CALLE',CALLE:'CALLE',AV:'AVENIDA',AVD:'AVENIDA',AVDA:'AVENIDA',AVENIDA:'AVENIDA',
    PZ:'PLAZA',PZA:'PLAZA',PL:'PLAZA',PLZA:'PLAZA',PLAZA:'PLAZA',PS:'PASEO',PSO:'PASEO',PASEO:'PASEO',
    CM:'CAMINO',CMNO:'CAMINO',CAMINO:'CAMINO',CR:'CARRETERA',CTRA:'CARRETERA',CARRETERA:'CARRETERA',
    PDA:'PARTIDA',PTDA:'PARTIDA',PARTIDA:'PARTIDA',URB:'URBANIZACIÓN',URBANIZACION:'URBANIZACIÓN',
    RD:'RONDA',RDA:'RONDA',RONDA:'RONDA',TR:'TRAVESÍA',TRV:'TRAVESÍA',TRVA:'TRAVESÍA',TRAVESIA:'TRAVESÍA',
    GTA:'GLORIETA',GLTA:'GLORIETA',GLORIETA:'GLORIETA',PJ:'PASAJE',PJE:'PASAJE',PASAJE:'PASAJE',
    BLVR:'BULEVAR',BULEVAR:'BULEVAR',POLIG:'POLÍGONO',POLIGONO:'POLÍGONO',LUGAR:'LUGAR',BO:'BARRIO',BARRIO:'BARRIO'};
  // «название номер [ESC x] [этаж] [дверь]»
  var STREET=new RegExp('^(.+?) (\\d{1,4}[A-Z]?|S/N|SN)'
    +'(?: (?:ESC|ESCALERA|ES) ?([A-Z0-9]{1,3}))?'
    +'(?: (?:(?:PISO|PLANTA|P) ?([O0]*\\d{1,2})|(PBJ|BAJO|BJ|ENTLO|ENT|ATICO|AT|SOT)))?'
    +'(?: (?:(?:PUERTA|PTA|PT) ?)?([A-Z]|\\d{1,3}[A-Z]?|DCHA|DCH|DR|IZDA|IZQ|IZ))?$');
  function plain(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
  function parseStreet(s){
    var r={addr_type:'',addr_street:s,addr_no:'',addr_stair:'',addr_floor:'',addr_door:'',split:false};
    s=s.replace(/^C(?=(?:LAS|LOS) )/,'C ');
    r.addr_street=s;
    var sp=s.indexOf(' '),t=sp>0?plain(s.slice(0,sp)).replace(/\./g,''):'';
    if(VIA.hasOwnProperty(t)){r.addr_type=VIA[t];s=s.slice(sp+1);r.addr_street=s}
    var m=STREET.exec(s);
    if(m){
      r.addr_street=m[1];r.addr_no=m[2]==='SN'?'S/N':m[2];r.addr_stair=m[3]||'';
      r.addr_floor=m[4]?String(Number(m[4].replace(/O/g,'0'))):(m[5]||'');
      r.addr_door=m[6]||'';r.split=true;
    }
    return r;
  }
  var PROV_LINE=/^(.+?) ?[-—]+ ?ESP\b/;
  // названия на двух языках: косая черта и фон между ними читаются по-разному
  var BILINGUAL=[['ALICANTE','ALACANT'],['ELCHE','ELX'],['JAVEA','XABIA'],['VALENCIA','VALÈNCIA'],['ALCOY','ALCOI'],['CASTELLON','CASTELLO']];
  // обрывки защитного фона справа от названия — точки, цифры и одиночные буквы
  function cleanCity(s){
    s=s.replace(/(?::|\.\.| - | \d).*$/,'').replace(/ ?\/ ?/g,'/')
      .replace(/^[^A-ZÑÁÉÍÓÚÀÈÒ]+|[^A-ZÑÁÉÍÓÚÀÈÒ)]+$/g,'').replace(/(?: (?!DE\b)[A-ZÑ]{1,2})+$/,'');
    BILINGUAL.some(function(p){
      if(plain(s).indexOf(p[0])===0&&plain(s).indexOf(plain(p[1]),p[0].length)>0){s=p[0]+'/'+p[1];return true}
      return false;
    });
    return s;
  }
  function province(s,provinces){
    s=s.replace(/^[^A-ZÑÁÉÍÓÚ]+|[^A-ZÑÁÉÍÓÚ)]+$/g,'');
    var key=plain(s);
    (provinces||[]).some(function(p){
      if(p&&plain(p)===key){s=p;return true}
      return false;
    });
    return s;
  }
  // Отдельно прочитанная строка провинции; '' — не она.
  function parseProvince(text,provinces){
    var m=PROV_LINE.exec(String(text||'').toUpperCase().replace(/[^A-ZÑÁÉÍÓÚ\- ]/g,' ').replace(/\s+/g,' ').trim());
    return m?province(m[1],provinces):'';
  }
  // Насколько разбор полон: из нескольких проходов берётся лучший.
  function score(r){return r?1+(r.addr_type?2:0)+(r.split?2:0)+(r.addr_province?1:0):0}
  // text — распознанный блок адреса; provinces — список провинций из карточки. null, если адрес не найден.
  function parse(text,provinces){
    var L=String(text||'').toUpperCase().split(/\r?\n/).map(function(l){
      return l.replace(/[^A-ZÑÁÉÍÓÚÜÇÀÈÒÏ0-9\/\-.' ºª]/g,' ').replace(/\s+/g,' ').trim();
    }).filter(Boolean);
    var i,from=-1,to=-1,m=null;
    for(i=0;i<L.length;i++){
      if(from<0&&/DOMICILIO|ADDRESS/.test(L[i])){from=i+1;continue}
      if(from>=0&&(m=PROV_LINE.exec(L[i]))){to=i;break}
    }
    if(from<0)return null;
    // строка «провинция - ESP» лежит на синей полосе и читается не всегда: тогда улица и город — две строки после подписи
    var at=to<0?from+1:to-1;
    if(at<=from-1||at>=L.length||at-from<1)return null;
    var city=cleanCity(L[at]);
    var street=L.slice(from,at).join(' ').replace(/^[^A-ZÑ0-9]+|[^A-ZÑ0-9]+$/g,'');
    if(!city||!street)return null;
    var prov=m?province(m[1],provinces):'';
    var r=parseStreet(street);
    r.addr_city=city;r.addr_province=prov;
    return r;
  }
  // Вырезка блока адреса из ровного (не повёрнутого) снимка bmp. box — положение МЧЗ из MRZScan.
  // Берётся только синий канал: цветной защитный фон в нём светлый, а чёрный текст остаётся тёмным.
  // threshold — всё светлее этого уровня становится белым (для мелких и бледных сканов).
  // line — только строка провинции
  function crop(bmp,box,threshold,line){
    var W=box.width,x=box.x-0.07*W,y=box.y-(line?0.165:0.30)*W,w=(line?0.55:0.87)*W,h=(line?0.05:0.19)*W,out=line?885:1400,k=out/w;
    var cv=document.createElement('canvas');cv.width=out;cv.height=Math.round(h*k);
    var cx=cv.getContext('2d',{willReadFrequently:true});
    cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);
    var gw=bmp.width*box.scale,gh=bmp.height*box.scale;
    cx.imageSmoothingQuality='high';
    cx.scale(k,k);cx.translate(-x,-y);
    cx.translate(gw/2,gh/2);cx.rotate(-box.angle);cx.translate(-gw/2,-gh/2);
    cx.drawImage(bmp,0,0,gw,gh);
    var img=cx.getImageData(0,0,cv.width,cv.height),d=img.data,i;
    for(i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=threshold?(d[i+2]<threshold?0:255):d[i+2];d[i+3]=255}
    cx.putImageData(img,0,0);
    // белое поле вокруг: строку у самого края распознаватель пропускает
    var pad=30,res=document.createElement('canvas');res.width=cv.width+2*pad;res.height=cv.height+2*pad;
    var rx=res.getContext('2d');rx.fillStyle='#fff';rx.fillRect(0,0,res.width,res.height);rx.drawImage(cv,pad,pad);
    return res;
  }
  root.TieAddr={parse:parse,parseProvince:parseProvince,score:score,parseStreet:parseStreet,crop:crop};
  if(typeof module!=='undefined')module.exports=root.TieAddr;
})(typeof window!=='undefined'?window:globalThis);
