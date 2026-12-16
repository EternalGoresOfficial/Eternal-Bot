# Развёртывание Eternal Bot

GitHub Actions запускает тесты на Node.js 24 и проверяет сборку контейнера. После успешной проверки последнего коммита в `main` репозитория `EternalGoresOfficial/Eternal-Bot` workflow публикует образ в GHCR с тегами `main` и полным SHA коммита. Сервер проверяет тег `main` примерно раз в минуту. Docker Compose пересоздаёт работающий контейнер при изменении образа или конфигурации. Во время перезапуска бот ненадолго отключается.

Pull request и push в форк запускают только проверки. Перед включением автообновления ограничьте запись в `main` и проверяйте изменения кода, Dockerfile и workflow перед слиянием. Любой код, попавший в образ, при запуске получает доступ к токену бота. Для собственного форка замените имя репозитория в условии публикации и адрес образа в workflow и Compose.

## Первая публикация

1. После первого успешного запуска workflow откройте **Packages → eternal-bot → Package settings** в GitHub и установите видимость **Public**. Публичный репозиторий может публиковать приватные образы. Для анонимной загрузки с сервера нужна публичная видимость пакета. [Документация GitHub Packages](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility)
2. Если пакет уже существует и workflow получает отказ при публикации, проверьте доступ репозитория к пакету в **Manage Actions access**. Workflow использует встроенный `GITHUB_TOKEN`.

## Настройка сервера

Понадобится Linux x86-64 с systemd, Docker Engine и плагином Docker Compose v2. Команды установки выполняются из корня репозитория или распакованного архива.

```bash
sudo systemctl enable --now docker.service
sudo install -d -m 0755 /opt/eternal-bot
sudo install -m 0644 deploy/compose.yaml /opt/eternal-bot/compose.yaml
sudo install -m 0644 deploy/eternal-bot-update.service deploy/eternal-bot-update.timer /etc/systemd/system/
sudo touch /opt/eternal-bot/bot.env
sudo chmod 0600 /opt/eternal-bot/bot.env
sudoedit /opt/eternal-bot/bot.env
```

Добавьте в `/opt/eternal-bot/bot.env` токен Discord. Строка с ID сервера необязательна. Храните этот файл на сервере.

```dotenv
DISCORD_TOKEN=ваш_токен
DISCORD_GUILD_ID=идентификатор_сервера
```

Остановите локальный экземпляр с тем же токеном. Запустите бота, дождитесь сообщения `Eternal Gores bot is ready.` в логах и проверьте `/ping` в Discord. После успешного запуска включите таймер.

```bash
sudo systemctl daemon-reload
sudo systemctl start eternal-bot-update.service
sudo docker compose --project-directory /opt/eternal-bot logs --tail=50 bot
```

```bash
sudo systemctl enable --now eternal-bot-update.timer
```

Если Docker установлен вне `/usr/bin`, укажите его абсолютный путь в `ExecStart` перед установкой unit-файла. Обновления файлов из `deploy/` устанавливаются отдельно. После замены unit-файлов выполните `sudo systemctl daemon-reload` и `sudo systemctl restart eternal-bot-update.timer`.

## Проверка и откат

```bash
systemctl list-timers eternal-bot-update.timer
sudo journalctl -u eternal-bot-update.service -n 50
sudo docker compose --project-directory /opt/eternal-bot ps
```

При ошибке загрузки Compose завершает обновление до замены контейнера. Если новый образ уже запустился, но бот работает неправильно, отключите таймер и запустите образ проверенного коммита. Полный SHA можно взять из тегов в GHCR.

```bash
sudo systemctl disable --now eternal-bot-update.timer
sudo systemctl stop eternal-bot-update.service
sudo env ETERNAL_BOT_IMAGE=ghcr.io/eternalgoresofficial/eternal-bot:ПОЛНЫЙ_SHA \
  docker compose --project-directory /opt/eternal-bot up -d --pull always
sudo docker compose --project-directory /opt/eternal-bot logs --tail=50 bot
```

После публикации исправленного образа снова запустите `eternal-bot-update.service` и включите таймер командой `sudo systemctl enable --now eternal-bot-update.timer`.
