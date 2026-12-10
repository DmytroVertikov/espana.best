// Ежедневный отчёт о сроках дозапросов, резиденций и страховок -> Telegram
// Запускается из pg_cron в 08:00 и 09:00 UTC, а отправляет только когда в Мадриде 10:00.
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const BUSINESS_DAYS = 10; // срок ответа на дозапрос: рабочих дней без выходных и праздников
const SOON_DAYS = 14;     // показывать в отчёте, если осталось <= N календарных дней
const INS_MONTHS = 2;     // страховка: уведомить за N месяцев до конца срока
const EXPIRED_GRACE = 30; // «срок истёк» присылать, только если истёк не раньше N дней назад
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

function nameOf(first: string, last: string) {
  return SHORT_NAMES ? `${first[0]}. ${last[0]}.` : `${first} ${last}`.toUpperCase();
}

Deno.serve(async (req) => {
  // force: отправить сразу; dry: не отмечать уведомления о резиденциях/страховках как отправленные (для теста)
  const { force, dry } = await req.json().catch(() => ({}));

  // Отправляем только когда в Мадриде 10:00 (учёт зимнего/летнего времени)
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric", hour12: false, timeZone: "Europe/Madrid",
    }).format(new Date()),
  );
  if (hour !== 10 && !force) return new Response("skip");

  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" })
    .format(new Date()); // YYYY-MM-DD
  const today = new Date(todayStr + "T00:00:00Z");

  const [
    { data: reqs, error: e1 },
    { data: hol, error: e2 },
    { data: cl, error: e3 },
    { data: rt, error: e4 },
    { data: sent, error: e5 },
  ] = await Promise.all([
    supabase
      .from("application_requests")
      .select(
        "id, application_id, requested_on, answered_on, applications(expediente, decided_on, clients(first_name, last_name))",
      ),
    supabase.from("holidays").select("day"),
    supabase.from("clients").select(
      "id, case_no, member_no, first_name, last_name, residence_type, residence_until, insurance, insurance_until",
    ),
    supabase.from("residence_types").select("name, notify_months"),
    supabase.from("expiry_notices").select("client_id, kind, until"),
  ]);
  const dbErr = e1 || e2 || e3 || e4 || e5;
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

  // Резиденции и страховки: одно уведомление за N месяцев до конца срока и одно в день окончания.
  // Что уже отправлено, хранится в expiry_notices (клиент + вид + дата окончания): новый срок -> новые уведомления.
  type Exp = { id: number; kind: string; until: string; line: string; days: number };
  const done = new Set((sent ?? []).map((s) => `${s.client_id}|${s.kind}|${s.until}`));
  const months = new Map((rt ?? []).map((r) => [r.name as string, r.notify_months as number]));
  const soonExp: Exp[] = [], expired: Exp[] = [];
  for (const c of cl ?? []) {
    const who = `${nameOf(c.first_name, c.last_name)} (№ ${c.case_no}.${c.member_no})`;
    const items: [string, string | null, number | undefined, string][] = [
      ["residence", c.residence_until, months.get(c.residence_type ?? ""), `резиденция ${c.residence_type ?? ""}`],
      ["insurance", c.insurance_until, INS_MONTHS, `страховка${c.insurance ? " " + c.insurance : ""}`],
    ];
    for (const [kind, until, n, what] of items) {
      if (!until || n == null) continue;
      const days = Math.round((new Date(until + "T00:00:00Z").getTime() - today.getTime()) / 864e5);
      if (days <= 0) {
        if (-days > EXPIRED_GRACE || done.has(`${c.id}|${kind}_expired|${until}`)) continue;
        expired.push({ id: c.id, kind: `${kind}_expired`, until, days,
          line: `• ${esc(who)} — ${esc(what)}, ${days === 0 ? "истекает сегодня" : `истекла ${ru(until)}`}` });
      } else if (todayStr >= minusMonths(until, n) && !done.has(`${c.id}|${kind}_soon|${until}`)) {
        soonExp.push({ id: c.id, kind: `${kind}_soon`, until, days,
          line: `• ${esc(who)} — ${esc(what)}, до ${ru(until)} (осталось ${days} дн.)` });
      }
    }
  }
  soonExp.sort((a, b) => a.days - b.days);
  expired.sort((a, b) => a.days - b.days);

  const fmt = (r: Row) =>
    `• ${esc(r.name)} — ${r.stage}, до ${ru(r.deadline)} (${
      r.days < 0 ? `просрочено на ${-r.days} дн.` : `осталось ${r.days} дн.`
    })`;

  const overdue = rows.filter((r) => r.days < 0);
  const soon = rows.filter((r) => r.days >= 0);

  let text = `📋 <b>Сроки на ${ru(todayStr)}</b>\n`;
  if (!rows.length && !soonExp.length && !expired.length) text += "\nВсё спокойно, срочных нет ✅";
  if (overdue.length) text += `\n🔴 <b>Просрочено:</b>\n${overdue.map(fmt).join("\n")}\n`;
  if (soon.length) text += `\n🟡 <b>Скоро:</b>\n${soon.map(fmt).join("\n")}\n`;
  if (expired.length) text += `\n⛔ <b>Срок резиденции / страховки истёк:</b>\n${expired.map((e) => e.line).join("\n")}\n`;
  if (soonExp.length) text += `\n🔔 <b>Пора продлевать резиденцию / страховку:</b>\n${soonExp.map((e) => e.line).join("\n")}`;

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
      }).then((r) => r.status)
    ),
  );

  // Отмечаем уведомления отправленными, только если сообщение дошло хотя бы одному получателю
  const notices = [...soonExp, ...expired].map((e) => ({ client_id: e.id, kind: e.kind, until: e.until }));
  if (!dry && notices.length && results.some((s) => s === 200)) {
    const { error } = await supabase.from("expiry_notices")
      .upsert(notices, { onConflict: "client_id,kind,until", ignoreDuplicates: true });
    if (error) return new Response(JSON.stringify({ results, notices_error: error.message }), { status: 500 });
  }
  return new Response(JSON.stringify(results));
});
