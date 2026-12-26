# Weather Pro — полный журнал изменений

> Единый архивный журнал проекта. Исторические записи сведены из отдельных changelog-файлов предыдущих выпусков. Текущая версия — v0.038 Weather Only; FPV STRIKE вынесен в самостоятельный проект.

## Содержание
- Weather Pro V8.2 — исправление страницы уведомлений
- WEATHER PRO V8.3 — BUTTON FEEDBACK CLEANUP
- WEATHER PRO V8.3.1 — исправление фона иконки «Люди»
- WEATHER PRO V8.4 — МУЖСКАЯ ОЗВУЧКА ПОГОДЫ
- WEATHER PRO 11.0 — HYPER INTELLIGENCE
- WEATHER PRO 11.2 — NO CLOUD FUNCTIONS
- WEATHER PRO 11.3 — FULL AVATAR DISPLAY
- WEATHER PRO 11.4 — NATIVE ANDROID WIDGET + FULL AVATAR RENDERING
- WEATHER PRO 11.4.1 — AVATAR STYLE RESTORE
- Weather Pro — Navigation and small UI fixes
- Weather Pro V11.6 — реалистичная облачная атмосфера
- WEATHER PRO — ВИЗУАЛЬНОЕ ОБНОВЛЕНИЕ ПОГОДНОЙ АТМОСФЕРЫ
- WEATHER PRO V12 — REALISTIC ATMOSPHERE
- WEATHER PRO — UPDATE 3D MAP + AI CHAT
- WEATHER PRO V13 — AI CHAT WORKSPACE FIX
- WEATHER PRO V13 — DATA ENGINE MAX
- Weather Pro V13 — исправление поля ввода и панели карты
- WEATHER PRO V14 — DATA ENGINE EXTREME
- WEATHER PRO V15 — MAP & AUTOMATION ENGINE
- WEATHER PRO V16.2 — ULTIMATE REBUILD
- WEATHER PRO V16.2.1 — UI FIXES (20.11.2026)
- WEATHER PRO V16.2.2 — ИСПРАВЛЕНИЕ WEATHER AI
- WEATHER PRO V16.2.2 — STATIC WEB / NO NODE.JS
- WEATHER PRO V17.0 — COMMAND CENTER + STORM RUNNER
- WEATHER PRO V17.1 — OWNER ADMIN CONSOLE
- WEATHER PRO V17.1.1 — ИСПРАВЛЕНИЕ ЗНАЧКА ОСНОВАТЕЛЯ И IP-ЖУРНАЛА
- WEATHER PRO V18.0 — FOUNDER OPERATIONS + STORM RUNNER 3D
- WEATHER PRO V20 — SECURITY CENTER
- Weather Pro V20.1 — исправление Firebase Push и проверка сборки
- Weather Pro V23.1 — исправления и новые возможности
- Weather Pro V24.0 — Storm Intelligence & Unified 3D Weather Map
- Weather Pro V25.0 — Predictive Earth
- Weather Pro v0.025 — WebGL 2 Stability & Settings
- Weather Pro v0.026 — Native WebGL 2 Earth & App Reliability
- Weather Pro v0.027 — 3D Satellite iframe path hotfix
- Weather Pro v0.028 — NEXT DIMENSION
- Weather Pro v0.029 — Matte Glass & Performance
- Weather Pro v0.029.1 — Matte Finish & UI Seam Fixes
- Weather Pro v0.029.2 — каталог и сенсорные состояния
- Weather Pro v0.029.3 — Call Experience
- Weather Pro v0.029.4 — Call PiP & History
- Weather Pro v0.029.5 — Voice Activity Detection
- Weather Pro v0.029.6 — Camera Orientation & Clean PiP
- Weather Pro v0.029.7 — исправление стеклянных поверхностей и иконок

---

## Weather Pro V8.2 — исправление страницы уведомлений

<!-- Объединено из CHANGELOG_V8.2_NOTIFICATION_PAGE_FIX.txt -->

1. Убраны обращения к users/{uid}/notifications из browser-only версии.
   В текущем проекте нет серверного отправителя, а Firestore Rules не открывают эту
   подколлекцию. Именно эти запросы приводили к PERMISSION_DENIED и сообщению
   «Не удалось обновить уведомления». История уведомлений этой версии хранится локально
   в браузере отдельно для каждого вошедшего пользователя.
2. Кнопка «Отметить всё прочитанным» теперь обновляет локальную историю и не выполняет
   недоступный Firestore batch-запрос.
3. Первичный snapshot сообщений используется только как исходная точка: старые сообщения
   не превращаются в новые уведомления после перезагрузки страницы.
4. При открытии чата связанные локальные уведомления помечаются прочитанными.
5. Исправлено точечное сохранение курсора прочтения одного чата без перезаписи курсоров
   остальных диалогов.
6. Возвращён синий значок сообщения; убран красный badge с глобуса нижней навигации.
7. Обновлены URL версий CSS/JS и версия кеша Service Worker, чтобы старый код не оставался
   в телефоне после обновления сайта.

Ограничение: локальная история не синхронизируется между устройствами. Настоящие push при
полностью закрытом сайте требуют доступного серверного отправителя; эта версия работает
без Cloud Functions и платного Firebase тарифа, пока сайт открыт или работает в фоне.

## WEATHER PRO V8.3 — BUTTON FEEDBACK CLEANUP

<!-- Объединено из CHANGELOG_V8.3_BUTTON_FEEDBACK_FIX.txt -->

Изменения:
- Убран стандартный прямоугольный tap-highlight Android/WebView у кнопок, ссылок и элементов управления.
- Убрана заливка активного пункта каталога на сенсорных устройствах: активный раздел теперь выделяется цветом иконки/текста без прямоугольной плашки.
- Отключено залипание hover-оформления пунктов каталога на сенсорном экране.
- Убран фон, рамка и тень у SVG-обёртки значка «Люди» в нижней навигации; сам значок и активная скруглённая кнопка сохранены.
- Сохранён focus-visible для клавиатурной навигации.
- Обновлена версия Service Worker и query CSS для сброса старого кэша.

Файлы: index.html, sw.js. Остальные файлы проекта сохранены.

## WEATHER PRO V8.3.1 — исправление фона иконки «Люди»

<!-- Объединено из CHANGELOG_V8.3.1_GLOBE_ICON_FIX.txt -->

- Убран дополнительный span-контейнер вокруг SVG глобуса в нижней навигации.
- SVG теперь является непосредственным потомком кнопки, как остальные иконки навигации.
- Для иконки принудительно отключены фон, рамка, внутренние отступы и тень.
- Отключена прямоугольная подсветка касания Android в нижней навигации; большая активная скруглённая плашка сохранена.
- Сохранён focus-visible для клавиатурной доступности.
- Обновлена версия кэша Service Worker.

Изменены: index.html, sw.js.

## WEATHER PRO V8.4 — МУЖСКАЯ ОЗВУЧКА ПОГОДЫ

<!-- Объединено из CHANGELOG_V8.4_MALE_WEATHER_VOICE.txt -->

- Заменена стандартная женская/неопределённая браузерная озвучка на мужской русский голос Denis (Piper) через бесплатный TTS.ai API.
- Для выбора голоса приложение динамически получает каталог мужских голосов; голос Denis предпочитается для русского языка.
- Для английского языка выбирается доступный мужской голос из каталога.
- API-ключ не требуется для анонимного бесплатного режима; действуют лимиты поставщика.
- Добавлен системный резервный TTS с выбором мужского голоса по имени и пониженным тоном.
- Добавлена остановка/переключение озвучки повторным нажатием.
- Обновлена версия кеша Service Worker для получения нового index.html.

Примечание: мужской голос Denis (Piper) в каталоге TTS.ai помечен как бесплатный для личного некоммерческого использования. Текст сводки отправляется сервису TTS.ai для генерации аудио. Если сервис недоступен или исчерпан бесплатный лимит, используется системная озвучка устройства.

## WEATHER PRO 11.0 — HYPER INTELLIGENCE

<!-- Объединено из CHANGELOG_11.0.txt -->

Главное обновление:
• Новый Центр погодных решений на главной странице.
• Режимы планирования: прогулка, спорт, автомобиль, велосипед.
• Индекс условий 0–100, выбирающий лучшее окно среди доступных 3-часовых прогнозных интервалов в ближайшие 24 часа.
• Показ вероятности осадков, максимального ветра, диапазона температуры и суммы осадков.
• Сигналы о грозе, дожде, ветре, снеге, сильном холоде и жаре.
• Сохранение выбранного сценария на устройстве.
• Обновлён Service Worker для доставки новой версии PWA.

Расчёты используют доступный прогноз OpenWeather. Индекс — ориентир планирования, а не официальный прогноз опасности или гарантия безопасности. Частота обновления зависит от источника данных и запроса погоды.

Weather Pro 11.2 — Browser Notifications (без серверного деплоя)
- Клиентские уведомления и счётчики работают через существующие Firestore-чаты.
- Отметки прочтения хранятся в users/{uid}.chatReads.
- Уведомления на устройстве хранятся локально в браузере.
- Отправка через Firebase Cloud Functions из этой версии удалена.
- Для доставки после полного закрытия сайта по-прежнему требуется внешний push-сервер.

## WEATHER PRO 11.2 — NO CLOUD FUNCTIONS

<!-- Объединено из CHANGELOG_11.2_NO_DEPLOY.txt -->

- Removed Firebase Cloud Functions requirement and server deployment files.
- Replaced Web Push subscription setup with browser Notification permission toggle.
- Added Firestore live listeners for incoming direct messages and friend events.
- Added local notification history and unread notification badge.
- Message read cursor is stored in the existing owner-only users/{uid}.chatReads map.
- No VAPID private key is present in browser files.
- No npm install or Firebase Functions deployment is required.
- System notifications work while the page/browser continues to run; closed-site delivery requires a separate push backend.

## WEATHER PRO 11.3 — FULL AVATAR DISPLAY

<!-- Объединено из CHANGELOG_11.3_AVATAR_FIX.txt -->

ИСПРАВЛЕНИЕ АВАТАРОК:
- Устранена причина обрезания загружаемых фотографий: прежняя compressImage() масштабировала фото по принципу cover и обрезала края до сохранения.
- Теперь фотографии вписываются в квадрат целиком с сохранением исходных пропорций.
- Свободные области аккуратно заполняются мягким размытым фоном, чтобы не появлялись резкие пустые полосы.
- Аватары аккаунта, предпросмотра профиля, пользователей, друзей и чатов отображаются с background-size: contain.
- Service Worker получил новую версию кеша, чтобы браузер загрузил исправленный интерфейс.

