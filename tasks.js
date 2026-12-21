<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Клиенты</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet">
<style>
/* Дизайн взят из прототипа (index.html): список клиентов слева, вкладки и карточка справа. */
:root{
  --line2:#dcc3a3;
  --bg:#fbf3e6; --surface:#fffcf7; --ink:#14262f; --muted:#6b6459; --line:#f0dfc8; --sel:#fdebd6;
  --accent:#d2601a; --accent-ink:#ffffff; --accent-soft:#fde5cf;
  --btn:#2d3138; --btn-ink:#ffffff; --serif:"Playfair Display",Georgia,"Times New Roman",serif;
  --crit:#b3261e; --crit-soft:#fbe7e5;
  --warn:#8a5a00; --warn-soft:#fbefd2;
  --tb-violet:#E3F1F2; --ta-violet:#2E8B99; --tb-res:#FFF6C4; --tb-resf:#FFECA0; --ta-res:#C9A100;
  --scan:#c2410c; --scan-ink:#ffffff;
  --sage-light: #EAF1E7;
  --font:"Onest",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
}
@media (prefers-color-scheme: dark){
  :root{
    color-scheme:dark;
    --line2:#54463a; --bg:#1a1612; --surface:#231e18; --ink:#f3ebe0; --muted:#b3a698; --line:#3a3128; --sel:#35271b;
    --accent:#f08a3c; --accent-ink:#1d1209; --accent-soft:#3d2a1a;
    --btn:#f08a3c; --btn-ink:#1d1209;
    --crit:#ff8c84; --crit-soft:#3a1f1d;
    --warn:#f0c36a; --warn-soft:#3a2f14;
    --tb-violet:#1b2e31; --ta-violet:#6cc4cf; --tb-res:#3a3416; --tb-resf:#463b12; --ta-res:#e0c040;
    --scan:#f4a259; --scan-ink:#1b1206;
  }
}
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{background:var(--bg);color:var(--ink);font-family:var(--font);font-size:15px;line-height:1.45;font-variant-numeric:tabular-nums}
button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
[hidden]{display:none!important}
.app{height:100%;display:flex;flex-direction:column;background:var(--surface)}
.top{display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.logo{font-family:var(--serif);font-weight:700;font-size:20px;letter-spacing:0}
.top{background:var(--surface);border-bottom:2px solid var(--accent-soft)}
.mbox h3{font-family:var(--serif)}
.tools{display:flex;gap:8px;align-items:center;margin-left:auto}
.stat{font-size:12.5px;color:var(--muted)}
.body{flex:1;min-height:0;display:grid;grid-template-columns:340px minmax(0,1fr)}
.left{border-right:1px solid var(--line);display:flex;flex-direction:column;min-height:0;background:var(--surface)}
.lt{padding:12px;display:flex;flex-direction:column;gap:8px;border-bottom:1px solid var(--line)}
.btn{background:var(--btn,var(--accent));color:var(--btn-ink,var(--accent-ink));border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer}
.btn:hover{filter:brightness(1.08)}
.btn:disabled{opacity:.45;cursor:default;filter:none}
.btn.ghost{background:transparent;color:var(--accent);border:1px solid var(--line)}
.btn.ghost:hover{background:var(--accent-soft)}
.btn.small{padding:4px 10px;font-size:13px;border-radius:6px}
.btn.danger{color:var(--crit);border:1px solid var(--crit);background:transparent}
.btn.danger:hover{background:var(--crit-soft)}
.newrow{padding:10px 12px;border-bottom:1px solid var(--line);background:var(--accent-soft)}
.newrow label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:600;margin-bottom:8px}
.newrow input{width:100%;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 10px}
.npv{display:block;max-width:calc(100% - 24px);max-height:150px;margin:10px auto 0;border-radius:6px;cursor:zoom-in;border:1px solid var(--line)}
.newbtns{display:flex;gap:8px;margin-top:4px}
.list{flex:1;overflow-y:auto}
.item{display:block;width:100%;text-align:left;background:transparent;border:0;border-bottom:1px solid var(--line);padding:11px 14px;cursor:pointer}
.item:hover{background:var(--sel)}
.item.active{background:var(--sel);box-shadow:inset 3px 0 0 var(--accent)}
.nm{font-weight:600}
.empty{padding:24px 14px;color:var(--muted);font-size:14px}
.center{display:flex;flex-direction:column;min-height:0;min-width:0}
.tabs{display:flex;gap:2px;padding:8px 12px 0;border-bottom:1px solid var(--line);overflow-x:auto;background:var(--bg)}
.tab{display:flex;align-items:center;gap:6px;padding:7px 14px;border:1px solid var(--line);border-bottom:0;border-radius:8px 8px 0 0;background:transparent;color:var(--muted);cursor:pointer;white-space:nowrap}
.tab[aria-selected="true"]{background:var(--surface);color:var(--ink);font-weight:600;position:relative;top:1px}
.tab .dot{color:var(--warn);font-size:10px}
.scroll{flex:1;overflow-y:auto;padding:20px 24px}
.client-title{margin:0 0 14px;font-size:22px;line-height:1.2;font-weight:700;letter-spacing:-.01em;overflow-wrap:anywhere}
.box{border:1px solid var(--line);border-radius:10px;padding:14px 14px 16px;background:var(--bg);border-left:4px solid var(--accent);margin-bottom:12px}
.box h4{margin:0 0 10px;font-size:14px;font-weight:600}
.g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px 14px}
.g2 label{display:flex;flex-direction:column;justify-content:flex-start;gap:3px;font-size:13px;font-weight:600;min-width:0}
.g2 .full{grid-column:1/-1}
.g2>.accs{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}
.g2>.accs{font-size:12px}
.accs .acch{font-weight:600}
.accs .accrow{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr) 30px;gap:6px;align-self:stretch;align-items:center}
.accs .accrow input{width:100%;min-width:0;font-size:12px}
.accs .accrow .btn{padding-left:0;padding-right:0;justify-content:center}
.g2>fieldset.addr{grid-column:1/-1;margin:0;padding:8px 12px 4px;border:1px solid var(--addr-line);background:var(--addr-bg);border-radius:10px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px;min-width:0}
.addr legend{font-size:13px;font-weight:700;padding:0 6px}
.addr label.as,.addr label.ac{grid-column:1/-1}
@container (min-width:760px){
  .addr{grid-template-columns:repeat(12,minmax(0,1fr))!important}
  .addr label.at{grid-column:span 2}.addr label.as{grid-column:span 6}.addr label.an{grid-column:span 1}
  .addr label.ac{grid-column:span 5}.addr label.az{grid-column:span 2}
}
.inl{background:var(--surface);border:1px solid var(--line2);border-radius:8px;padding:7px 9px;min-width:0;width:100%;font-weight:400}
.inl.bad{border-color:var(--crit);background:var(--crit-soft)}
.hint{font-weight:400;font-size:12px;color:var(--muted)}
.hint.bad{color:var(--crit);font-weight:600}
.tail{margin-top:18px;display:flex;gap:8px;align-items:center}
.savebar{display:flex;align-items:center;justify-content:flex-end;gap:10px;padding:12px 24px;border-top:1px solid var(--line);background:var(--surface)}
.savebar .sbmsg{margin-right:auto;font-size:14px;color:var(--warn);font-weight:600}
.savebar .btn{padding:10px 24px;font-size:15px}
.toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:8px 14px;border-radius:8px;font-size:14px;opacity:0;pointer-events:none;transition:opacity .2s;z-index:80;max-width:92vw}
.toast.show{opacity:1}
/* Вход */
.login{position:fixed;inset:0;z-index:70;background:var(--bg);display:grid;place-items:center;padding:16px}
.login form{width:min(360px,100%);background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:22px;display:flex;flex-direction:column;gap:12px}
.login h1{margin:0 0 4px;font-size:20px}
.login label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}
.login .err{color:var(--crit);font-size:13px;font-weight:600;min-height:18px}
.mnav{display:none}
@media (max-width:1100px){.body{grid-template-columns:300px minmax(0,1fr)}}
@media (max-width:760px){
  .app{height:100vh;height:100dvh}
  .top{padding:8px 12px;gap:8px}
  .mnav{display:inline-block;margin-left:auto}
  .tools{margin-left:0}
  .body{display:block;flex:1;min-height:0}
  .left,.center{height:100%}.left{border-right:0}
  body:not([data-mv="list"]) .left{display:none}
  body[data-mv="list"] .center{display:none}
  .scroll{padding:14px 12px}.savebar{padding:10px 12px}
  .btn,.inl,input{font-size:16px}.btn{min-height:42px}.btn.small{min-height:36px}
  .toast{bottom:84px}
}
@media (prefers-reduced-motion:reduce){.toast{transition:none}}

