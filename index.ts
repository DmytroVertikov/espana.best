// Ежедневный список дел администратора: задачи и сроки по клиентам -> Telegram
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

type Row = { no: string; name: string; stage: string; deadline: string; days: number };
// строка отчёта: over — просрочено, days — дней до срока, at — для порядка внутри дня
type Item = { over: boolean; days: number; at: string; line: string };

const CRM_URL = "https://espana-best.github.io/crm";
const MAX_LEN = 4000; // лимит Telegram 4096 символов

// Те же ступени и тот же порядок, что цвета в «Списке дел» на сайте (tasks.js -> urg)
const LEVELS: [string, (i: Item) => boolean][] = [
  ["🚨 ПРОСРОЧЕНО", (i) => i.over],
  ["🔴 СЕГОДНЯ", (i) => i.days <= 0],
  ["🟣 ЗАВТРА", (i) => i.days === 1],
  ["🟠 2–3 ДНЯ", (i) => i.days <= 3],
  ["🟡 4–7 ДНЕЙ", (i) => i.days <= 7],
  ["🟢 ПОЗЖЕ", () => true],
];

// Сообщения не длиннее MAX_LEN, разрыв только между строками (чтобы не разрезать разметку)
function split(lines: string[]) {
  const out: string[] = [];
  let cur = "";
  for (const l of lines) {
    if (cur && cur.length + l.length + 1 > MAX_LEN) { out.push(cur); cur = ""; }
    cur += (cur ? "\n" : "") + l;
  }
  if (cur) out.push(cur);
  return out;
}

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
  if (force === true) {
    const token = Deno.env.get("REPORT_FORCE_TOKEN");
    if (!token || req.headers.get("x-report-force-token") !== token) {
      return new Response("Unauthorized force request", { status: 401 });
    }
  } else {
    // Обычный запуск — только из расписания: оно передаёт секрет из таблицы report_secret
    const { data: secret, error } = await supabase.from("report_secret").select("token").maybeSingle();
    if (error) return new Response(error.message, { status: 500 });
    if (!secret || req.headers.get("x-cron-token") !== secret.token) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  // Отправляем только когда в Мадриде 10:xx (учёт зимнего/летнего времени)
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric", hour12: false, timeZone: "Europe/Madrid",
    }).format(new Date()),
  );
  if (hour !== 10 && force !== true) return new Response("skip");

  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" })
    .format(new Date()); // YYYY-MM-DD
  const today = new Date(todayStr + "T00:00:00Z");

  // Уже отправляли сегодня (повторный запуск после успешной отправки) -> ничего не делаем
  if (force !== true) {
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
    { data: tasks, error: e8 },
    { data: staff, error: e9 },
    { data: roles, error: e10 },
  ] = await Promise.all([
    supabase
      .from("application_requests")
      .select(
        "id, application_id, requested_on, answered_on, applications(expediente, decided_on, clients(case_no, member_no, first_name, last_name))",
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
    // только незакрытые и не сданные на проверку
    supabase.from("staff_tasks").select("id, title, assignee, due_at, case_nos")
      .in("status", ["open", "in_progress"]),
    supabase.from("staff").select("user_id, role_id"),
    supabase.from("roles").select("id, is_admin"),
  ]);
  const dbErr = e1 || e2 || e3 || e4 || e5 || e6 || e7 || e8 || e9 || e10;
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
        no: `${app.clients.case_no}.${app.clients.member_no}`,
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
  const when = (until: string, days: number) =>
    days > 0 ? `до ${ru(until)}`
    : days === 0 ? `истекает сегодня`
    : `истекла ${ru(until)} (${-days} дн. назад)`;
  const left = (until: string) => Math.round(dayNo(until) - dayNo(todayStr));
  const items: Item[] = [];
  const add = (days: number, line: string, at = "23:59", over = days < 0) =>
    items.push({ days, at, over, line });
  const months = new Map((rt ?? []).map((r: any) => [r.name as string, r.notify_months as number]));
  const people = new Map((cl ?? []).map((c: any) => [`${c.case_no}.${c.member_no}`, c]));
  const who = (c: any, no: string) => c ? `${no} ${nameOf(c.first_name, c.last_name)}` : `№ ${no}`;

  // Резиденции и страховки идут отдельным вторым сообщением
  type Exp = { days: number; line: string };
  const resList: Exp[] = [], insList: Exp[] = [];

  for (const c of (cl ?? []) as any[]) {
    const n = months.get(c.residence_type ?? "");
    const u = c.residence_until as string | null;
    if (!u || n == null || c.residence_notify_stop === u || !isNoticeDay("res", u, n, todayStr)) continue;
    const days = left(u);
    resList.push({ days, line: `${esc(who(c, `${c.case_no}.${c.member_no}`))} — ${esc(c.residence_type)}, ${when(u, days)}` });
  }

  const compName = new Map((comp ?? []).map((x: any) => [x.id, x.name || `№${x.number}`]));
  const insById = new Map((ci ?? []).map((x: any) => [x.commission_id, x]));
  for (const r of (com ?? []) as any[]) {
    const i = insById.get(r.id) as any;
    const u = i?.until as string | null;
    if (!u || i.notify_stop === u || !isNoticeDay("ins", u, INS_MONTHS, todayStr)) continue;
    const no = `${r.case_no}.${r.member_no}`, days = left(u);
    const what = `страховка ${INS_LABEL[r.product]}${r.company_id ? " — " + compName.get(r.company_id) : ""}`;
    insList.push({ days, line: `${esc(who(people.get(no), no))} — ${esc(what)}, ${when(u, days)}` });
  }
  for (const r of rows) {
    add(r.days, `• ${r.no} ${esc(r.name)} — ${r.stage}, до ${ru(r.deadline)}`);
  }

  // Задачи только администратора (как верхняя группа «Списка дел»)
  const adminRoles = new Set((roles ?? []).filter((r: any) => r.is_admin).map((r: any) => r.id));
  const admins = new Set((staff ?? []).filter((x: any) => adminRoles.has(x.role_id)).map((x: any) => x.user_id));
  const madrid = (d: Date) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" })
      .format(d).split(" "); // [YYYY-MM-DD, HH:MM]
  for (const t of (tasks ?? []) as any[]) {
    if (!admins.has(t.assignee)) continue;
    const names = (t.case_nos ?? []).map((n: number) => {
      const c = people.get(`${n}.0`);
      return who(c, `${n}.0`);
    }).join(", ");
    const title = String(t.title).replace(/\s+/g, " ").trim();
    const text = esc(title.length > 300 ? title.slice(0, 299) + "…" : title);
    const head = names ? `• ${esc(names)} — ${text}` : `• ${text}`;
    if (!t.due_at) { add(Infinity, `${head}, без срока`, "23:59", false); continue; }
    const [day, time] = madrid(new Date(t.due_at));
    const days = left(day);
    const date = ru(day) + (time === "23:59" ? "" : " " + time);
    add(days, `${head}, до ${date}`, time, new Date(t.due_at).getTime() < Date.now());
  }
  items.sort((a, b) => (a.days === b.days ? a.at.localeCompare(b.at) : a.days - b.days));

  const groups = LEVELS.map(() => [] as string[]);
  for (const i of items) groups[LEVELS.findIndex(([, test]) => test(i))].push(i.line);

  const lines = [`📋 <b>Список дел на ${ru(todayStr)}</b>`];
  const hasExp = resList.length > 0 || insList.length > 0;
  if (!items.length) lines.push("", hasExp ? "Задач и дозапросов нет ✅" : "Всё спокойно, срочных нет ✅");
  else lines.push(`Просрочено: ${groups[0].length} · Сегодня: ${groups[1].length}`);
  LEVELS.forEach(([title], k) => {
    if (groups[k].length) lines.push("", `<b>${title}</b>`, ...groups[k]);
  });
  const link = `<a href="${CRM_URL}">Открыть CRM</a>`;
  lines.push("", link);
  const messages = split(lines);

  // Второе сообщение — только если есть что напомнить; значок строки = ступень срочности
  if (hasExp) {
    const extra = [`🗓 <b>Резиденции и страховки на ${ru(todayStr)}</b>`];
    const block = (title: string, list: Exp[]) => {
      if (!list.length) return;
      extra.push("", `<b>${title}</b>`);
      for (const e of list.sort((a, b) => a.days - b.days)) {
        const i: Item = { days: e.days, over: e.days < 0, at: "23:59", line: e.line };
        const mark = LEVELS.find(([, test]) => test(i))![0].split(" ")[0];
        extra.push(`${mark} ${e.line}`);
      }
    };
    block("🪪 РЕЗИДЕНЦИИ", resList);
    block("🛡 СТРАХОВКИ", insList);
    extra.push("", link);
    messages.push(...split(extra));
  }

  const chatIds = (Deno.env.get("TELEGRAM_CHAT_IDS") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean);

  const send = async (chat_id: string) => {
    for (const text of messages) {
      const status = await fetch(`https://api.telegram.org/bot${Deno.env.get("TELEGRAM_TOKEN")}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id, text, parse_mode: "HTML", disable_web_page_preview: true }),
      }).then((r) => r.status).catch(() => 0);
      if (status !== 200) return status; // порядок частей важен: дальше не шлём
    }
    return 200;
  };
  const results = await Promise.all(chatIds.map(send));

  // Отметка «отправлено» — только если все чаты получили сообщение; иначе следующий запуск повторит
  const ok = results.length > 0 && results.every((s) => s === 200);
  if (ok && force !== true) {
    const { error: logError } = await supabase
      .from("daily_report_log")
      .upsert({ sent_on: todayStr });
    if (logError) return new Response(`Telegram sent, but report log failed: ${logError.message}`, { status: 500 });
  }

  return new Response(JSON.stringify(results), { status: ok ? 200 : 502 });
});

