(function(root){
  'use strict';
  /* ---------- Адрес с оборотной стороны карты TIE ----------
     Адрес напечатан обычным текстом над МЧЗ (не в ней): «DOMICILIO / ADDRESS», улица с номером,
     муниципалитет, «провинция - ESP». Место на карте отсчитывается от строк МЧЗ, а если их не видно (обрезаны, замазаны, блики) —
     от самой подписи «DOMICILIO / ADDRESS». Почтового индекса на TIE нет. */
  var VIA={C:'CALLE',CL:'CALLE',CALLE:'CALLE',AV:'AVENIDA',AVD:'AVENIDA',AVDA:'AVENIDA',AVENIDA:'AVENIDA',
    PZ:'PLAZA',PZA:'PLAZA',PL:'PLAZA',PLZA:'PLAZA',PLAZA:'PLAZA',PS:'PASEO',PSO:'PASEO',PASEO:'PASEO',
    CM:'CAMINO',CMNO:'CAMINO',CAMINO:'CAMINO',CR:'CARRETERA',CTRA:'CARRETERA',CARRETERA:'CARRETERA',
    PDA:'PARTIDA',PTDA:'PARTIDA',PARTIDA:'PARTIDA',URB:'URBANIZACIÓN',URBANIZACION:'URBANIZACIÓN',
    RD:'RONDA',RDA:'RONDA',RONDA:'RONDA',TR:'TRAVESÍA',TRV:'TRAVESÍA',TRVA:'TRAVESÍA',TRAVESIA:'TRAVESÍA',
    GTA:'GLORIETA',GLTA:'GLORIETA',GLORIETA:'GLORIETA',PJ:'PASAJE',PJE:'PASAJE',PASAJE:'PASAJE',
    BLVR:'BULEVAR',BULEVAR:'BULEVAR',POLIG:'POLÍGONO',POLIGONO:'POLÍGONO',LUGAR:'LUGAR',BO:'BARRIO',BARRIO:'BARRIO'};
  // «название номер [ESC x] [этаж] [дверь]»
  var STREET=new RegExp('^(.+?) (\\d{1,4}[A-Z]?(?:[\\/-]\\d{1,4}[A-Z]?)?|S/N|SN)'
    +'(?: (?:ESC|ESCALERA|ES) ?([A-Z0-9]{1,3}))?'
    +'(?: (?:(?:PISO|PLANTA|P) ?([O0]*\\d{1,2})|(PBJ|BAJO|BJ|ENTLO|ENT|ATICO|AT|SOT)))?'
    +'(?: (?:(?:PUERTA|PTA|PT) ?)?([A-Z]|\\d{1,3}[A-Z]?|DCHA|DCH|DR|IZDA|IZQ|IZ))?$');
  function plain(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
  function parseStreet(s){
    var r={addr_type:'',addr_street:s,addr_no:'',addr_stair:'',addr_floor:'',addr_door:'',split:false};
    // мусор перед типом улицы («4 AVDA …»): отбрасываются короткие обрывки до него
    var words=s.split(' '),n;
    for(n=1;n<=2&&n<words.length;n++){
      var w=plain(words[n]).replace(/\./g,'');
      if(w.length>1&&VIA.hasOwnProperty(w)&&words.slice(0,n).every(function(j){return j.length<=2&&!VIA.hasOwnProperty(j)})){s=words.slice(n).join(' ');break}
    }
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
  // тире перед ESP читается не всегда (точка, двоеточие или ничего)
  var PROV_LINE=/^([A-ZÑÁÉÍÓÚ()\/ ]{4,}?)[ .:\-—=]+ESP\b/;
  // названия на двух языках: косая черта и фон между ними читаются по-разному
  var BILINGUAL=[['ALICANTE','ALACANT'],['ELCHE','ELX'],['JAVEA','XABIA'],['VALENCIA','VALÈNCIA'],['ALCOY','ALCOI'],['CASTELLON','CASTELLO']];
  // обрывки защитного фона справа от названия — точки, цифры и одиночные буквы
  function cleanCity(s){
    s=s.replace(/(?::|\.\.| - | \d).*$/,'').replace(/ ?\/ ?/g,'/')
      .replace(/^[^A-ZÑÁÉÍÓÚÀÈÒ]+|[^A-ZÑÁÉÍÓÚÀÈÒ)]+$/g,'').replace(/(?: (?!DE\b)[A-ZÑ]{1,2})+$/,'');
    // обрывки «EU EU» защитного фона и одиночные буквы по краям
    s=s.replace(/^(?:[A-ZÑ] )+/,'').replace(/(?: [EUTAO]{1,4})+$/,'').replace(/([A-ZÑ]{4,})\.(?= )/g,'$1');
    BILINGUAL.some(function(p){
      var w=plain(s).split(/[ \/]+/);
      if(w.length===2&&w[1]===plain(p[1])&&dist(w[0].slice(0,p[0].length),p[0])<=2){s=p[0]+'/'+p[1];return true}
      if(plain(s).indexOf(p[0])===0&&plain(s).indexOf(plain(p[1]),p[0].length)>0){s=p[0]+'/'+p[1];return true}
      return false;
    });
    return s;
  }
  function province(s,provinces){
    s=s.replace(/^[^A-ZÑÁÉÍÓÚ]+|[^A-ZÑÁÉÍÓÚ)]+$/g,'');
    var key=plain(s);
    if(!provinces||!provinces.length)return s;
    // к названию прилипают обрывки фона, буквы читаются с ошибками: ищем провинцию из списка внутри строки
    var flat=key.replace(/[^A-Z]/g,''),found='',best=99;
    provinces.forEach(function(p){
      var n=plain(p||'').replace(/[^A-Z]/g,'');if(!n)return;
      var d=flat.indexOf(n)>=0?0:dist(flat,n);
      if(d<=(n.length>5?2:0)&&(d<best||(d===best&&n.length>found.length))){best=d;found=p}
    });
    return found;
  }
  // сколько букв отличается (расстояние Левенштейна)
  function dist(a,b){
    var row=[],i,j,prev,tmp;
    for(j=0;j<=b.length;j++)row[j]=j;
    for(i=1;i<=a.length;i++){
      prev=row[0];row[0]=i;
      for(j=1;j<=b.length;j++){tmp=row[j];row[j]=Math.min(tmp+1,row[j-1]+1,prev+(a.charAt(i-1)===b.charAt(j-1)?0:1));prev=tmp}
    }
    return row[b.length];
  }
  // Отдельно прочитанная строка провинции; '' — не она.
  function parseProvince(text,provinces){
    var m=PROV_LINE.exec(String(text||'').toUpperCase().replace(/[^A-ZÑÁÉÍÓÚ\- ]/g,' ').replace(/\s+/g,' ').trim());
    return m?province(m[1],provinces):'';
  }
  // Насколько разбор полон: из нескольких проходов берётся лучший.
  function score(r){
    return r?1+(r.addr_type?2:0)+(r.split?2:0)+(r.addr_province?1:0)+(r.addr_floor?1:0)
      +(/\d/.test(r.addr_street)?0:1):0; // цифры в названии — признак неверного разбора
  }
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
    var city=cleanCity(L[at]).replace(/ -|- /g,' ').replace(/\s+/g,' ');
    var street=L.slice(from,at).join(' ').replace(/^[^A-ZÑ0-9]+|[^A-ZÑ0-9]+$/g,'');
    if(!city||!street)return null;
    var prov=m?province(m[1],provinces):'';
    var r=parseStreet(street);
    r.addr_city=city;r.addr_province=prov;
    return r;
  }
  // Вырезка прямоугольника r (в координатах выровненного снимка: сначала масштаб r.scale, затем поворот на -r.angle).
  // Берётся только синий канал: цветной защитный фон в нём светлый, а чёрный текст остаётся тёмным.
  // threshold — всё светлее этого уровня становится белым (для мелких и бледных сканов).
  // 'flat' — выровнять освещение (для фото с тенью и серым фоном), число меньше 1 — то же и отсечка по этой доле фона.
  function flatten(d,w,h,cut){
    var W=w+1,I=new Float64Array(W*(h+1)),x,y,row,r=Math.max(12,Math.round(w/60));
    for(y=0;y<h;y++){row=0;for(x=0;x<w;x++){row+=d[(y*w+x)*4+2];I[(y+1)*W+x+1]=I[y*W+x+1]+row}}
    for(y=0;y<h;y++){
      var y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
      for(x=0;x<w;x++){
        var x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),i=(y*w+x)*4;
        var m=(I[y1*W+x1]-I[y0*W+x1]-I[y1*W+x0]+I[y0*W+x0])/((x1-x0)*(y1-y0));
        var v=Math.min(255,255*d[i+2]/Math.max(m,1));
        d[i]=d[i+1]=cut?(v<255*cut?0:255):v;
      }
    }
    for(var j=0;j<d.length;j+=4){d[j+2]=d[j];d[j+3]=255}
  }
  function region(bmp,r,threshold,out){
    var k=out/r.w;
    var cv=document.createElement('canvas');cv.width=out;cv.height=Math.round(r.h*k);
    var cx=cv.getContext('2d',{willReadFrequently:true});
    cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);
    var gw=bmp.width*r.scale,gh=bmp.height*r.scale;
    cx.imageSmoothingQuality='high';
    cx.scale(k,k);cx.translate(-r.x,-r.y);
    cx.translate(gw/2,gh/2);cx.rotate(-r.angle);cx.translate(-gw/2,-gh/2);
    cx.drawImage(bmp,0,0,gw,gh);
    var img=cx.getImageData(0,0,cv.width,cv.height),d=img.data,i;
    if(threshold==='flat'||(threshold>0&&threshold<1))flatten(d,cv.width,cv.height,threshold==='flat'?0:threshold);
    else for(i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=threshold?(d[i+2]<threshold?0:255):d[i+2];d[i+3]=255}
    cx.putImageData(img,0,0);
    // белое поле вокруг: строку у самого края распознаватель пропускает
    var pad=30,res=document.createElement('canvas');res.width=cv.width+2*pad;res.height=cv.height+2*pad;
    var rx=res.getContext('2d');rx.fillStyle='#fff';rx.fillRect(0,0,res.width,res.height);rx.drawImage(cv,pad,pad);
    return res;
  }
  // Блок адреса над МЧЗ; box — положение МЧЗ из MRZScan. line — только строка провинции.
  function crop(bmp,box,threshold,line){
    var W=box.width;
    return region(bmp,{x:box.x-0.07*W,y:box.y-(line?0.165:0.30)*W,w:(line?0.55:0.87)*W,h:(line?0.05:0.19)*W,
      scale:box.scale,angle:box.angle},threshold,line?885:1400);
  }
  // Подпись «DOMICILIO / ADDRESS» среди слов, найденных на всём снимке (words из tesseract.js).
  // Возвращает левый край, середину, длину подписи и наклон строки; null — подписи нет.
  function findLabel(words){
    var found=null;
    (words||[]).some(function(w){
      var t=plain(String(w.text||'').toUpperCase()),dom=/D[O0]M[I1L]C[I1L]L/.test(t),part=/ADDR[A-Z]*/.exec(t),adr=!!part;
      if(!dom&&!adr)return false;
      var b=w.bbox,bl=w.baseline,dx=bl?bl.x1-bl.x0:0,angle=dx>0?Math.atan2(bl.y1-bl.y0,dx):0;
      if(Math.abs(angle)>0.35)angle=0;
      var wide=b.x1-b.x0,full=dom&&adr,x=b.x0,len=wide;
      if(!full&&dom)len=wide/0.52;
      else if(!full){ // «ADDRESS» или его начало («ADDR»): правый край подписи там, где кончилось бы слово целиком
        var all=wide*7/Math.min(7,part[0].length);
        len=all/0.42;x=b.x0+all-len;
      }
      // середина подписи: по высоте слова с поправкой на наклон от его центра
      var cx=x+len/2,cy=(b.y0+b.y1)/2+(cx-(b.x0+b.x1)/2)*Math.tan(angle);
      found={x:x,y:cy-len/2*Math.sin(angle),cx:cx,cy:cy,len:len,angle:angle,full:dom&&adr};
      return dom; // «DOMICILIO» точнее, чем одно «ADDRESS»
    });
    return found;
  }
  // Блок адреса относительно подписи. lab — из findLabel в координатах снимка, увеличенного в scale раз.
  function cropLabel(bmp,lab,scale,threshold,line){
    var L=lab.len,gw=bmp.width*scale/2,gh=bmp.height*scale/2,c=Math.cos(-lab.angle),s=Math.sin(-lab.angle);
    var dx=lab.cx-gw,dy=lab.cy-gh,x=dx*c-dy*s+gw-L/2,y=dx*s+dy*c+gh; // левый край и середина подписи после выравнивания
    return region(bmp,{x:x-0.2*L,y:y+(line?0.47:-0.14)*L,w:(line?3.6:5.3)*L,h:(line?0.36:1.04)*L,
      scale:scale,angle:lab.angle},threshold,line?885:1400);
  }
  root.TieAddr={parse:parse,parseProvince:parseProvince,score:score,parseStreet:parseStreet,region:region,crop:crop,findLabel:findLabel,cropLabel:cropLabel};
  if(typeof module!=='undefined')module.exports=root.TieAddr;
})(typeof window!=='undefined'?window:globalThis);