ВАЖНО ДЛЯ УЖЕ СОХРАНЁННЫХ ФОТО:
Если аватар был загружен до этой версии, а прежняя функция уже сохранила его обрезанную копию, недостающие края невозможно восстановить из этой копии. Нужно один раз повторно выбрать исходное фото в настройках профиля. Новые загрузки будут сохраняться полностью.

ПРОВЕРКИ:
- Проверено наличие исправленной функции с вписыванием изображения без crop.
- Проверено наличие правил полного отображения аватаров.
- Проверено обновление версии Service Worker.
- Проверка реального Firebase и внешней авторизации требует запуска на опубликованном домене.

## WEATHER PRO 11.4 — NATIVE ANDROID WIDGET + FULL AVATAR RENDERING

<!-- Объединено из CHANGELOG_11.4_WIDGET_AVATAR_FIX.txt -->

АВАТАРЫ
- Отображение аватаров переведено с CSS background-image на настоящие img-элементы.
- Для фото включён object-fit: contain и центральное позиционирование; портретные и широкие снимки не обрезаются.
- Сжатие больше не превращает фотографию в квадрат и не добавляет размытый дубликат по краям.
- Исходное соотношение сторон сохраняется; длинная сторона сжимается максимум до 640 px.
- Исправление применяется к аватару шапки, личному профилю, предпросмотру, поиску пользователей и спискам друзей/чатов.
- Изображения, уже сохранённые в старом квадратном формате, невозможно восстановить из потерянного оригинала. Чтобы получить исходное кадрирование без старой подложки, один раз загрузите оригинал заново.

ANDROID HOME-SCREEN WIDGET
- Добавлен отдельный Android Studio-проект android-widget-app с настоящим AppWidgetProvider.
- Виджет показывает город, температуру, описание погоды, погодный символ, ветер и влажность.
- Погодные данные запрашиваются у Open-Meteo; отдельный ключ не требуется.
- Для каждого экземпляра виджета можно задать свой город.
- Добавлена ручная кнопка обновления, настройка города и необязательная ссылка на размещённый сайт Weather Pro.
- Для системного обновления установлен период 30 минут; фактическое выполнение может откладываться Android.
- В существующую страницу «Виджет» добавлена инструкция сборки и размещения настоящего Android AppWidget.

ОГРАНИЧЕНИЕ СБОРКИ
- В рабочей среде отсутствует Android SDK и Gradle, поэтому APK здесь не собирался.
- В архиве лежит исходный Android Studio-проект; APK собирается локально в Android Studio.
- Непрерывная CSS-анимация недоступна для обычного системного Android AppWidget на RemoteViews. Значок и данные меняются при обновлении погоды; Android Launcher применяет системный переход между обновлёнными представлениями. Частые кадровые обновления не запускаются ради экономии батареи.

ПРОВЕРКИ
- Проверен синтаксис встроенного JavaScript.
- Проверена структура AndroidManifest.xml, XML ресурсов и Gradle Kotlin DSL на базовую целостность.
- Проверена целостность итогового ZIP.
- Реальная работа Open-Meteo и установка на физический телефон требуют сборки APK и проверки на устройстве.

## WEATHER PRO 11.4.1 — AVATAR STYLE RESTORE

<!-- Объединено из CHANGELOG_11.4.1_AVATAR_STYLE.txt -->

- Возвращено стандартное отображение загруженных аватарок в стиле V5: изображение заполняет рамку, центрируется и отображается через cover.
- Исправление применяется к аватару в шапке, предпросмотру профиля, спискам пользователей, друзьям и чатам.
- Сохранение и сжатие фотографий, профиль, синхронизация и остальные функции не менялись.
- Обновлена версия Service Worker для загрузки нового CSS из index.html.

## Weather Pro — Navigation and small UI fixes

<!-- Объединено из CHANGELOG_V11.5_NAV_LAYER_FIX.txt -->

1. Desktop navigation dropdown overlay
   - Fixed the stacking order when the header wraps onto multiple rows.
   - While a navigation group is open, the complete navigation-links layer is raised above the language/profile row.
   - The layer state is removed on outside click, Escape, page navigation, and catalog close.
   - The fix is desktop-only and does not alter the mobile full-screen section catalog.

2. Missing weather-summary icon
   - Added the missing i-sparkles SVG symbol used by the weather brief and recommendation UI.

Validation performed
   - JavaScript syntax checked for index.html, push-notifications.js, and sw.js.
   - JSON checked for manifest.webmanifest, firebase.json, and firestore.indexes.json.
   - Confirmed no duplicate HTML IDs, missing local asset paths, or unresolved SVG symbols.

Note
   - Live Firebase authentication, Firestore permissions, external weather APIs, and push delivery still need to be tested in the deployed environment with the project's real settings.

## Weather Pro V11.6 — реалистичная облачная атмосфера

<!-- Объединено из CHANGELOG_V11.6_REALISTIC_CLOUDS_RU.txt -->

Что изменено:
- Убрана старая отрисовка облаков простыми одинаковыми эллипсами.
- Встроена детализированная прозрачная облачная текстура с объёмными башнями, естественными краями, светлыми верхушками и затемнённым основанием.
- Облачный слой плавно смещается в зависимости от ветра; используется мягкое движение без резких скачков и повторяющихся тайлов.
- Яркость и цвет облаков автоматически меняются для обычной облачности, дождя, снега, тумана, грозы и ночного времени.
- Прозрачность эффекта учитывает фактическую облачность; при переменной облачности солнечный слой остаётся видимым сквозь облака.
- Текстура встроена непосредственно в index.html: дополнительные изображения рядом с файлом не нужны.
- Canvas по-прежнему не перехватывает нажатия и не блокирует меню, карточки или кнопки.
- Обновлена версия Service Worker, чтобы установленная PWA получила новую сборку.

Проверки:
- Проверен синтаксис всех inline JavaScript-блоков.
- Проверен запуск погодной сцены в Chromium для облачности, переменной облачности, дождя, снега и грозы.
- Проверен вывод на мобильном и широком экране; ошибок страницы при тесте сцены не обнаружено.
- Полная проверка Firebase и внешнего погодного API не выполнялась.

Firebase-конфигурация, Firestore Rules и остальные разделы приложения не менялись.
Storage Rules не добавлялись.

## WEATHER PRO — ВИЗУАЛЬНОЕ ОБНОВЛЕНИЕ ПОГОДНОЙ АТМОСФЕРЫ

<!-- Объединено из CHANGELOG_VISUAL_ATMOSPHERE_RU.txt -->

Дата: 17.11.2026

Что изменено
- Переработан атмосферный фон: вместо простых CSS-полос и точек используется отдельный Canvas-слой позади интерфейса.
- Реализованы погодные сцены: ясное небо с объёмным солнечным диском, облачность, дождь, снег, гроза с редкими вспышками молнии и туман.
- Сцена выбирается по текущему ответу OpenWeather (тип/код погоды, количество облаков, осадки за последний час, ветер, время восхода и заката).
- Сила и наклон осадков учитывают фактическую интенсивность и ветер; дневная/ночная сцена ориентируется на данные sunrise/sunset.
- Обновлены глубина фона, поверхности карточек, визуальная иерархия и состояния фокуса интерактивных элементов.
- Слой эффектов не перехватывает нажатия, не перекрывает меню и элементы управления.
- Добавлены ограничения частоты отрисовки и масштаба Canvas; при скрытой вкладке цикл останавливается. Учитываются prefers-reduced-motion и режим экономии данных.

Что намеренно не менялось
- Новые разделы и дополнительные функции не добавлялись.
- Firebase, Firestore Rules, ключи API, источники данных, структура авторизации и существующие функции приложения не менялись.
- push-notifications.js, push-notifications.css и остальные локальные ресурсы сохранены.

Проверки
- Синтаксис встроенного JavaScript: пройден.
- Разбор CSS: ошибок не найдено.
- HTML-аудит: дублирующихся id и отсутствующих локальных ссылок не найдено.
- Canvas smoke test: отрисовка режимов clear/clouds/rain/snow/thunder/fog пройдена на mock-контексте.
- Полный end-to-end тест с живым OpenWeather API и Firebase в этой среде не выполнялся.

## WEATHER PRO V12 — REALISTIC ATMOSPHERE

<!-- Объединено из CHANGELOG_V12_REALISTIC_ATMOSPHERE_RU.txt -->

Основа: последняя сборка V11.6 REALISTIC CLOUDS.

Добавлено:
- Мягкие объёмные солнечные лучи, зависящие от облачности и времени суток.
- Рассветная/закатная атмосферная окраска по доле светового дня между sunrise и sunset.
- Тонкие капли и водяные дорожки на переднем плане во время дождя и грозы.
- Более выраженная ветровая метель: снос снежинок и короткие снежные шлейфы при сильном ветре/снегопаде.
- Многослойный движущийся туман с разной плотностью по высоте.
- Атмосферная засветка облаков и сцены при вспышке молнии.
- Более глубокие стеклянные поверхности карточек и аккуратные световые акценты.
- Обновлена версия Service Worker для корректного обновления кэша V12.

Сохранено:
- Существующая структура и разделы приложения.
- Firebase-конфигурация, Firestore Rules и прочие настройки проекта.
- Существующие погодные API и логика определения погодного состояния.
- Все эффекты рисуются на декоративном canvas с pointer-events:none.
- Учитываются prefers-reduced-motion, saveData, скрытая вкладка и мобильная плотность пикселей.

Проверки:
- Проверен синтаксис встроенного JavaScript через Node.js.
- Проверена структура HTML и состав архива.
- Полноценный сетевой запуск с реальными Firebase/API в этой среде не подтверждён.

## WEATHER PRO — UPDATE 3D MAP + AI CHAT

<!-- Объединено из CHANGELOG_V13_3D_AI_CHAT_UPGRADE_RU.txt -->

