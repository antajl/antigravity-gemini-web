<div align="center">

# antigravity-gemini-web

**Gemini Web прямо внутри Google Antigravity — без правки `app.asar` и без npm-пакетов.**

[![Release](https://img.shields.io/github/v/release/antajl/antigravity-gemini-web?style=flat-square)](https://github.com/antajl/antigravity-gemini-web/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Windows-0078D6?style=flat-square)](README.ru.md#требования)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-blue?style=flat-square)](package.json)
[![License](https://img.shields.io/github/license/antajl/antigravity-gemini-web?style=flat-square)](LICENSE)

[English](README.md) · **Русский**

[Быстрый старт](#быстрый-старт) · [Возможности](#возможности) · [Как устроено](#как-устроено) · [Настройки](#настройки) · [Если что-то пошло не так](#если-что-то-пошло-не-так) · [Удаление](#удаление)

</div>

---

Отдельная надстройка для Google Antigravity. Она добавляет кнопку **`Gemini web`** в поле ввода чата, работает через твой обычный вход в `gemini.google.com` в скрытом Chrome по локальному CDP (`127.0.0.1`), показывает ответы и картинки прямо между сообщениями Antigravity и даёт загружать туда файлы и скриншоты.

> **Оговорка:** это неофициальный инструмент. Он управляет только твоим локальным браузером на `127.0.0.1`, ничего не отправляет на сторонние серверы и не меняет `app.asar`.

## Скриншоты

<p align="center">
  <img src="docs/screenshots/composer-gemini.png" alt="Композер в режиме Gemini Web с кнопками Enhancer, Контекст и Открыть в браузере" width="680" />
</p>

<p align="center">
  <img src="docs/screenshots/quota-popover.png" alt="Поповер лимитов 5ч и 7д с недельным лимитом сверху, столбиками расхода и подписями дней и времени" width="360" />
</p>

<p align="center">
  <img src="docs/screenshots/alert-warn.png" alt="Угловое предупреждение о низком лимите" width="320" />
  &nbsp;
  <img src="docs/screenshots/alert-crit.png" alt="Критическое угловое уведомление о лимите" width="320" />
</p>

## Зачем так сделано

- Без зависимостей: только встроенные модули Node.js (`http`, `fs`, `path`, глобальные `WebSocket` и `fetch`). Каждый файл исходников короче 300 строк.
- Без патчей приложения: подключение идёт через `--remote-debugging-port=0`, обновления Antigravity не сносят надстройку.
- Без окон терминала: мост и watcher работают скрыто через `wscript.exe`.
- Похоже на родной интерфейс: тот же шрифт `12px`, тёмные нейтральные тона, боковое меню уровня рассуждений и ровные отступы между сообщениями.

## Требования

| Что нужно | Детали |
| :--- | :--- |
| **ОС** | Windows 10 / 11 (`win_ctl.ps1`, ярлыки через `.vbs`) |
| **Node.js** | **22.0.0 или новее** (нужны встроенные `WebSocket` и `fetch`) |
| **Приложение** | Google Antigravity (`%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe`) |
| **Браузер** | Google Chrome (либо Edge / Brave; свой путь задаётся через `GWA_CHROME_PATH`) |
| **Язык** | Автоматически подстраивается под язык системы (**русский** и **английский**); селекторы `gemini.google.com` работают в обеих локалях |

## Быстрый старт

### 1. Скачать архив или клонировать репозиторий

Возьми zip из [Releases](https://github.com/antajl/antigravity-gemini-web/releases/latest) и распакуй в любую удобную папку (например, `C:\Tools\antigravity-gemini-web`), либо клонируй. После запуска `install.ps1` не переноси папку (иначе нужно будет запустить `install.ps1` заново).

```powershell
git clone https://github.com/antajl/antigravity-gemini-web.git
cd antigravity-gemini-web
```

### 2. Запустить установщик

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Скрипт проверит Node.js 22+, создаст ярлык **`Antigravity (Gemini Web)`** на рабочем столе, добавит тихий автозапуск (`GeminiWebAddon.lnk` в папке Startup), пропишет хук контекста в `%USERPROFILE%\.gemini\config\hooks.json` (существующие хуки сохранит) и сразу запустит мост и watcher в фоне.

Флаги, если нужно что-то пропустить:

- `-SkipStartup` — не добавлять в автозагрузку Windows.
- `-SkipHook` — не прописывать обратную синхронизацию контекста.
- `-SkipStart` — не запускать фоновые процессы прямо сейчас.

### 3. Один раз войти в Google

1. Если Antigravity был запущен обычным ярлыком, закрой его и открой **`Antigravity (Gemini Web)`** с рабочего стола.
2. Включи **`Gemini web`** в поле ввода чата.
3. Нажми **`Открыть в браузере`** (или **`Alt+G`**), войди в Google на `https://gemini.google.com` в отдельном профиле `data/chrome-profile/` и снова нажми **`Alt+G`**, чтобы скрыть окно Chrome.

## Возможности

| Функция | Статус | Как работает |
| :--- | :---: | :--- |
| **Сообщения в общей ленте** | Работает | Каждый ход `.gwa-turn` встаёт ровно на своё место между сообщениями Antigravity |
| **Чат под каждый проект** | Работает | Запоминает связку проекта Antigravity с URL `gemini.google.com/app/...` в `data/projects.json` и сам переименовывает чат в название проекта |
| **Модели и уровень рассуждений** | Работает | Подтягивает живой список моделей (`Авто`, `Helium`, `Neon`, `Carbon`) и боковое подменю уровней (`Низкий`, `Средний`, `Высокий`) |
| **Живой стриминг и таймер** | Работает | Показывает этапы (`подготовка`, `загружает файлы`, `думает`, `печатает`, `переименовывает чат`), секунды и текст по мере генерации |
| **Файлы и скриншоты** | Работает | Загрузка через `+`, вставка `Ctrl+V` и перетаскивание (`POST /upload` + `DOM.setFileInputFiles`) |
| **Сгенерированные картинки** | Работает | Забирает изображения через `<canvas>` (в обход ограничения `blob:`), сохраняет в `data/media/` и открывает крупно по клику |
| **Prompt Enhancer** | Работает | Кнопка `Enhancer` по клику улучшает черновик промпта с учётом контекста и проекта в отдельном треде `special:enhancer` (`POST /enhance`) и подменяет текст в Lexical-поле через `PASTE_COMMAND` |
| **Кольца лимитов `5ч` / `7д`** | Работает | Нативные круговые SVG-шкалы без рамки справа в футере композера на базе `agy.exe usage` (`GET /usage`, кэш 30с): поповер (`Недельный` сверху, `5ч` снизу), столбики расхода с пустыми будущими слотами и подписями дней/времени, прогноз `runway`, темп и угловые уведомления (`<=25%` / `<=10%`) |
| **Проверить в Gemini** | Работает | Тихая кнопка под каждым ответом Antigravity отправляет его в Gemini Web для независимой проверки на баги и риски прямо под этим же ответом (`ui/second-opinion.js`) |
| **В Antigravity** | Работает | Кнопка на карточке ответа Gemini Web в один клик вставляет текст в поле ввода Antigravity и выключает режим Gemini Web |
| **Двусторонний контекст** | Работает | Отправляет недавние реплики чата в Gemini Web (кнопка `Контекст`) и передаёт ответы Gemini Web обратно в Antigravity через `context-hook.mjs` |
| **Управление ходами** | Работает | `Стоп` во время генерации, `Копировать`, `Повторить` на том же месте и `Удалить` |
| **Защита от отправки не туда** | Работает | В режиме Gemini Web скрывает родной выбор моделей и `+`, подсвечивает рамку ввода и меняет подсказку |
| **Тёмная и светлая тема** | Работает | Автоматически подстраивается под тему Antigravity с палитрой Gemini Web (`#a8c7fa` в тёмной / `#0b57d0` в светлой) и переменными хоста |
| **Автовыбор языка (RU/EN)** | Работает | Берёт язык системы из `navigator.languages` и переключает все подписи, подсказки и статусы |
| **Автоочистка `data/media/`** | Работает | Автоматически удаляет файлы в `data/media/` и `data/uploads/` старше `GWA_MEDIA_MAX_AGE_DAYS` (14 дн.) или сверх лимита `GWA_MEDIA_MAX_MB` (200 МБ) каждые 6 ч (`POST /cleanup`) |

## Как устроено

```text
Окно Antigravity (--remote-debugging-port=0)
  ^                                   |
  | inject.mjs --watch (CDP)          | HTTP / NDJSON (127.0.0.1:18788)
  |                                   v
ui/* (собранный IIFE)        bridge/server.mjs
                                      |
                                      | CDP (127.0.0.1:19333)
                                      v
                        Скрытый Chrome (data/chrome-profile)
                             https://gemini.google.com
```

Все порты слушают только `127.0.0.1`. Загрузки и сохранённые картинки отдаются только из `data/uploads/` и `data/media/` со строгой проверкой имени файла.

## Структура проекта

```text
bridge/           Локальный HTTP API, CDP-транспорт, DOM-селекторы, управление окном Chrome
ui/               Модульный интерфейс (state, markdown, context, attachments, menu, thread, toolbar, boot)
ui/icons/         Локальные SVG-иконки (без внешних запросов при работе)
scripts/          Проверка качества (check.mjs) и офлайн юнит-тесты (test.mjs)
docs/             Зафиксированные DOM-инварианты и мини HTML-презентация (presentation.html)
.agents/          Локальные навыки для агента (cdp-ui-verify, secret-leak-scanner, gemini-dom-maintenance)
inject.mjs        Сборка ui/* и инъекция в окно Antigravity по CDP
context-hook.mjs  Хук PreInvocation для обратной синхронизации ответов Gemini Web в Antigravity
install.ps1       Установщик для Windows
uninstall.ps1     Удаление (сохраняет data/, если не указан -PurgeData)
```

## Настройки

| Переменная среды | По умолчанию | Зачем |
| :--- | :--- | :--- |
| `GWA_PORT` | `18788` | Порт локального HTTP-моста |
| `GWA_CHROME_PORT` | `19333` | CDP-порт скрытого Chrome |
| `GWA_CHROME_PATH` | автопоиск | Путь к Chrome, Edge или Brave, если установлен нестандартно |
| `GWA_DATA_DIR` | `./data` | Своя папка для профиля Chrome, истории, загрузок и картинок |
| `GWA_MEDIA_MAX_AGE_DAYS` | `14` | Макс. возраст файлов (дней) при автоочистке `data/media/` и `data/uploads/` |
| `GWA_MEDIA_MAX_MB` | `200` | Общий лимит размера (МБ), сначала удаляются самые старые файлы |

Полезные команды:

```powershell
node inject.mjs --status         # Проверка моста и подключения к окну Antigravity
node inject.mjs --force          # Перезалить UI в открытое окно
node inject.mjs --remove         # Временно убрать UI и вернуть родные кнопки
node scripts/check.mjs           # Проверка синтаксиса, лимита 300 строк, эмодзи и лишних ссылок
node --test scripts/test.mjs     # Офлайн юнит-тесты
```

## Если что-то пошло не так

| Проблема | Причина | Что делать |
| :--- | :--- | :--- |
| Нет кнопки `Gemini web` | Antigravity открыт без `--remote-debugging-port=0` | Закрой программу и запусти через ярлык **`Antigravity (Gemini Web)`** |
| Просит войти в Google | Первый запуск или истекла сессия в отдельном профиле | Нажми **`Alt+G`**, войди на `gemini.google.com`, снова нажми **`Alt+G`** |
| Пустой список моделей | Chrome ещё догружает страницу при первом старте | Подожди пару секунд и нажми иконку обновления в меню моделей |
| Правки в `bridge/*` или `ui/*` не видны | Фоновые процессы кэшируют модули при старте | Перезапусти их через `start-silent.vbs` и выполни `node inject.mjs --force` |
| Google просит пройти проверку | Появилась капча или подтверждение входа | Нажми **`Alt+G`** и пройди проверку руками в окне Chrome |

## Удаление

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
```

С флагом `-PurgeData` скрипт также удалит папку `data/` (профиль Chrome, историю, загрузки и картинки).

## Лицензия

[MIT License](LICENSE).
