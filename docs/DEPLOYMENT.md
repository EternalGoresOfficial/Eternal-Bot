# Развёртывание Eternal Bot

GitHub Actions устанавливает зависимости через `npm ci`, запускает `npm test` на Node.js 24 и проверяет сборку контейнера. Образ для запуска сервер собирает локально.

Примерно раз в минуту systemd запускает `update.sh`. Скрипт проверяет последний коммит публичной ветки `main` репозитория `EternalGoresOfficial/Eternal-Bot` и через GitHub API ищет успешный запуск `ci.yml` для события `push` с этим коммитом. После успешного CI скрипт собирает образ `eternal-bot:<полный SHA>` и запускает его через Docker Compose. По логам он проверяет готовность бота и при неудаче возвращает предыдущий образ, если есть рабочая версия. Полный SHA установленной автоматически версии хранится в `/opt/eternal-bot/current`.

Перед включением автообновления ограничьте запись в `main` и проверяйте изменения кода, Dockerfile и workflow перед слиянием. Код запущенного образа имеет доступ к токену бота.

## Установка на сервер

Нужны работающий Docker Engine с поддержкой классической сборки, плагин Docker Compose v2 или новее, systemd, Python 3, Git, Bash и curl. Для сборки нужен доступ к GitHub, Docker Hub, зеркалам Debian и npm, а при запуске — к Discord и eternal-gores.com. Служба обновления использует настройки клиента Docker из `/opt/eternal-bot/docker-config`. Контейнер бота не публикует порты. Для сборки выделены до 384 МиБ памяти, для бота с Chromium до 768 МиБ. Обе операции ограничены половиной ядра. Следите за свободным местом, старые версии сохраняются локально для отката.

### Хранилище для настроек и подписок

Перед первым обновлением с поддержкой `/set` или подписок убедитесь, что на хосте используется актуальный `deploy/compose.yaml`. Автообновление заменяет только образ. Бот хранит настройки профилей в `/app/data/preferences.sqlite`, а подписки, позиции ленты и очередь доставки — в `/app/data/subscriptions.sqlite`. Compose создаёт том `eternal-bot_preferences`, доступный пользователю `node` для записи. Корневая файловая система остаётся доступной только для чтения.

Том сохраняет данные при замене контейнера. Не удаляйте его при обновлении или откате. Базы и резервные копии содержат Discord ID пользователей, каналов или серверов, а также игровые ID.

Для проверки после обновления откройте `/home` и `/subscriptions` на тестовом сервере. Для проверки доставки включите уведомление в тестовом канале, где боту разрешены просмотр и отправка сообщений. Первый опрос запоминает текущие события, поэтому первое сообщение появится при новом событии по выбранной теме.

### Обновление с версии, где был только /ping

До первого выпуска с изображениями проверьте доступную память и замените `/opt/eternal-bot/compose.yaml` файлом из `deploy/` по инструкции ниже. Таймер обновляет образ, а конфигурация Compose остаётся на хосте. Chromium нужен доступный для записи временный каталог. Новый Compose монтирует `/tmp` в памяти, оставляет корневую файловую систему доступной только для чтения и увеличивает лимит задач до 192. Не задавайте путь к браузеру на хосте в `bot.env`. В канале Discord разрешите боту **Attach Files**. После обновления проверьте получение PNG через `/profile player:RoflikBEST` и переход к финишам.

Из корня репозитория установите файлы и подготовьте файл конфигурации. При переходе со старого варианта сначала остановите таймер и службу обновления.

```bash
sudo install -d -m 0700 /opt/eternal-bot
sudo install -d -m 0700 /opt/eternal-bot/docker-config
sudo install -m 0644 deploy/compose.yaml /opt/eternal-bot/compose.yaml
sudo install -m 0755 deploy/update.sh /opt/eternal-bot/update.sh
sudo install -m 0644 deploy/eternal-bot-update.service deploy/eternal-bot-update.timer /etc/systemd/system/
sudo touch /opt/eternal-bot/bot.env
sudo chmod 0600 /opt/eternal-bot/bot.env
sudoedit /opt/eternal-bot/bot.env
```

Укажите токен Discord в `/opt/eternal-bot/bot.env`. ID сервера необязателен. Храните этот файл на сервере.

```dotenv
DISCORD_TOKEN=ваш_токен
DISCORD_GUILD_ID=идентификатор_сервера
```

Остановите другие экземпляры бота с тем же токеном. Когда у текущего коммита `main` будет успешный CI для события `push`, запустите службу вручную.

```bash
sudo systemctl daemon-reload
sudo systemctl start eternal-bot-update.service
sudo journalctl -u eternal-bot-update.service -n 50
sudo env DOCKER_CONFIG=/opt/eternal-bot/docker-config docker logs --tail=50 eternal-bot-bot-1
```

Убедитесь, что в логах бота появилось сообщение `Eternal Gores bot is ready.`, и проверьте `/help` в Discord. Затем включите таймер.

```bash
sudo systemctl enable --now eternal-bot-update.timer
systemctl list-timers eternal-bot-update.timer
```

Файлы из `deploy/` обновляются на сервере вручную. После замены файлов systemd выполните `sudo systemctl daemon-reload` и перезапустите таймер.

## Ручной откат

Отключите таймер и остановите задачу обновления перед запуском предыдущего локального образа. Список доступных тегов покажет `sudo docker image ls eternal-bot`.

```bash
sudo systemctl disable --now eternal-bot-update.timer
sudo systemctl stop eternal-bot-update.service
sudo env DOCKER_CONFIG=/opt/eternal-bot/docker-config ETERNAL_BOT_IMAGE=eternal-bot:ПОЛНЫЙ_SHA \
  docker compose --project-directory /opt/eternal-bot up -d
sudo env DOCKER_CONFIG=/opt/eternal-bot/docker-config ETERNAL_BOT_IMAGE=eternal-bot:ПОЛНЫЙ_SHA \
  docker compose --project-directory /opt/eternal-bot logs --tail=50 bot
```

После успешного CI для исправленного коммита в `main` снова запустите `eternal-bot-update.service` и включите таймер.