Добавлено:
- Новая 3D-спутниковая карта внутри раздела «Карта» (файл 3d-satellite-hybrid-map.html).
- Режимы «Карта», «Спутник», «Гибрид», наклон 3D, геолокация и переключение день/ночь.
- 3D-экструзия зданий на данных OpenFreeMap; снимки Esri World Imagery.
- Передача координат и названия активного города Weather Pro во встроенную карту.
- Адаптация iframe к мобильному экрану, кнопки перезагрузки и полноэкранного режима.
- Отдельный компактный рабочий экран Weather AI: область сообщений занимает доступную высоту, поле отправки остаётся внизу, выбор модели и подсказки прокручиваются горизонтально.
- Автопрокрутка к последнему сообщению, отправка клавишей Enter, защита от повторной отправки во время запроса.
- Переходы «Спросить Weather AI» из других разделов открывают именно чат, а не Climate Twin.
- Новый файл карты добавлен в PWA shell cache; версия Service Worker обновлена.

Важно:
- Для загрузки карты, спутниковых тайлов и 3D-данных требуется интернет.
- Кнопка «Эффект дождя» запускает только декоративную анимацию капель; фактический радар осадков остаётся в существующей погодной карте RainViewer.
- Детальность 3D-зданий зависит от наличия геоданных района.
- Существующие Firebase, прогнозы, модели AI, социальные функции и Data Engine не удалялись.


ИСПРАВЛЕНИЕ СБОРОЧНОЙ ОШИБКИ И МОБИЛЬНОГО AI-ЧАТА
- Удалены ошибочно выведенные браузером буквальные символы \\n перед закрывающими тегами head/body.
- Мобильный AI-чат закреплён между шапкой приложения и нижней навигацией; высота пересчитывается при повороте экрана и открытии клавиатуры.
- Убрана автоматическая фокусировка поля при открытии AI, чтобы клавиатура не перекрывала чат.
- История сообщений прокручивается отдельно; панель ввода остаётся внизу.
- Быстрые вопросы объединены в одну горизонтальную ленту.
- Поле ввода стало многострочным: Enter отправляет, Shift+Enter добавляет строку.
- Запрос AI использует единый блок try/finally, блокирует повторную отправку до завершения и корректно удаляет индикатор загрузки.

## WEATHER PRO V13 — AI CHAT WORKSPACE FIX

<!-- Объединено из CHANGELOG_V13_AI_CHAT_WORKSPACE_FIX_RU.txt -->

Исправления мобильного экрана Weather AI:
- Прокрутка документа блокируется, пока открыт мобильный чат; прокручивается только история сообщений.
- Панель выбора модели и быстрых вопросов перемещена в отдельное раскрывающееся меню «Инструменты».
- История переписки занимает свободное место между заголовком и полем отправки.
- Поле ввода и кнопка отправки выровнены по высоте; поле автоматически растёт до ограничения по высоте.
- Меню инструментов закрывается после выбора модели или запуска быстрого вопроса.
- Высота рабочей области пересчитывается при изменении ориентации и появлении экранной клавиатуры.
- Обновлена версия кэша Service Worker, чтобы браузер получил новую разметку и стили.

Основные разделы, Firebase, погодные API, модели AI и 3D-карта сохранены.

## WEATHER PRO V13 — DATA ENGINE MAX

<!-- Объединено из CHANGELOG_V13_DATA_ENGINE_MAX_RU.txt -->

Что обновлено:
- Новый Data Engine Control Center с индексом доступности и сводкой задержек API.
- Реальные проверки OpenWeather Current, Forecast, Air Pollution и Geocoding.
- Проверки Open-Meteo Forecast, Multi-model, Air Quality и Historical Archive.
- Проверка метаданных радара RainViewer.
- Проверка инициализации Firebase-клиента без чтения/записи пользовательских документов.
- Контроль качества наблюдений, координат, прогноза, временных меток, согласованности моделей и локального кэша.
- Мониторинг сетевой среды, квоты Storage API, Cache Storage, IndexedDB и Service Worker.
- Локальный журнал результатов и экспорт диагностического JSON / CSV.
- Тайм-аут 9 секунд на внешний API-запрос; пропущенные проверки отдельно отмечаются и не считаются ошибками.
- API-ключи, токены, UID, email и содержимое Firebase-документов не включаются в отчёты.

Сохранено:
- Предыдущие погодные функции и визуальные эффекты V12.
- Firebase конфигурация и Firestore Rules без изменений.
- storage.rules не добавлялся.

Ограничения:
- Firebase отображается как инициализированный клиент; серверное чтение Firestore намеренно не выполняется, чтобы не затрагивать пользовательские правила и документы.
- Доступность и квоты внешних API зависят от сети и тарифов поставщиков; Data Engine не показывает неподтверждённые лимиты.
- Данные об устройстве ограничены тем, что открыто предоставляет браузер.

- Проверочные запросы используют уникальную метку и проходят напрямую в сеть в обход Service Worker cache, чтобы кэшированные ответы не выдавались за проверку живого API.

## Weather Pro V13 — исправление поля ввода и панели карты

<!-- Объединено из CHANGELOG_V13_INPUT_MAP_CONTROLS_FIX_RU.txt -->

- Поле AI теперь имеет стабильную высоту до ввода текста; placeholder не обрезается.
- Текстовое поле автоматически растёт до заданного предела.
- Кнопка отправки выровнена по высоте с полем.
- Кнопки карты перенесены в компактное меню настроек (шестерёнка).
- В меню сохранены 3D, геолокация, визуальные осадки и день/ночь.
- Добавлены сброс ракурса и ориентация на север.
- Основная карта и существующая логика приложения сохранены.

## WEATHER PRO V14 — DATA ENGINE EXTREME

<!-- Объединено из CHANGELOG_V14_DATA_ENGINE_EXTREME_RU.txt -->

НОВЫЕ ФУНКЦИИ DATA ENGINE
- Advanced Data Lab с глубоким аудитом целостности текущих наблюдений и прогноза.
- Контроль физических диапазонов значений, времени наблюдения, порядка временных меток, дубликатов, пропусков и резких скачков температуры.
- Сравнение OpenWeather и Open-Meteo по текущей температуре, влажности и скорости ветра с учётом различий источников.
- Performance Lab: три независимых сетевых запроса с медианной задержкой, максимальным откликом и джиттером.
- Локальный JavaScript micro-benchmark; не выдаётся за измерение физической загрузки CPU или RAM.
- Forecast Verification: локальное сохранение точек прогноза и последующее сопоставление с фактическими наблюдениями; расчёт MAE по доступным совпадениям.
- Cache Manager: оценка количества/объёма записей, обнаружение просроченного кэша, резервное копирование и восстановление только погодного кэша.
- Безопасная очистка только просроченных записей погодного кэша после подтверждения.
- PWA update check: запрос обновления Service Worker без автоматической активации и принудительной перезагрузки.
- Permission Inspector: чтение поддерживаемых статусов разрешений без вызова системных запросов.
- Runtime Error Journal: локальная фиксация window.error и unhandledrejection.
- Опциональный foreground auto-monitor с интервалом 5/15/30 минут; работает только при открытом видимом разделе Data Engine.
- Полный JSON и автономный HTML-отчёт.
- Схема data lineage и расширенная сводка.

БЕЗОПАСНОСТЬ И ОГРАНИЧЕНИЯ
- Сравнение провайдеров и сетевой бенчмарк запускаются только по явному нажатию.
- Автоконтроль выключен по умолчанию.
- В отчёты не включаются API-ключи, токены, UID, email и содержимое Firebase-документов.
- Firebase SDK и Firestore Rules не изменены; личные Firestore-документы не читаются.
- Импорт принимает только проверенные записи погодного кэша; остальные LocalStorage-ключи не затрагиваются.
- Нельзя достоверно прочитать реальные квоты API-провайдеров, физический CPU/RAM или закрытое содержимое аккаунта только из браузера.
- Достоверность Forecast Verification зависит от того, как часто приложение обновляется и сохраняет прогнозы и наблюдения.

СОХРАНЕНО
- Погодный интерфейс V12, реалистичная атмосфера, карты, прогнозы и прежние разделы.
- Все существующие Firebase настройки и Firestore Rules.
- storage.rules не добавлялся.

## WEATHER PRO V15 — MAP & AUTOMATION ENGINE

<!-- Объединено из CHANGELOG_V15_MAP_AUTOMATION_3D_EARTH_RU.txt -->

1) WEATHER MAP ENGINE
- Added atmospheric pressure overlay to the existing OpenWeather map layers.
- Added base-map switch between OpenStreetMap streets and CARTO dark tiles.
- Added live overlay opacity control.
- Added map source/status display and tile-error handling.
- When OpenWeather precipitation tiles repeatedly fail and RainViewer radar frames are available, the map switches to the historical radar layer. It is explicitly labelled as historical data, not a forecast.
- Existing RainViewer timeline/playback is preserved.

2) WEATHER AUTOMATION ENGINE
- Added opt-in foreground scheduler for current weather/forecast and RainViewer metadata refresh.
- Added 15/30/60-minute user interval settings, enabled modules, manual run, and reset.
- Automation pauses while offline or while the page is hidden.
- Adaptive interval slows requests on Save-Data / 2G / battery-saver contexts.
- Added capped exponential retry backoff.
- Added Open-Meteo as a real backup provider when OpenWeather current/forecast requests fail.
- Fallback weather is converted into the existing Weather Pro current/forecast data shape before rendering and caching.
- No background worker sends data or runs a persistent remote task.

3) REALISTIC 3D EARTH
- Replaced the main globe experience with a Three.js WebGL planet scene.
- Uses independent surface, city-light, cloud-shell, and atmospheric-rim textures/materials.
- Added tilted 23.44-degree axial orientation, axis markers, equator ring, optional graticule, star field, sun-direction lighting, and globe rotation.
- Earth surface and cloud shell rotate at independent speeds.
- Added active-city and favourite-city markers, pointer drag, wheel zoom, and visibility-aware rendering.
- If WebGL, CDN, or Earth textures fail, the original D3 globe remains as a fallback.
- Textures are loaded from the Three.js examples texture set via jsDelivr; first online load is required, and browser/PWA caching may retain them.

4) APP COMPATIBILITY
- Preserved existing Firebase integration, Firestore rules files, weather modules, user features, and Storage-free architecture.
- Updated Service Worker cache version and manifest branding to V15.
- No storage.rules added. No Firestore rules changed.

