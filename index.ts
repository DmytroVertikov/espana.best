// Ежедневный отчёт о сроках дозапросов, резиденций и страховок -> Telegram
// Запускается из pg_cron в :00, :15, :30 часов 08 и 09 UTC, а отправляет только когда в Мадриде 10:xx.
// Повторные запуски нужны на случай сбоя платформы (503): после успешной отправки в таблицу
// daily_report_log пишется отметка за сегодняшнюю дату, и последующие запуски в этот день ничего не шлют.
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const BUSINESS_DAYS = 10; // срок ответа на дозапрос: рабочих дней без выходных и праздников
const SOON_DAYS = 14;     // показывать в отчёте, если осталось <= N календарных дней
const INS_MONTHS = 2;     // страховка: уведомить за N месяцев до конца срока
const INS_LABEL: Record<string, string> = { health: "здоровья", home: "жилья", life: "смерти", car: "автомобиль" };
const SHORT_NAMES = Deno.env.get("NAMES") === "short"; // "short" -> «А. П.» вместо полного имени

type Row = { name: string; stage: string; deadline: string; days: number };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const iso = (d: Date) => d.toISOString().slice(0, 10);
const ru = (s: string) => s.split("-").reverse().join(".");

// Срок = requested_on + N рабочих дней (счёт со следующего дня)
function addBusinessDays(start: string, n: number, holidays: Set<string>) {
  const d = new Date(start + "T00:00:00Z");
  let count = 0;
  while (count < n) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidays.has(iso(d))) count++;
  }
  return iso(d);
}

// Дата уведомления = срок действия минус N месяцев (нет такого дня в месяце -> последний день месяца)
function minusMonths(isoDate: string, n: number) {
  let [y, m, d] = isoDate.split("-").map(Number);
  m -= n;
  while (m < 1) { m += 12; y--; }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1, Math.min(d, last))));
}

const dayNo = (s: string) => Date.parse(s + "T00:00:00Z") / 864e5;

/* Дни уведомлений (то же правило на сайте, app.js -> isNoticeDay):
   резиденция — за N месяцев, затем каждый месяц, в последний месяц каждую неделю (за 21, 14, 7 дней),
                в день окончания и далее каждый день просрочки;
   страховка  — за 2 месяца, затем каждые две недели, в день окончания и далее каждую неделю. */
function isNoticeDay(kind: "res" | "ins", until: string, n: number, day: string) {
  const left = dayNo(until) - dayNo(day);
  if (kind === "res") {
    if (left <= 0) return true;
    for (let k = n; k >= 1; k--) if (day === minusMonths(until, k)) return true;
    return n >= 1 && (left === 21 || left === 14 || left === 7);
  }
  if (left === 0) return true;
  if (left < 0) return -left % 7 === 0;
  const st = minusMonths(until, n);
  return day >= st && (dayNo(day) - dayNo(st)) % 14 === 0;
}

function nameOf(first: string, last: string) {
  return SHORT_NAMES ? `${first[0]}. ${last[0]}.` : `${first} ${last}`.toUpperCase();
}

