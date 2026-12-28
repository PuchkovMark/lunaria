---
name: write-project-code
description: Основной навык Lunaria для написания, исправления и рефакторинга TypeScript и React в .ts и .tsx, включая тесты. Применяй при проектировании API компонентов, состояния, загрузки данных и правил предметной области. Содержит SOLID, ООП, паттерны TypeScript и композицию React 19.
---

# TypeScript и React в Lunaria

Сначала сверь [правила работы](../../../AGENTS.md), [согласование](../../../docs/project.md) и [стиль](../../../docs/code-style.md). Для задачи с планами работай по текущему утверждённому шагу. При ревью используй эти же критерии в режиме чтения.

В игровой логике отделяй данные [историй](../../../src/stories/) от состояния пути и накопленных открытий. Сверяй переходы с [правилами движка](../lunaria-engine/SKILL.md). Не вноси в общий с сервером движок зависимости от React, VK, DOM или PostgreSQL. Сохраняй явные расширения локальных импортов TypeScript для Node.js. В клиенте различай гостя и аккаунт, актуальные ответы и устаревшие, продолжение и повтор. Проверяй изменённую ветку и отрицательный сценарий до завершения шага.

## Как выбрать руководство

Выбери руководство по текущей задаче и до изменения кода открой подходящие примеры. Пути в справочнике отсчитывай от его каталога. Сверяй библиотеки и команды примеров с [package.json](../../../package.json) и правилами проекта.

- Для кода и тестов применяй [критерии качества](references/code-quality.md). После реализации соблюдай порядок ревью из AGENTS.md.
- Для экранов используй [redesign-ui](../redesign-ui/SKILL.md) и [lunaria-ui](../lunaria-ui/SKILL.md). Для глав — [lunaria-story](../lunaria-story/SKILL.md), для катсцен — [lunaria-cinematics](../lunaria-cinematics/SKILL.md).
- Для прогресса, аккаунтов и офлайн-чтения используй [lunaria-engine](../lunaria-engine/SKILL.md) и [lunaria-qa](../lunaria-qa/SKILL.md).
- При изменениях запуска, готовности, границ сервисов или развёртывания подключай [review-docker](../review-docker/SKILL.md). Соблюдай [правило единственного экземпляра](../../../AGENTS.md#единственный-экземпляр-lunaria).

## React и TSX

- Для проектирования компонентов начни с [Vercel Composition Patterns](references/composition-patterns/GUIDE.md). При множестве флагов сравни [композицию](references/composition-patterns/rules/architecture-avoid-boolean-props.md), [составные компоненты](references/composition-patterns/rules/architecture-compound-components.md) и [явные варианты](references/composition-patterns/rules/patterns-explicit-variants.md).
- Для состояния и контекста проверь [владельца состояния](references/composition-patterns/rules/state-lift-state.md), [границы провайдера](references/composition-patterns/rules/state-decouple-implementation.md) и [типы интерфейсов](references/composition-patterns/rules/state-context-interface.md).
- Для рендера и запросов см. [Vercel React Best Practices](references/react-best-practices/GUIDE.md). Выбери относящееся к задаче правило, например [производное состояние](references/react-best-practices/rules/rerender-derived-state-no-effect.md), [обработчики событий](references/react-best-practices/rules/rerender-move-effect-to-event.md) или [параллельные запросы](references/react-best-practices/rules/async-parallel.md).
- При смене книги, сцены или профиля проверь [переходы и синхронизацию](#переходы-и-синхронизация) и добавь регрессионный тест на затронутое действие.
- Учитывай, что клиент использует React 19 и Vite. Применяй только подходящие для этой среды примеры. Для свойств компонентов, хуков и игровых данных проверь типы по руководствам ниже.

Полные справочники по [композиции](references/composition-patterns/REFERENCE.md) и [производительности](references/react-best-practices/REFERENCE.md) открывай по необходимости.

### Переходы и синхронизация

Проследи действие от экрана через [навигацию](../../../src/app/navigation.ts) и [прогресс](../../../src/app/useProgress.ts) до сохранения. Отличай локальное состояние экрана от данных книги и владельца.

- **Книга и глава.** Получай доступные ответы, сцену с учётом редакции и открытия из движка. При смене книги проверь обложку, дневник и галерею. Изменение карточки не должно начинать прохождение.
- **Фокус и пауза.** При фоновом обновлении того же пути сохраняй положение чтения, фокус и паузу. Обоснуй смену `key` границей состояния. Закрытие окна не должно продвигать сюжет.
- **Катсцена.** Убирай обработчики, таймеры, звук и ресурсы покинутой сцены. Запоздавшие события загрузки или завершения не должны пропустить реплику. Обычный выход и выход из повтора имеют разные назначения.
- **Аккаунт.** В [синхронизации](../../../src/cloud/sync.ts) учитывай владельца, книгу, ревизию и изменения после отправки. Старый ответ не должен заменять новый выбор или снимать признак ожидающей записи. При выходе исключи показ чужого пути. Проверь смену владельца при открытом подтверждении повтора.

Держи локальное состояние и подписки рядом с потребителями. При оптимизации сравни одно и то же действие до и после через React Profiler или измерения. Для изменённой синхронизации добавь [проверку с задержанным ответом](../test-ui/SKILL.md#сохранение-и-синхронизация) по [правилам QA](../lunaria-qa/SKILL.md#проверка-в-браузере).

## TypeScript, SOLID и ООП

- Для типов на границах модулей см. [TypeScript Patterns](references/typescript-patterns/GUIDE.md), [дизайн типов](references/typescript-patterns/references/type-design.md) и [проверку типов в тестах](references/typescript-patterns/references/type-level-testing.md).
- Для распределения ответственности и зависимостей см. [Solid Skills](references/solid/GUIDE.md), [принципы SOLID](references/solid/references/solid-principles.md), [объекты](references/solid/references/object-design.md) и [архитектуру](references/solid/references/architecture.md).
- При выборе решения из [каталога паттернов](references/solid/references/design-patterns.md) укажи конкретную зависимость или вариант поведения, с которым оно помогает. Выбирай простейшее подходящее решение.
- Проверь наблюдаемое поведение и отказы по [стратегиям тестирования](references/solid/references/testing.md) и [TDD](references/solid/references/tdd.md).

[Источники, версии справочников и лицензии](references/SOURCES.md)