VERIFICATION
- Static HTML/JavaScript checks, duplicate-ID checks, service-worker version checks, and ZIP integrity checks are performed on this package.
- Live provider API responses and actual mobile WebGL rendering must still be tested in the target browser/device. The Three.js/texture CDN requires internet access on first use.

DATA AND ATTRIBUTION
- © OpenStreetMap contributors; dark basemap © CARTO.
- Radar tiles and metadata: RainViewer (historical frames). See https://www.rainviewer.com/.
- Weather overlays and current/forecast data: OpenWeatherMap.
- Forecast fallback: Open-Meteo.
- Planet textures: Three.js examples texture assets (served from jsDelivr).

## WEATHER PRO V16.2 — ULTIMATE REBUILD

<!-- Объединено из CHANGELOG_V16_ULTIMATE_REBUILD_RU.txt -->

===================================

ОСНОВА И СОХРАНЕНИЕ
-------------------
- Сборка начата заново с оригинального V14.zip.
- Сохранены старые страницы, карта, глобус, погодные сценарии, AI, Firebase Auth/Firestore, друзья, чаты, Data Engine, Device Engine и PWA.
- Логика и правила коллекции `publicProfiles` не перерабатывались.
- Не вносились посторонние изменения в старые погодные расчёты и резервные сценарии.

ИНТЕРФЕЙС И ДОСТУПНОСТЬ
----------------------
- Добавлен адаптивный центр состояния на главной странице: погода, свежесть, сеть, устройство и PWA.
- Обновлены визуальные поверхности, карточки, панели, поля и мобильная адаптация через `v16/v16-ui.css`.
- Удалён лишний закрывающий `</style>` рядом с блоком стилей.
- Полям управления без программной подписи добавлены `aria-label`, а для пользовательского файла аватара — связанная подпись.

ПРОФИЛЬ И BASE64
----------------
- Добавлен локальный профильный кэш по Firebase UID.
- Имя, город, описание, выбранная иконка и фотография восстанавливаются до чтения Firestore.
- При загрузке аккаунта пустые/устаревшие поля Firestore не должны затирать локальную Base64-фотографию и имя.
- Фото сжимаются до JPEG Base64 data URI; стараемся удержать результат примерно в пределах 120 000 символов, верхняя граница — 150 000.
- Base64 хранится в локальном профиле и в существующих полях `avatar` коллекций `users` и `publicProfiles`. Firebase Storage не используется.

WEATHER AI
----------
- Добавлено сохранение истории по UID в localStorage и в приватную Firestore-подколлекцию `users/{uid}/aiHistory/main`.
- Контекст последних сообщений передаётся в запрос модели.
- Добавлены голосовой ввод и озвучивание последнего ответа, если браузер поддерживает Web Speech API.
- Добавлена callable Cloud Function `weatherAI` с авторизацией и квотой 15 запросов в минуту на UID; при неразвёрнутой функции используется существующий резервный API.

SOCIAL И PUSH
-------------
- Добавлена пагинация старых сообщений по 100 элементов, отдельно от живого списка последних 200 сообщений.
- Подсчёт непрочитанных сообщений переведён на запрос после сохранённого курсора чтения с ограничением 500 документов за запрос.
- Добавлена регистрация FCM-токена браузера в закрытом `users/{uid}/devices`.
- Добавлена Cloud Function `notifyChatRecipient` для отправки Push при новом сообщении.
- В Service Worker добавлен обработчик фоновых Firebase Messaging уведомлений.
- Для активации нужны опубликованные правила, развёртывание Functions, VAPID public key и HTTPS.

DEVICE / ANDROID / PWA
---------------------
- Добавлена диагностика доступных браузеру характеристик: потоки CPU, оценка памяти (если раскрывается), сеть, WebGL, батарея, хранилище и PWA.
- Добавлен экспорт JSON-отчёта по доступным характеристикам без токенов и личных данных.
- Добавлен отдельный Android Studio-проект `android-widget/`: выбор города/координат, температура, ощущаемая температура, ветер, дневной диапазон, ручное и периодическое обновление через WorkManager.
- Обновлены manifest и shell-cache version Service Worker.

ЧТО ТРЕБУЕТ НАСТРОЙКИ
---------------------
- `firebase deploy --only functions` для серверного AI и фоновых чат-Push.
- VAPID public key в `v16/v16-config.js` и разрешённый HTTPS-домен для Web Push.
- Сверка и публикация `rules.txt` для приватных подколлекций V16.
- Сборка Android APK отдельно в Android Studio; готовый APK в ZIP не включён.

ЧТО НЕ МОЖЕТ БЫТЬ ПОДТВЕРЖДЕНО СТАТИЧЕСКИ
-----------------------------------------
Реальный вход Google, чтение/запись Firestore в действующем Firebase-проекте, доставка FCM, ответы внешних погодных/AI API и установка Android-виджета требуют тестирования в окружении владельца проекта.


WEATHER PRO V16.2 — COMPLETE ULTIMATE FOLLOW-UP

- Main application JavaScript split into ordered local modules under src/legacy-modules/.
- Unified Map Engine workspace added for existing weather layers, RainViewer radar, 3D globe and 3D satellite map.
- Weather UV gauge now uses the actual Open-Meteo current uv_index field; when it is unavailable the UI shows no data instead of an estimate.
- Removed hard-coded sample forecast temperatures. Offline cache remains preferred; without real or cached data the forecast panel clearly reports unavailability.
- Social chat adds per-member Firestore state for delivered/read receipts and short-lived typing status.
- PWA updates no longer auto-activate on installation; the user receives an explicit update prompt.
- Refreshed shared design system for older and newer pages, forms, navigation, cards and mobile layouts.
- The publicProfiles rules block and its existing visibility/search behavior are intentionally preserved.
- Profile avatars remain Base64 (compressed) in Firestore/local per-UID cache; Firebase Storage is not used.

SETUP NOTE: Deploy the revised Firestore rules before testing chat receipts/typing. Cloud Functions, Push/VAPID and the separate Android widget still require Firebase / Android Studio setup described in their folders.


WEATHER PRO V16.2 — STABILITY FOLLOW-UP

- Finalized the 13-file classic-script split while preserving the original execution order.
- Map workspace status now separates active layer from provider/status text and reads the real legacy map state.
- Leaving a chat expires the typing lease and clears both delivery/read cursor display state.
- Accuracy Lab now correctly records actual temperatures of exactly 0°C and identifies the active weather source generically.
- Updated asset and Service Worker cache versions to force clients to fetch the V16.2 build.

## WEATHER PRO V16.2.1 — UI FIXES (20.11.2026)

<!-- Объединено из CHANGELOG_V16.2.1_UI_FIX_RU.txt -->

1. Перемещён блок «Центр управления» с главной страницы в раздел Data Engine. Блок не дублируется: его исходные идентификаторы и обработчики сохранены.
2. Удалено отображение этого блока на главной странице.
3. Поле ввода Weather AI и кнопки голосового ввода, озвучивания и отправки собраны в единую панель действий. На узких экранах кнопки остаются в одном ряду и не разъезжаются по разным углам.
4. Обновлён cache key Service Worker и precache URL CSS для принудительного получения новой версии интерфейса.

Проверки:
- JavaScript-файлы проекта проверены через node --check.
- Встроенные JavaScript-блоки проверены.
- CSS проверен парсером.
- HTML: 681 ID, дубликатов нет.
- Все 80 полей ввода/выбора/текста имеют ID или доступную подпись.
- Центр управления: 0 экземпляров на главной и 1 в Data Engine.
- AI composer: поле и 3 действия находятся в одной группе управления.

Изменения намеренно ограничены расположением центра управления и компоновкой панели Weather AI, плюс обновлением версии кэша.

## WEATHER PRO V16.2.2 — ИСПРАВЛЕНИЕ WEATHER AI

<!-- Объединено из CHANGELOG_V16.2.2_AI_REPLY_FIX_RU.txt -->

1. Возвращён прежний прямой запрос Weather AI к Pollinations: отправляется текущее сообщение и актуальный погодный контекст, без ожидания Firebase Cloud Function.
2. Запрос AI имеет тайм-аут 35 секунд, поэтому индикатор не должен крутиться бесконечно.
3. Сохранение сообщений в LocalStorage/Firestore выполняется отдельно и не блокирует получение ответа.
4. Исправлена гонка восстановления истории: поздняя загрузка Firestore больше не должна очищать активный диалог во время ответа; локальные сообщения перечитываются перед объединением.
5. Внешний интерфейс чата и остальные разделы не менялись.

Примечание: работа внешнего Pollinations API зависит от доступности самого сервиса и интернет-соединения.

## WEATHER PRO V16.2.2 — STATIC WEB / NO NODE.JS

<!-- Объединено из CHANGELOG_V16.2.2_STATIC_WEB_NO_NODE_RU.txt -->

==============================================

- Удалены package.json, функции Firebase на Node.js и инструкция их развёртывания.
- Из firebase.json удалена секция Cloud Functions; конфигурация Firestore сохранена.
- Удалён Firebase Functions browser SDK и вызов callable weatherAI.
- Weather AI переключён на существующий прямой браузерный API Pollinations.
- Сохранены Firebase Auth, Firestore, интерфейс, модули сайта и PWA.
- Сохранены клиентские уведомления и отслеживание непрочитанных сообщений.
- Автоматическая серверная отправка FCM при новом сообщении больше не входит в сборку.
- Проект предназначен для статического HTTPS-хостинга; Node.js/npm не требуются.

## WEATHER PRO V17.0 — COMMAND CENTER + STORM RUNNER

<!-- Объединено из CHANGELOG_V17.0_COMMAND_CENTER_GAME_RU.txt -->

=================================================

1. Добавлен отдельный экран Command Center с клиентской диагностикой:
   - JavaScript runtime;
   - Firebase SDK и состояние активной авторизации;
   - готовность клиентского Firestore SDK;
   - статус соединения браузера;
   - поддержка Service Worker / PWA;
   - доступность LocalStorage;
   - наличие последних погодных данных.
2. Добавлен экспорт отчёта Command Center в JSON. В отчёт не включаются email,
   UID, токены, содержимое профиля или личные документы Firestore.
3. Добавлен визуальный значок «Основатель Weather Pro» для активной Firebase-сессии
   с email killedofficialbd@gmail.com. Значок вычисляется только по email текущего
   пользователя Firebase Auth, а не по изменяемому тексту профиля или кэшу.
   Значок показывается в личном профиле активной сессии. Это визуальная отметка интерфейса,
   не механизм выдачи административных прав и не изменение publicProfiles / Firestore Rules.