/* Семья, номер дела, список */
.bh{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.bh h4{margin:0}
.cn{font-size:13px;color:var(--muted);font-weight:600}
.sp{flex:1}
.inl.ro{background:var(--bg);color:var(--muted);cursor:default}
select.inl{appearance:auto}
.item{display:flex;gap:10px;align-items:baseline}
.num{color:var(--muted);font-size:13px;min-width:34px;font-variant-numeric:tabular-nums}
#members .box{margin-top:12px}
.g2 .hint{min-height:1.2em}
.hlnk{border:0;background:none;padding:0;color:var(--accent,#1b6f86);text-decoration:underline;font:inherit;cursor:pointer}
.hlnk:hover{text-decoration:none}
.more-slot{line-height:20px}
.g2 .pcell.nm .hint:empty{display:none}
.hlnk.sm{font-size:12px;font-weight:500}
.hint .bad{color:var(--crit);font-weight:600}
.insbox{margin-top:14px}
.topf .insbox{grid-column:1/-1;margin-top:0}
.topf .insbox .g2{grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}
.topf .insbox .g2>label.insl{grid-column:auto}
.insbox label.insl{display:grid;grid-template-columns:minmax(0,1fr);column-gap:14px;row-gap:3px;align-items:center}
.insbox label.insl .hint{grid-column:1/-1}
.insbox label.insl .insn{min-width:0}
.insbox:empty{display:none}
.insh{margin:0 0 8px;font-size:14px}
.topf .insbox .insh{margin:0 0 3px;font:inherit;font-size:13px;font-weight:600;line-height:inherit}
.inl.chk{border-color:var(--warn);background:var(--warn-soft)}
.toast{white-space:normal;text-align:center}
.scanprev{margin:0 0 12px;padding:8px;border:1px dashed var(--line,#cfd3e3);border-radius:10px;background:#fff}
.scanprev .sph{display:flex;align-items:center;gap:10px;margin-bottom:8px;font-size:12px;color:var(--muted)}
.scanprev .sph span{flex:1}
.scanprev img{display:block;max-width:100%;max-height:320px;margin:0 auto;border-radius:6px;cursor:zoom-in}
#zoom{position:fixed;inset:0;z-index:60;background:rgba(15,18,30,.85);display:flex;align-items:center;justify-content:center;padding:16px;cursor:zoom-out}
#zoom[hidden]{display:none}
#zoom img{max-width:100%;max-height:100%;border-radius:6px}
.dbg{font-size:12px;color:var(--muted);margin:0 0 8px}
.newdbg{padding:0}
.dbg pre{white-space:pre-wrap;word-break:break-all;margin:4px 0 0;user-select:all}

/* Кнопка скана внутри блока создания клиента */
.newrow .scanbtn{width:100%;margin-bottom:10px}
.btn.scan{background:var(--scan);color:var(--scan-ink);border:0}
.btn.scan:disabled{opacity:.55}
.npv{margin:0 auto 10px}

/* Сетка карточки: 10 колонок. «Кол-во чел» и «Детей» — по одной колонке (крупные цифры), «Номер счёта» — четыре.
   У члена семьи этих двух полей нет, и «Номер счёта» встаёт на их место (сдвигается влево). Узкий экран — прежняя автосетка. */
.scroll{container-type:inline-size}
@container (min-width:760px){
  .g2{grid-template-columns:repeat(10,minmax(0,1fr))}
  .g2>label,.g2>.pcell{grid-column:span 2}
  .g2>label.full{grid-column:1/-1}
  .g2>label.insl{grid-column:span 4}
  .g2>label.cnt{grid-column:span 1}
  .g2>.accs{grid-column:span 4}
  .g2>label.brk{grid-column:1/span 2}
  .g2>label.tax{white-space:nowrap}
  .g2>label.tax .hint{white-space:normal}
  .topf .insbox{grid-column:span 6;align-self:start}
  .topf .insbox .g2{grid-template-columns:minmax(0,1fr)}
  /* первая колонка = ширина двух колонок сетки карточки, как у «Срок действия резиденции» */
  .insbox label.insl{grid-template-columns:calc((100% - 28px)/3) minmax(0,1fr)}
  .insbox label.insl>input{grid-column:1;grid-row:1}
  .insbox label.insl .insn{grid-column:2;grid-row:1}
  .insbox label.insl .hint{grid-column:1;grid-row:2}
}
@container (min-width:760px) and (max-width:1100px){
  .g2>label,.g2>.pcell.nm>label{font-size:12px;white-space:nowrap}
  .topf .insbox .insh{font-size:12px}
  .g2>label .hint{white-space:normal}
}
.pcell{display:flex;flex-direction:column;gap:3px;min-width:0}
.g2 .wa-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:20px}
.g2 .wa-chk{flex-direction:row;align-items:center;gap:5px;font-weight:500;font-size:12.5px;color:var(--muted);cursor:pointer}
.g2 .wa-chk input{width:auto;margin:0}
.wa-link{font-size:12.5px;font-weight:700;color:#1a8f4c;text-decoration:none}
.wa-link:hover{text-decoration:underline}
.inl.big{font-size:20px;font-weight:600;padding:4px 9px;line-height:1.3;-moz-appearance:textfield}
.inl.big::-webkit-outer-spin-button,.inl.big::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.g2>label.cnt{font-size:12px;white-space:nowrap}

/* Члены семьи: заголовок с именем над карточкой, кнопка удаления под ней */
.mwrap{margin-top:8px}
#members .box{margin-top:0}
.client-title.mt{margin:22px 0 10px}
.mdel{margin:-2px 0 18px}

/* Семья в списке слева — отдельный оттенок */
.item.fam{background:var(--tb-violet);box-shadow:inset 3px 0 0 var(--ta-violet);border-bottom-color:transparent}
.item.fam.flast{border-bottom-color:var(--line)}
.item.fam:hover{filter:brightness(.96)}
.item.fam.active{background:var(--sel);box-shadow:inset 3px 0 0 var(--accent);filter:none}

/* Окно подтверждения удаления */
.modal{position:fixed;inset:0;z-index:90;background:rgba(15,18,30,.55);display:grid;place-items:center;padding:16px}
.mbox{width:min(440px,100%);background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.25)}
.mbox h3{margin:0 0 8px;font-size:18px}
.mbox p{margin:0 0 18px;color:var(--ink);overflow-wrap:anywhere}
.mbtns{display:flex;justify-content:flex-end;gap:8px}
.btn.dangerfill{background:var(--crit);color:var(--accent-ink)}

/* Вкладка «Подачи в процессе» */
:root{--ok:#2f6b3f;--ok-soft:#e4efdc;--addr-bg:#f5e6cf;--addr-line:#e6ccaa}
@media (prefers-color-scheme: dark){:root{--ok:#8fcf8a;--ok-soft:#1f2e1c;--addr-bg:#2c241a;--addr-line:#4a3b2b}}
body[data-tab="apps"] .body{grid-template-columns:minmax(0,1fr)}
body[data-tab="apps"] .left,body[data-tab="apps"] .mnav{display:none}
.pane{flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 16px 0;min-width:0}
.apbar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding-bottom:10px}
.apq{width:300px}
.chk2{display:flex;align-items:center;gap:6px;font-size:13.5px;cursor:pointer;white-space:nowrap}
#apAll[hidden]{display:none}
.apsum{margin-left:auto;font-size:13.5px;color:var(--muted)}
.crit{color:var(--crit)}
.apwrap{flex:1;min-height:0;overflow:auto;border:1px solid var(--line);border-radius:10px;margin-bottom:12px;background:var(--surface)}
.aptbl{border-collapse:separate;border-spacing:0;width:100%;font-size:14px}
.aptbl th{position:sticky;top:0;z-index:3;background:var(--bg);text-align:left;font-weight:600;font-size:12.5px;color:var(--muted);padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
.aptbl td{padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:middle;background:var(--surface)}
.aptbl .num{text-align:right;white-space:nowrap}
.aptbl tr.row{cursor:pointer}
.aptbl tr.row:hover td{background:var(--sel)}
.aptbl tr.fam td{background:var(--tb-violet)}
.aptbl tr.fam:hover td{background:var(--sel)}
.aptbl .c-no{position:sticky;left:0;z-index:2;min-width:58px;color:var(--muted)}
.aptbl .c-nm{position:sticky;left:58px;z-index:2;min-width:180px;font-weight:600;box-shadow:1px 0 0 var(--line)}
.aptbl th.c-no,.aptbl th.c-nm{z-index:4}
.aptbl .cmt{min-width:180px;max-width:260px;color:var(--muted)}
.aptbl td.empty{padding:28px 14px;background:var(--surface)}
.aptbl .hint{display:block}
.due{font-weight:600}
.due.crit{color:var(--crit)}.due.warn{color:var(--warn)}
.debt{color:var(--crit);font-weight:600}
.bdg{display:inline-block;padding:3px 10px;border-radius:10px;font-size:12.5px;font-weight:600;line-height:1.4}
.bdg.ok{background:var(--ok-soft);color:var(--ok)}
.bdg.bad{background:var(--crit-soft);color:var(--crit)}
.bdg.warn{background:var(--warn-soft);color:var(--warn)}
.bdg.info{background:var(--accent-soft);color:var(--accent)}
.bdg.mute{background:var(--bg);color:var(--muted);border:1px solid var(--line)}
/* Нижняя панель подачи (создание новой подачи и действия с выбранной) */
.drawer{position:fixed;left:0;right:0;bottom:0;max-height:52vh;background:var(--surface);border-top:1px solid var(--line2);box-shadow:0 -8px 30px rgba(0,0,0,.18);z-index:55;display:flex;flex-direction:column}
.drawer[hidden]{display:none}
.drawer .dh{padding:10px 18px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.drawer .dt{font-size:17px;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
.drawer .db{flex:1;overflow-y:auto;padding:4px 18px 14px}
.drawer .db h4{margin:12px 0 6px;font-size:14px}
.drawer .df{padding:10px 18px;border-top:1px solid var(--line);display:flex;gap:8px;align-items:center}
.dcols{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:0 24px;align-items:start}
.dsec{min-width:0}
.dgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin-top:10px}
.dgrid.one{grid-template-columns:1fr}
.dgrid label,.drawer .db>label{display:flex;flex-direction:column;gap:3px;font-size:13px;font-weight:600;min-width:0}
.dgrid label.wide{grid-column:1/-1}
.rq{border:1px solid var(--line);border-radius:10px;padding:10px 12px 12px;margin-bottom:10px;background:var(--surface)}
.rqh{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.rdue{font-size:12.5px;color:var(--muted)}
.rdue.crit{color:var(--crit);font-weight:600}.rdue.warn{color:var(--warn);font-weight:600}
.drawer textarea.inl{resize:vertical;font-family:inherit}
/* Справочник: виды услуг и праздники (оформление как в прототипе) */
body[data-tab="dict"] .body{grid-template-columns:minmax(0,1fr)}
body[data-tab="dict"] .left,body[data-tab="dict"] .mnav{display:none}
.dictpane{padding:0}
#dictBody{flex:1;min-height:0;overflow-y:auto;padding:20px 24px}
.dictbar{flex:none}
.dh{margin:4px 0 4px;font-size:22px}
.dsub{margin:0 0 14px;color:var(--muted);font-size:14px}
.dseg{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
.dsb{background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:7px 14px;font-size:14px;cursor:pointer}
.dsb[aria-selected="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.dsb .dn{opacity:.7;font-size:12px;margin-left:4px}
.dcard{border:1px solid var(--line);border-radius:10px;padding:14px 16px;background:var(--surface);max-width:900px}
.dtools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px}
.dsortl{font-size:13px;color:var(--muted)}
.dnote{margin:0 0 10px;font-size:13px;color:var(--muted)}
.dempty{padding:14px 0;color:var(--muted)}
.drow{display:grid;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line)}
.drow.svc{grid-template-columns:68px minmax(160px,1fr) 90px 34px}
.dcard.wide{max-width:1500px}
.svcblock{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);column-gap:18px;align-items:start;border-top:1px solid var(--line);padding:4px 0}
.svcblock>.drow{border-top:0}
.svcblock.dheadb{border-top:0;padding:0}
.dpanel{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;padding:6px 0}
@media (max-width:1100px){.svcblock{grid-template-columns:minmax(0,1fr)}.svcblock.dheadb>.drow:last-child{display:none}}
.dcol{display:flex;flex-direction:column;gap:4px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:8px 10px}
.dcol h5{margin:0;font-size:13px}
.dcol.over{border-color:var(--accent);background:var(--accent-soft)}
.ditem{display:flex;gap:6px;align-items:center;align-self:stretch}
.ditem .inl{flex:1;min-width:0;padding-top:4px;padding-bottom:4px;font-size:13px}
.dgrip{cursor:grab;color:var(--muted);user-select:none}
.aptbl .docl{min-width:170px;max-width:260px;vertical-align:top}
.aptbl th.docl{text-align:center;vertical-align:middle}
.aptbl .doc{display:flex;gap:5px;align-items:flex-start;font-size:12px;line-height:1.3;padding:2px 4px;margin:1px 0;border-radius:5px;cursor:pointer}
.aptbl .doc input{margin:1px 0 0;flex:none}
.aptbl .doc.main{background:var(--crit-soft);color:var(--crit)}
.aptbl .doc.extra{background:var(--warn-soft);color:var(--warn)}
.aptbl .doc.got{color:var(--muted)}
.aptbl .docg{font-size:11.5px;font-weight:700;color:var(--crit);margin:2px 0 1px}
.aptbl .docg.extra{color:var(--warn)}
.aptbl .docok{font-size:12px;font-weight:600;color:var(--ok)}
.aptbl .docrow{display:flex;gap:2px;align-items:center}
.aptbl .docrow .doc{flex:1}
.aptbl .docadd{display:flex;flex-wrap:wrap;gap:0 10px}
.aptbl .docadd .lnadd{font-size:12px}
.aptbl .docadd .docnew{margin:2px 0 0;width:100%;font-size:12px;border-color:var(--line2);background:var(--surface)}
.aptbl .docgot summary{font-size:12px;color:var(--muted);cursor:pointer;margin-top:3px}
.drow.hol{grid-template-columns:130px minmax(160px,1fr) 150px 34px}
.drow.res{grid-template-columns:68px minmax(160px,1fr) 130px 80px 34px}
.drow.rt{grid-template-columns:minmax(180px,1fr) 150px 34px}
.cgrp{border-top:1px solid var(--line);padding:2px 0 6px;margin-top:6px}
.cgt{font-weight:700;font-size:14px;margin:6px 0 2px}
.dgh{margin:14px 0 6px;font-size:15px}
.drow.cn{grid-template-columns:44px minmax(160px,1fr)}
.cgrp .drow{border-top:0;padding:3px 0}
.drow.rt .cadd{justify-self:start}
.mdrow{display:grid;grid-template-columns:minmax(180px,1fr) minmax(240px,1.4fr);gap:8px;align-items:start;padding:8px 0;border-top:1px solid var(--line)}
.mdrow.dhead{font-size:12.5px;color:var(--muted);border-top:0;padding:0 0 4px}
.mph{display:flex;flex-direction:column;gap:4px;align-items:flex-start}
.mpl{display:flex;gap:6px;align-self:stretch}
.mpl .inl{flex:1;min-width:0}
.drow .cmrate{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.drow .cmrate .rt{width:72px;text-align:right}
.drow.dhead{font-size:12.5px;color:var(--muted);border-top:0;padding-top:0}
.drow.past{opacity:.6}
.drow .du{font-size:13px;color:var(--muted)}
.dmv{display:flex;gap:4px}
.ib{width:28px;height:28px;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:6px;cursor:pointer;font-size:14px;line-height:1}
.ib:disabled{opacity:.35;cursor:default}
.ib.del{color:var(--crit)}
@media (max-width:760px){
  .pane{padding:10px 8px 0}.apq{width:100%}.apsum{margin-left:0}
  .dgrid{grid-template-columns:1fr}
  #dictBody{padding:14px 12px}
  .drow.dhead{display:none}
  .drow.svc{grid-template-columns:auto minmax(0,1fr) 34px}.drow.svc .du{grid-column:1/-1}.drow.svc .del{grid-column:3;grid-row:1}
  .drow.hol{grid-template-columns:120px minmax(0,1fr) 34px}.drow.hol select{grid-column:1/3}.drow.hol .ib{grid-column:3;grid-row:1}
  .drow.res{grid-template-columns:auto minmax(0,1fr) 64px 34px}.drow.res .du{grid-column:1/-1}
  .mdrow{grid-template-columns:minmax(0,1fr)}.mdrow.dhead{display:none}
  .drow.rt{grid-template-columns:minmax(0,1fr) 150px 34px}
}

/* Вкладки в левом верхнем углу верхней панели: не смещаются при переходе между вкладками */
.top .tabs{padding:0;border:0;background:transparent;gap:4px;overflow-x:auto;flex:0 1 auto;min-width:0}
.top .tab{border:0;border-radius:8px;padding:8px 14px;top:0;font-size:15px}
.top .tab:hover{background:var(--sel)}
.top .tab[aria-selected="true"]{background:var(--accent-soft);color:var(--accent);font-weight:700;top:0}
.top .tab[hidden]{display:none}

/* Выбор клиента в новой подаче */
.drawer label.clq{display:flex;flex-direction:column;gap:3px;font-size:13px;font-weight:600;margin-top:10px}
.cbx{position:relative;display:block}
.cblist{position:absolute;left:0;right:0;top:calc(100% + 2px);z-index:8;max-height:260px;overflow-y:auto;background:var(--surface);border:1px solid var(--line2);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);font-weight:400}
.cbopt{padding:9px 12px;cursor:pointer;border-bottom:1px solid var(--line)}
.cbopt:last-child{border-bottom:0}
.cbopt.on,.cbopt:hover{background:var(--sel)}
.cbno{display:inline-block;min-width:38px;color:var(--muted);font-variant-numeric:tabular-nums}
.cbnone{padding:10px 12px;color:var(--muted);font-weight:400}

.aptbl td.dt{white-space:nowrap}

/* Компактная таблица: узкие колонки, переносы по словам, малые отступы */
.aptbl{font-size:13.5px}
.aptbl th{white-space:normal;line-height:1.25;padding:6px 7px;vertical-align:bottom}
.aptbl td{padding:5px 7px;line-height:1.3;overflow-wrap:break-word}
.aptbl .num{white-space:nowrap}
.aptbl .c-no{width:44px;min-width:44px;max-width:44px;padding-left:8px;padding-right:4px;white-space:nowrap;box-sizing:border-box}
.aptbl .c-nm{left:44px;min-width:112px;max-width:150px}
.aptbl .cmt{min-width:120px;max-width:200px}
.aptbl .bdg{font-size:12px;padding:2px 8px}
.aptbl td.rl{padding-top:5px;padding-bottom:5px;vertical-align:top}
.aptbl td.rl .ln{height:28px;min-height:28px}
.aptbl td.rl .ce.dt{height:26px}
.aptbl .svc{min-width:96px;max-width:150px}
.aptbl .exp{width:150px;min-width:150px;max-width:220px}
.aptbl td.exp .ce{font-size:12px;font-variant-numeric:tabular-nums;letter-spacing:0;display:block}
.aptbl td.exp .lnadd{font-size:12px}
.aptbl .stg{min-width:128px;max-width:170px}
.aptbl td.stg,.aptbl td.due-c,.aptbl td[data-col="debt"],.aptbl td[data-col="mdebt"]{cursor:pointer}
.aptbl td[data-col="debt"]>span,.aptbl td[data-col="mdebt"]>span{display:block;padding:0;line-height:1.3}
.aptbl .due-c{min-width:104px}
.ln{white-space:nowrap;line-height:1.6;min-height:1.6em}
.ln .hint{display:inline}
.ln-n{display:inline-block;min-width:1.5em;color:var(--muted);font-size:12px}
/* Редактирование прямо в таблице */
.aptbl .ce{background:transparent;border:1px solid transparent;border-radius:6px;padding:3px 5px;margin:0;min-width:0;width:100%;font:inherit;color:inherit;line-height:1.3;box-sizing:border-box}
.aptbl .ce:hover{border-color:var(--line2);background:var(--surface)}
.aptbl .ce:focus{border-color:var(--accent);background:var(--surface);outline:0;box-shadow:0 0 0 2px var(--accent-soft)}
.aptbl .ce.bad{border-color:var(--crit);background:var(--crit-soft)}
.aptbl .ce.sv{border-color:var(--ok);background:var(--ok-soft)}
/* текст в ячейке начинается там же, где заголовок колонки: сдвигаем поле на толщину рамки и внутреннего отступа */
.aptbl td .ce{margin-left:-6px;width:calc(100% + 6px)}
.aptbl .ce.dt{width:92px;padding-right:0;font-variant-numeric:tabular-nums}
.aptbl .ce.mn{width:calc(100% + 6px);margin-left:0;margin-right:-6px;text-align:right;font-variant-numeric:tabular-nums}
.aptbl td.num{padding-right:7px}
/* выпадающие списки в ячейках: выбранное значение показывается текстом с переносом по словам, сам список лежит сверху невидимым */
.selw{position:relative;display:block;min-height:26px}
.selw .selt{display:block;padding:3px 14px 3px 0;line-height:1.3;overflow-wrap:break-word;pointer-events:none}
.selw::after{content:"▾";position:absolute;right:0;top:3px;color:var(--muted);font-size:12px;pointer-events:none}
.aptbl td .selw select.ce{position:absolute;left:0;top:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.aptbl th.med,.aptbl td.med{width:96px;min-width:96px;max-width:120px}
.aptbl th.lft,.aptbl td.lft{text-align:left;white-space:nowrap}
.aptbl td.lft .ce.mn{text-align:left;margin-left:-6px;margin-right:0;width:calc(100% + 6px)}
.aptbl td.dt{padding-right:2px}
.aptbl select.ce{appearance:auto;padding:2px 2px}
.aptbl textarea.ce{resize:none;overflow:hidden;display:block;min-height:26px;font-family:inherit}
.aptbl .ln{display:flex;align-items:center;gap:2px;white-space:nowrap}
.aptbl .lnx{border:0;background:transparent;color:var(--muted);cursor:pointer;padding:0 4px;font-size:15px;line-height:1}
.aptbl .lnx:hover{color:var(--crit)}
.aptbl .lnadd{border:0;background:transparent;color:var(--accent);cursor:pointer;padding:2px 0;font-size:12.5px;font-weight:600}
.aptbl .lnadd:hover{text-decoration:underline}
.aptbl .nmb{border:0;background:transparent;font:inherit;font-weight:600;color:inherit;text-align:left;padding:0;cursor:pointer;overflow-wrap:break-word}
.aptbl .nmb:hover{color:var(--accent);text-decoration:underline}
.apmenu{position:fixed;z-index:70;min-width:190px;background:var(--surface);border:1px solid var(--line2);border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.18);padding:6px;display:flex;flex-direction:column;gap:2px}
.apmenu button{border:0;background:transparent;font:inherit;font-size:14px;font-weight:600;text-align:left;padding:9px 12px;border-radius:7px;cursor:pointer;color:var(--ink)}
.apmenu button:hover,.apmenu button:focus-visible{background:var(--sel);outline:0}
.apmenu button.danger{color:var(--crit)}
.aptbl tr.row{cursor:default}
.aptbl tr.row.on td{box-shadow:inset 0 2px 0 var(--accent),inset 0 -2px 0 var(--accent)}
.aptbl tr.flash td{animation:apflash 2.4s ease-out}
@keyframes apflash{0%,35%{background:var(--ok-soft)}100%{}}

@media (max-width:760px){.aptbl .c-nm{min-width:96px}}

/* Вертикальные границы между колонками */
.aptbl th,.aptbl td{border-right:1px solid var(--line)}
.aptbl th:last-child,.aptbl td:last-child{border-right:0}
.aptbl .c-nm{box-shadow:none}
.aptbl .lnk{width:92px;min-width:92px;max-width:92px;padding:4px 6px;text-align:left}
.aptbl .lnkb{border:0;background:none;padding:0;color:var(--accent,#1b6f86);text-decoration:underline;text-align:left;font:inherit;font-size:12px;line-height:1.25;cursor:pointer}
.aptbl .lnkb:hover{text-decoration:none}
.apbar .backb{white-space:nowrap}
.aptbl th{vertical-align:middle}
/* даты в таблице жирнее (кроме колонки «Срок ответа на дозапрос», она уже выделена) */
.aptbl .ce.dt{font-weight:600}
.aptbl .ce.dt::placeholder{font-weight:400}
/* подписи дат дозапроса в одну строку */
.rq .dgrid{grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)}
.inl.ro.debt{color:var(--crit);font-weight:600}
/* Деньги и Посредник — под одной парой колонок, комментарий под ними на их общую ширину */
.dpair{grid-column:span 2;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 24px;align-items:start;min-width:0}
.dpair .dcm{grid-column:1/-1}
@media (max-width:700px){.dpair{grid-column:auto;grid-template-columns:minmax(0,1fr)}}
.dcm label{display:block}
/* Услуга: свой текст + выбор из справочника */
.svcw{position:relative}
.svcw textarea.ce{padding-right:18px}
.svcw select.svcpick{position:absolute;right:0;top:0;width:20px;height:100%;margin:0;opacity:0;cursor:pointer}
.svcw::after{content:"▾";position:absolute;right:4px;top:3px;color:var(--muted);font-size:12px;pointer-events:none}
.dcm h4{margin:10px 0 6px}
.drawer .dcm textarea.inl{display:block;width:100%;height:50px;min-height:50px}
.rq .dgrid label{white-space:nowrap;font-size:12.5px}


.histbox{margin:0 0 14px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface)}
.histbox:empty{display:none}
.hhead{display:flex;align-items:center;justify-content:space-between;gap:10px}
.hhead h2{margin:0;font-size:16px}
.hchips{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
.hchip{background:var(--accent-soft);border-radius:999px;padding:2px 9px;font-size:12.5px}
.hopen{color:var(--accent);font-size:13px;font-weight:600;margin:4px 0}
.hempty{color:var(--muted);font-size:13.5px;padding:8px 0}
.hform{display:grid;gap:8px;margin:10px 0;padding:10px;border:1px dashed var(--line2);border-radius:8px}
.hform label{display:grid;gap:3px;font-size:13px;color:var(--muted)}
.hform input[type=text],.hform select,.hform textarea{font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line2);border-radius:6px;padding:6px 8px}
.hf1{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.hgroups{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px}
.hgroups fieldset{border:1px solid var(--line);border-radius:8px;margin:0;padding:6px 10px;display:grid;gap:2px}
.hgroups legend{font-weight:600;font-size:13px;padding:0 4px}
.hgroups fieldset label,.hform .hgroups label{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:8px;text-align:left;font-weight:400;line-height:1.3;padding:2px 0}
.hgroups input[type=checkbox]{flex:0 0 auto;width:16px;height:16px;margin:0;accent-color:var(--accent)}
.hbtns{display:flex;gap:8px}
.hent{border-top:1px solid var(--line);padding:8px 0;font-size:13.5px}
.hent.done{opacity:.7}
.hent header{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}
.hk{background:var(--sel);border-radius:4px;padding:0 6px;font-size:12px}
.hau{color:var(--muted);font-size:12.5px;margin-right:auto}
.hrow{margin-top:3px}
.hfu.over{color:#c0392b;font-weight:600}
/* Документы клиента: файлы в папке на компьютере */
.billbox:empty{display:none}
.topbox{margin:-6px 0 14px;padding:8px 12px 10px;border:1px solid var(--line);border-radius:10px;background:var(--sage-light);display:grid;gap:10px}
.billbox{font-size:13.5px;display:grid;gap:4px}
.topf{padding-top:2px}
/* Долг — справа вверху блока; на узком экране остаётся строкой под переводами */
@container (min-width:760px){
  .topbox{grid-template-columns:1fr auto;column-gap:24px;row-gap:4px}
  .topbox .billbox{display:contents}
  .topbox .billbox>*,.topbox>.apl{grid-column:1}
  .topbox .billbox>.debt,.topbox .billbox>:has(.debt){grid-column:2;grid-row:1 / span 3;align-self:start;justify-self:end;flex-direction:column;align-items:flex-end;text-align:right;gap:2px}
  .topbox .topf{grid-column:1 / -1;margin-top:6px}
}
.billbox:not(:empty)+.topf{border-top:1px solid var(--line);padding-top:10px}
.billbox .bl{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px}
.topbox>.apl{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px;font-size:13.5px}
.topbox>.apl .bk{min-width:70px;color:var(--muted,#6b7280);font-size:12.5px}
.topbox>.apl .lnkb{border:0;background:none;padding:0;color:var(--accent,#1b6f86);text-decoration:underline;font:inherit;cursor:pointer;font-weight:600}
.topbox>.apl .lnkb:hover{text-decoration:none}
.billbox .bk{min-width:70px;color:var(--muted,#6b7280);font-size:12.5px}
.billbox .lnkb{border:0;background:none;padding:0;color:var(--accent,#1b6f86);text-decoration:underline;font:inherit;cursor:pointer;font-weight: 600;}
.billbox .lnkb:hover{text-decoration:none}
.billbox .bz{color:var(--muted,#6b7280);font-size:12.5px}
.billbox .debt .dn{font-weight:400;color:var(--ink)}
.docs{margin-top:14px;padding:10px 0 0;border-top:1px dashed var(--line2);border-radius:8px}
.docs.dx-over{outline:2px dashed var(--accent);outline-offset:4px;background:var(--accent-soft)}
.dx-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.dx-h b{font-size:14px}
.dx-f{font-size:13px;color:var(--muted);margin-bottom:8px;overflow-wrap:anywhere}
.dx-f b{color:var(--ink);font-weight:600}
.dx-n{margin:4px 0 0;font-size:12.5px;color:var(--muted)}
.dx-bad{color:var(--crit);font-weight:600}
.dx-list{border:1px solid var(--line);border-radius:8px;background:var(--surface);margin-bottom:6px}
.dx-row{display:flex;align-items:center;gap:10px;padding:6px 10px;border-bottom:1px solid var(--line)}
.dx-row:last-child{border-bottom:0}
.dx-fn{flex:1;min-width:0;overflow-wrap:anywhere}
.dx-fs{color:var(--muted);font-size:12.5px;white-space:nowrap}
.scanprev .sph .btn{flex:none}
.dx-st{border-style:dashed}
.dx-in{flex:1;min-width:0;padding:4px 8px}

/* Вкладки «Услуги» и «Нотариальные переводы» */
body[data-tab="svc"] .body,body[data-tab="not"] .body{grid-template-columns:minmax(0,1fr)}
body[data-tab="svc"] .left,body[data-tab="svc"] .mnav,body[data-tab="not"] .left,body[data-tab="not"] .mnav{display:none}
.aptbl th.ac,.aptbl th.qc{white-space:normal;min-width:104px;max-width:140px;vertical-align:bottom}
.aptbl th.qc{min-width:130px}
.aptbl td.qc{white-space:nowrap}
.aptbl td.qc .ce.q{display:inline-block;width:46px;margin-right:2px;text-align:center}
.aptbl td.qc .ce.mn{display:inline-block;width:68px;margin-left:0;margin-right:0}
.aptbl td.ac .ce.mn{min-width:64px}
.aptbl .ce.auto{color:var(--muted)}
.aptbl td.ro{font-variant-numeric:tabular-nums;white-space:nowrap}
.aptbl td.tot{font-weight:600}
.aptbl th.exl,.aptbl td.exl{min-width:330px}
.aptbl td.exl .ce.mn{width:72px;margin-right:0}
.aptbl td.exl .ce.nt{width:120px;margin-left:0}
.aptbl td.exl .ce.dt{margin-left:0}
.owe{color:var(--accent);font-weight:600}
/* шапка колонок как в Excel: название, код, цена */
.aptbl thead th{border-right:1px solid var(--line)}
.aptbl thead th.hadd{border-right:0}
.aptbl thead tr.hr1 th:last-child,.aptbl thead tr.hr2 th:last-child,.aptbl thead tr.hr3 th:last-child{border-right:1px solid var(--line)}
.aptbl thead th.hc{padding:2px 4px;vertical-align:top;text-align:left}
.aptbl th .ce.hd{background:transparent;border:1px solid transparent;font:inherit;font-weight:600;color:inherit;margin:0;width:100%;min-width:64px;padding:2px 4px;box-sizing:border-box;resize:none;overflow:hidden;display:block;overflow-wrap:normal;word-break:normal;hyphens:manual}
.aptbl th .ce.hd.sm{font-weight:500;min-width:56px}
.aptbl th .ce.hd:hover{border-color:var(--line2);background:var(--surface)}
.aptbl th .ce.hd:focus{border-color:var(--accent);background:var(--surface);outline:0}
.aptbl th .hv{display:block;padding:2px 4px;font-weight:500;white-space:normal}
.aptbl th.hl{font-weight:500;font-size:12px;color:var(--muted)}
.aptbl th.hc{position:sticky;position:-webkit-sticky}
.aptbl th.hc .hdel{position:absolute;top:0;right:1px;border:0;background:transparent;color:var(--muted);cursor:pointer;font-size:14px;line-height:1;padding:1px 3px;opacity:0}
.aptbl th.hc:hover .hdel{opacity:1}.aptbl th.hc .hdel:hover{color:var(--crit)}
.aptbl th.hadd{background:var(--bg);vertical-align:middle}
.fltwrap{position:relative;display:inline-block}
.fltpop{position:absolute;z-index:40;top:calc(100% + 6px);left:0;width:340px;max-width:92vw;background:var(--surface);border:1px solid var(--line2);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.14);padding:10px}
.fltpop[hidden]{display:none}
.fltpop .inl{width:100%;box-sizing:border-box}
.fltact{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.fltlist{max-height:46vh;overflow:auto;border-top:1px solid var(--line);padding-top:4px}
.fltrow{display:flex;align-items:center;gap:8px;padding:5px 4px;border-radius:6px;cursor:pointer;font-size:14px}
.fltrow:hover{background:var(--bg)}
.fltrow .fn{flex:1;min-width:0}.fltrow .fn i{font-style:normal;color:var(--muted);font-size:12px;margin-left:4px}
.fltrow .fc{color:var(--muted);font-size:12px;min-width:20px;text-align:right}
.aptbl th .hdrag{display:block;cursor:grab;color:var(--muted);font-size:13px;line-height:10px;height:12px;text-align:center;letter-spacing:1px;user-select:none;margin:0 0 1px;border-radius:4px}
.aptbl th .hdrag:hover{background:var(--surface);color:inherit}
.aptbl th .hdrag:active{cursor:grabbing}
.aptbl th.dragging{opacity:.45}
.aptbl th.dropL{box-shadow:inset 3px 0 0 var(--accent)}
.aptbl th.dropR{box-shadow:inset -3px 0 0 var(--accent)}
.fltrow.fam{padding-left:22px}
.fltrow .cn{font-style:normal;color:var(--muted);font-size:12px;display:inline-block;min-width:30px}
.clifld{flex:1 1 280px;max-width:420px}
.clifld .inl{width:100%;box-sizing:border-box}
.clifld .inl.has::placeholder{color:var(--accent);opacity:1;font-weight:600}
.clifld .fltpop{width:100%;min-width:300px}

/* одинаковая ширина колонок с суммами, видимые поля количества, ссылка в шапке */
.aptbl th.eq,.aptbl td.eq{width:116px;min-width:116px;max-width:116px;box-sizing:border-box}
.aptbl th.nw{white-space:normal;font-size:12px}
.aptbl td.qc .ce.q{width:38px;margin-right:2px}
.aptbl td.qc .ce.mn{width:54px}
.aptbl .lnk{width:80px;min-width:80px;max-width:80px}
.aptbl th.exl,.aptbl td.exl{min-width:320px}
.aptbl td.qc .ce.q{border-color:var(--line2);background:var(--surface)}
.aptbl td.qc .ce.q::placeholder{font-size:11px;color:var(--muted);opacity:.8}
.aptbl th.hadd .btn{white-space:nowrap}
.aptbl th .hlink{display:block;padding:2px 4px;font-weight:600;color:var(--accent);text-decoration:underline;cursor:pointer;white-space:normal}
.aptbl th .hlink:hover{text-decoration:none}
.aptbl th.nth{vertical-align:top}

/* Вкладки «Услуги» и «Нотариальные переводы»: колонка № шире, чтобы помещались номера вида 108.01 */
body[data-tab="svc"] .aptbl .c-no,body[data-tab="not"] .aptbl .c-no{width:66px;min-width:66px;max-width:66px;padding-left:8px;padding-right:6px}
body[data-tab="svc"] .aptbl .c-nm,body[data-tab="not"] .aptbl .c-nm{left:66px}
/* подпись количества в шапке: на две строки */
.aptbl th .ce.hd.sm{overflow-wrap:break-word;word-break:normal}
.aptbl th.hl{white-space:normal;line-height:1.25;overflow-wrap:normal}
/* «Доплаты и возвраты»: вертикальные линии по краям колонки, поля ввода выделены рамкой */
.aptbl th.exl,.aptbl td.exl{border-left:1px solid var(--line2);border-right:1px solid var(--line2)}
.aptbl td.exl .ln .ce{border-color:var(--line2);background:var(--surface)}
.aptbl td.exl .ln .ce::placeholder{color:var(--muted);font-weight:400;opacity:.75}
.aptbl td.exl .ln{gap:4px}

/* Услуги / Нотариальные переводы: меньше отступов слева и справа, семьи выделены оттенком */
body[data-tab="svc"] .aptbl th,body[data-tab="not"] .aptbl th{padding-left:4px;padding-right:4px}
body[data-tab="svc"] .aptbl td,body[data-tab="not"] .aptbl td{padding-left:3px;padding-right:3px}
body[data-tab="svc"] .aptbl thead th.hc,body[data-tab="not"] .aptbl thead th.hc{padding-left:2px;padding-right:2px}
body[data-tab="svc"] .aptbl .c-no,body[data-tab="not"] .aptbl .c-no{width:56px;min-width:56px;max-width:56px;padding-left:6px;padding-right:2px}
body[data-tab="svc"] .aptbl .c-nm,body[data-tab="not"] .aptbl .c-nm{left:56px;min-width:100px}
body[data-tab="svc"] .aptbl .lnk,body[data-tab="not"] .aptbl .lnk{width:76px;min-width:76px;max-width:76px;padding-left:4px;padding-right:2px}
body[data-tab="svc"] .aptbl th.eq,body[data-tab="svc"] .aptbl td.eq,body[data-tab="not"] .aptbl th.eq,body[data-tab="not"] .aptbl td.eq{width:104px;min-width:104px;max-width:104px}
body[data-tab="svc"] .aptbl th.exl,body[data-tab="svc"] .aptbl td.exl{min-width:310px}
.aptbl tr.row.fam:hover td{background:var(--sel)}
/* «Подачи в процессе»: все колонки сразу, плотнее */
body[data-tab="apps"] .aptbl th{padding:7px 5px;white-space:normal;line-height:1.25}
body[data-tab="apps"] .aptbl td{padding:5px 5px}
body[data-tab="apps"] .aptbl .c-no{min-width:44px}
body[data-tab="apps"] .aptbl .c-nm{left:44px;min-width:130px;max-width:170px}
body[data-tab="apps"] .aptbl .exp{width:150px;min-width:150px;max-width:150px}
body[data-tab="apps"] .aptbl .stg{min-width:100px;max-width:130px}
body[data-tab="apps"] .aptbl td.resc,body[data-tab="apps"] .aptbl th.resc{width:68px;min-width:68px;max-width:68px}
body[data-tab="apps"] .aptbl .due-c{min-width:92px}
body[data-tab="apps"] .aptbl .cmt{min-width:110px;max-width:220px}
body[data-tab="apps"] .aptbl .ce.dt{width:84px;font-size:13px;padding-left:3px;padding-right:2px}
body[data-tab="apps"] .aptbl .ce.dt::placeholder{font-size:11px;letter-spacing:-.2px}
body[data-tab="apps"] .aptbl .svc{min-width:90px;max-width:130px}
body[data-tab="apps"] .aptbl td.rl .ln-n{margin-right:2px}
body[data-tab="apps"] .aptbl .bdg{padding:2px 7px;font-size:12px}
.aptbl tr.newrow td{background:var(--accent-soft)}
.aptbl .ce.newcli{border-color:var(--line2);background:var(--surface);font-weight:400}
.aptbl .ce.newcli.need{border-color:var(--accent)}
/* «Получен результат»: жёлтая строка, у членов семьи — соседний, чуть более тёплый жёлтый */
.aptbl tr.row.res td{background:var(--tb-res)}
.aptbl tr.row.res.fam td{background:var(--tb-resf)}
.aptbl tr.row.res td.c-no{box-shadow:inset 3px 0 0 var(--ta-res)}
.aptbl tr.row.res:hover td{background:var(--sel)}
.aptbl td.resc,.aptbl th.resc,.aptbl td.vatc,.aptbl th.vatc{text-align:center;width:74px;min-width:74px;max-width:74px}
.resck{display:inline-flex;align-items:center;justify-content:center;padding:4px;cursor:pointer}
.aptbl .resck input.ce{width:18px;height:18px;min-width:18px;margin:0;padding:0;cursor:pointer;accent-color:var(--ta-res)}
.ivaln{display:flex;align-items:center;gap:4px;margin-top:2px;font-size:11.5px;color:var(--muted);white-space:nowrap}
.ivaln.off{display:none}
.ivack{display:inline-flex;align-items:center;gap:3px;cursor:pointer}
.ivack input{width:13px;height:13px;margin:0;cursor:pointer;accent-color:var(--accent)}
.ivax{font-variant-numeric:tabular-nums}
.sum2{display:inline-flex;flex-direction:column;vertical-align:top;line-height:1.35}
/* сводка: «Услуги · получено · клиенты должны» в одну строку, всё выровнено по верхнему краю */
.stat{white-space:nowrap;line-height:1.35}
.stat .sum2,.stat .vatn{white-space:nowrap}
.vatn{display:block;font-size:11.5px;color:var(--muted);font-weight:400;white-space:normal;overflow-wrap:anywhere;line-height:1.3}
.resd{margin-top:8px}

/* поля ввода выровнены по новым (меньшим) отступам ячеек */
body[data-tab="svc"] .aptbl td .ce,body[data-tab="not"] .aptbl td .ce{margin-left:-3px;width:calc(100% + 3px)}
body[data-tab="svc"] .aptbl td.lft .ce.mn,body[data-tab="not"] .aptbl td.lft .ce.mn{margin-left:-3px;margin-right:0;width:calc(100% + 3px)}
body[data-tab="svc"] .aptbl td.qc .ce.q,body[data-tab="not"] .aptbl td.qc .ce.q{width:38px;margin-left:-3px;margin-right:2px}
body[data-tab="svc"] .aptbl td.qc .ce.mn,body[data-tab="not"] .aptbl td.qc .ce.mn{width:54px;margin-left:0}
body[data-tab="svc"] .aptbl td.exl .ce{margin-left:0}
body[data-tab="svc"] .aptbl td.exl .ce.mn{width:72px;margin-right:0}
body[data-tab="svc"] .aptbl td.exl .ce.nt{width:120px}
body[data-tab="svc"] .aptbl td.exl .ce.dt{width:92px}

/* автоподстановка «Услуга» */
.svcac{position:fixed;z-index:80;max-height:240px;overflow-y:auto;background:var(--surface);border:1px solid var(--line2);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:13.5px}
.svcac>div{padding:7px 10px;cursor:pointer;border-bottom:1px solid var(--line);line-height:1.3}
.svcac>div:last-child{border-bottom:0}
.svcac>div.on,.svcac>div:hover{background:var(--sel)}

/* Вкладка «Комиссии компаний» */
body[data-tab="acc"] .body,body[data-tab="todo"] .body{grid-template-columns:minmax(0,1fr)}
body[data-tab="acc"] .left,body[data-tab="acc"] .mnav,body[data-tab="todo"] .left,body[data-tab="todo"] .mnav{display:none}
body[data-tab="com"] .body{grid-template-columns:minmax(0,1fr)}
body[data-tab="com"] .left,body[data-tab="com"] .mnav{display:none}
.cmsel{width:auto}
.cmtbl td.cmco{width:136px;min-width:136px;max-width:136px}
.cmtbl .ce.dt{width:100px}
.cmtbl th,.cmtbl td{padding-left:6px;padding-right:6px}
.aptbl td.cmno{white-space:nowrap;color:var(--muted)}
.cmtbl td.cmpr{width:104px;min-width:104px}
.cmtbl td.cmcn{width:58px;min-width:58px;max-width:58px}
.aptbl .cmcn input{width:calc(100% + 6px)}
.aptbl .cmcl input{min-width:170px}
.aptbl .cmad input{min-width:110px}
.aptbl td.cmad textarea.ce{min-width:140px;height:46px;line-height:1.3;overflow-y:auto}
.aptbl .cmbs input{min-width:84px}
.aptbl.cmtbl td .ce.mn{text-align:left;margin-left:-6px;margin-right:0}
.cmtbl td.cmiv{width:78px;min-width:78px}
.aptbl .cmiv input{min-width:0}
.aptbl td.cmst{min-width:92px}
.cmrate{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.aptbl td .cmrate .ce.rt{width:52px;margin:0;text-align:right;border-color:var(--line2)}
.cmunit{border:0;border-radius:6px;background:var(--accent-soft);color:var(--accent);font-size:12px;font-weight:600;padding:2px 7px;min-width:26px}
button.cmunit{cursor:pointer}
.cmrate.fix .cmunit{background:var(--warn-soft);color:var(--warn)}
/* Вкладка «Комиссии посредникам» (остальное оформление общее с «Комиссиями») */
body[data-tab="med"] .body{grid-template-columns:minmax(0,1fr)}
body[data-tab="med"] .left,body[data-tab="med"] .mnav{display:none}
.aptbl th .hflt{width:100%;min-width:90px;margin-top:4px;padding:3px 6px;font-size:12.5px;font-weight:400}
.aptbl .mdmd select{min-width:185px}
.aptbl .mdpc input{min-width:44px}
.mdadd{display:flex;gap:8px;align-items:center}
.mdadd .inl{width:260px}
.cblist.cbfloat{position:fixed;right:auto;z-index:70;font-size:14px}
/* ---------- права доступа (acl.js, access.js) ---------- */
body.no-clients .left,body.no-clients #mList{display:none}
body.no-clients .body{grid-template-columns:minmax(0,1fr)}
.who{white-space:nowrap}
.rohint{color:var(--muted);font-size:13px;margin-right:auto}
.tail{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.acl-ro,#main [data-box] .inl:disabled,#main .topf .inl:disabled{opacity:1;color:var(--ink);background:var(--bg);cursor:default}
.acbadge{display:inline-block;min-width:18px;padding:0 5px;margin-left:6px;border-radius:999px;background:var(--crit);color:#fff;font-size:11.5px;line-height:18px;text-align:center;font-weight:700}
.accpane{overflow:auto;padding-bottom:24px}
.acwrap{overflow:auto;border:1px solid var(--line);border-radius:10px;margin-bottom:14px}
.actbl{border-collapse:collapse;width:100%;font-size:14px}
.actbl th,.actbl td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
.actbl th{background:var(--bg);font-weight:600;font-size:13px;white-space:nowrap}
.actbl td.c,.actbl th.c{text-align:center}
.actbl .acts{white-space:nowrap;display:flex;gap:6px}
.passout{font:600 20px/1.3 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em;padding:10px 12px;border:1px dashed var(--line);border-radius:8px;background:var(--bg);user-select:all;word-break:break-all}
.actbl tr.acdone{opacity:.65}
.actbl .inl{min-width:120px}
.acm{max-width:720px;margin:8px 0}
.acm th:not(:first-child),.acm td:not(:first-child){text-align:center;width:110px}
.acm input[type=checkbox],.accat input[type=checkbox],.actbl td.c input{width:18px;height:18px;accent-color:var(--accent)}
.mut{color:var(--muted);font-size:12.5px}
.ach{margin:18px 0 8px;font-size:16px}
.acnew{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;align-items:end;max-width:1000px}
.acnew label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}
.acpw{display:flex;gap:6px}
.acrole{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:14px;background:var(--surface)}
.acrh{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.acrh .sp{flex:1}
.acrn{max-width:280px;font-weight:600}
.accats{display:flex;flex-direction:column;gap:6px;margin-top:6px}
.accat{display:flex;gap:8px;align-items:flex-start;cursor:pointer}
.accat span span{display:block}
.acbar{margin-bottom:10px}
.ackind{font-weight:600}.ackind.delete{color:var(--crit)}
.acnote{max-width:360px;white-space:pre-wrap}
.acans{margin-bottom:6px}
.acqb{display:flex;gap:6px}
.actbl .lnkb{border:0;background:none;padding:0;color:var(--accent);text-decoration:underline;font:inherit;cursor:pointer;text-align:left}
.reqk{display:flex;gap:18px;margin:4px 0 10px}
.grbox{width:min(520px,100%);max-height:92vh;overflow:auto}
.grh{margin:14px 0 6px;font-size:14px}
.grdur{display:flex;flex-wrap:wrap;gap:6px 16px;font-weight:400}
.gfwrap{display:grid;grid-template-columns:minmax(360px,520px) minmax(0,1fr);gap:20px;align-items:start}
.gfright .grh{margin-top:10px}
@media(max-width:1100px){.gfwrap{grid-template-columns:minmax(0,1fr)}}
/* ---------- задачи сотрудникам (tasks.js) ---------- */
.tkform{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:16px 0;background:var(--surface)}
.tkform .ach{margin-top:0}
.tkform .tkgrid{display:flex;flex-wrap:wrap}
.tkform .tkgrid>.tkw,.tkform .tkgrid>.tkcl{flex:0 0 100%}
.tkform .tkgrid>label{flex:0 1 240px}
.tkform .tkdue{min-width:0}
.tkform .tkdue label.tktm{min-width:0;width:80px}
.tknew{margin-left:auto}
.tkgh{margin:10px 0 0;font-size:15px}
.tkgh:first-child{margin-top:0}
.tkform{scroll-margin-top:12px}
@media (min-width:1100px){
  .tk.tk2{display:grid;grid-template-columns:minmax(0,1fr) minmax(320px,38%);gap:20px;align-items:start}
  .tk2 .tkact{margin-top:0;justify-content:flex-end}
  .tk.tk2:not(.tkopen){grid-template-columns:minmax(0,1fr) auto}
}
.tkgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;align-items:end}
.tkgrid label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}
.tkgrid .tkw{grid-column:1/-1}
.tkgrid .tkchk{flex-direction:row;align-items:center;gap:8px}
.tkhrow{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:4px;font-size:13px;font-weight:600}
.tkgrid .tkhrow label{flex-direction:row}
.tkwt{display:flex;flex-direction:column}
.tkgrid .tkchk input{width:18px;height:18px;accent-color:var(--accent)}
.tkdue{grid-column:span 2;display:flex;flex-wrap:wrap;gap:8px 10px;align-items:flex-end}
.tkdue label{min-width:210px}
.tkpre{display:flex;flex-wrap:nowrap;gap:6px;white-space:nowrap;padding-bottom:2px}
.tkpre .btn{white-space:nowrap}
.tkbtns{justify-content:flex-start;margin-top:12px}
.tkbar{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin-bottom:12px;width:100%}
.tkbar .dseg{margin:0}
.tkwho{display:flex;flex:0 1 320px;gap:8px;align-items:center;font-size:13px;font-weight:600}
.tkwho .inl{flex:1;min-width:0}
.tklist{display:flex;flex-direction:column;gap:10px}
.tk{border:1px solid var(--line);border-left:4px solid var(--line2);border-radius:10px;padding:10px 14px;background:var(--surface)}
.tk-in_progress{border-left-color:var(--accent)}
.tk-review{border-left-color:var(--ta-violet)}
.tk-done{border-left-color:var(--ok);opacity:.8}
.tk-cancelled{opacity:.6}
.tk-over{border-left-color:var(--crit)}
.tkh{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.tkt{font-size:15.5px;overflow-wrap:anywhere;white-space:pre-wrap}
.tkst{font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--bg);border:1px solid var(--line2);white-space:nowrap}
.tkst.st-in_progress{background:var(--accent-soft);border-color:var(--accent)}
.tkst.st-review{background:var(--tb-violet);border-color:var(--ta-violet)}
.tkst.st-done{background:var(--ok-soft);border-color:var(--ok)}
.tkst.st-hi{background:var(--crit);color:#fff;border-color:var(--crit)}
.tkm{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:6px;font-size:13.5px}
.tkrel{font-weight:600;margin-left:4px}.tkrel.over{color:var(--crit)}.tkrel.soon{color:var(--warn)}
.tknote,.tkres{margin:8px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px}
.tknote{background:var(--warn-soft);border-radius:8px;padding:6px 10px}
.tkres{background:var(--bg);border-radius:8px;padding:6px 10px}
.tkact{margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start}
.tkcm{flex:1 1 260px;min-height:34px;resize:vertical}
.tkbtn{display:flex;flex-wrap:wrap;gap:6px}
.tk .lnkb,.tkjump{border:0;background:none;padding:0;color:var(--accent);text-decoration:underline;font:inherit;cursor:pointer;text-align:left}
.tkgrant{margin-top:8px;background:var(--warn-soft);border:1px solid var(--line2);border-radius:8px;padding:8px 10px;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;font-size:13.5px}
.tkcl{grid-column:1/-1}
.tkgrid label.gfi{flex-direction:row;align-items:center;gap:8px;font-weight:400;font-size:14px}
.tkgrid label.gfi input{width:16px;height:16px;flex:none;accent-color:var(--accent)}
.tkcl .gflist{max-height:240px}
.tkcll{font-size:13px}
.tkjump{font-size:12.5px;margin-left:8px}
.tkcls{display:inline}
.tkhist{margin-top:8px;font-size:13px}
.tkhist summary{cursor:pointer;color:var(--muted)}
.tkhist ul{margin:6px 0 0;padding-left:18px}

.tools .btn.on{background:#ffe3cf;border-color:var(--acc,#d9631e);color:#c4511a}
.gfm{border:1px solid var(--line,#ddd);border-radius:10px;padding:12px 14px;margin:10px 0 16px}
.gfg{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:flex-start}
.gfg select.inl{width:auto;min-width:220px;max-width:100%}
.gfbar{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0}
.gfbar input.inl{width:auto;flex:1 1 200px}
.gflist{max-height:260px;overflow:auto;border:1px solid var(--line,#ddd);border-radius:8px;padding:4px 8px}
.gfi.gfs{padding-left:24px}
.gfn{font-weight:600;color:var(--mut,#8a7a68);min-width:34px}
.gfi{display:flex;gap:8px;align-items:flex-start;padding:3px 0;font-weight:400;cursor:pointer}
.gfgo{display:flex;gap:14px;align-items:center;justify-content:space-between;margin-top:10px}
.grd{display:flex;gap:6px;align-items:center;font-weight:400;cursor:pointer}
#grNote{resize:vertical;min-height:3.2em}
.grbanner{margin:0 0 12px;padding:10px 14px;border:1px solid var(--accent);border-left-width:4px;border-radius:10px;background:var(--surface)}
.grbt{font-weight:600}
.grbn{margin-top:4px;white-space:pre-wrap;overflow-wrap:anywhere}
.acbar{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;margin:10px 0 12px}
.acbar select.inl{width:auto;min-width:180px;max-width:100%}
.rvs{margin:16px 0 22px}
.rvs>h3{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:0 0 8px;font-size:17px}
.rvd{margin:0 0 14px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface)}
.rvd>h4{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin:0 0 8px;font-size:14px}
.rvbulk{display:inline-flex;gap:6px;margin-left:auto}
.rvcase{margin:8px 0 0;padding-top:8px;border-top:1px dashed var(--line)}
.rvch{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-bottom:6px}
.rvc{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:6px 0}
.rvct{min-width:0;overflow-wrap:anywhere}
.rvv{margin-top:2px}
.rvold{text-decoration:line-through;color:var(--muted)}
.rvadd{color:#1f7a3d}.rvdel{color:var(--crit)}
.rvb{display:flex;gap:6px;flex:none;margin-left:auto}
.rvtime{flex:none;width:44px;font-size:13px}
.rvct{flex:1}
.rvc+.rvc{border-top:1px solid var(--line)}
.rvcl{border:0;background:none;padding:0;font:inherit;font-weight:700;color:var(--ink);text-decoration:underline;text-decoration-color:var(--line2);cursor:pointer}
.rvcl:hover{color:var(--accent)}
.rvhelp{margin:0 0 8px;font-size:13px}
.rvhelp summary{cursor:pointer;color:var(--muted)}
@media (max-width:600px){.rvc{flex-wrap:wrap}}
.grwarn{color:var(--crit);margin:-6px 0 12px}
.acscope{margin-top:10px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.reql{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;margin-bottom:14px}

/* «Услуги»: блок на клиента — строка клиента, услуги, добавление, история оплат */
.cards{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:10px;font-size:14px}
.ccard{background:var(--surface);border:1px solid var(--line2);border-radius:12px;overflow:hidden}
.ccard .chead{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:9px 12px;background:var(--bg);border-bottom:1px solid var(--line2)}
.ccard.fam{background:var(--tb-violet);box-shadow:inset 3px 0 0 var(--ta-violet);border-color:var(--ta-violet)}
.ccard.fam .chead{background:var(--tb-violet);box-shadow:inset 3px 0 0 var(--ta-violet)}
.ccard.res .chead{background:var(--tb-res);box-shadow:inset 3px 0 0 var(--ta-res)}
.ccard.res.fam .chead{background:var(--tb-resf)}
.ccard:not(.fam):not(.res) .chead{box-shadow:inset 3px 0 0 var(--accent)}
.ccard .chead{cursor:pointer;border-bottom:0}
.ccard .chead+.csec{border-top:1px solid var(--line2)}
.ccard .ctgl{border:0;background:none;padding:0;width:14px;font:inherit;color:var(--muted);cursor:pointer}
.ccard .cno{color:var(--muted);font-variant-numeric:tabular-nums}
.ccard .cnm{font-weight:700;font-size:15.5px}
.ccard .resck{gap:5px;font-size:12.5px;color:var(--muted)}
.ccard .resck input{width:16px;height:16px;margin:0;accent-color:var(--ta-res)}
.ccard .chead{display:grid;grid-template-columns:14px 52px minmax(0,1.2fr) minmax(0,3.8fr) 170px;gap:0 8px;padding-top:0;padding-bottom:0;align-items:center}
.ccard .chead>.cnm{padding:10px 0;overflow-wrap:anywhere}
.ccard .ctot{align-self:stretch;display:grid;grid-template-columns:minmax(0,.8fr) repeat(3,minmax(0,1fr));font-variant-numeric:tabular-nums}
.ccard .ctot>span{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;border-left:1px solid var(--line2);min-width:0}
.ccard .ctot>.t-iva{justify-content:flex-end;color:var(--muted);font-size:12px;border-left:0}
.ccard .csec:not(.pays){background:var(--surface)}
.ccard .ctot>.t-svc b{background:var(--bg);border:1px solid var(--line2);border-radius:6px;padding:2px 8px}
.ccard .ctot>.t-paid b{background:var(--ok-soft);border:1px solid var(--ok);border-radius:6px;padding:2px 8px;color:var(--ok)}
.ccard .ctot>.paidok{justify-content:flex-start}
.ccard .chead>.resck{align-self:stretch;justify-content:flex-start;border-left:1px solid var(--line2);padding:0 0 0 12px}
@media (min-width:761px) and (max-width:1300px){.ccard .ctot{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:1fr auto}.ccard .ctot>span{grid-row:1 / span 2;flex-wrap:wrap}.ccard .ctot>.t-svc{grid-column:1;grid-row:1}.ccard .ctot>.t-iva{grid-column:1;grid-row:2;border-left:1px solid var(--line2);padding-top:0}.ccard .ctot>.t-iva:empty{padding:0}.ccard .ctot>.t-paid{grid-column:2}.ccard .ctot>.t-st{grid-column:3}}
.ccard .ctot>.debt b{background:var(--crit-soft);border:1px solid var(--crit);border-radius:6px;padding:2px 8px;color:var(--crit)}
.ccard .ctot>.owe b{background:var(--bg);border:1px solid var(--accent);border-radius:6px;padding:2px 8px;color:var(--accent)}
.ccard .debt b{color:var(--crit)}.ccard .paidok{color:var(--muted)}
.ccard .csec{padding:6px 12px 10px}
.ccard .csec+.csec{border-top:1px solid var(--line2)}
.ccard .cttl{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin:2px 0 4px}
.ccard .none{color:var(--muted);font-size:13px;padding:3px 0}
.sl{display:grid;grid-template-columns:minmax(0,1fr) 170px 110px 130px 130px;gap:8px;align-items:center;padding:3px 0;border-bottom:1px solid var(--line)}
.sl>.lnx{justify-self:start}
.sl i{font-style:normal;color:var(--muted);font-size:12px}
.sl-q,.sl-s,.sl-v,.pl-s{display:flex;align-items:center;gap:5px;min-width:0}
.sl-q small{color:var(--muted);font-size:11px;line-height:1.15}
.sl-s.ro{padding-left:6px}
.pl{display:grid;grid-template-columns:110px 120px 180px minmax(0,1fr) 130px;gap:8px;align-items:center;padding:3px 0;border-bottom:1px solid var(--line)}
.pl>.lnx{justify-self:start}
.sl.add,.pl.add{border-bottom:0;margin-top:5px}
.cards .ce{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:3px 6px;margin:0;width:100%;min-width:0;box-sizing:border-box;font:inherit;color:inherit}
.cards .ce[type=checkbox]{width:16px}
.cards .ce:focus{border-color:var(--accent);outline:0;box-shadow:0 0 0 2px var(--accent-soft)}
.cards .ce.bad{border-color:var(--crit);background:var(--crit-soft)}
.cards .add .inl{width:100%;min-width:0;margin:0;box-sizing:border-box;font-size:13.5px;padding:5px 7px}
.cards .add .btn{white-space:nowrap}
.cards .sl-q input{width:52px;flex:none}
.sl-n{min-width:0}
.sl.add .sl-n{display:grid;gap:4px}
.ntbtn{display:inline-block;padding:3px 10px;border:1px solid var(--line2);border-radius:6px;background:var(--surface);color:var(--accent);font-weight:600;font-size:13px;text-decoration:none}
.ntbtn:hover{background:var(--accent-soft)}
.ccard .csec.pays{background:#f3f8f2}
@media (prefers-color-scheme: dark){.ccard .csec.pays{background:#1b2419}}
.ccard .pays .cttl{color:var(--ok);font-weight:700}
.ccard .refhint{margin-left:10px;color:var(--muted);font-weight:400;text-transform:none;letter-spacing:0}
/* --- улучшенные поля ввода в карточках услуг и оплат --- */
.cards .ce,.cards .add .inl{height:34px;padding:0 10px;border-radius:8px;border:1px solid var(--line2);background:var(--surface);font-size:14px;transition:border-color .15s,box-shadow .15s,background .15s}
.cards .ce:hover,.cards .add .inl:hover{border-color:var(--accent)}
.cards .ce:focus,.cards .add .inl:focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft);outline:0}
.cards .ce::placeholder,.cards .add .inl::placeholder{color:var(--muted);opacity:.7}
.cards .ce.mn,.cards .add [data-d="amount"],.cards .add [data-d="psum"]{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.cards .ce.mn.neg{color:var(--crit);background:var(--crit-soft);border-color:var(--crit)}
.cards .ce.q,.cards .add [data-d="qty"]{text-align:center}
.cards .ce.dt,.cards .add [data-d="pdate"]{font-variant-numeric:tabular-nums}
.cards select.ce,.cards select.inl{appearance:none;-webkit-appearance:none;padding-right:30px;cursor:pointer;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%238a7a68' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center}
.cards .sl-s,.cards .pl-s{font-weight:600;color:var(--muted)}
.cards .sl-s .ce,.cards .pl-s .ce{color:var(--ink)}
.cards .sl-s .ce.neg,.cards .pl-s .ce.neg{color:var(--crit)}
.cards .sl{padding:5px 0}.cards .pl{padding:4px 0}
.cards .sl:not(.add):hover,.cards .pl:not(.add):not(.ph):hover{background:rgba(0,0,0,.025)}
.cards .sl-n{font-size:14px}
/* IVA — как переключатель-чип */
.cards .ivack{height:30px;padding:0 10px;border:1px solid var(--line2);border-radius:999px;background:var(--surface);font-size:12.5px;font-weight:600;color:var(--muted);gap:6px;transition:all .15s;user-select:none}
.cards .ivack:hover{border-color:var(--accent)}
.cards .ivack:has(input:checked){background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.cards .ivack input{width:14px;height:14px}
/* кнопка удаления */
.cards .lnx{width:30px;height:30px;border-radius:50%;border:1px solid transparent;background:transparent;color:var(--muted);font-size:18px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;transition:all .15s}
.cards .lnx:hover{background:var(--crit-soft);border-color:var(--crit);color:var(--crit)}
/* строки добавления — отдельная «форма» */
.cards .sl.add,.cards .pl.add{margin-top:10px;padding:10px;border:1.5px dashed var(--line2);border-radius:10px;background:var(--surface)}
.cards .sl.add:focus-within,.cards .pl.add:focus-within{border-style:solid;border-color:var(--accent)}
.cards .add .btn{height:34px;padding:0 16px;font-size:13.5px;border-radius:8px;box-shadow:0 1px 2px rgba(0,0,0,.15)}
.cards .pl.add .btn{background:var(--surface);color:var(--ok);border:2px solid var(--ok);font-weight:700;box-shadow:none}
.cards .pl.add .btn:hover{background:var(--ok-soft)}
/* заголовки колонок в истории оплат */
.pl.ph{border-bottom:0;padding:0 0 2px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ok);opacity:.8}
.pl.ph>span{padding-left:10px}.pl.ph>span.r{text-align:right;padding-right:26px}
@media (max-width:760px){.pl.ph{display:none}}
/* --- правки выравнивания --- */
.cards .cttl{font-size:13px;font-weight:700;letter-spacing:.05em}
.ccard .csec:not(.pays) .cttl{color:var(--accent)}
.cards .sl-n{font-size:16px}
.cards .sl-n i{font-size:13px}
.cards .ce,.cards .add .inl{font-size:15px}
.cards .ce[type=checkbox]{height:16px;padding:0;border-radius:3px}
.sl{grid-template-columns:minmax(0,1fr) 170px 110px 130px 150px}
.pl{grid-template-columns:110px 120px 180px minmax(0,1fr) 150px}
/* строки добавления: рамка выходит за поля, а поля внутри стоят в одних колонках с остальными строками */
.cards .sl.add,.cards .pl.add{margin-left:-11.5px;margin-right:-11.5px;padding:10px}
.cards .add [data-d="amount"],.cards .add [data-d="psum"]{text-align:right}
.cards .add [data-d="amount"]:placeholder-shown,.cards .add [data-d="psum"]:placeholder-shown{text-align:center}
.cards .add .btn{display:flex;align-items:center;justify-content:center;text-align:center;width:100%;padding:0 6px}
/* итог нотариальных переводов — как остальные суммы */
.cards .sl-s.ro{padding-left:0;min-height:34px}
.cards .sl-s.ro .rov{flex:1;text-align:right;padding:0 11px;color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums;font-size:15px}
.cards .ntbtn{display:inline-flex;align-items:center;height:34px;box-sizing:border-box}
/* итоги в шапке: узкие поля одной ширины, суммы выровнены по правому краю, разбивка IVA под суммой услуг */
.ccard .chead{grid-template-columns:14px 52px minmax(120px,1fr) minmax(0,840px) 138px}
.ccard .ctot>span{flex-wrap:nowrap;white-space:nowrap}
.ccard .ctot{grid-template-columns:repeat(3,minmax(0,1fr))}
.ccard .ctot>.t-svc{border-left:0}
.ccard .ctot>.t-svc b{background:color-mix(in srgb,var(--accent) 22%,var(--surface));border-color:color-mix(in srgb,var(--accent) 55%,var(--surface))}
.ccard .ctot .tv{display:flex;flex-direction:column;align-items:flex-end;gap:3px}
.ccard .ctot .tv small{font-size:11.5px;line-height:1;color:var(--muted);font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
.ccard .ctot>.t-svc:has(small){padding-top:6px;padding-bottom:6px}
.ccard .chead>.resck{display:flex;align-items:center;line-height:1.2;padding-left:10px}
.ccard .ctot.one{grid-template-columns:minmax(0,380px)}
.ccard .ctot.one>.t-svc{grid-row:auto}
.nbk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-top:10px}
.nbk>div{display:flex;flex-direction:column;justify-content:space-between;gap:3px;padding:6px 9px;border:1px solid var(--line2);border-radius:8px;background:var(--surface);min-width:0}
.nbk span{font-size:11.5px;line-height:1.2;color:var(--muted)}
.nbk b{font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.nbk .nbi{display:flex;align-items:center;gap:4px;font-size:13px;font-weight:600;color:var(--muted)}
.nbk .nbi .ce{height:28px;padding:0 6px;min-width:0}
.nbk .nbt{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--surface))}
.sl.nl{grid-template-columns:minmax(0,1fr) auto minmax(0,62%) 28px;gap:6px 10px;padding:6px 0}
.nbl{min-width:0}
.nbk.sm{grid-template-columns:repeat(7,minmax(0,1fr));margin-top:0;gap:4px}
.nbk.sm>div{padding:3px 6px;background:var(--bg);gap:1px}
.nbk.sm span{font-size:10.5px}
.nbk.sm b{font-size:12.5px}
.nbk.sm .nbi{font-size:12px}
.nbk.sm .nbi .ce{height:24px;padding:0 5px;font-size:13px}
@media (max-width:1100px){.sl.nl{grid-template-columns:minmax(0,1fr) auto 28px}.sl.nl .nbl{grid-column:1/-1;grid-row:2}.nbk.sm{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (max-width:760px){.sl.nl{grid-template-columns:minmax(0,1fr) 28px}.sl.nl .sl-q{grid-column:1/-1}.nbk.sm{grid-template-columns:repeat(2,minmax(0,1fr))}}
.nbtt{margin-top:12px}
@media (max-width:1300px){.nbk{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (max-width:760px){.nbk{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* разбивка переводов: 6 полей, названия в одну строку, цветом выделено, кто кому платит */
.sl.nl{grid-template-columns:minmax(0,1fr) auto minmax(0,78%) 28px}
.nbk,.nbk.sm{grid-template-columns:repeat(6,minmax(0,1fr))}
.nbk>div{padding:8px 10px;gap:5px;justify-content:center}
.nbk span{font-size:12px;font-weight:600;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nbk b{font-size:15px}
.nbk.sm>div{padding:5px 9px;gap:3px}
.nbk.sm span{font-size:11px}
.nbk.sm b{font-size:13.5px}
.nbk .nout{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 11%,var(--surface));box-shadow:inset 3px 0 0 var(--accent)}
.nbk .nget{border-color:var(--ok);background:var(--ok-soft);box-shadow:inset 3px 0 0 var(--ok)}
.nbk .nget span{color:var(--ok)}
.nbk .nget .ce{border-color:var(--ok);background:var(--surface);color:var(--ink)}
.nbk .nin .nbi{font-size:12.5px}
.ccard .ctot .tv small span{display:block;text-align:right}
@media (max-width:1300px){.nbk{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:1100px){.sl.nl{grid-template-columns:minmax(0,1fr) auto 28px}.nbk.sm{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:760px){.nbk,.nbk.sm{grid-template-columns:repeat(2,minmax(0,1fr))}.sl.nl{grid-template-columns:minmax(0,1fr) 28px}}
.sl.add.nl{grid-template-columns:minmax(0,1fr) auto minmax(0,78%) 28px}
@media (min-width:1101px){.sl.add.nl>.btn{grid-column:3;grid-row:2;justify-self:end}}
.sl.add.nl .sl-n{display:block}
.nbk.sm .nbi .ce::placeholder{font-weight:500}
@media (max-width:1100px){.sl.add.nl{grid-template-columns:minmax(0,1fr) auto auto}.sl.add.nl .nbl{grid-column:1/-1;grid-row:2}}
@media (max-width:760px){.sl.add.nl{grid-template-columns:minmax(0,1fr) auto}}
.cards textarea.ce{height:auto;min-height:34px;padding:6px 10px;resize:vertical;line-height:1.35}
@media (min-width:761px) and (max-width:1300px){.ccard .ctot{grid-template-columns:repeat(3,minmax(0,1fr))}.ccard .ctot>.t-svc{grid-row:1 / span 2}}
@media (max-width:760px){.ccard .ctot{grid-template-columns:minmax(0,1fr)}.ccard .chead{grid-template-columns:none}}
/* переводы: итоги в заголовке и ячейки строк — один дизайн и одна сетка колонок */
.ccard .chead.nh{grid-template-columns:14px 52px minmax(120px,1fr) minmax(0,78%) 28px;column-gap:10px}
.ccard .nbt{display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,.75fr) minmax(0,1fr) minmax(0,1fr) minmax(0,.98fr) minmax(0,1.1fr);padding:0;min-width:0}
.ccard .ctot.nbt{display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,.75fr) minmax(0,1fr) minmax(0,1fr) minmax(0,.98fr) minmax(0,1.1fr);padding:0}
.ccard .nbt>span{display:flex;justify-content:space-between;align-items:center;gap:4px;padding:8px 8px;border-left:1px solid var(--line2);min-width:0;font-variant-numeric:tabular-nums}
.ccard .nbt>span:first-child{border-left:0}
.ccard .nbt>span>span:first-child{white-space:nowrap;line-height:1.15;font-size:12px;min-width:0;flex:1 1 auto}
/* промежуточные суммы — просто текст; плашка только у итога «Клиент платит нам» */
.ccard .nbt>span>b{white-space:nowrap;border:1px solid transparent;border-radius:6px;padding:2px 6px;font-size:13.5px;flex:none}
.ccard .nbt>.t-get>b{background:var(--ok-soft);border-color:var(--ok);color:var(--ok)}
.ccard .ctot.nbt.cl{grid-template-columns:repeat(3,minmax(0,1fr))}
.ccard .csec.nsec{background:var(--surface)}
.ccard .nbt .nbi{display:flex;align-items:center;gap:3px;flex:none;font-size:13px;font-weight:600;color:var(--muted)}
.ccard .nbt .nbi .ce{width:auto;height:100%;padding:0 4px 0 8px;font-size:13.5px;min-width:0}
.ccard .nbt>.t-get .ce{border-color:var(--ok);background:var(--surface);color:var(--ink)}
.sl.nl{padding:0}
@media (max-width:1300px){.ccard .nbt,.ccard .ctot.nbt{grid-template-columns:repeat(3,minmax(0,1fr))}.ccard .nbt>span:nth-child(3n+1){border-left:0}.ccard .nbt>span:nth-child(n+4){border-top:1px solid var(--line2)}}
@media (max-width:1100px){.ccard .chead.nh{grid-template-columns:14px 52px minmax(0,1fr)}.ccard .ctot.nbt{grid-column:1/-1}}
@media (max-width:760px){.ccard .chead.nh{display:flex}.ccard .ctot.nbt{width:100%;grid-template-columns:minmax(0,1fr)}.ccard .ctot.nbt>span{border-left:0;border-top:0}.ccard .nbl .nbt{grid-template-columns:repeat(2,minmax(0,1fr))}.ccard .nbl .nbt>span{border-left:0}}
/* вкладка «Услуги» */
/* «Нотариальные переводы» — справочная строка, не похожа на редактируемую услугу */
.cards .sl.ref{border-bottom:0}
.cards .sl.ref .sl-n .ntbtn{font-style:normal;color:var(--accent);cursor:pointer}
.cards .sl.ref .sl-s.ro{margin-right:30px;color:var(--ink);font-weight:400;font-style:normal}
.cards .sl.ref .sl-s.ro .rov{font-style:normal;font-weight:400;color:var(--ink);font-size:15px}
/* чекбокс «Получен результат»: крупнее и жирнее, кликабельна вся зона */
.ccard .chead>.resck{gap:8px;font-size:13px;font-weight:600;color:var(--ink);padding:0 12px 0 14px}
.ccard .resck input{width:20px;height:20px}
.ccard .chead>.resck:hover{background:rgba(0,0,0,.04)}
/* способ оплаты не выбран — мягкое предупреждение */
.cards select[data-pf="method"]:has(option[value=""]:checked){background:#fff4d6;border-color:#e0a02a;color:#8a5a00}
@media (prefers-color-scheme:dark){.cards select[data-pf="method"]:has(option[value=""]:checked){background:#3a2d12;border-color:#b98320;color:#f0c46a}}
/* «Добавить перевод»: обычная ширина, справа под ячейками */
.cards .sl.add.nl>.btn{width:auto;min-width:170px;justify-self:end}
/* знак € внутри поля — во всех полях сумм (переводы, услуги, оплаты) */
.cards .nbi,.cards .sl-s:has(>.ce),.cards .sl-s:has(>.inl),.cards .pl-s:has(>.ce),.cards .pl-s:has(>.inl){display:flex;align-items:center;gap:0;height:34px;box-sizing:border-box;padding-right:10px;background:var(--surface);border:1px solid var(--line2);border-radius:8px;transition:border-color .15s,box-shadow .15s}
.cards .nbi:hover,.cards .sl-s:has(>.ce):hover,.cards .sl-s:has(>.inl):hover,.cards .pl-s:has(>.ce):hover,.cards .pl-s:has(>.inl):hover{border-color:var(--accent)}
.cards .nbi:focus-within,.cards .sl-s:has(>.ce):focus-within,.cards .sl-s:has(>.inl):focus-within,.cards .pl-s:has(>.ce):focus-within,.cards .pl-s:has(>.inl):focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.cards .nbi .ce,.cards .sl-s>.ce,.cards .sl-s>.inl,.cards .pl-s>.ce,.cards .pl-s>.inl{border:0!important;background:transparent!important;box-shadow:none!important;height:100%;flex:1 1 auto;width:auto;min-width:0;padding:0 4px 0 10px}
.cards .sl-s:has(>.ce.neg),.cards .pl-s:has(>.ce.neg){border-color:var(--crit);background:var(--crit-soft)}
.ccard .nbt .nbi{width:96px;height:28px;flex:none}
.ccard .nbt>.t-get .nbi{border-color:var(--ok)}
/* выбор перевода: длинное название — в две строки (select скрыт поверх и открывает список) */
.cards .selw{position:relative;display:flex;align-items:center;min-height:38px;box-sizing:border-box;padding:3px 26px 3px 10px;background:var(--surface);border:1px solid var(--line2);border-radius:8px;transition:border-color .15s,box-shadow .15s}
.cards .selw::after{content:"▾";position:absolute;right:10px;top:50%;transform:translateY(-50%);color:var(--muted);font-size:12px;pointer-events:none}
.cards .selw:hover{border-color:var(--accent)}
.cards .selw:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.cards .selw .selv{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:14px;line-height:1.2;color:var(--ink)}
.cards .selw.ph .selv{color:var(--muted)}
.cards .selw select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
/* переводы: примечание и ссылка на оплаты — компактно, в одном блоке с переводами */
.cards .nfoot{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line2)}
.cards .nfoot .cttl{margin:0}
.cards .nfoot textarea.ce{flex:1 1 220px;width:auto;max-width:420px;resize:vertical;min-height:34px}
.cards .nfoot .nlink{margin-left:auto;display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}
.price{display:grid;gap:4px;max-width:980px}
.pr{display:grid;grid-template-columns:52px minmax(0,1fr) 80px 90px 190px 28px;gap:6px;align-items:start}
.pr .mv{display:flex;gap:2px}.pr .mv .lnx{width:25px;padding:0}
.pr.prh{font-size:12px;color:var(--muted)}
.pr textarea.ce{resize:none;overflow:hidden}
.price>.btn{justify-self:start;margin-top:6px}
@media (max-width:760px){
  .cards{padding:6px}
  .ccard .chead{display:flex;padding-top:9px;padding-bottom:9px}
  .ccard .chead>.cnm{padding:0}
  .ccard .ctot{width:100%;grid-template-columns:minmax(0,1fr);grid-template-rows:none}
  .ccard .ctot>span,.ccard .ctot>.t-iva{grid-row:auto;grid-column:1;border-left:0;padding:3px 8px}
  .ccard .ctot>span:empty{display:none}
  .ccard .chead>.resck{border-left:0;padding:0}
  .sl{grid-template-columns:minmax(0,1fr) 115px 30px;grid-auto-flow:row dense}
  .sl-n{grid-column:1/-1}
  .sl-q{grid-column:1/-1}.sl-q:empty{display:none}
  .sl .sl-s{grid-column:2}.sl .sl-v{grid-column:1}.sl>.lnx{grid-column:3}
  .sl.add .btn{grid-column:1/-1}
  .pl{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 30px}
  .pl select,.pl>input:not([data-pf="paid_on"]):not([data-d="pdate"]){grid-column:1/3}
  .pl.add .btn{grid-column:1/-1}
  .price .pr{grid-template-columns:52px minmax(0,1fr) 28px}
  .pr.prh{display:none}
}
</style>
</head>
<body data-mv="list">

<div class="login" id="login" hidden>
  <form id="loginForm" autocomplete="on">
    <h1>Вход в CRM</h1>
    <label>E-mail<input class="inl" type="email" id="lEmail" autocomplete="username" required></label>
    <label>Пароль<input class="inl" type="password" id="lPass" autocomplete="current-password" required></label>
    <div class="err" id="lErr" role="alert"></div>
    <button class="btn" type="submit" id="lBtn">Войти</button>
  </form>
</div>

<div class="app" id="app" hidden>
  <div class="top">
    <div class="tabs" role="tablist">
      <button class="tab" role="tab" aria-selected="true" id="tabData" type="button">Данные клиентов<span class="dot" id="tabDot" hidden>●</span></button>
      <button class="tab" role="tab" aria-selected="false" id="tabApps" type="button">Подачи в процессе</button>
      <button class="tab" role="tab" aria-selected="false" id="tabSvc" type="button">Услуги</button>
      <button class="tab" role="tab" aria-selected="false" id="tabNot" type="button">Нотариальные переводы</button>
      <button class="tab" role="tab" aria-selected="false" id="tabCom" type="button" hidden>Комиссии компаний</button>
      <button class="tab" role="tab" aria-selected="false" id="tabMed" type="button" hidden>Комиссии посредникам</button>
      <button class="tab" role="tab" aria-selected="false" id="tabDict" type="button" hidden>Справочник</button>
      <button class="tab" role="tab" aria-selected="false" id="tabTodo" type="button" hidden>Список дел<span class="acbadge" id="accBadge" hidden></span></button>
      <button class="tab" role="tab" aria-selected="false" id="tabAcc" type="button" hidden>Доступ сотрудников</button>
    </div>
    <button class="btn small mnav" id="mList" type="button">☰ Клиенты</button>
    <span class="tools">
      <span class="stat" id="stat"></span>
      <span class="stat who" id="whoAmI"></span>
      <button class="btn small ghost" id="docRoot" type="button" hidden>📁 Папка документов</button>
      <button class="btn small ghost" id="dictBtn" type="button">Справочник</button>
      <button class="btn small ghost" id="accBtn" type="button" hidden>Доступ сотрудников</button>
      <button class="btn small ghost" id="outBtn" type="button">Выйти</button>
    </span>
  </div>
  <div class="body">
    <aside class="left" aria-label="Клиенты">
      <div class="lt">
        <button class="btn" id="addBtn" type="button">+ Новый клиент</button>
      </div>
      <div id="newBox" hidden></div>
      <div class="list" id="list"></div>
    </aside>
    <main class="center">
      <div class="scroll" id="main"></div>
      <section class="pane" id="appsPane" aria-label="Подачи в процессе" hidden>
        <div class="apbar">
          <button class="btn" id="apNew" type="button">+ Новая подача</button>
          <input class="inl apq" type="search" id="apQ" placeholder="Поиск: фамилия, услуга, expediente" autocomplete="off">
          <label class="chk2"><input type="checkbox" id="apShowRes"> Показать клиентов, по которым получен результат</label>
          <button class="btn small ghost" id="apAll" type="button" hidden>Показать всех клиентов</button>
          <span class="apsum" id="apSum"></span>
        </div>
        <div class="apwrap"><table class="aptbl" id="apTbl"></table></div>
        <div class="savebar" id="apBar" role="region" aria-label="Сохранение изменений в таблице" hidden>
          <span class="sbmsg" id="apBarMsg"></span>
          <button class="btn ghost" type="button" id="apBarCancel">Отмена</button>
          <button class="btn" type="button" id="apBarSave">Сохранить</button>
        </div>
        <aside class="drawer" id="apDrawer" aria-label="Карточка подачи" hidden></aside>
      </section>
      <section class="pane" id="svcPane" aria-label="Услуги" hidden></section>
      <section class="pane" id="notPane" aria-label="Нотариальные переводы" hidden></section>
      <section class="pane" id="comPane" aria-label="Комиссии компаний" hidden></section>
      <section class="pane" id="medPane" aria-label="Комиссии посредникам" hidden></section>
      <section class="pane dictpane" id="dictPane" aria-label="Справочник" hidden>
        <div id="dictBody"></div>
        <div class="savebar dictbar" id="dictBar" role="region" aria-label="Сохранение справочника" hidden>
          <span class="sbmsg">Есть несохранённые изменения справочника</span>
          <button class="btn ghost" type="button" id="dictCancel">Отменить</button>
          <button class="btn" type="button" id="dictSave">Сохранить</button>
        </div>
      </section>
      <section class="pane accpane" id="accPane" aria-label="Доступ сотрудников" hidden></section>
      <section class="pane accpane" id="todoPane" aria-label="Список дел" hidden></section>
      <div class="savebar" id="savebar" role="region" aria-label="Сохранение карточки" hidden>
        <span class="sbmsg">Есть несохранённые изменения</span>
        <button class="btn ghost" type="button" id="cancelBtn">Отменить</button>
        <button class="btn" type="button" id="saveBtn">Сохранить</button>
      </div>
    </main>
  </div>
</div>
<div class="toast" id="toast" role="status"></div>
<datalist id="bankList"></datalist>
<datalist id="viaList"><option value="CALLE"><option value="AVENIDA"><option value="PLAZA"><option value="PASEO"><option value="CAMINO"><option value="CARRETERA"><option value="PARTIDA"><option value="URBANIZACIÓN"><option value="RONDA"><option value="TRAVESÍA"><option value="GLORIETA"><option value="PASAJE"><option value="BULEVAR"><option value="POLÍGONO"><option value="LUGAR"><option value="BARRIO"></datalist>
<input type="file" id="scanFile" accept="image/*,application/pdf,.pdf" hidden>
<input type="file" id="docFile" multiple hidden>
<div id="zoom" hidden><img id="zoomImg" alt=""></div>
<div class="modal" id="confirm" role="alertdialog" aria-modal="true" aria-labelledby="cfTitle" aria-describedby="cfText" hidden>
  <div class="mbox">
    <h3 id="cfTitle"></h3>
    <p id="cfText"></p>
    <div class="mbtns">
      <button class="btn ghost" type="button" id="cfNo">Отмена</button>
      <button class="btn dangerfill" type="button" id="cfYes">Удалить</button>
    </div>
  </div>
</div>

<div class="modal" id="docAsk" role="alertdialog" aria-modal="true" aria-labelledby="daT" aria-describedby="daX" hidden>
  <div class="mbox">
    <h3 id="daT"></h3>
    <p id="daX"></p>
    <div class="mbtns">
      <button class="btn ghost" type="button" id="daNo">Не сейчас</button>
      <button class="btn" type="button" id="daYes">Создать папку</button>
    </div>
  </div>
</div>

<div class="modal" id="apConfirm" role="alertdialog" aria-modal="true" aria-labelledby="apCfT" aria-describedby="apCfX" hidden>
  <div class="mbox">
    <h3 id="apCfT"></h3>
    <p id="apCfX"></p>
    <div class="mbtns">
      <button class="btn ghost" type="button" id="apCfNo">Отмена</button>
      <button class="btn dangerfill" type="button" id="apCfYes">Удалить</button>
    </div>
  </div>
</div>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="layout.js?v=lk1"></script>
<script src="mrz.js?v=es1"></script>
<script src="mrzscan.js?v=addr1"></script>
<script src="tieaddr.js?v=addr1"></script>
<script src="acl.js?v=tp3"></script>
<script src="scanpdf.js?v=pdf1"></script>
<script src="app.js?v=tp3"></script>
<script src="apps.js?v=rq2"></script>
<script src="dict.js?v=tp3"></script>
<script src="docs.js?v=acl1"></script>
<script src="bill.js?v=cards12"></script>
<script src="history.js?v=h1"></script>
<script src="clientpick.js?v=pick2"></script>
<script src="commissions.js?v=tp3"></script>
<script src="mediators.js?v=flt3"></script>
<script src="tasks.js?v=tk14"></script>
<script src="access.js?v=tk1"></script>
<script src="grants.js?v=tp1"></script>
<script src="review.js?v=tp1"></script>
</body>
</html>
