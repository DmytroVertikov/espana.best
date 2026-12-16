(function(){
  'use strict';
  /* ---------- PDF со сканом паспорта или TIE → одна картинка для распознавания ----------
     Страницы рисуются в браузере (pdf.js), пустые поля обрезаются, страницы складываются
     друг под другом: у TIE лицевая и обратная стороны обычно на двух страницах, а МЧЗ
     находится на обратной. Сам PDF никуда не отправляется. */
  var BASE='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';
  var MAX_PAGES=4;   // паспорт или карта занимают одну-две страницы
  var WIDTH=2480;    // ширина листа A4 при 300 dpi
  var lib=null;
  function load(){
    if(!lib)lib=import(BASE+'legacy/build/pdf.min.mjs').then(function(m){
      m.GlobalWorkerOptions.workerSrc=BASE+'legacy/build/pdf.worker.min.mjs';
      return m;
    },function(){
      lib=null;
      throw new Error('Не удалось загрузить модуль чтения PDF. Проверьте интернет и обновите страницу.');
    });
    return lib;
  }
  function canvas(w,h){
    var cv=document.createElement('canvas');cv.width=w;cv.height=h;
    var cx=cv.getContext('2d',{willReadFrequently:true});
    cx.fillStyle='#fff';cx.fillRect(0,0,w,h);
    return cv;
  }
  // Прямоугольник с содержимым; отдельные точки (пыль сканера) не считаются. null — страница пустая.
  function bounds(cv){
    var w=cv.width,h=cv.height,d=cv.getContext('2d').getImageData(0,0,w,h).data;
    var cols=new Uint32Array(w),rows=new Uint32Array(h),x,y,i;
    for(y=0,i=0;y<h;y++)for(x=0;x<w;x++,i+=4)
      if(d[i]*299+d[i+1]*587+d[i+2]*114<225000){cols[x]++;rows[y]++}
    function span(a,min){
      var lo=0,hi=a.length-1;
      while(lo<a.length&&a[lo]<min)lo++;
      while(hi>lo&&a[hi]<min)hi--;
      return lo<a.length?[lo,hi]:null;
    }
    var sx=span(cols,Math.max(4,h*0.004)),sy=span(rows,Math.max(4,w*0.004));
    if(!sx||!sy)return null;
    var pad=40,x0=Math.max(0,sx[0]-pad),y0=Math.max(0,sy[0]-pad);
    return {x:x0,y:y0,w:Math.min(w,sx[1]+pad+1)-x0,h:Math.min(h,sy[1]+pad+1)-y0};
  }
  function renderPage(doc,n){
    return doc.getPage(n).then(function(page){
      var v=page.getViewport({scale:1});
      var vp=page.getViewport({scale:Math.min(WIDTH/v.width,3600/Math.max(v.width,v.height))});
      var cv=canvas(Math.round(vp.width),Math.round(vp.height));
      return page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise.then(function(){
        var b=bounds(cv);
        if(!b)return null;
        var out=canvas(b.w,b.h);
        out.getContext('2d').drawImage(cv,b.x,b.y,b.w,b.h,0,0,b.w,b.h);
        cv.width=cv.height=0;
        return out;
      });
    });
  }
  function stack(list){
    var gap=80,w=0,h=-gap;
    list.forEach(function(c){w=Math.max(w,c.width);h+=c.height+gap});
    var out=canvas(w,h),cx=out.getContext('2d'),y=0;
    list.forEach(function(c){cx.drawImage(c,Math.round((w-c.width)/2),y);y+=c.height+gap});
    return out;
  }
  function toImage(file){
    var task=null;
    return load().then(function(pdfjs){
      return file.arrayBuffer().then(function(buf){
        task=pdfjs.getDocument({data:new Uint8Array(buf),isEvalSupported:false,
          cMapUrl:BASE+'cmaps/',cMapPacked:true,standardFontDataUrl:BASE+'standard_fonts/'});
        return task.promise;
      });
    }).then(function(doc){
      var pages=[],chain=Promise.resolve();
      for(var n=1;n<=Math.min(doc.numPages,MAX_PAGES);n++)(function(n){
        chain=chain.then(function(){return renderPage(doc,n)}).then(function(c){if(c)pages.push(c)});
      })(n);
      return chain.then(function(){
        if(!pages.length)throw new Error('В PDF нет изображения документа: страницы пустые.');
        var cv=stack(pages);
        return new Promise(function(res,rej){
          cv.toBlob(function(b){b?res(b):rej(new Error('Не удалось обработать PDF'))},'image/jpeg',0.95);
        });
      });
    }).then(function(blob){task.destroy();return blob},function(e){
      if(task)task.destroy();
      if(e&&e.name==='PasswordException')throw new Error('PDF защищён паролем. Сохраните копию без пароля.');
      if(e&&e.name==='InvalidPDFException')throw new Error('Файл повреждён или это не PDF.');
      throw e;
    });
  }
  function isPdf(f){return f.type==='application/pdf'||/\.pdf$/i.test(f.name||'')}
  window.ScanPDF={isPdf:isPdf,toImage:toImage};
})();