4. Добавлена встроенная 2D-аркада Storm Runner:
   - управление клавишами A/D, стрелками и сенсорными кнопками;
   - препятствия-молнии и собираемые энергетические сферы;
   - счёт, время, лучший результат и сохранение рекорда локально;
   - пауза, сброс и повторный запуск.
5. Новые CSS/JS-файлы подключены как обычные статические веб-ресурсы.
6. Service Worker cache version обновлён, новые файлы добавлены в офлайн-shell.

Требования: HTML/CSS/JavaScript и существующий Firebase Web SDK. Node.js, npm,
сборка и серверные функции для Command Center и Storm Runner не нужны.

Существующие страницы и функции V16.2.2 не удалялись. Firestore rules и publicProfiles
не изменялись. Новые функции не создают и не изменяют документы Firebase.

## WEATHER PRO V17.1 — OWNER ADMIN CONSOLE

<!-- Объединено из CHANGELOG_V17.1_OWNER_ADMIN_RU.txt -->

======================================

Добавлено:
- Отдельная админ-панель, доступная аккаунту killedofficialbd@gmail.com.
- Проверка роли по email claim Firebase Authentication, а не по локальному профилю.
- Список публичных профилей из существующей коллекции publicProfiles с поиском и пагинацией.
- Приостановка и восстановление новых операций Firestore через owner-only документы.
- Append-only журнал административных действий.
- Импорт CSV access-логов хостинга с локальным просмотром IP без загрузки файла в Firebase.
- Защищённая маршрутизация: не-владелец не может открыть админ-экран через showPage().
- Обновлены rules.txt, копия правил и Service Worker cache.

Ограничения статической сборки:
- Firebase Authentication аккаунт не отключается полностью, токены не отзываются.
- IP автоматически не собираются: достоверный IP посетителя требует server-side endpoint
  или access-логов хостинга. CSV импортируется только локально в браузере.
- Администратору не предоставляется доступ к личным сообщениям, паролям, приватным
  users-документам и AI history. Схема publicProfiles не менялась.
- Новые Firestore Rules нужно вручную опубликовать в Firebase Console; до публикации
  Firestore отклонит операции wpAdminSuspensions и wpAdminAudit.

Node.js, npm, package.json и серверная сборка не добавлялись.

## WEATHER PRO V17.1.1 — ИСПРАВЛЕНИЕ ЗНАЧКА ОСНОВАТЕЛЯ И IP-ЖУРНАЛА

<!-- Объединено из CHANGELOG_V17.1.1_FOUNDER_BADGE_IP_LOGS_RU.txt -->

1. Исправлено отображение значка «ОСНОВАТЕЛЬ WEATHER PRO». Ранее CSS display:inline-flex переопределял HTML hidden, поэтому значок мог отображаться у всех аккаунтов. Добавлено явное правило [hidden]{display:none!important}.
2. Проверка владельца привязана только к подтверждённому Firebase Auth currentUser после первого auth-state callback. Кэш профиля и устаревший fbUser не используются как доказательство личности.
3. Значок и ссылка в админ-панель синхронизируются после изменения состояния Firebase Auth.
4. Добавлен публичный компактный значок рядом с основателем в результатах поиска, списке друзей, списке диалогов, заголовке личного чата и сообщениях. Он строится по email из publicProfiles, который по действующим Firestore Rules должен совпадать с Firebase Auth.
5. Улучшен локальный CSV-просмотр IP-журналов: запятая, точка с запятой и табуляция; поддержаны распространённые названия полей Cloudflare/access-логов (например ClientIP, ClientRequestURI, EdgeResponseStatus).
6. IP-файл по-прежнему обрабатывается только в браузере администратора и не загружается в Firebase. Статический сайт не получает IP других посетителей автоматически; связь IP с Firebase UID/email возможна только если такие поля действительно присутствуют в выгрузке.
7. Обновлена версия Service Worker, чтобы браузеры получили исправленные CSS/JS без старого PWA-кэша.

Firebase Rules и блок publicProfiles не изменялись. Node.js, npm, package.json и серверная часть не добавлялись.

## WEATHER PRO V18.0 — FOUNDER OPERATIONS + STORM RUNNER 3D

<!-- Объединено из CHANGELOG_V18.0_FOUNDER_OPERATIONS_3D_RU.txt -->

Панель основателя объединяет операционные инструменты:
- Живой центр новых пользователей с уведомлением о новых регистрациях и статистикой за последние 14 дней (последние 500 профилей с registeredAt).
- Живой мониторинг технических ошибок авторизованных браузерных клиентов.
- Просмотр и удаление отправленных результатов Storm Runner.
- История изменений имени, города, описания и состояния аватара.
- Настройка режима обслуживания сайта и публичного сообщения с обновлением статуса в реальном времени.

Storm Runner переведён на 3D WebGL / Three.js: трёхмерный дрон, грозовая сцена,
электрические препятствия, энергетические ядра, ускорение, четыре направления
управления, пауза и локальные рекорды. При недоступности WebGL/Three.js остаётся
резервный 2D-режим из предыдущей версии.

Карта: переработана нижняя панель управления на мобильных устройствах — компактная
сворачиваемая панель: по умолчанию карта почти полностью свободна, инструменты открываются одной кнопкой и автоматически скрываются после выбора.

Firebase:
- Добавлено поле registeredAt в publicProfiles при синхронизации профиля.
- Новые коллекции: wpClientErrors, wpGameRecords, wpProfileHistory,
  wpFounderEvents, wpSiteConfig.
- Существующие правила publicProfiles не изменены.
- Для новых функций необходимо опубликовать обновлённые rules.txt в Firebase Console.

Ограничения:
- Статическая сборка не включает Node.js / Admin SDK / серверные функции.
- Мониторинг ошибок зависит от активного Firebase-входа и Firestore Rules.
- Результаты игры отправляются с клиента и не являются античит-защищёнными.
- При обслуживании Rules блокируют обычные Firestore-операции; Firebase Auth
  как сервис по-прежнему может принимать вход. Полноценное серверное обслуживание
  и глобальное отключение Auth требуют серверной инфраструктуры.
- Трёхмерный режим загружает Three.js из jsDelivr; при ошибке CDN используется
  резервный локальный 2D-режим.

Node.js, npm, package.json и node_modules не требуются.

Для устройств с сенсорным вводом или малым объёмом памяти Three.js автоматически снижает pixel ratio и отключает динамические тени, чтобы уменьшить нагрузку на мобильный GPU.

Резервная 2D-игра теперь поддерживает все сенсорные направления, ускорение и отправку результатов в таблицу рекордов для вошедших пользователей, если WebGL / CDN недоступны.

## WEATHER PRO V20 — SECURITY CENTER

<!-- Объединено из CHANGELOG_V20_SECURITY_CENTER_RU.txt -->

=================================

Добавлено
--------
- Новый Security Center в разделе настроек.
- Подтверждение email: отправка письма и обновление статуса.
- Усиленная политика пароля при новой регистрации и в форме смены пароля; добавлена инструкция по серверной Password Policy в Firebase Console.
- TOTP MFA через приложение-аутентификатор при включённой поддержке Identity Platform.
- MFA sign-in flow для TOTP при входе через Email/Password или Google.
- Повторная аутентификация перед сменой пароля, приостановкой/восстановлением аккаунта, удалением рекорда и изменением режима обслуживания.
- Запись сведений об устройствах браузера и личная история событий безопасности.
- Firestore Rules ограничивают схему users/publicProfiles, добавляют приватные securityEvents/securitySessions и требуют подтверждённый email для основателя.
- Добавлен совместимый файл HTTP-заголовков _headers для поддерживающих этот формат статических хостингов.
- Service Worker обновлён и предварительно кэширует новый модуль безопасности.

Не добавлялось по требованиям
----------------------------
- CAPTCHA и любые новые проверки CAPTCHA.
- DDoS-защита.
- Все перечисленные антиспам-функции и лимиты частоты действий.
- Серверный AI-прокси, квоты внешних API, серверное хранение API-ключей и журнал внешних API.
- Node.js, npm, package.json, Cloud Functions, Cloud Run и любой Node.js backend.

Важно
-----
Опубликуйте обновлённый rules.txt в Firebase Console → Firestore Database → Rules.
Для TOTP включите TOTP MFA в Firebase Authentication with Identity Platform.
Security event log и устройство — клиентские записи для личного контроля, не серверные forensic-логи.
Статический проект не может отозвать refresh-токены на других устройствах без Admin SDK.

## Weather Pro V20.1 — исправление Firebase Push и проверка сборки

<!-- Объединено из CHANGELOG_V20.1_PUSH_FIX_RU.txt -->

ИСПРАВЛЕНО
----------
- Удалён ошибочный вызов .catch() у firebase.messaging.isSupported(): в compat API эта проверка возвращает boolean. Проверка теперь корректно принимает и boolean, и Promise.
- Проверка поддержки Firebase Messaging выполняется до запроса разрешения браузера.
- Push-регистрация явно регистрирует ./sw.js и проверяет, что Service Worker активен и использует нужную область действия.
- Добавлена защита от повторного одновременного запуска регистрации и повторного подписывания на foreground-сообщения.
- Добавлена проверка смены аккаунта во время регистрации, наличие Web Crypto API, VAPID-ключа и нужных Firebase-методов.
- Уточнено сообщение интерфейса: этот статический архив регистрирует FCM-устройство, но не содержит сервера, который автоматически отправляет Push при новых событиях.
- Обновлены URL версии исправленного JS и версия кэша Service Worker, чтобы установленное PWA не продолжало использовать старый код.

ПРОВЕРКИ
--------
- Проверен синтаксис всех отдельных JavaScript-файлов и встроенных script-блоков index.html.
- Проверены локальные ссылки на CSS/JS/изображения и уникальность HTML id.
- Проверен баланс фигурных скобок в CSS.
- Проведён браузерный smoke-test исправленной ветки Push с compat-совместимой boolean-проверкой.

ОГРАНИЧЕНИЕ
-----------
Для автоматической доставки новых Push при полностью закрытом приложении по-прежнему нужен внешний сервер-отправитель FCM. Один GitHub Pages сайт может зарегистрировать токен, но не может самостоятельно отправлять FCM-сообщения.

