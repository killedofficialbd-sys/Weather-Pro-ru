# Weather Pro v0.038 — отдельный погодный проект

## Что изменилось
- Полностью удалён раздел FPV STRIKE из навигации и разметки Weather Pro.
- Удалены игровой JavaScript, fallback-скрипт и игровые стили.
- Удалён быстрый запуск игры с Command Center.
- Удалено управление игровыми рекордами из панели основателя.
- Из `showPage()` удалены игровые lifecycle-хуки.
- Service Worker получил новую версию `weather-pro-v0.038-weather-only`; старый игровой кэш будет очищен при активации новой версии.
- Firestore Rules обновлены для раздельных проектов: старое правило `wpGameRecords` удалено, прочие правила приложения сохранены.

## Публикация на GitHub Pages
1. Распакуйте архив.
2. Загрузите **всё содержимое** корня архива в корень репозитория.
3. В GitHub откройте Settings → Pages → Deploy from a branch.
4. Выберите `main` и `/(root)`.
5. Откройте опубликованный адрес по HTTPS.

Это статический HTML/CSS/JavaScript-проект. Node.js, npm и сборка не нужны.

## Firebase Firestore Rules
В архиве есть три одинаковых файла правил: `firestore.rules`, `rules.txt` и
`Weather_Pro_8.1_Firestore_rules.txt`. Для Firebase Console откройте Firestore
Database → Rules, вставьте полный текст из `firestore.rules` и нажмите Publish.
`firebase.json` настроен на `firestore.rules` и `firestore.indexes.json`.

Правила продолжают использовать текущую модель Weather Pro: владелец подтверждается
по Firebase Auth token; доступ обычных пользователей зависит от `signedIn()`,
проверок UID, членства в чатах/группах и схем документов; неизвестные коллекции
закрыты catch-all правилом. Правило `/wpGameRecords/{recordId}` удалено, так как
игровые рекорды больше не являются функцией Weather Pro. Старые документы этой
коллекции не удаляются автоматически.

> Важно: публикация Firestore Rules влияет на доступ к живой базе. Перед публикацией
> сверьте owner email и используемые Firebase project settings с вашим проектом.
> Не заменяйте правила в другом Firebase-проекте.

## Структура
- `index.html` — приложение Weather Pro.
- `legacy-modules__*.js` — модули функций приложения.
- `weather-pro-v17-command-center.css` — стили Command Center без игрового интерфейса.
- `weather-pro-v18-founder-ops.js/css` — панель операций основателя без управления игровыми рекордами.
- `sw.js`, `manifest.webmanifest` — PWA и кэш приложения.
- `firestore.rules`, `rules.txt`, `firestore.indexes.json`, `firebase.json` — Firebase-конфигурация.
- `3d-satellite-hybrid-map.html` — отдельная 3D-карта.

## Разделение проектов
FPV STRIKE больше не входит в Weather Pro. Для игры используй отдельный архив
`FPV-STRIKE-Standalone-v1.0.zip` и публикуй его в отдельном GitHub-репозитории.
Игра работает автономно, не обращается к Firestore и хранит локальный рекорд
в браузере.
