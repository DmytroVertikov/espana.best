# Перенос CRM клиенту

Цель: всё принадлежит клиенту и не зависит от аккаунта разработчика.

Что переносится: код (GitHub), база и функции (Supabase), Telegram-бот, документы клиентов на компьютере.

> Этот репозиторий публичный. Не записывайте сюда пароли, ключи, строки подключения и копии базы.

## 0. Перед началом

- [ ] У клиента есть своя почта, на неё регистрируются все аккаунты.
- [ ] В CRM: «Управление» → экспорт в Excel, файл сохранён. Это страховка, а не полная копия базы.
- [ ] Перенос делается в нерабочее время.

## 1. Аккаунт клиента на GitHub

1. Клиент (на своём компьютере или в окне инкогнито) открывает github.com → **Sign up**.
2. Username: `espana-best`, если свободно. От имени зависит адрес сайта. Если занято, выберите другое и используйте его вместо `espana-best` ниже.
3. Подтвердить почту, включить двухфакторную защиту, сохранить коды восстановления.

## 2. Перенос репозитория

1. Разработчик: репозиторий `espana.best` → **Settings** → **General** → **Danger Zone** → **Transfer ownership**.
2. Новый владелец: `espana-best`. Имя репозитория: `espana-best.github.io`.
3. Клиент подтверждает перенос по письму (ссылка действует сутки).
4. Клиент: репозиторий → **Settings** → **Pages** → Deploy from a branch → `main`, `/ (root)`.
5. Через несколько минут открыть `https://espana-best.github.io/`.

Репозиторий должен остаться публичным (на бесплатном тарифе Pages работает только так).

Старый адрес сайта **не перенаправляется**. Сотрудникам нужно дать новую ссылку.

## 3. Перенос Supabase

Проект переносится целиком. Адрес проекта и ключи не меняются, код править не нужно.
Данные, входы сотрудников, функции, их секреты и расписание отчёта остаются в проекте.

1. Клиент регистрируется на supabase.com и создаёт организацию.
2. Клиент приглашает разработчика: организация → **Team** → **Invite** (роль на всю организацию).
3. Разработчик принимает приглашение.
4. Разработчик: проект → **Project Settings** → **General** → **Transfer project** → организация клиента.
5. Если кнопка неактивна, Supabase покажет причину (например, нужно отключить интеграцию с GitHub).

## 4. Доступ в CRM

- [ ] У клиента есть свой вход с группой «Администратор» («Управление» → «Сотрудники»).
- [ ] Клиент вошёл под ним по новому адресу.
- [ ] Всем сотрудникам выдана новая ссылка, они входят заново.

## 5. Документы клиентов

Файлы остаются на компьютере. После смены адреса сайта нужно заново выбрать папку документов в CRM.
В копии базы эти файлы не входят: настройте для папки отдельный бекап (внешний диск или облако клиента).

## 6. Telegram

- Если бот создан из Telegram разработчика: @BotFather → `/mybots` → бот → **Transfer Ownership** → клиент.
- Секреты функции `daily-report` (`TELEGRAM_TOKEN`, `TELEGRAM_CHAT_IDS`, `REPORT_FORCE_TOKEN`) переносятся вместе с проектом.
- Если токен бота перевыпускали, обновите `TELEGRAM_TOKEN` в Supabase → Edge Functions → Secrets.

## 7. Проверка

- [ ] Сайт открывается по новому адресу, вход работает.
- [ ] Клиенты, подачи, услуги и комиссии на месте.
- [ ] Сохранение изменений работает.
- [ ] «Управление» → «Сотрудники»: создание сотрудника работает (функция `staff-admin`).
- [ ] На следующий день пришёл отчёт в Telegram.

## 8. Отключение разработчика

Делать только после проверки и только если сопровождение больше не нужно.

- [ ] GitHub: репозиторий → **Settings** → **Collaborators** → удалить разработчика.
- [ ] Supabase: организация → **Team** → удалить разработчика.
- [ ] CRM: у входа разработчика снять «Вход разрешён».
- [ ] Клиент меняет пароль базы (Supabase → Database → Settings) и обновляет его в бекапе (раздел 9).

## 9. Бекапы

### Вариант А: Supabase Pro

Организация клиента → **Billing** → Pro (платно). Ежедневные копии за 7 дней: **Database** → **Backups**.

### Вариант Б: бесплатно, через GitHub Actions

1. Клиент создаёт **приватный** репозиторий `crm-backups`.
2. Supabase → **Connect** → строка **Session pooler**, подставить пароль базы.
3. `crm-backups` → **Settings** → **Secrets and variables** → **Actions** → добавить:
   - `SUPABASE_DB_URL`: строка из п. 2;
   - `BACKUP_PASSWORD`: длинный пароль для шифрования. Сохраните его отдельно: без него копию не открыть.
4. Создать в `crm-backups` файл `.github/workflows/backup.yml`:

```yaml
name: backup
on:
  schedule:
    - cron: '0 1 * * *'
  workflow_dispatch:
permissions:
  contents: write
jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: supabase/setup-cli@v1
        with:
          version: latest
      - name: Выгрузить, зашифровать, сохранить
        env:
          DB_URL: ${{ secrets.SUPABASE_DB_URL }}
          BACKUP_PASSWORD: ${{ secrets.BACKUP_PASSWORD }}
        run: |
          set -euo pipefail
          test -n "$BACKUP_PASSWORD"
          mkdir -p dump backups
          supabase db dump --remote="$DB_URL" -f dump/roles.sql --role-only
          supabase db dump --remote="$DB_URL" -f dump/schema.sql
          supabase db dump --remote="$DB_URL" -f dump/data.sql --data-only --use-copy -x "storage.buckets_vectors" -x "storage.vector_indexes"
          test -s dump/schema.sql
          test -s dump/data.sql
          tar -czf - -C dump . | gpg --batch --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 -o "backups/$(date +%F_%H%M).tar.gz.gpg" 3<<<"$BACKUP_PASSWORD"
          rm -rf dump
          ls -1 backups/*.gpg | sort | head -n -30 | xargs -r rm --
          git config user.name backup
          git config user.email backup@users.noreply.github.com
          git add -A backups
          git commit -m "backup $(date +%F)"
          git push
```

5. **Actions** → `backup` → **Run workflow**. Убедиться, что в `backups/` появился файл.
6. Раз в месяц скачивать свежую копию на внешний диск.

### Восстановление (проверить один раз на пустом проекте)

Нужны `gpg` и `psql`.

```bash
mkdir restore
gpg -d ИМЯ_ФАЙЛА.tar.gz.gpg | tar -xz -C restore
cd restore
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql \
  --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql \
  --dbname "СТРОКА_ПОДКЛЮЧЕНИЯ_НОВОГО_ПРОЕКТА"
```

Копия базы не содержит Edge Functions, их секреты и настройки проекта. В новом проекте нужно:

- задеплоить `daily-report` (`index.ts`) и `staff-admin` (`staff-admin.ts`), задать секреты;
- включить `pg_cron` и `pg_net`, заново создать расписание (см. README);
- заменить `SB_URL` и `SB_KEY` в `app.js` на значения нового проекта.