## Weather Pro V23.1 — исправления и новые возможности

<!-- Объединено из CHANGELOG_V23.1_RU.md -->

### Messenger

- Исправлено извлечение Base64 из Data URL у MediaRecorder: MIME-строки вида `video/webm;codecs=vp8,opus` больше не обрезаются по запятой внутри списка кодеков.
- Добавлено восстановление старых повреждённых Base64-строк с фрагментом `;base64,`, который сохранялся в некоторых видеокружках V21. Декодирование теперь проверяет символы, длину и итоговый размер файла.
- Исправлено отображение аватаров других участников в заголовке личного чата, сообщениях, приглашении на звонок, окне звонка и ленте погодных наблюдений. При отсутствии фото показываются инициалы или выбранная иконка.
- Входящие вызовы теперь слушаются Firestore-запросом только по `calleeId`, без сортировки и составного индекса `calls`. Добавлены понятные сообщения об ошибках Firestore/ICE и сетевом сбое WebRTC.
- Добавлена конфигурационная точка для пользовательского TURN-сервера в `weather-pro-v23-config.js`; секреты провайдера не вшиваются в проект.
- Убрано принудительное CSS-зеркалирование локального видео звонка и предпросмотра видеокружков. Используется исходная ориентация камеры.
- Добавлены групповые чаты на 3–10 участников с выбором существующих друзей.
- Добавлены ответы на сообщения, пять типов реакций, редактирование своих текстовых сообщений, закрепление/открепление и баннер закреплённого сообщения.
- Группы, их сообщения, реакции и вложения используют отдельные Firestore-пути `groupChats`; Firebase Storage и Node.js не требуются.

### Публикация

1. Загрузить содержимое папки `V22` на хостинг вместо старых файлов, сохранив структуру проекта.
2. Опубликовать `rules.txt` в Firebase Console → Firestore Database → Rules. Его копия `Weather_Pro_8.1_Firestore_rules.txt` синхронизирована.
3. Проверить работу на двух авторизованных аккаунтах и двух устройствах: личные звонки, принятие/отклонение, кандидаты WebRTC, кружки, старые кружки, аватары и групповую переписку.
4. Камера и микрофон требуют HTTPS или localhost. Статическая PWA не может гарантировать входящий звонок при полностью закрытой вкладке/приложении: для пробуждения в фоне нужны push sender/FCM серверная часть. Для некоторых сетей нужен TURN.

### Границы проверки

Проверены синтаксис JavaScript, локальные ссылки HTML, повторяющиеся ID, JSON-конфиги, баланс скобок Firestore Rules и совпадение двух копий правил. Живой Firebase Rules deploy, работу на двух телефонах и реальный WebRTC-канал без Firebase-проекта/двух устройств проверить из сборочной среды невозможно.

## Weather Pro V24.0 — Storm Intelligence & Unified 3D Weather Map

<!-- Объединено из CHANGELOG_V24.0_RU.md -->

### Главное обновление карты
- 3D-спутниковая карта получила погодные слои поверх обычной подложки, спутниковых снимков и гибрида.
- В меню слоёв доступны фактический архивный радар RainViewer, осадки, облачность, температура, ветер и давление.
- Реализована перемотка и воспроизведение доступных радарных кадров непосредственно на 3D-карте.
- Добавлена настройка прозрачности погодного слоя и отображение времени выбранного кадра.
- Выбранный слой синхронизируется между обычной Leaflet-картой и 3D-картой.
- В нижнюю панель 3D-карты добавлен быстрый переход в существующий Storm Center.
- Слои сохраняются при переключении «Карта / Спутник / Гибрид» и восстановлении стиля день/ночь.

### Используемые системы V23.1
- Storm Hunter, персональный Weather AI, умные погодные уведомления, погодная временная шкала и сообщество уже присутствовали в V23.1. Они сохранены и связаны с картографической рабочей областью без дублирования похожих модулей.

### Данные и ограничения
- RainViewer отдаёт исторические кадры примерно за последние 2 часа с шагом около 10 минут. Nowcast не выдумывается: если источник не отдаёт прогнозные кадры, карта показывает только доступный архив.
- OpenWeatherMap-слои используют уже существующий в приложении клиентский API-ключ. Доступность конкретной плитки зависит от действующих прав и тарифа этого ключа.
- При отсутствии ключа радар RainViewer продолжает работать; тематические плитки OpenWeather показывают понятное сообщение о настройке ключа.
- Все карты остаются внешними сетевыми слоями: без интернета их свежие данные недоступны.
- Проект по-прежнему является статическим HTML/CSS/JavaScript-сайтом. Node.js, npm и серверная сборка не добавлены.

### Сохранено
- Firebase Auth / Firestore, профили, Messenger, группы и WebRTC-звонки.
- Админ-панели, Security Center, Data Engine, Device Engine, прогнозы, глобус и остальные страницы V23.1.

## Weather Pro V25.0 — Predictive Earth

<!-- Объединено из CHANGELOG_V25.0_RU.md -->

### Новая система Predictive Earth
- Добавлена отдельная страница Predictive Earth с общей панелью прогностического анализа.
- Пространственный скан 3×3 получает прогноз Open-Meteo для 9 точек вокруг выбранного города на ближайшие 6 часов. На карте показывается модельная оценка осадков и погодного риска.
- Добавлена пунктирная траектория центра повышенного модельного сигнала по почасовым прогностическим данным. Она не выдаётся за наблюдение радарной штормовой ячейки.
- Lightning Intelligence выводит CAPE, погодный код и, если источник и регион поддерживают, 15-минутный Lightning Potential Index (LPI). Это модельный потенциал, не карта реальных ударов молнии.

### Официальные предупреждения и качество данных
- Добавлена карта геометрии предупреждений MeteoAlarm. Отображаются только полигоны, реально присутствующие в загруженной Atom-ленте. Если полигонов нет или загрузка блокируется, показываются сообщения и существующий Emergency Center.
- Добавлен центр качества данных: сетевые проверки Open-Meteo и RainViewer, наличие Leaflet, состояние сети, свежесть текущего погодного пакета и активный источник.

### Лаборатория проверки прогнозов
- Снимки 3-часового прогноза сохраняются локально в браузере для выбранного города и координат.
- После завершения прогнозного времени и ближайшего обновления исторического ECMWF IFS производится сопоставление температуры, ветра и вероятности осадков; рассчитываются MAE и Brier score.
- ECMWF IFS 9 км обновляется примерно раз в 6 часов. Для самого свежего периода проверка может потребовать ожидания следующего цикла.
- Для вероятности осадков сравнивается 3-часовое окно, соответствующее интервалу прогноза. Исторический ряд ECMWF IFS включает модельный анализ и данные наблюдений, но не является прямой проверкой по ближайшей наземной метеостанции.

### Метеостанции и маршруты
- Добавлен локальный реестр станций и ручных измерений с координатами, интерактивной картой, удалением, импортом и экспортом JSON.
- Добавлен ручной поиск публичных уличных датчиков openSenseMap в радиусе около 30 км от активного города. Показания выводятся отдельным слоем; измерения старше 6 часов помечаются как устаревшие.
- Добавлен дополнительный маршрутный погодный обзор на основе существующего Route Intelligence: сводный расчётный индекс и наиболее выраженный погодный сигнал среди доступных контрольных точек.

### Интеграции и сохранение
- Быстрый переход к существующему 3D-глобусу и 3D-спутнику. Кнопка 3D-радара открывает карту и передаёт слой RainViewer после готовности iframe.
- 3D-глобус дополнен 3D-маркерами модельного риска после сканирования района, локальных пользовательских станций и загруженных публичных станций openSenseMap. Слои прогнозных сигналов и станций можно включать и выключать отдельно.
- Существующие Firebase Auth/Firestore, профили, Messenger, группы, WebRTC-звонки, админ-панели, Security Center, Data Engine, Device Engine, прогнозы и карты V24.0 сохранены.
- Service Worker обновлён на V25.0 и добавляет CSS/JS Predictive Earth в shell cache.
- Проект по-прежнему статический: HTML/CSS/JavaScript, без Node.js, npm, сборщика и собственного backend.

### Ограничения источников
- RainViewer отображает только те архивные радарные кадры, которые возвращает API.
- CAPE/LPI и пространственная сетка являются прогнозными моделями, не фактической детекцией молний или радарных ячеек.
- MeteoAlarm геометрия может отсутствовать в конкретной Atom-ленте.
- Локальные записи метеостанций хранятся в браузере и не синхронизируются между устройствами. Публичные датчики запрашиваются напрямую из openSenseMap; их качество и своевременность зависят от владельцев оборудования и доступности API.
- Проверка точности требует накопленных прогнозных снимков и доступности исторических данных ECMWF IFS; результаты не эквивалентны проверке по сертифицированным наземным наблюдениям.
- LPI доступен не во всех регионах и зависит от прогностической модели; в других регионах значения могут быть интерполированы или отсутствовать.

## Weather Pro v0.025 — WebGL 2 Stability & Settings

<!-- Объединено из CHANGELOG_v0.025_RU.md -->

### Исправление 3D-планеты и Storm Runner

- Планета создаёт явный контекст `webgl2`; WebGL 1 не запрашивается и не используется.
- В renderer Three.js передаётся уже проверенный WebGL 2 context.
- Исправлена гонка между устаревшей D3-отрисовкой в Canvas 2D и асинхронной инициализацией Three.js: резервный D3-глобус теперь использует отдельный canvas.
- Добавлен повторный запуск после потери GPU-контекста, обработчики `webglcontextlost` / `webglcontextrestored`, повторяемая загрузка Three.js с двух CDN.
- Размер renderer синхронизируется с фактическим размером canvas, а не только с высотой контейнера.
- В случае отсутствия WebGL 2 приложение показывает понятную диагностику и запускает отдельную резервную географическую карту.

### Новые настройки

- Качество 3D-графики: автоматическое, высокое, сбалансированное, экономное.
- Ограничение FPS: авто, 24, 30, 45, 60.
- Приоритет GPU: авто, высокая производительность или экономия батареи.
- Автовращение планеты.
- Отображение облаков, атмосферы и географической сетки.
- Слой погодной карты по умолчанию.
- Прозрачность погодного слоя.
- Локальное хранение настроек визуализации отдельно от Firebase.
- Кнопки диагностики WebGL 2 и перезапуска 3D-планеты.
- Storm Runner 3D тоже создаёт явный WebGL 2-контекст и использует второй CDN для загрузки Three.js; при отказе запускается отдельный 2D-режим. 3D-движок игры теперь загружается только при открытии игры, чтобы не занимать GPU-контекст в фоне.
- На слабых устройствах и GPU с лимитом текстур ниже 4K выбирается 2K-поверхность и сокращённый набор текстур. Неиспользуемая ночная текстура больше не скачивается.

