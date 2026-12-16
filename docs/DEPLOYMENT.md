# Развёртывание Eternal Bot

GitHub Actions устанавливает зависимости через `npm ci`, запускает `npm test` на Node.js 24 и проверяет сборку контейнера. Образ для запуска сервер собирает локально.

Примерно раз в минуту systemd запускает `update.sh`. Скрипт проверяет последний коммит публичной ветки `main` репозитория `EternalGoresOfficial/Eternal-Bot` и через GitHub API ищет успешный запуск `ci.yml` для события `push` с этим коммитом. После успешного CI скрипт собирает образ `eternal-bot:<полный SHA>` и запускает его через Docker Compose. По логам он проверяет готовность бота и при неудаче возвращает предыдущий образ, если есть рабочая версия. Полный SHA установленной автоматически версии хранится в `/opt/eternal-bot/current`.

Перед включением автообновления ограничьте запись в `main` и проверяйте изменения кода, Dockerfile и workflow перед слиянием. Код запущенного образа имеет доступ к токену бота.

## Установка на сервер

Нужны работающий Docker Engine с поддержкой классической сборки, плагин Docker Compose v2 или новее, systemd, Python 3, Git, Bash и curl. Серверу требуется исходящий доступ к GitHub, Docker Hub, npm и Discord. Служба обновления использует настройки клиента Docker из `/opt/eternal-bot/docker-config`. Контейнер бота не публикует порты. Для сборки выделены до 384 МиБ памяти, для бота до 256 МиБ. Обе операции ограничены половиной ядра. Следите за свободным местом, старые версии сохраняются локально для отката.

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

Убедитесь, что в логах бота появилось сообщение `Eternal Gores bot is ready.`, и проверьте `/ping` в Discord. Затем включите таймер.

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
