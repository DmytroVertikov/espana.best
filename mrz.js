(function(){
  'use strict';
  /* ---------- Распознавание машиночитаемой зоны (МЧЗ) паспорта, формат TD3: 2 строки по 44 знака ---------- */
  var ISO3={"RUS": "Rusia", "UKR": "Ucrania", "BLR": "Bielorrusia", "AZE": "Azerbaiyán", "TUR": "Turquía", "ISR": "Israel", "ESP": "España", "VEN": "Venezuela", "ARG": "Argentina", "ARM": "Armenia", "KAZ": "Kazajistán", "MDA": "Moldavia", "GEO": "Georgia", "UZB": "Uzbekistán", "KGZ": "Kirguistán", "TJK": "Tayikistán", "TKM": "Turkmenistán", "LVA": "Letonia", "LTU": "Lituania", "EST": "Estonia", "POL": "Polonia", "DEU": "Alemania", "D": "Alemania", "FRA": "Francia", "ITA": "Italia", "GBR": "Reino Unido", "USA": "Estados Unidos", "CAN": "Canadá", "MEX": "México", "BRA": "Brasil", "COL": "Colombia", "PER": "Perú", "CHL": "Chile", "URY": "Uruguay", "ECU": "Ecuador", "DOM": "República Dominicana", "CUB": "Cuba", "MAR": "Marruecos", "DZA": "Argelia", "EGY": "Egipto", "IND": "India", "CHN": "China", "JPN": "Japón", "KOR": "Corea del Sur", "ARE": "Emiratos Árabes Unidos", "PRT": "Portugal", "NLD": "Países Bajos", "BEL": "Bélgica", "CHE": "Suiza", "AUT": "Austria", "SWE": "Suecia", "NOR": "Noruega", "FIN": "Finlandia", "DNK": "Dinamarca", "IRL": "Irlanda", "CZE": "Chequia", "BGR": "Bulgaria", "ROU": "Rumanía", "HUN": "Hungría", "SVK": "Eslovaquia", "SVN": "Eslovenia", "HRV": "Croacia", "SRB": "Serbia", "MNE": "Montenegro", "BIH": "Bosnia y Herzegovina", "MKD": "Macedonia del Norte", "ALB": "Albania", "GRC": "Grecia", "CYP": "Chipre", "MLT": "Malta", "LUX": "Luxemburgo", "ISL": "Islandia", "AUS": "Australia", "NZL": "Nueva Zelanda", "ZAF": "Sudáfrica", "NGA": "Nigeria", "TUN": "Túnez", "LBN": "Líbano", "JOR": "Jordania", "SYR": "Siria", "IRQ": "Irak", "IRN": "Irán", "PAK": "Pakistán", "BGD": "Bangladés", "THA": "Tailandia", "VNM": "Vietnam", "IDN": "Indonesia", "MYS": "Malasia", "SGP": "Singapur", "PHL": "Filipinas", "MNG": "Mongolia", "AFG": "Afganistán", "NPL": "Nepal", "LKA": "Sri Lanka", "CRI": "Costa Rica", "PAN": "Panamá", "BOL": "Bolivia", "PRY": "Paraguay", "GTM": "Guatemala", "HND": "Honduras", "SLV": "El Salvador", "NIC": "Nicaragua"};
  var MRZ_W=[7,3,1];
  var MRZ_TO_DIGIT={O:'0',Q:'0',D:'0',I:'1',L:'1',Z:'2',S:'5',B:'8',G:'6'};
  var MRZ_TO_ALPHA={'0':'O','1':'I','2':'Z','5':'S','8':'B'};
  function mrzVal(c){
    if(c==='<')return 0;
    if(c>='0'&&c<='9')return c.charCodeAt(0)-48;
    if(c>='A'&&c<='Z')return c.charCodeAt(0)-55;
    return -1;
  }
  function mrzCheck(s,cd){
    var sum=0,i,v;
    for(i=0;i<s.length;i++){v=mrzVal(s.charAt(i));if(v<0)return false;sum+=v*MRZ_W[i%3]}
    return String(sum%10)===cd;
  }
  function mrzDigits(s){return s.replace(/[A-Z]/g,function(c){return MRZ_TO_DIGIT[c]||c})}
  function mrzAlpha(s){return s.replace(/[0-9]/g,function(c){return MRZ_TO_ALPHA[c]||c})}
  // Заполнитель «<» в конце строки иногда читается как K, C, E, L, S: после первого «<» хвоста приводим такие буквы к «<».
  function mrzFill(l){
    var i=l.length-1,j;
    while(i>=0&&'KCELS<'.indexOf(l.charAt(i))>=0)i--;
    var head=l.slice(0,i+1),tail=l.slice(i+1);
    j=tail.indexOf('<');
    if(j<0)return l;
    return head+tail.slice(0,j)+tail.slice(j).replace(/[^<]/g,'<');
  }
  // Варианты строки длиной 44: как есть, дополненная заполнителем в конце, окно по 44 знака или с исправлением одной лишней/пропущенной буквы.
  function mrzFit(l,n){
    n=n||44;
    var out=[],i;
    if(l.length===n)return [{s:l,e:0}];
    if(l.length>n){
      if(l.length===n+1){for(i=0;i<=n;i++)out.push({s:l.slice(0,i)+l.slice(i+1),e:1})}
      else for(i=0;i+n<=l.length;i++)out.push({s:l.slice(i,i+n),e:l.length-n});
      return out;
    }
    out.push({s:l+new Array(n-l.length+1).join('<'),e:0});
    if(l.length===n-1)for(i=0;i<=n-1;i++)out.push({s:l.slice(0,i)+'<'+l.slice(i),e:1});
    return out;
  }
  function mrzDate(s,kind){
    if(!/^\d{6}$/.test(s))return '';
    var yy=+s.slice(0,2),mm=+s.slice(2,4),dd=+s.slice(4,6);
    if(mm<1||mm>12||dd<1||dd>31)return '';
    var y=2000+yy;
    if(kind==='birth'&&y>new Date().getFullYear())y-=100;
    return y+'-'+s.slice(2,4)+'-'+s.slice(4,6);
  }
  function mrzLine2(x){
    var doc=x.slice(0,9),docCD=mrzDigits(x.charAt(9)),nat=mrzAlpha(x.slice(10,13));
    // Украинский паспорт: номер из двух букв и шести цифр, остальное в OCR путается (0/O, 6/G, 1/I…)
    if(nat==='UKR'&&/^[A-Z0-9]{8}<$/.test(doc))doc=mrzAlpha(doc.slice(0,2))+mrzDigits(doc.slice(2,8))+'<';
    var dob=mrzDigits(x.slice(13,19)),dobCD=mrzDigits(x.charAt(19));
    var exp=mrzDigits(x.slice(21,27)),expCD=mrzDigits(x.charAt(27));
    var ok={doc:mrzCheck(doc,docCD),dob:mrzCheck(dob,dobCD),exp:mrzCheck(exp,expCD)};
    var score=(ok.doc?1:0)+(ok.dob?1:0)+(ok.exp?1:0);
    if(!mrzDate(dob,'birth')||!mrzDate(exp,'exp'))return null;
    if(!/^[A-Z<]{3}$/.test(nat))score-=1;
    return {score:score,ok:ok,doc:doc.replace(/</g,''),nat:nat,dob:dob,exp:exp};
  }
  // Имена. OCR часто читает «<» как S, K, C, L, E, I и теряет границу фамилии и имени
  // («VERTIKOV<<DMYTRO<<<<<» превращается в «VERTIKOVSSDMYTROKCCCCLI»).
  // V — слова, найденные OCR в видимой части паспорта (латинские фамилия и имя там написаны отдельно):
  // они подтверждают, где граница и какие буквы лишние.
  var MRZ_GH='<SKCLEIX';
  function mrzNear(a,b){
    if(a===b)return true;
    var i=0,j=a.length-1,k=b.length-1;
    while(i<a.length&&i<b.length&&a.charAt(i)===b.charAt(i))i++;
    while(j>=i&&k>=i&&a.charAt(j)===b.charAt(k)){j--;k--}
    return Math.max(j-i+1,k-i+1)<=1;
  }
  function mrzTok(t){return t.split('<').filter(Boolean)}
  function mrzNames(raw,V){
    var has=function(w){return !!V&&w.length>=3&&V[w]===1};
    var hasV=false,k;for(k in V||{}){hasV=true;break}
    var m=raw.match(/[<KCLESIX0-9]+$/),run=m?m[0]:'',head=raw.slice(0,raw.length-run.length),heads=[];
    k=run.indexOf('<');
    var lim=k>=0?k:run.length,pref=k>=0?(k<=3?k:0):(run.length<4?run.length:0),n;
    // «ORKHANK<K<<<»: одиночная буква, за которой нет чистого заполнителя «<<», — призрак, а не часть имени
    if(k===1&&run.slice(1,3)!=='<<')pref=0;
    heads.push(head+run.slice(0,pref));
    for(n=0;n<=Math.min(lim,8);n++)if(n!==pref)heads.push(head+run.slice(0,n));
    var best=null;
    heads.forEach(function(h){
      var seps=[],p;
      for(p=0;p<h.length-1;p++){
        if(h.charAt(p)==='<'&&h.charAt(p+1)==='<')seps.push({i:p,l:2,sc:4});
        else if(MRZ_GH.indexOf(h.charAt(p))>=0&&MRZ_GH.indexOf(h.charAt(p+1))>=0&&p>2)
          seps.push({i:p,l:2,sc:h.charAt(p)===h.charAt(p+1)?3:1});
      }
      // граница, прочитанная как «<L<», «<K<»: серия призрачных букв, в которой есть «<»
      var rr=/[<SKCLEIX]{2,}/g,mm;
      while((mm=rr.exec(h))){
        if(mm.index<3||mm.index+mm[0].length>=h.length||mm[0].indexOf('<')<0)continue;
        seps.push({i:mm.index,l:mm[0].length,sc:mm[0].split('<').length-1>=2?4:2});
      }
      p=h.indexOf('<');if(p>2)seps.push({i:p,l:1,sc:0});
      // граница могла прочитаться одной буквой — пробуем, только если её подтвердят слова с видимой части
      if(hasV)for(p=3;p<h.length-1;p++)if(MRZ_GH.indexOf(h.charAt(p))>=0&&h.charAt(p)!=='<')seps.push({i:p,l:1,sc:-1});
      seps.forEach(function(sp){
        var sur=mrzTok(h.slice(0,sp.i)),giv=mrzTok(h.slice(sp.i+sp.l));
        if(!sur.length||!giv.length)return;
        // призрачные одиночные буквы в хвосте имён
        while(giv.length>1&&/^[KCLX]+$/.test(giv[giv.length-1]))giv.pop();
        var sc=sp.sc-Math.max(0,heads.indexOf(h))*0.1,sure=sp.sc>=4;
        if(hasV){
          // призрачная буква прилипла к началу или концу слова: если без неё слово найдено на странице, берём его
          var fix=function(t){
            if(has(t))return t;
            var c=[];
            if(MRZ_GH.indexOf(t.charAt(0))>=0)c.push(t.slice(1));
            if(MRZ_GH.indexOf(t.charAt(t.length-1))>=0)c.push(t.slice(0,-1));
            if(c.length===2)c.push(t.slice(1,-1));
            for(var q=0;q<c.length;q++)if(has(c[q]))return c[q];
            // слово на странице, отличающееся не более чем одной буквой (вставка, замена, пропуск)
            if(t.length>=5)for(var w in V)if(w.length>=4&&Math.abs(w.length-t.length)<=1&&mrzNear(w,t))return w;
            return t;
          };
          sur=sur.map(fix);giv=giv.map(fix);
          var all=sur.concat(giv),hit=0;
          all.forEach(function(t){if(has(t))hit++});
          sc+=hit*3;
          if(hit===all.length)sure=true;else sure=false;
        }
        // одиночные буквы вместо слов — признак мусора OCR, такому имени доверять нельзя
        if(sur.concat(giv).some(function(t){return t.length<2}))sure=false;
        if(!best||sc>best.sc)best={sc:sc,last:sur.join(' '),first:giv.join(' '),sure:sure};
      });
    });
    if(!best){
      var all=mrzTok(heads[0]||'');
      best={sc:-9,last:all[0]||'',first:all.slice(1).join(' '),sure:false};
    }
    return best;
  }
  function mrzLine1(x,V){
    var n=mrzNames(mrzAlpha(x.slice(5)),V);
    return {last:n.last,first:n.first,sure:n.sure,issuer:mrzAlpha(x.slice(2,5))};
  }

  // Испанская TIE и другие ID-карты (TD1): 3 строки по 30 знаков.
  // Строка 1: тип, страна, номер карты + контрольная цифра, необязательные данные (у TIE там NIE).
  // Строка 2: дата рождения, пол, срок действия карты, гражданство. Строка 3: ФАМИЛИЯ<<ИМЯ.
  var NIE_LET='TRWAGMYFPDXBNJZSQVHLCKE';
  function mrzNie(opt){
    var t=opt.split('<')[0];
    if(t.length<8||t.length>9)return {v:'',ok:false};
    var p=t.charAt(0),mid,last;
    if(/[XYZ]/.test(p)&&t.length===9){mid=mrzDigits(t.slice(1,8));last=mrzAlpha(t.charAt(8))}
    else return {v:'',ok:false};
    if(!/^\d{7}$/.test(mid)||!/^[A-Z]$/.test(last))return {v:'',ok:false};
    var n=Number(({X:'0',Y:'1',Z:'2'})[p]+mid);
    return {v:p+mid+last,ok:NIE_LET.charAt(n%23)===last};
  }
  function parseTD1(lines,raws,V,text){
    var best=null,i,j,k;
    for(i=0;i<lines.length;i++){
      if(lines[i].length<27||lines[i].length>33)continue;
      var c2=mrzFit(lines[i],30);
      for(j=0;j<c2.length;j++){
        var x=c2[j].s,e=c2[j].e;
        var dob=mrzDigits(x.slice(0,6)),exp=mrzDigits(x.slice(8,14)),nat=mrzAlpha(x.slice(15,18));
        if(!mrzDate(dob,'birth')||!mrzDate(exp,'exp'))continue;
        var okD=mrzCheck(dob,mrzDigits(x.charAt(6))),okE=mrzCheck(exp,mrzDigits(x.charAt(14)));
        var s2=(okD?1:0)+(okE?1:0);
        if(!/^[A-Z]{3}$/.test(nat))continue;
        if(!(s2===2||(s2>=1&&ISO3[nat])))continue;
        if('MFX<'.indexOf(x.charAt(7))<0)continue;
        // строка 1 — выше строки 2
        var l1=null,l1sc=-9,doc='',docOk=false,nie={v:'',ok:false},c1=i>0?mrzFit(raws[i-1],30):[];
        for(k=0;k<c1.length;k++){
          var t=c1[k].s,d=t.slice(5,14),dOk=mrzCheck(d,mrzDigits(t.charAt(14))),nn=mrzNie(t.slice(15));
          var sc=(dOk?2:0)+(nn.ok?2:0)+(nn.v?0.5:0)+('IAC'.indexOf(t.charAt(0))>=0?1:0)+(/^[A-Z]{3}$/.test(mrzAlpha(t.slice(2,5)))?1:0)-c1[k].e*0.1;
          if(sc>l1sc){l1sc=sc;l1=t;doc=d;docOk=dOk;nie=nn}
        }
        if(l1==null||l1.charAt(0)==='P')continue;
        var n3=lines[i+1]!=null?raws[i+1]:'';
        var nm=n3?mrzNames(mrzAlpha(n3),V):{last:'',first:'',sure:false};
        var total=s2*100+(ISO3[nat]?20:0)+Math.max(l1sc,0)*5-e*3;
        if(!best||total>best.total){
          best={kind:'tie',total:total,score:s2+(docOk?1:0),ok:{doc:true,exp:true,dob:okD,nie:nie.ok},
            first_name:nm.first,last_name:nm.last,namesSure:!!nm.sure,passport_no:'',passport_expires:'',
            birth_date:mrzDate(dob,'birth'),sex:x.charAt(7),country:ISO3[nat]||'',nat:nat,nie:nie.v,tie_no:doc.replace(/</g,''),
            tie_expires:mrzDate(exp,'exp'),src:text,l1:n3,l2:x,vis:Object.keys(V).join(' ')};
        }
      }
    }
    return best;
  }

  // Возвращает null, если МЧЗ не найдена; иначе поля и признаки проверки контрольных цифр.
  function parseMRZ(text,visual){
    var V={};
    String(visual||'').toUpperCase().split(/\r?\n/).forEach(function(l){
      if(l.indexOf('<')>=0)return;
      l.split(/[^A-Z]+/).forEach(function(w){if(w.length>=3)V[w]=1});
    });
    var lines=String(text||'').toUpperCase().split(/\r?\n/)
      .map(function(l){var r=l.replace(/[^A-Z0-9<]/g,'');return {f:mrzFill(r),r:r}})
      .filter(function(o){return o.f.length>=20&&o.f.length<=52});
    var raws=lines.map(function(o){return o.r});
    lines=lines.map(function(o){return o.f});
    var best=null,i,j,k;
    for(i=0;i<lines.length;i++){
      if(lines[i].length<34)continue;
      var c2=mrzFit(lines[i]);
      for(j=0;j<c2.length;j++){
        var x=c2[j].s,e=c2[j].e,p=mrzLine2(x);
        if(!p||p.score<(e?3:2))continue;
        var natScore=ISO3[p.nat]?2:(/^[A-Z]{3}$/.test(p.nat)?1:0);
        if(!natScore)continue;
        var sexOk='MFX<'.indexOf(x.charAt(20))>=0?1:0;
        // строка 1 — ближайшая выше строки 2 (или любая похожая на «P<XXX…<<…»)
        var l1=null,l1score=-1,src=[];
        if(i>0)src.push(raws[i-1]);
        for(k=0;k<lines.length;k++)if(k!==i&&k!==i-1)src.push(raws[k]);
        src.forEach(function(sl){
          // строку имён не выравниваем по длине: хвост всё равно отбрасывается
          var t=sl,sc=(t.charAt(0)==='P'?2:0)+(t.indexOf('<<')>0?2:0)+(/^[A-Z<]{3}$/.test(mrzAlpha(t.slice(2,5)))?1:0);
          if(t.length>46)sc-=1;
          if(sc>l1score){l1score=sc;l1=t}
        });
        var n=(l1&&l1score>=3)?mrzLine1(l1,V):{last:'',first:'',issuer:'',sure:false};
        var iso=ISO3[p.nat]||ISO3[n.issuer]||'';
        var total=p.score*100+natScore*10+sexOk*5-e*3+Math.max(l1score,0);
        if(!best||total>best.total){
          best={total:total,score:p.score,ok:p.ok,first_name:n.first,last_name:n.last,passport_no:p.doc,namesSure:!!n.sure,src:text,l1:l1,l2:x,vis:Object.keys(V).join(' '),
            passport_expires:mrzDate(p.exp,'exp'),birth_date:mrzDate(p.dob,'birth'),sex:x.charAt(20),country:iso,nat:p.nat};
        }
      }
    }
    if(!best)best=parseTD1(lines,raws,V,text);
    return best;
  }

  window.parseMRZ=parseMRZ;
})();