### Сохранено

- Все существующие страницы, модули, Firebase-конфигурация и правила.
- Messenger, групповые чаты, звонки, Data Engine, Device Engine, Security Center и модули V23–V25.
- Статическая архитектура HTML/CSS/JavaScript без Node.js/npm.

### Примечания

WebGL 2 требует поддержки браузером и GPU, а также аппаратного ускорения. Если контекст WebGL 2 запрещён настройками браузера или драйвером, приложение показывает диагностику и использует отдельный 2D fallback; включить WebGL 2 программно на неподдерживаемом GPU невозможно.


#### Дополнительно в настройках
- Экономия трафика и GPU: облегчённая текстура Земли 2K, меньше геометрии и низкое энергопотребление.
- Уменьшение движения: более спокойные переходы интерфейса и замедленное вращение глобуса.
- Приватный экран: размытие email в профиле при демонстрации приложения.
- Экспорт и сброс только локальных визуальных настроек; данные Firebase не затрагиваются.
- Диагностический тест WebGL 2 освобождает временный GPU-контекст после проверки.
- Устранена повторная рекурсия запуска резервной 2D-игры при недоступности WebGL 2.

## Weather Pro v0.026 — Native WebGL 2 Earth & App Reliability

<!-- Объединено из CHANGELOG_v0.026_RU.md -->

### Исправлена 3D-планета
- Убран обязательный runtime-запрос Three.js JavaScript-модуля с CDN для глобуса.
- Добавлен собственный WebGL 2 renderer: сферическая Земля, локальная географическая текстура, освещение, облачная оболочка, атмосфера, звёзды, геосетка, ось 23,4° и погодные маркеры.
- Внешняя текстура поверхности и дополнительная геометрия загружаются как необязательные улучшения; при их недоступности локальная 3D-сцена остаётся рабочей.
- WebGL 2 и резервная 2D-карта используют разные canvas и не конкурируют за один контекст.
- Добавлены вращение одним пальцем, масштабирование pinch-жестом, wheel/trackpad, восстановление после потери GPU-контекста и повторное использование ресурсов при переходе между страницами.
- Исправлена формула океана в шейдере: убран вызов `smoothstep` с обратными границами, для которых GLSL не определяет результат.
- GPU-буферы/текстуры/программы освобождаются при явном перезапуске; обновление маркеров не обращается к потерянному контексту.

### Проверка и настройки
- Устройство и Device Engine теперь проверяют WebGL 2, а не засчитывают наличие только WebGL 1.
- Диагностика приложения проверяет критические функции навигации, погодной загрузки, карты, глобуса, Data Engine, Firebase, сеть, хранилище и Service Worker.
- Добавлен переход к существующему Data Engine для углублённой проверки OpenWeather, Open-Meteo, RainViewer и Firebase.
- Дополнительные настройки: стартовая страница, запоминание погодного слоя, интервал автообновления, пауза в фоне, тихие часы, фильтр критических предупреждений, масштаб текста, контрастность и Wake Lock.
- Автоматическое обновление не показывает успешный toast при каждом цикле; сообщения об ошибках не скрываются.
- Импорт/экспорт ограничен настройками приложения; очистка затрагивает только погодный кэш.

### Найденные недочёты, исправленные в аудите
- Предыдущий fallback мог включаться из-за недоступности Three.js CDN, даже если WebGL 2 поддерживался устройством. Новому глобусу CDN-модуль не требуется.
- При повторном открытии страницы создавались лишние GPU-ресурсы; исправлено переиспользование сцены и освобождение ресурсов при ручном перезапуске.
- В Device Engine один показатель готовности проверял WebGL 1; заменён на фактическую проверку WebGL 2.
- Добавлена поддержка pinch-to-zoom на сенсорных экранах.

### Сохранено
- Firebase Auth/Firestore, профили, Messenger, групповые чаты, звонки, Data Engine, Device Engine, Security Center, карты, радары, Weather AI, Predictive Earth, метеостанции и все ранее существовавшие страницы.
- Статическая архитектура HTML/CSS/JavaScript без Node.js/npm/backend.

### Ограничения проверки
- Синтаксис и структура кода проверяются локально, но работа WebGL 2 зависит от фактической поддержки браузера и GPU на устройстве пользователя.
- Если WebGL 2 запрещён системой, приложением или драйвером, включается отдельный 2D-резерв; программно включить неподдерживаемый графический контекст нельзя.
- Реальные ответы внешних API, Firebase Rules, OAuth и браузерные разрешения требуют проверки на опубликованном HTTPS-хостинге.


### Дополнительный аудит и доводка
- Новые булевы параметры, включая автоэкономию батареи, паузу 3D вне экрана и восстановление сети, теперь проходят строгую проверку при чтении локального хранилища и импорте.
- При низком заряде снижаются детализация, разрешение рендеринга и частота кадров; Battery API используется только локально и не передаёт заряд на сервер.
- Глобальные точки входа старого Three.js launcher направлены в нативный WebGL 2 renderer, чтобы старый CDN-путь не мог запуститься случайно.
- Обновлена проверка Service Worker: она учитывает устанавливаемую версию и дожидается результата обновления перед перезагрузкой.
- Повышены cache-busting-версии игровых файлов и обновлены метаданные версии отдельной 3D-карты.

## Weather Pro v0.027 — 3D Satellite iframe path hotfix

<!-- Объединено из CHANGELOG_v0.027_RU.md -->

### Исправлено
- Исправлена причина, из-за которой в блоке «3D-спутник» могла отображаться главная страница Weather Pro внутри iframe.
- Загрузчик карты проверяет несколько вариантов пути: папку приложения, относительный путь, родительскую папку и корень сайта.
- Перед показом iframe проверяется специальный маркер `weatherpro-page=3d-satellite-map` и наличие контейнера карты. Ответ `index.html` больше не принимается за карту.
- Добавлен понятный экран ошибки с повторной попыткой вместо вложенного интерфейса приложения.
- Добавлена проверка загруженного документа после навигации iframe.
- Окно карты остаётся на экране загрузки, пока MapLibre не подтвердит готовность; отдельный таймер отличает ошибку пути от ошибки CDN/тайлов.
- Для MapLibre добавлен резервный CDN jsDelivr при недоступности unpkg.
- Обновлена версия Service Worker cache, чтобы браузер не продолжал использовать старый маршрут карты; добавлена точная offline-запись URL iframe.
- Файл `3d-satellite-hybrid-map.html` помечен уникальным маркером страницы.

### Важно при публикации
`index.html` и `3d-satellite-hybrid-map.html` должны находиться рядом в одной папке репозитория. Загружайте весь архив, а не только `index.html`.

### Архитектура
Чистый HTML/CSS/JavaScript. Node.js, npm и сборщик не нужны.

### Проверки сборки
- Проверены синтаксис 31 внешнего JavaScript-файла и 4 встроенных скриптов.
- Проверены JSON-манифест и конфигурационные JSON-файлы.
- Проверена уникальность HTML ID: дубликатов нет в `index.html` и `3d-satellite-hybrid-map.html`.
- Проверены прямые локальные ссылки главной страницы: отсутствующих файлов не найдено.
- Отдельно смоделирован локальный сервер, который отдаёт `index.html` для неизвестного маршрута `/a/3d-satellite-hybrid-map.html`: загрузчик отверг его и выбрал реальный `/3d-satellite-hybrid-map.html`.
- Полноценный запуск Chromium/WebGL в этой среде заблокирован политикой выполнения; работу GPU на физическом Android нужно подтвердить после публикации.

## Weather Pro v0.028 — NEXT DIMENSION

<!-- Объединено из CHANGELOG_v0.028_RU.md -->

### Новый World Hub
- Space Explorer: схематичная Солнечная система, список планет и оценка фазы Луны. Положения планет обозначены как приблизительная визуализация, не как навигационная эфемерида.
- Earth Simulator: глобус с рассчитанной по UTC дневной/ночной стороной и выбором даты/времени. Это модель освещения, не спутниковый снимок.
- Global Events: открытые природные события NASA EONET и землетрясения USGS с ссылками на источники.
- Nature Intelligence: текущие модельные показатели качества воздуха Open-Meteo для ручного поиска места или разрешённой пользователем геолокации.
- Time Machine: исторический погодный реанализ Open-Meteo по координатам.
- Personal World: локальные избранные места, заметки и фотографии в IndexedDB.
- Offline Vault: до 10 локальных снимков с последними событиями, экологическими показателями и историческими строками; их можно открыть без сети. Статические файлы и ранее успешно полученные ответы API доступны через PWA-кэш при поддержке браузера.
- Performance Lab: тест WebGL 2/GLSL ES 3, FPS текущей вкладки, доступные показатели CPU, памяти браузера, батареи и хранилища. Скрытые системные показатели не имитируются.
- Desktop Studio: порядок и видимость реально применяются к вкладкам и соответствующим панелям; доступны перетаскивание и кнопки перемещения для телефонов.

### Настройки и приватность
- Добавлены локальные темы, акцентный цвет, размер текста, высокая контрастность, уменьшение движения, управление звёздным фоном и срок локального хранения снимков.
- Добавлен World Hub в список стартовых страниц и ярлык PWA.
- Экспорт личных данных включает сохранённые заметки и фото (base64 в JSON); очистка удаляет только локальные данные World Hub.
- Никакие новые персональные данные не записываются в Firebase.

### Технические изменения
- Версия Service Worker обновлена до `weather-pro-v0.028-next-dimension-world-hub`; добавлены новые локальные JS/CSS-ресурсы и кэширование открытых источников USGS/EONET/Open-Meteo.
- Сохранены существующие файлы и архитектура v0.027.
- `firestore.rules`, `rules.txt`, Firebase-конфигурация и индексы Firestore не изменялись.
- Node.js/npm и серверная сборка не требуются.