Deno.serve(async (req) => {
  // force: отправить сразу, не дожидаясь 10:00 (и независимо от отметки «уже отправлено»)
  const { force } = await req.json().catch(() => ({}));

  // Отправляем только когда в Мадриде 10:xx (учёт зимнего/летнего времени)
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric", hour12: false, timeZone: "Europe/Madrid",
    }).format(new Date()),
  );
  if (hour !== 10 && !force) return new Response("skip");

  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" })
    .format(new Date()); // YYYY-MM-DD
  const today = new Date(todayStr + "T00:00:00Z");

  // Уже отправляли сегодня (повторный запуск после успешной отправки) -> ничего не делаем
  if (!force) {
    const { data: sent, error: es } = await supabase
      .from("daily_report_log").select("sent_on").eq("sent_on", todayStr).maybeSingle();
    if (es) return new Response(es.message, { status: 500 });
    if (sent) return new Response("already sent");
  }

  const [
    { data: reqs, error: e1 },
    { data: hol, error: e2 },
    { data: cl, error: e3 },
    { data: rt, error: e4 },
    { data: com, error: e5 },
    { data: comp, error: e6 },
    { data: ci, error: e7 },
  ] = await Promise.all([
    supabase
      .from("application_requests")
      .select(
        "id, application_id, requested_on, answered_on, applications(expediente, decided_on, clients(first_name, last_name))",
      ),
    supabase.from("holidays").select("day"),
    supabase.from("clients").select(
      "case_no, member_no, first_name, last_name, residence_type, residence_until, residence_notify_stop",
    ),
    supabase.from("residence_types").select("name, notify_months"),
    supabase.from("commissions").select("id, case_no, member_no, product, company_id")
      .in("product", Object.keys(INS_LABEL)),
    supabase.from("commission_companies").select("id, name, number"),
    supabase.from("client_insurances").select("commission_id, until, notify_stop"),
  ]);
  // Задачи сотрудникам (вкладка «Список дел»): просроченные, на сегодня и завтра, сданные на проверку
  const { data: tk } = await supabase.from("staff_tasks")
    .select("title, due_at, status, priority, assignee")
    .in("status", ["open", "in_progress", "review"]);
  const { data: stf } = await supabase.from("staff").select("user_id, name, email");
  const stName = new Map((stf ?? []).map((x: any) => [x.user_id, x.name || x.email]));
  const dbErr = e1 || e2 || e3 || e4 || e5 || e6 || e7;
  if (dbErr) return new Response(dbErr.message, { status: 500 });

  const holidays = new Set((hol ?? []).map((h) => h.day as string));

  // Группируем дозапросы по подаче, чтобы получить порядковый номер («Дозапрос 1», «Дозапрос 2»)
  const byApp = new Map<number, any[]>();
  for (const r of reqs ?? []) {
    byApp.set(r.application_id, [...(byApp.get(r.application_id) ?? []), r]);
  }

  const rows: Row[] = [];
  for (const list of byApp.values()) {
    list.sort((a, b) => a.requested_on.localeCompare(b.requested_on) || a.id - b.id);
    list.forEach((r, i) => {
      const app = r.applications as any;
      if (r.answered_on || app?.decided_on) return; // отвечено или подача закрыта
      const deadline = addBusinessDays(r.requested_on, BUSINESS_DAYS, holidays);
      const days = Math.round(
        (new Date(deadline + "T00:00:00Z").getTime() - today.getTime()) / 864e5,
      );
      if (days > SOON_DAYS) return;
      rows.push({
        name: nameOf(app.clients.first_name, app.clients.last_name),
        stage: `Дозапрос ${i + 1}`,
        deadline,
        days,
      });
    });
  }
  rows.sort((a, b) => a.days - b.days);

  // Резиденции и страховки: в отчёт попадают те, у кого сегодня день уведомления (см. isNoticeDay)
  // и уведомления не прекращены кнопкой на сайте (notify_stop = текущий срок).
  type Exp = { line: string; days: number };
  const when = (until: string, days: number) =>
    days > 0 ? `до ${ru(until)} (осталось ${days} дн.)`
    : days === 0 ? `истекает сегодня`
    : `истекла ${ru(until)} (просрочено на ${-days} дн.)`;
  const left = (until: string) => Math.round(dayNo(until) - dayNo(todayStr));
  const months = new Map((rt ?? []).map((r: any) => [r.name as string, r.notify_months as number]));
  const people = new Map((cl ?? []).map((c: any) => [`${c.case_no}.${c.member_no}`, c]));
  const who = (c: any, no: string) => c ? `${nameOf(c.first_name, c.last_name)} (№ ${no})` : `№ ${no}`;

  const resList: Exp[] = [];
  for (const c of (cl ?? []) as any[]) {
    const n = months.get(c.residence_type ?? "");
    const u = c.residence_until as string | null;
    if (!u || n == null || c.residence_notify_stop === u || !isNoticeDay("res", u, n, todayStr)) continue;
    const days = left(u);
    resList.push({ days, line: `• ${esc(who(c, `${c.case_no}.${c.member_no}`))} — ${esc(c.residence_type)}, ${when(u, days)}` });
  }

  const compName = new Map((comp ?? []).map((x: any) => [x.id, x.name || `№${x.number}`]));
  const insById = new Map((ci ?? []).map((x: any) => [x.commission_id, x]));
  const insList: Exp[] = [];
  for (const r of (com ?? []) as any[]) {
    const i = insById.get(r.id) as any;
    const u = i?.until as string | null;
    if (!u || i.notify_stop === u || !isNoticeDay("ins", u, INS_MONTHS, todayStr)) continue;
    const no = `${r.case_no}.${r.member_no}`, days = left(u);
    const what = `страховка ${INS_LABEL[r.product]}${r.company_id ? " — " + compName.get(r.company_id) : ""}`;
    insList.push({ days, line: `• ${esc(who(people.get(no), no))} — ${esc(what)}, ${when(u, days)}` });
  }
  resList.sort((a, b) => a.days - b.days);
  insList.sort((a, b) => a.days - b.days);

  const dayOf = (ts: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(ts));
  const tkWho = (t: any) => esc(stName.get(t.assignee) || "—");
  const tkLine = (t: any) => {
    const d = dayNo(dayOf(t.due_at)) - dayNo(todayStr);
    const when = d < 0 ? `просрочено на ${-d} дн.` : d === 0 ? "сегодня" : "завтра";
    return `• ${t.priority === "high" ? "❗ " : ""}${esc(t.title)} — ${tkWho(t)}, до ${ru(dayOf(t.due_at))} (${when})`;
  };
  const nowMs = Date.now();
  const tkOver = (tk ?? []).filter((t: any) => t.status !== "review" && t.due_at && Date.parse(t.due_at) < nowMs)
    .sort((a: any, b: any) => Date.parse(a.due_at) - Date.parse(b.due_at));
  const tkSoon = (tk ?? []).filter((t: any) => t.status !== "review" && t.due_at && Date.parse(t.due_at) >= nowMs && dayNo(dayOf(t.due_at)) - dayNo(todayStr) <= 1)
    .sort((a: any, b: any) => Date.parse(a.due_at) - Date.parse(b.due_at));
  const tkReview = (tk ?? []).filter((t: any) => t.status === "review");

  const fmt = (r: Row) =>
    `• ${esc(r.name)} — ${r.stage}, до ${ru(r.deadline)} (${
      r.days < 0 ? `просрочено на ${-r.days} дн.` : `осталось ${r.days} дн.`
    })`;

  const overdue = rows.filter((r) => r.days < 0);
  const soon = rows.filter((r) => r.days >= 0);

  let text = `📋 <b>Сроки на ${ru(todayStr)}</b>\n`;
  if (!rows.length && !resList.length && !insList.length && !tkOver.length && !tkSoon.length && !tkReview.length) text += "\nВсё спокойно, срочных нет ✅";
  if (overdue.length) text += `\n🔴 <b>Просрочено:</b>\n${overdue.map(fmt).join("\n")}\n`;
  if (soon.length) text += `\n🟡 <b>Скоро:</b>\n${soon.map(fmt).join("\n")}\n`;
  if (resList.length) text += `\n🪪 <b>Резиденции:</b>\n${resList.map((e) => e.line).join("\n")}\n`;
  if (insList.length) text += `\n🛡 <b>Страховки:</b>\n${insList.map((e) => e.line).join("\n")}\n`;
  if (tkOver.length) text += `\n⏰ <b>Задачи просрочены:</b>\n${tkOver.map(tkLine).join("\n")}\n`;
  if (tkSoon.length) text += `\n🗓 <b>Задачи на сегодня и завтра:</b>\n${tkSoon.map(tkLine).join("\n")}\n`;
  if (tkReview.length) text += `\n🔎 <b>Ждут вашей проверки:</b>\n${tkReview.map((t: any) => `• ${esc(t.title)} — ${tkWho(t)}`).join("\n")}`;

  const chatIds = (Deno.env.get("TELEGRAM_CHAT_IDS") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean);

  const results = await Promise.all(
    chatIds.map((chat_id) =>
      fetch(`https://api.telegram.org/bot${Deno.env.get("TELEGRAM_TOKEN")}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id,
          text: text.slice(0, 4000), // лимит Telegram 4096 символов
          parse_mode: "HTML",
        }),
      }).then((r) => r.status).catch(() => 0)
    ),
  );

  // Отметка «отправлено» — только если все чаты получили сообщение; иначе следующий запуск повторит
  const ok = results.length > 0 && results.every((s) => s === 200);
  if (ok && !force) {
    await supabase.from("daily_report_log").upsert({ sent_on: todayStr });
  }

  return new Response(JSON.stringify(results), { status: ok || force ? 200 : 502 });
});

