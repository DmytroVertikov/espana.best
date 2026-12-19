// Edge Function «staff-admin»: администратор CRM создаёт вход сотрудника, меняет ему пароль и e-mail для входа.
// Вызывается из вкладки «Доступ» (access.js) с токеном вошедшего пользователя; всё остальное
// (группы, права, отключение) делается функциями базы role_save / staff_update.
// Деплой: supabase functions deploy staff-admin  (проверка JWT включена)
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: me } = await admin.auth.getUser(token);
    if (!me?.user) return json({ error: "Нужно войти в CRM" }, 401);
    const { data: st } = await admin.from("staff").select("active, roles(is_admin)").eq("user_id", me.user.id).maybeSingle();
    // deno-lint-ignore no-explicit-any
    if (!st || !st.active || !(st as any).roles?.is_admin) return json({ error: "Только администратор" }, 403);

    const b = await req.json();
    const password = String(b.password || "");
    if (b.action === "create") {
      const email = String(b.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: "Неверный e-mail" }, 400);
      if (password.length < 8) return json({ error: "Пароль не короче 8 символов" }, 400);
      const roleId = Number(b.role_id);
      const { data: role } = await admin.from("roles").select("id").eq("id", roleId).maybeSingle();
      if (!role) return json({ error: "Выберите группу" }, 400);
      const { data: cu, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) {
        const dup = /already|registered|exists/i.test(error.message);
        return json({ error: dup ? "Пользователь с таким e-mail уже есть" : error.message }, 400);
      }
      const { error: e2 } = await admin.from("staff").insert({
        user_id: cu.user.id, email, name: String(b.name || "").trim() || null, role_id: roleId, active: true,
      });
      if (e2) {
        await admin.auth.admin.deleteUser(cu.user.id);
        return json({ error: e2.message }, 400);
      }
      return json({ ok: true, user_id: cu.user.id });
    }
    if (b.action === "password") {
      if (password.length < 8) return json({ error: "Пароль не короче 8 символов" }, 400);
      const { data: t } = await admin.from("staff").select("user_id").eq("user_id", String(b.user_id || "")).maybeSingle();
      if (!t) return json({ error: "Сотрудник не найден" }, 404);
      const { error } = await admin.auth.admin.updateUserById(t.user_id, { password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    if (b.action === "email") {
      const email = String(b.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: "Неверный e-mail" }, 400);
      const { data: t } = await admin.from("staff").select("user_id").eq("user_id", String(b.user_id || "")).maybeSingle();
      if (!t) return json({ error: "Сотрудник не найден" }, 404);
      const { error } = await admin.auth.admin.updateUserById(t.user_id, { email, email_confirm: true });
      if (error) {
        const dup = /already|registered|exists|duplicate/i.test(error.message);
        return json({ error: dup ? "Пользователь с таким e-mail уже есть" : error.message }, 400);
      }
      const { error: e2 } = await admin.from("staff").update({ email }).eq("user_id", t.user_id);
      if (e2) return json({ error: e2.message }, 400);
      return json({ ok: true });
    }
    return json({ error: "Неизвестное действие" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