### Ограничения
- Данные событий/экологии/истории требуют интернет и доступности сторонних API; офлайн-доступ возможен только к ранее успешно полученным кэшированным ответам и локальным записям.
- Астрономические орбиты являются схематичными.
- Canvas-глобус World Hub — отдельная 2D-визуализация и не влияет на существующий WebGL 2 Earth или 3D Satellite.

## Weather Pro v0.029 — Matte Glass & Performance

<!-- Объединено из CHANGELOG_v0.029_RU.md -->

### Визуальная система
- Введён единый матовый glassmorphism-слой для навигации, главных карточек, рабочих панелей, меню, форм, уведомлений, диалогов и интерфейсов мессенджера.
- Сохранены исходная структура страниц, существующие функции и фирменные синие акценты.
- Карты, видео, графики, игровые canvas и WebGL-сцены оставлены чёткими: матовое оформление применяется к их обрамлению, панелям и органам управления, а не к самой визуализации.
- Матовый стиль распространён также на дополнительные экраны аналитики, чаты, уведомления, игровые панели, админ-интерфейс и отдельную 3D-карту.
- Вложенные информационные плитки оформлены более лёгким полупрозрачным слоем без дополнительного blur, чтобы избежать многослойного размытия.

### Оптимизация
- Матовый blur и тени теперь полностью подчиняются существующим настройкам «Оптимизация», «Автооптимизация», «Экономия батареи» и «Лёгкая графика».
- Автооптимизация учитывает медленные сети 2G / slow-2G, Save-Data, оценку памяти устройства и число логических потоков CPU.
- Уважается системная настройка уменьшения движения.
- Погодный canvas адаптирует DPR, количество частиц и частоту кадров под облегчённый профиль; при скрытой вкладке его анимация приостанавливается.
- На сенсорных экранах blur и hover-эффекты автоматически легче.
- Обновлён Shell Cache Service Worker для новой темы.

### Совместимость и сохранность
- HTML/CSS/JavaScript, без Node.js и новых платных API.
- Firebase-конфигурация и Firestore Rules не изменялись.
- Существующие модули, страницы, данные, PWA и API-интеграции сохранены.

## Weather Pro v0.029.1 — Matte Finish & UI Seam Fixes

<!-- Объединено из CHANGELOG_v0.029.1_RU.md -->

### Исправления интерфейса
- Убрана отдельная прямоугольная оболочка у истории поиска: история теперь является частью карточки поиска.
- История поиска и популярные города используют один стиль матовых кнопок.
- В каталоге разделов удалены вложенные тяжёлые панели вокруг категорий; заголовки и пункты теперь находятся на едином фоне.
- Исправлен фон поля поиска разделов: текст и placeholder больше не получают отдельную прямоугольную подложку.
- Все пять строк прогноза приведены к единому матовому стилю; состояние касания/наведения больше не создаёт яркую бирюзовую полосу.
- Верхняя панель чата и композер больше не оформляются как независимые стеклянные карточки поверх чата.
- Удалён случайный прямоугольный фон вокруг содержимого экрана WebRTC-звонка.
- Видео-потоки камеры, карты, графики и WebGL остаются без размытия и фильтров.
- Внутренние панели стали менее непрозрачными, чтобы не создавать эффект нескольких вложенных оболочек.

### Оптимизация
- Для мобильных экранов уменьшена глубина blur.
- Для профилей Lite и Battery выключено полноэкранное размытие окна звонка.
- Повышена согласованность состояний hover/focus на сенсорных экранах без лишних transform-анимаций.
- Обновлены версия Service Worker и URL CSS для корректного сброса старого кэша.

### Сохранность проекта
- Функциональные JavaScript-модули не изменялись.
- Firebase-конфигурация и Firestore Rules не изменялись.
- Структура проекта и имена существующих модулей сохранены.

## Weather Pro v0.029.2 — каталог и сенсорные состояния

<!-- Объединено из CHANGELOG_v0.029.2_RU.md -->

- Убрано нативное внутреннее оформление Android/WebKit у строки поиска каталога: остаётся одна аккуратная стеклянная оболочка.
- Кнопка закрытия окна подробностей дня получила прямую привязку обработчика; дополнительно работают закрытие по нажатию на фон и клавише Escape.
- Убрана голубая подсветка строк 5-дневного прогноза, которая оставалась после касания на сенсорных устройствах.
- Заголовки групп каталога («Погода», «Прогноз и риски» и другие) оформлены как отдельные матовые секционные плашки с фиолетовым акцентом.
- Обновлена версия Service Worker и URL таблицы стилей, чтобы PWA-кэш забрал исправления.

## Weather Pro v0.029.3 — Call Experience

<!-- Объединено из CHANGELOG_v0.029.3_RU.md -->

### Звонки
- Полностью обновлён экран голосового и видеозвонка в едином стеклянном стиле Weather Pro.
- Для аудиозвонка добавлена отдельная сцена с аватаром и лёгкой анимацией звуковой волны.
- Для видеозвонка добавлен большой экран собеседника и плавающее мини-окно локальной камеры.
- Пока удалённое видео не поступило, вместо пустого чёрного блока показывается аккуратное состояние ожидания.
- Добавлены длительность разговора, индикатор состояния соединения и управление выводом звука.
- Кнопки микрофона и камеры показывают своё текущее состояние и имеют обновлённые подписи доступности.
- Обновлён экран входящего звонка: явные кнопки принятия/отклонения и индикатор вызова.

### Совместимость и кэш
- Существующие Firebase signaling, WebRTC, Firestore и TURN/STUN настройки не менялись.
- Обновлены версии ресурсов и namespace Service Worker для получения новой оболочки PWA.

## Weather Pro v0.029.4 — Call PiP & History

<!-- Объединено из CHANGELOG_v0.029.4_RU.md -->

- Добавлено плавающее мини-окно активного звонка с кнопками развернуть/завершить.
- При переходе из чата активный звонок автоматически сворачивается; возвращение в чат разворачивает его.
- Добавлена история входящих и исходящих звонков с повторным вызовом.
- В историю сохраняются длительность и время завершения звонка.
- Убрано зеркалирование локального видео; принудительно отключены transform/filter-инверсии на видео и круглых аватарах звонков.
- Firestore rules расширены для безопасного просмотра истории обоими участниками и записи длительности вызова.

Важно: после установки обновления опубликуйте `rules.txt` в Firebase (например, `firebase deploy --only firestore:rules,firestore:indexes`), иначе запрос исходящих звонков и длительность могут быть отклонены правилами безопасности.

## Weather Pro v0.029.5 — Voice Activity Detection

<!-- Объединено из CHANGELOG_v0.029.5_RU.md -->

- Добавлен локальный анализ активности микрофона и входящего аудиопотока во время звонка.
- Добавлены два индикатора уровня звука: «Вы» и «Собеседник».
- Добавлено определение речи с короткой атакой и гистерезисом, чтобы индикатор не мигал на паузах.
- Добавлена подсветка аватара собеседника и видеопанелей, когда соответствующая сторона говорит.
- Добавлены состояния «Вы говорите», «Собеседник говорит», «Вы и собеседник говорите» и «Тишина».
- Анализ выполняется в браузере через Web Audio API; аудио не записывается, не сохраняется и не отправляется дополнительным каналом.
- Сохранены существующие WebRTC потоки и запросы echoCancellation/noiseSuppression/autoGainControl.
- При завершении вызова анализаторы, AudioContext и requestAnimationFrame корректно останавливаются.

Примечание: точность определения зависит от микрофона, уровня фонового шума и поддержки Web Audio API браузером.

## Weather Pro v0.029.6 — Camera Orientation & Clean PiP

<!-- Объединено из CHANGELOG_v0.029.6_RU.md -->

- Убраны плашки «Вы» и «Вы говорите» с маленького окна локальной камеры: они больше не перекрывают лицо. Состояние речи остаётся в панели активности голоса над видео.
- Убраны дополнительные плавающие бейджи говорящего поверх видеокадров, чтобы лица оставались свободны от текста.
- Добавлена явная коррекция зеркального отображения локального видео-превью через CSS и inline-стили после привязки медиапотока.
- Коррекция применяется только к локальному превью и круговым фотографиям аватара в интерфейсе звонка; удалённый видеопоток и WebRTC-трек не изменяются.
- Обновлены версия приложения и кэш Service Worker, чтобы мобильная PWA получила свежие стили и скрипт.

Примечание: коррекция меняет только отображение на экране, а не содержимое WebRTC-потока. Реальный звонок на физическом устройстве после изменения не тестировался; результат следует проверить в звонке между двумя устройствами.

## Weather Pro v0.029.7 — исправление стеклянных поверхностей и иконок

<!-- Объединено из CHANGELOG_v0.029.7_RU.md -->

- Устранены прямоугольные подложки в заголовках Command Center и Admin Control: оформление больше не применяется к внутреннему flex-контейнеру `wp17-hero-row`.
- Убраны лишние фон и тень с текстового блока Storm Runner, контейнеров списков безопасности и истории, строк настроек и служебных обёрток. Реальные карточки сохраняют стеклянную тему и скругления.
- В списке устройств и текущей сессии заменена неподдерживаемая в Font Awesome 6.5.0 иконка `fa-laptop-mobile` на доступную `fa-laptop`.
- Обновлены версия CSS и имя кэша Service Worker, чтобы браузер получил исправления вместо старого кэшированного оформления.

Примечание: визуальную проверку на физическом Android-устройстве выполнить из архива нельзя; исправления проверены по структуре HTML/CSS/JS и синтаксису файлов.

---

## Weather Pro v0.038 — Weather Only / разделение проектов

- Полностью удалён игровой раздел FPV STRIKE из навигации и разметки Weather Pro.
- Удалены игровой JavaScript, fallback-скрипт, игровые стили, быстрый запуск и игровые lifecycle-хуки.
- Удалено управление игровыми рекордами из панели основателя.
- Service Worker переведён на отдельное пространство кэша `weather-pro-v0.038-weather-only`; при активации новая версия очищает прежний кэш приложения.
- В Firebase Rules удалено правило `wpGameRecords`; прочие правила приложения и Firestore indexes сохранены.
- Старые документы `wpGameRecords` в Firebase автоматически не удаляются.
- FPV STRIKE опубликован как отдельный статический проект со своими `index.html`, `game.js`, `game.css`, manifest и Service Worker.
- Weather Pro остаётся статическим проектом для GitHub Pages; Node.js и сборка не требуются.
