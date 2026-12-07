// Ежедневный отчёт о сроках дозапросов -> Telegram
// Запускается из pg_cron в 08:00 и 09:00 UTC, а отправляет только когда в Мадриде 10:00.
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const BUSINESS_DAYS = 10; // срок ответа на дозапрос: рабочих дней без выходных и праздников
const SOON_DAYS = 14;     // показывать в отчёте, если осталось <= N календарных дней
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

function nameOf(first: string, last: string) {
  return SHORT_NAMES ? `${first[0]}. ${last[0]}.` : `${first} ${last}`.toUpperCase();
}

Deno.serve(async (req) => {
  const { force } = await req.json().catch(() => ({}));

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

  const [{ data: reqs, error: e1 }, { data: hol, error: e2 }] = await Promise.all([
    supabase
      .from("application_requests")
      .select(
        "id, application_id, requested_on, answered_on, applications(expediente, decided_on, clients(first_name, last_name))",
      ),
    supabase.from("holidays").select("day"),
  ]);
  if (e1 || e2) return new Response((e1 || e2)!.message, { status: 500 });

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

  const fmt = (r: Row) =>
    `• ${esc(r.name)} — ${r.stage}, до ${ru(r.deadline)} (${
      r.days < 0 ? `просрочено на ${-r.days} дн.` : `осталось ${r.days} дн.`
    })`;

  const overdue = rows.filter((r) => r.days < 0);
  const soon = rows.filter((r) => r.days >= 0);

  let text = `📋 <b>Сроки на ${ru(todayStr)}</b>\n`;
  if (!rows.length) text += "\nВсё спокойно, срочных нет ✅";
  if (overdue.length) text += `\n🔴 <b>Просрочено:</b>\n${overdue.map(fmt).join("\n")}\n`;
  if (soon.length) text += `\n🟡 <b>Скоро:</b>\n${soon.map(fmt).join("\n")}`;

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
  return new Response(JSON.stringify(results));
});
