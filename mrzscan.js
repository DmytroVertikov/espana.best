(function(root){
  'use strict';
  /* ---------- Поиск строк МЧЗ на фото и построчное распознавание ----------
     Идея: не резать «нижние 30% снимка», а найти сами строки МЧЗ:
       1) серое изображение до 2400 px по ширине;
       2) адаптивная бинаризация (тени и блики не мешают), поиск наклона строк;
       3) выравнивание и поиск полос текста по горизонтальной проекции;
       4) МЧЗ = 2 или 3 соседние полосы одной длины, у которых длина/высота знака ≈ 30–50
          (в стандарте ICAO 9303 строка = 30 или 44 знака, шаг знака ≈ 1 высоте × 1,1);
       5) каждая строка вырезается отдельно, выравнивается по освещению, масштабируется
          в нескольких размерах, читается как одна строка (PSM 7), варианты сводятся
          посимвольным голосованием.
     Чистые функции работают над {w,h,d:Uint8Array} и проверяются в Node без браузера. */

  var MAXW=2400;
  var CAPS=[34,44,58];           // высота знака в пикселях для OCR (три размера для голосования)
  var LEN_OK=[22,62];            // допустимое отношение длины строки к высоте знака

  /* ---------- базовые операции ---------- */
  function integral(G){
    var w=G.w,h=G.h,d=G.d,W1=w+1,I=new Float64Array(W1*(h+1)),x,y,row;
    for(y=0;y<h;y++){row=0;for(x=0;x<w;x++){row+=d[y*w+x];I[(y+1)*W1+x+1]=I[y*W1+x+1]+row}}
    return I;
  }
  function boxMean(I,w,h,x,y,r){
    var W1=w+1,x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
    return (I[y1*W1+x1]-I[y0*W1+x1]-I[y1*W1+x0]+I[y0*W1+x0])/((x1-x0)*(y1-y0));
  }
  // «Чернила»: пиксель заметно темнее среднего по окрестности.
  function inkMap(G,r,k){
    var w=G.w,h=G.h,d=G.d,I=integral(G),out=new Uint8Array(w*h),x,y,m;
    for(y=0;y<h;y++)for(x=0;x<w;x++){
      m=boxMean(I,w,h,x,y,r);
      if(d[y*w+x]<m*k&&m-d[y*w+x]>14)out[y*w+x]=1;
    }
    return out;
  }
  function rotate(G,a,fill){
    var w=G.w,h=G.h,d=G.d,s=Math.sin(a),c=Math.cos(a),cx=w/2,cy=h/2,out=new Uint8Array(w*h),x,y,u,v,sx,sy,ix,iy,fx,fy,p;
    for(y=0;y<h;y++)for(x=0;x<w;x++){
      u=x-cx;v=y-cy;
      sx=u*c-v*s+cx;sy=u*s+v*c+cy;
      if(sx<0||sy<0||sx>=w-1||sy>=h-1){out[y*w+x]=fill;continue}
      ix=sx|0;iy=sy|0;fx=sx-ix;fy=sy-iy;p=iy*w+ix;
      out[y*w+x]=d[p]*(1-fx)*(1-fy)+d[p+1]*fx*(1-fy)+d[p+w]*(1-fx)*fy+d[p+w+1]*fx*fy;
    }
    return {w:w,h:h,d:out};
  }
  // Поворот на 90° по часовой (k=1) или против (k=-1): на случай паспорта, снятого «на боку».
  function rot90(G,k){
    var w=G.w,h=G.h,out=new Uint8Array(w*h),x,y;
    for(y=0;y<h;y++)for(x=0;x<w;x++){
      if(k>0)out[x*h+(h-1-y)]=G.d[y*w+x];else out[(w-1-x)*h+y]=G.d[y*w+x];
    }
    return {w:h,h:w,d:out};
  }
  function meanOf(G){var s=0,i;for(i=0;i<G.d.length;i+=7)s+=G.d[i];return Math.round(s/Math.ceil(G.d.length/7))}

  /* ---------- наклон строк ---------- */
  function findAngle(ink,w,h){
    var pts=[],x,y,i,cx=w/2,cy=h/2,n=Math.ceil(Math.hypot(w,h))+4;
    for(y=0;y<h;y+=2)for(x=0;x<w;x+=2)if(ink[y*w+x])pts.push(x,y);
    function score(a){
      var s=Math.sin(a),c=Math.cos(a),hist=new Float64Array(n),off=n/2,j,t=0;
      for(j=0;j<pts.length;j+=2)hist[(-(pts[j]-cx)*s+(pts[j+1]-cy)*c+off)|0]++;
      for(j=0;j<n;j++)t+=hist[j]*hist[j];
      return t;
    }
    var D=Math.PI/180,best=0,bs=-1,a,sc;
    for(a=-12;a<=12;a++){sc=score(a*D);if(sc>bs){bs=sc;best=a}}
    var b2=best,bs2=bs;
    for(a=best-1;a<=best+1.001;a+=0.25){sc=score(a*D);if(sc>bs2){bs2=sc;b2=a}}
    // если выигрыш у нулевого угла ничтожен, не вращаем (лишнее размытие)
    if(bs2<score(0)*1.02)return 0;
    return b2*D;
  }

  /* ---------- полосы текста и группы строк МЧЗ ---------- */
  function extent(ink,w,y0,y1){
    var hh=y1-y0+1,thr=Math.max(1,Math.round(hh*0.12)),gap=Math.round(hh*0.9),segs=[],start=-1,last=-1,x,y,c;
    for(x=0;x<w;x++){
      c=0;for(y=y0;y<=y1;y++)c+=ink[y*w+x];
      if(c>=thr){
        if(start<0)start=x;
        else if(x-last>gap){segs.push([start,last]);start=x}
        last=x;
      }
    }
    if(start>=0)segs.push([start,last]);
    var best=null;
    segs.forEach(function(s){if(!best||s[1]-s[0]>best[1]-best[0])best=s});
    return best;
  }
  function findGroups(ink,w,h){
    var P=new Float32Array(h),S=new Float32Array(h),x,y,found=[];
    for(y=0;y<h;y++){var c=0;for(x=0;x<w;x++)c+=ink[y*w+x];P[y]=c}
    for(y=0;y<h;y++)S[y]=((y>0?P[y-1]:0)+2*P[y]+(y<h-1?P[y+1]:0))/4;
    [0.03,0.05,0.08,0.12,0.17].forEach(function(f){
      var T=f*w,bands=[],a=-1;
      for(y=0;y<=h;y++){
        var on=y<h&&S[y]>T;
        if(on&&a<0)a=y;
        if(!on&&a>=0){
          var b=y-1,hh=b-a+1;
          if(hh>=7&&hh<=h*0.08){
            var e=extent(ink,w,a,b);
            if(e){
              var len=e[1]-e[0],ratio=len/hh;
              if(ratio>=LEN_OK[0]&&ratio<=LEN_OK[1]&&len>=w*0.2)bands.push({y0:a,y1:b,h:hh,cy:(a+b)/2,x0:e[0],x1:e[1]});
            }
          }
          a=-1;
        }
      }
      // цепочки соседних полос
      var chain=[];
      function flush(){
        if(chain.length>=2){
          var long=chain.length>3,use=chain.slice(-3),sum=0,cy=0;
          use.forEach(function(q){sum+=q.x1-q.x0;cy+=q.cy});
          // МЧЗ — самый нижний блок текста; цепочки длиннее трёх строк на МЧЗ не похожи
          found.push({bands:use,score:sum*(0.4+cy/use.length/h)*(long?0.6:1)});
        }
        chain=[];
      }
      bands.forEach(function(q){
        if(!chain.length){chain=[q];return}
        var p=chain[chain.length-1],pitch=q.cy-p.cy,hav=(q.h+p.h)/2,lp=p.x1-p.x0,lq=q.x1-q.x0;
        var ok=pitch>=1.25*hav&&pitch<=3.3*hav&&q.h/p.h>=0.65&&q.h/p.h<=1.5&&lq/lp>=0.8&&lq/lp<=1.25&&Math.abs(q.x0-p.x0)<=2.5*hav;
        if(ok)chain.push(q);else{flush();chain=[q]}
      });
      flush();
    });
    found.sort(function(p,q){return q.score-p.score});
    var out=[];
    found.forEach(function(g){
      var y0=g.bands[0].y0,y1=g.bands[g.bands.length-1].y1;
      var dup=out.some(function(o){
        var oy0=o.bands[0].y0,oy1=o.bands[o.bands.length-1].y1,ov=Math.min(y1,oy1)-Math.max(y0,oy0);
        return ov>0.5*Math.min(y1-y0,oy1-oy0);
      });
      if(!dup)out.push(g);
    });
    return out.slice(0,2);
  }
  function analyze(G){
    var w=G.w,h=G.h,r=Math.max(12,Math.round(w/80)),ink=inkMap(G,r,0.75),ang=findAngle(ink,w,h),R=G;
    if(Math.abs(ang)>0.15*Math.PI/180){R=rotate(G,ang,meanOf(G));ink=inkMap(R,r,0.75)}
    return {G:R,angle:ang,groups:findGroups(ink,w,h)};
  }

  /* ---------- подготовка одной строки для OCR ---------- */
  // Вырезка с запасом, нормировка на местное освещение (g / среднее по окрестности), масштаб до нужной высоты знака,
  // белая рамка 10 px.
  function prepLine(G,rect,cap){
    var w=G.w,h=G.h,x0=Math.max(0,rect.x0|0),x1=Math.min(w,rect.x1|0),y0=Math.max(0,rect.y0|0),y1=Math.min(h,rect.y1|0);
    var cw=x1-x0,ch=y1-y0,sub=new Uint8Array(cw*ch),x,y;
    for(y=0;y<ch;y++)for(x=0;x<cw;x++)sub[y*cw+x]=G.d[(y0+y)*w+x0+x];
    var S={w:cw,h:ch,d:sub},I=integral(S),r=Math.max(6,Math.round(rect.h*2)),nrm=new Uint8Array(cw*ch),m,v;
    for(y=0;y<ch;y++)for(x=0;x<cw;x++){
      m=boxMean(I,cw,ch,x,y,r);v=255*sub[y*cw+x]/(1.15*Math.max(m,1));
      nrm[y*cw+x]=v>255?255:v;
    }
    var s=cap/(rect.h*1.25),ow=Math.max(8,Math.round(cw*s)),oh=Math.max(8,Math.round(ch*s)),M=10,TW=ow+2*M,TH=oh+2*M;
    var out=new Uint8Array(TW*TH).fill(255),sx,sy,ix,iy,fx,fy,p;
    for(y=0;y<oh;y++)for(x=0;x<ow;x++){
      sx=Math.min(cw-1.001,x/s);sy=Math.min(ch-1.001,y/s);ix=sx|0;iy=sy|0;fx=sx-ix;fy=sy-iy;p=iy*cw+ix;
      out[(y+M)*TW+x+M]=nrm[p]*(1-fx)*(1-fy)+nrm[p+1]*fx*(1-fy)+nrm[p+cw]*(1-fx)*fy+nrm[p+cw+1]*fx*fy;
    }
    return {w:TW,h:TH,d:out};
  }
  function lineRects(R,g){
    var hmax=0,x0=1e9,x1=0;
    g.bands.forEach(function(q){hmax=Math.max(hmax,q.h);x0=Math.min(x0,q.x0);x1=Math.max(x1,q.x1)});
    x0-=0.6*hmax;x1+=0.6*hmax;
    // у строки, где много «<», полоса получается ниже, чем у соседней: берём одну высоту на всю группу
    return g.bands.map(function(q){return {x0:x0,x1:x1,y0:q.cy-0.8*hmax,y1:q.cy+0.8*hmax,h:hmax}});
  }

  /* ---------- голосование ---------- */
  function clean(s){return String(s||'').toUpperCase().replace(/[^A-Z0-9<]/g,'')}
  function consensus(list){
    var c=list.map(clean).filter(Boolean);
    if(!c.length)return '';
    // в МЧЗ строка бывает только в 30, 36 или 44 знака: чтение стандартной длины надёжнее лишнего или пропущенного знака
    var std=c.filter(function(s){return s.length===30||s.length===36||s.length===44});
    if(std.length)c=std;
    var cnt={};c.forEach(function(s){cnt[s.length]=(cnt[s.length]||0)+1});
    var L=0,bc=0,k;
    for(k in cnt){
      if(cnt[k]>bc||(cnt[k]===bc&&Math.abs(k-44)<Math.abs(L-44)&&Math.abs(k-30)>Math.abs(L-30)))
        {bc=cnt[k];L=+k}
    }
    var same=c.filter(function(s){return s.length===L});
    if(same.length<3)return same[0];
    var out='',i,votes,j,best,bv;
    for(i=0;i<L;i++){
      votes={};same.forEach(function(s){votes[s.charAt(i)]=(votes[s.charAt(i)]||0)+1});
      best=same[0].charAt(i);bv=0;
      for(j in votes)if(votes[j]>bv){bv=votes[j];best=j}
      out+=best;
    }
    return out;
  }

  function unanimous(list){
    // сравниваем значимую часть строки (до заполнителя «<<<»): мусор в хвосте-заполнителе не в счёт
    var c=list.map(function(s){return clean(s).split('<<<')[0]}).filter(Boolean);
    return c.length===list.length&&c.every(function(s){return s===c[0]});
  }

  /* ---------- браузерная часть ---------- */
  function toGray(bmp){
    var s=Math.min(1,MAXW/bmp.width),w=Math.max(1,Math.round(bmp.width*s)),h=Math.max(1,Math.round(bmp.height*s));
    var cv=document.createElement('canvas');cv.width=w;cv.height=h;
    var cx=cv.getContext('2d',{willReadFrequently:true});
    cx.fillStyle='#fff';cx.fillRect(0,0,w,h);
    cx.imageSmoothingQuality='high';
    cx.drawImage(bmp,0,0,w,h);
    var id=cx.getImageData(0,0,w,h).data,d=new Uint8Array(w*h),i,j;
    for(i=0,j=0;j<d.length;i+=4,j++)d[j]=(id[i]*299+id[i+1]*587+id[i+2]*114)/1000;
    return {w:w,h:h,d:d};
  }
  function toCanvas(G){
    var cv=document.createElement('canvas');cv.width=G.w;cv.height=G.h;
    var cx=cv.getContext('2d'),img=cx.createImageData(G.w,G.h),i,j,v;
    for(i=0,j=0;j<G.d.length;i+=4,j++){v=G.d[j];img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=255}
    cx.putImageData(img,0,0);
    return cv;
  }
  // Находит строки МЧЗ и читает их. accept(text,{unanimous}) вызывается для каждой найденной группы строк
  // (unanimous: все размеры дали одинаковое чтение строки с именами);
  // true — МЧЗ прочитана уверенно, дальше не читаем; 'found' — это МЧЗ, снимок повёрнут правильно.
  // Если МЧЗ не нашлась, пробуем повернуть снимок: паспорт часто сканируют «на боку».
  // lastInfo.turn — поворот, при котором нашлась МЧЗ (четверти оборота по часовой стрелке).
  // Возвращает Promise со списком текстов групп.
  function read(bmp,worker,accept,onStatus){
    var G=toGray(bmp),scale=Math.min(1,MAXW/bmp.width),tried=[],stop=false,found=false;
    function turned(t){return t===0?G:t===2?rot90(rot90(G,1),1):rot90(G,t===1?1:-1)}
    function readGroups(info){
      var chain=Promise.resolve();
      info.groups.forEach(function(g,gi){
        chain=chain.then(function(){
          if(stop)return;
          var rects=lineRects(info.G,g),texts=[],uni=[];
          var inner=Promise.resolve();
          rects.forEach(function(rc,li){
            var cands=[];
            CAPS.forEach(function(cap){
              inner=inner.then(function(){
                if(onStatus)onStatus('Читаю строку '+(li+1)+' из '+rects.length+(gi?' (запасной вариант)':'')+'…');
                return worker.recognize(toCanvas(prepLine(info.G,rc,cap))).then(function(r){cands.push(r&&r.data&&r.data.text)});
              });
            });
            inner=inner.then(function(){texts.push(consensus(cands));uni.push(unanimous(cands))});
          });
          return inner.then(function(){
            var text=texts.join('\n');tried.push(text);
            // строка имён: у карты TD1 (3 строки) — третья, у паспорта (2 строки) — первая. У остальных строк есть контрольные цифры.
            var nameLine=rects.length>=3?rects.length-1:0;
            // положение МЧЗ: левый край и ширина строк, центр первой строки; scale — масштаб к снимку
            var rc=rects[0],pad=0.6*rc.h;
            var box=rects.length===3?{x:rc.x0+pad,width:rc.x1-rc.x0-2*pad,y:(rc.y0+rc.y1)/2,angle:info.angle,scale:scale}:null;
            var res=accept&&accept(text,{unanimous:!!uni[nameLine],box:box});
            if(res===true)stop=true;
            if(res)found=true;
          });
        });
      });
      return chain;
    }
    function describe(info){
      return {angle:Math.round(info.angle*1800/Math.PI)/10,groups:info.groups.length,lines:info.groups.map(function(g){return g.bands.length}),turn:info.turn};
    }
    var chain=Promise.resolve(worker.setParameters(root.MRZScan.PARAMS));
    [0,1,-1,2].forEach(function(t){
      chain=chain.then(function(){
        if(found)return;
        if(t&&onStatus)onStatus('Поворачиваю снимок…');
        var info=analyze(turned(t));info.turn=t;
        root.MRZScan.lastInfo=describe(info);
        return readGroups(info);
      });
    });
    return chain.then(function(){return tried});
  }

  root.MRZScan={
    read:read,
    PARAMS:{tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',tessedit_pageseg_mode:'7',preserve_interword_spaces:'0'},
    lastInfo:null,
    _t:{analyze:analyze,prepLine:prepLine,lineRects:lineRects,consensus:consensus,unanimous:unanimous,rot90:rot90,findAngle:findAngle}
  };
  if(typeof module!=='undefined')module.exports=root.MRZScan;
})(typeof window!=='undefined'?window:globalThis);
