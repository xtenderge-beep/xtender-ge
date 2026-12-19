-- Xtender database schema
-- CRM tables are appended below after their referenced tables.

CREATE TABLE IF NOT EXISTS districts (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS masters (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL UNIQUE,
    telegram_id BIGINT UNIQUE,
    category VARCHAR(100),
    vehicle_type VARCHAR(255),
    vehicle_size VARCHAR(20),
    price_text VARCHAR(100),
    description TEXT,
    avatar_url TEXT,
    rating NUMERIC(3, 2) DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS master_districts (
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    district_id INTEGER NOT NULL REFERENCES districts(id) ON DELETE CASCADE,
    PRIMARY KEY (master_id, district_id)
);

ALTER TABLE masters ADD COLUMN IF NOT EXISTS spoken_languages JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Исходный язык и переводы описания услуг. Старые профили остаются с оригиналом,
-- пока менеджер не сохранит описание через кабинет.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS description_source_lang VARCHAR(2);
ALTER TABLE masters ADD COLUMN IF NOT EXISTS description_translations JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Язык сайта, на котором мастер регистрировался (ka/ru/en) — используется для его
-- личного кабинета (/master/:token) вместо ненадёжной куки `lang`: ссылка на кабинет
-- приходит по SMS и часто открывается в другом браузере/устройстве без этой куки.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS language VARCHAR(2) NOT NULL DEFAULT 'ka' CONSTRAINT masters_language_check CHECK (language IN ('ka','ru','en'));

-- Язык сайта при ПЕРВОЙ регистрации. В отличие от `language` выше не меняется: тот исполнитель
-- переключает в кабинете, его же перезаписывает повторная регистрация. Нужен, чтобы понимать,
-- откуда человек пришёл (сегментация: кому на каком языке писать). NULL у зарегистрированных
-- раньше — «не записан» (IS NULL в CHECK явный: pg-mem иначе считает NULL нарушением): у них `language` равен значению по умолчанию 'ka' и ничего не значит.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS registration_language VARCHAR(2) CONSTRAINT masters_registration_language_check CHECK (registration_language IS NULL OR registration_language IN ('ka','ru','en'));

CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    district_id INTEGER REFERENCES districts(id) ON DELETE RESTRICT,
    district_name TEXT NOT NULL DEFAULT '',
    token UUID NOT NULL UNIQUE,
    description TEXT NOT NULL,
    target_categories TEXT[] NOT NULL DEFAULT '{}',
    phone VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending_review',
    moderation_message_id BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_views (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    event_type VARCHAR(20) NOT NULL DEFAULT 'view',
    viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (order_id, master_id, event_type)
);

CREATE TABLE IF NOT EXISTS order_files (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_dispatches (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL,
    vehicle_size VARCHAR(20) NOT NULL DEFAULT '',
    dispatched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT order_dispatches_order_id_category_vehicle_size_key UNIQUE (order_id, category, vehicle_size)
);

CREATE INDEX IF NOT EXISTS idx_order_files_order_id ON order_files(order_id);
CREATE INDEX IF NOT EXISTS idx_order_dispatches_order_id ON order_dispatches(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_target_categories ON orders USING GIN (target_categories);
CREATE INDEX IF NOT EXISTS idx_orders_district_id ON orders(district_id);
CREATE INDEX IF NOT EXISTS idx_orders_token ON orders(token);
CREATE INDEX IF NOT EXISTS idx_order_views_order_id ON order_views(order_id);
CREATE INDEX IF NOT EXISTS idx_order_views_master_id ON order_views(master_id);

-- CREATE TABLE IF NOT EXISTS ничего не делает, если таблица уже существует — даже если
-- в реальной (уже задеплоенной) версии таблицы не хватает колонок, добавленных сюда позже.
-- Поэтому для каждой такой колонки нужен отдельный ALTER TABLE ADD COLUMN IF NOT EXISTS,
-- иначе на реальной проде эти колонки просто не появятся.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS moderation_message_id BIGINT;

ALTER TABLE order_views ADD COLUMN IF NOT EXISTS event_type VARCHAR(20) NOT NULL DEFAULT 'view';
ALTER TABLE order_views DROP CONSTRAINT IF EXISTS order_views_order_id_master_id_key;
ALTER TABLE order_views DROP CONSTRAINT IF EXISTS order_views_order_id_master_id_event_type_key;
ALTER TABLE order_views ADD CONSTRAINT order_views_order_id_master_id_event_type_key
    UNIQUE (order_id, master_id, event_type);

-- === Подписка мастеров, тиры размера машин, бортовые, отслеживание рассылки/закрытия ===

ALTER TABLE masters ADD COLUMN IF NOT EXISTS vehicle_size VARCHAR(20);
ALTER TABLE masters ADD COLUMN IF NOT EXISTS is_subscribed BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS subscription_until TIMESTAMPTZ;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS is_flatbed BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE masters DROP CONSTRAINT IF EXISTS masters_flatbed_requires_transport;
ALTER TABLE masters ADD CONSTRAINT masters_flatbed_requires_transport
    CHECK (NOT is_flatbed OR category = 'transport');

-- Миграция small/medium/large -> L/XL/XXL (1:1, без потери данных)
UPDATE masters SET vehicle_size = CASE vehicle_size
    WHEN 'small' THEN 'L' WHEN 'medium' THEN 'XL' WHEN 'large' THEN 'XXL' ELSE vehicle_size END
    WHERE vehicle_size IN ('small', 'medium', 'large');
UPDATE order_dispatches SET vehicle_size = CASE vehicle_size
    WHEN 'small' THEN 'L' WHEN 'medium' THEN 'XL' WHEN 'large' THEN 'XXL' ELSE vehicle_size END
    WHERE vehicle_size IN ('small', 'medium', 'large');

ALTER TABLE masters DROP CONSTRAINT IF EXISTS masters_vehicle_size_check;
ALTER TABLE masters ADD CONSTRAINT masters_vehicle_size_check
    CHECK (vehicle_size IS NULL OR vehicle_size IN ('S', 'M', 'L', 'XL', 'XXL'));

-- NULL не считается равным NULL для UNIQUE — без этого повторный диспатч категорий без
-- конкретного размера (грузчики/мусор/бортовые/все машины) не защищён от дублей SMS.
-- '' используется как сентинел "без размера" вместо NULL.
UPDATE order_dispatches SET vehicle_size = '' WHERE vehicle_size IS NULL;
ALTER TABLE order_dispatches ALTER COLUMN vehicle_size SET DEFAULT '';
ALTER TABLE order_dispatches ALTER COLUMN vehicle_size SET NOT NULL;
ALTER TABLE order_dispatches DROP CONSTRAINT IF EXISTS order_dispatches_vehicle_size_check;
ALTER TABLE order_dispatches ADD CONSTRAINT order_dispatches_vehicle_size_check
    CHECK (vehicle_size IN ('', 'S', 'M', 'L', 'XL', 'XXL'));

-- Кому направлена рассылка: '' — всем исполнителям группы, иначе код языка (ru/ka/en/…), по
-- masters.spoken_languages. Язык входит в уникальный ключ: заявку можно сначала отправить тем,
-- кто говорит по-русски, а потом всем — уже получившие второй раз не платят (см. notifyMasters).
-- Старый ключ без языка снимаем после создания нового, чтобы ни на миг не остаться без защиты
-- от дублей; на настоящем Postgres его могли назвать иначе — см. schema.postgres.sql.
ALTER TABLE order_dispatches ADD COLUMN IF NOT EXISTS language VARCHAR(5) NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS uq_order_dispatches_group ON order_dispatches (order_id, category, vehicle_size, language);
ALTER TABLE order_dispatches DROP CONSTRAINT IF EXISTS order_dispatches_order_id_category_vehicle_size_key;

-- Отдельный секретный токен владельца заявки: ссылка в SMS клиенту работает с любого
-- устройства/браузера без привязки к куке (в отличие от куки, mastera его никогда не видят,
-- поэтому им нельзя подделать доступ владельца, просто обрезав ?master= из своей ссылки).
-- Короткий (10 символов, base62) вместо UUID — чтобы SMS с кодом+ссылкой укладывалась
-- в один сегмент (70 символов при кириллице).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS owner_token VARCHAR(20);

-- Основной token заявки тоже укорочен той же техникой — SMS мастерам (ссылка без текста
-- заявки) укладывается в 70 символов только с коротким токеном.
ALTER TABLE orders ALTER COLUMN token TYPE VARCHAR(20);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_owner_token ON orders(owner_token);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS first_dispatched_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;

-- Машинный перевод текста заявки (translation.service.js). description не трогаем — это
-- ровно то, что напечатал заказчик. source_lang определяется по алфавиту (ka/ru/en).
-- description_translations — {<lang>: "перевод", ...} только для языков ≠ source_lang.
-- Пусто = перевод не сделан (нет ключа / таймаут / сбой) — везде показывается оригинал.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS description_translations JSONB NOT NULL DEFAULT '{}';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source_lang VARCHAR(2);

-- Баланс исполнителя в тетри (1 GEL = 100 тетри) — списывается за каждое SMS-уведомление
-- о заявке (см. COST_PER_NOTIFICATION_TETRI в order.service.js). Самостоятельная регистрация
-- через /join создаёт мастера с is_active = false — до подтверждения модератором в Telegram
-- он не виден в каталоге и не участвует в рассылке (обе выборки уже фильтруют по is_active).
ALTER TABLE masters ADD COLUMN IF NOT EXISTS balance_tetri INTEGER NOT NULL DEFAULT 0;

-- Личная ссылка исполнителя (/master/<token>) — посмотреть баланс, без пароля/логина,
-- по той же схеме, что owner_token у заявки клиента.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS master_token VARCHAR(20);
CREATE UNIQUE INDEX IF NOT EXISTS idx_masters_master_token ON masters(master_token);

-- Фиксация момента согласия на получение SMS-уведомлений (чекбокс на /join) —
-- нужна как доказательство явного согласия, а не просто текст на странице.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;

-- Telegram как альтернативный канал доставки лидов. Исполнитель привязывает чат
-- через t.me/<bot>?start=<master_token> из кабинета либо отправив свой номер боту.
-- Привязан telegram_id → лид уходит в бот (бесплатно, с текстом заявки, кликабельно),
-- SMS остаётся откатом на случай сбоя отправки. telegram_id для приватного чата = chat_id.
-- (telegram_id с UNIQUE есть в CREATE TABLE выше и в проде с первой миграции —
-- ADD COLUMN IF NOT EXISTS тут просто на всякий случай; telegram_linked_at новая.)
ALTER TABLE masters ADD COLUMN IF NOT EXISTS telegram_id BIGINT;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS telegram_linked_at TIMESTAMPTZ;

-- Сколько рассылок по категории мастера прошли мимо него из-за нулевого баланса.
-- Инкремент в notifyMasters, обнуление при пополнении (adjustBalance reason='topup').
-- Показывается в кабинете как мотиватор пополнить.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS missed_dispatch_count INTEGER NOT NULL DEFAULT 0;

-- === Админ-панель: бан мастеров, история баланса, отзывы (2026-08-28) ===

ALTER TABLE masters ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS banned_reason TEXT;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ;

-- Полная история изменений баланса. amount_tetri знаковый (+ пополнение/коррекция вверх,
-- - списание за лид/коррекция вниз). order_id заполнен только для lead_charge и одновременно
-- фиксирует, каким мастерам реально ушло уведомление по заявке — раньше это нигде не хранилось.
CREATE TABLE IF NOT EXISTS balance_transactions (
    id SERIAL PRIMARY KEY,
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    amount_tetri INTEGER NOT NULL,
    -- Constraint именован явно (не полагаемся на автогенерируемое имя) — иначе последующий
    -- ALTER TABLE ... DROP CONSTRAINT balance_transactions_reason_check его не находит на
    -- pg-mem (там имя безымянного inline CHECK не совпадает с конвенцией `<table>_<col>_check`,
    -- в отличие от реального Postgres) — DROP молча no-op'ится, и остаются ДВА конфликтующих
    -- CHECK одновременно: старый (без новых reason) и новый из ALTER ниже. Найдено 2026-09-05
    -- на reason='catalog_call' — но это же наверняка ломало и reason='promo' на pg-mem раньше.
    reason VARCHAR(30) NOT NULL CONSTRAINT balance_transactions_reason_check CHECK (reason IN ('topup', 'lead_charge', 'admin_correction', 'promo')),
    note TEXT,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_balance_transactions_master_id ON balance_transactions(master_id);
CREATE INDEX IF NOT EXISTS idx_balance_transactions_order_id ON balance_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_balance_transactions_created_at ON balance_transactions(created_at);

-- reason='promo' добавлен позже — на уже созданной таблице CHECK нужно пересоздать.
-- reason='catalog_call' (2026-09-05) — списание за раскрытие номера в публичном каталоге,
-- отдельный от 'lead_charge' канал монетизации (см. app_settings.catalog_call_price_tetri).
ALTER TABLE balance_transactions DROP CONSTRAINT IF EXISTS balance_transactions_reason_check;
ALTER TABLE balance_transactions ADD CONSTRAINT balance_transactions_reason_check
    CHECK (reason IN ('topup', 'lead_charge', 'admin_correction', 'promo', 'catalog_call'));

-- Промокоды на welcome-бонус при регистрации на /join. Гасится один раз на номер
-- (masters.promo_code_used), сумма просто падает на balance_tetri через adjustBalance
-- (reason='promo') — отдельно «бонусные» и «настоящие» деньги не различаем.
CREATE TABLE IF NOT EXISTS promo_codes (
    id SERIAL PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    amount_tetri INTEGER NOT NULL CHECK (amount_tetri > 0),
    max_redemptions INTEGER,
    redeemed_count INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    label VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- label добавлен позже — метка «кому принадлежит код / кто раздаёт» (агент, канал).
-- По ней в /admin/promo видно, кто из зарегистрированных исполнителей чей.
ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS label VARCHAR(120);
ALTER TABLE masters ADD COLUMN IF NOT EXISTS promo_code_used VARCHAR(40);

-- Менеджеры/модераторы. Админ заводит по имени+телефону в /admin/managers; человек
-- делится контактом в боте → сверяем телефон → привязываем telegram_id. is_moderator —
-- получает заявки на модерацию + /topup /promo /support; любой менеджер может /ref.
CREATE TABLE IF NOT EXISTS managers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(50) NOT NULL UNIQUE,
    telegram_id BIGINT UNIQUE,
    telegram_linked_at TIMESTAMPTZ,
    is_moderator BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- manager_id (staff.id): у кода — кто раздаёт, у мастера — кто ведёт (правится в карточке).
-- Без FK — как promo_code_used: связь тянем join'ом, миграции проще.
ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS manager_id INTEGER;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS manager_id INTEGER;

-- Персональные ссылки менеджера для ЗАКАЗЧИКА (не исполнителя). Менеджер вбивает телефон
-- позвонившего клиента (`/link +995...` в боте или форма в /admin/managers/:id), получает
-- /z/<token>, отправляет клиенту. Клиент открывает → телефон подставлен, заявка привяжется
-- к менеджеру. order_id заполняется, когда клиент реально создал заявку — по этому полю
-- строится воронка менеджера в админке.
CREATE TABLE IF NOT EXISTS client_invites (
    token      VARCHAR(20) PRIMARY KEY,
    manager_id INTEGER NOT NULL,
    phone      VARCHAR(50) NOT NULL,
    order_id   INTEGER,
    opened_at  TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_client_invites_manager ON client_invites(manager_id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS manager_id INTEGER;

-- Одна заявка → сообщение каждому активному модератору. Для правки воронки на месте
-- у всех разом (updateMessage перебирает эти строки).
CREATE TABLE IF NOT EXISTS order_moderation_messages (
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    chat_id BIGINT NOT NULL,
    message_id BIGINT NOT NULL,
    PRIMARY KEY (order_id, chat_id)
);

-- Чат поддержки исполнителя с модератором. Исполнитель пишет из кабинета (или, если
-- привязан Telegram, боту напрямую) → модератору в бот с шапкой "💬 #<master_id> · имя"
-- и кнопкой/reply для ответа. tg_message_id — id пересланного сообщения, для reply-цепочек.
CREATE TABLE IF NOT EXISTS support_messages (
    id SERIAL PRIMARY KEY,
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    sender VARCHAR(10) NOT NULL CHECK (sender IN ('master', 'moderator')),
    body TEXT NOT NULL,
    tg_message_id BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_support_messages_master_id ON support_messages(master_id);

-- Публичные отзывы клиентов. is_approved=false по умолчанию — висит в очереди модерации
-- (/admin/reviews), в каталоге на сайте учитываются только approved.
CREATE TABLE IF NOT EXISTS master_reviews (
    id SERIAL PRIMARY KEY,
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    is_approved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (order_id, master_id)
);
CREATE INDEX IF NOT EXISTS idx_master_reviews_master_id ON master_reviews(master_id);
CREATE INDEX IF NOT EXISTS idx_master_reviews_is_approved ON master_reviews(is_approved);

-- === Журнал согласий на SMS + доставок — Double Opt-In / аудит для PDPS и операторов (2026-09-02) ===
--
-- Пишется в двух точках:
--   1. подтверждение OTP-кода (event_type CONSENT_SMS_OTP_VERIFIED для регистрации на /join,
--      AUTH_/ORDER_/REVIEW_SMS_OTP_VERIFIED для входа, заявки клиента, отзыва) — фиксирует
--      явное согласие с IP, User-Agent, версией оферты и точным текстом согласия у кнопки;
--   2. каждая отправленная транзакционная SMS (SMS_OTP_SENT, LEAD_SMS_SENT, TX_SMS_SENT) —
--      фиксирует факт и ID сообщения у шлюза, для ответа на запрос оператора связи.
--
-- Таблица строго append-only: приложение делает только INSERT, никогда UPDATE/DELETE.
-- На реальном Postgres это дополнительно закреплено триггером из schema.postgres.sql
-- (pg-mem его не тянет — dev-server запись не защищает, но и не пишет в реальную БД).
--
-- FK на masters/orders намеренно НЕТ: журнал обязан пережить удаление профиля или заявки
-- (право субъекта на удаление данных vs. обязанность хранить доказательство согласия).
-- Связь с профилем тянется джойном по phone_number ↔ masters.phone в выгрузке.
--
-- Сам OTP-код в открытом виде НЕ хранится — только SHA-256 (+ опциональная перчинка
-- CONSENT_HASH_PEPPER: 4-значный код перебирается за 10k хэшей, перчинка из env делает
-- дамп БД бесполезным без доступа к переменным окружения).
CREATE TABLE IF NOT EXISTS sms_consent_logs (
    id                    BIGSERIAL PRIMARY KEY,
    event_type            VARCHAR(50) NOT NULL,
    phone_number          VARCHAR(20) NOT NULL,
    master_id             BIGINT,
    order_id              BIGINT,
    purpose               VARCHAR(30),
    channel               VARCHAR(10) NOT NULL DEFAULT 'sms',
    ip_address            VARCHAR(45),
    user_agent            TEXT,
    x_forwarded_for       TEXT,
    otp_reference_id      VARCHAR(120),
    provider              VARCHAR(40),
    provider_response     JSONB,
    otp_code_hash         VARCHAR(64),
    message_body_hash     VARCHAR(64),
    -- terms_version: действующая версия оферты (src/config/legal.js) на момент события —
    -- проставляется на всех *_OTP_VERIFIED. consent_text_snapshot заполняется только там,
    -- где у пользователя реально был текст согласия (чекбокс на /join) — для входа/заявки/
    -- отзыва он NULL by design: это верификация номера, а не момент согласия.
    terms_version         VARCHAR(20),
    consent_language      VARCHAR(5),
    consent_text_snapshot TEXT,
    metadata              JSONB,
    timestamp_utc         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sms_consent_logs_phone  ON sms_consent_logs (phone_number);
CREATE INDEX IF NOT EXISTS idx_sms_consent_logs_master ON sms_consent_logs (master_id);
CREATE INDEX IF NOT EXISTS idx_sms_consent_logs_event  ON sms_consent_logs (event_type);
CREATE INDEX IF NOT EXISTS idx_sms_consent_logs_ts     ON sms_consent_logs (timestamp_utc);
CREATE INDEX IF NOT EXISTS idx_sms_consent_logs_ref    ON sms_consent_logs (otp_reference_id);

-- Current permission to incur paid events; immutable evidence stays in the audit.
-- Existing profiles intentionally start without acceptance. A top-up is not consent.
CREATE TABLE IF NOT EXISTS master_billing_acceptances (
    master_id INTEGER PRIMARY KEY REFERENCES masters(id) ON DELETE CASCADE,
    pricing_key VARCHAR(64) NOT NULL,
    consent_log_id BIGINT NOT NULL REFERENCES sms_consent_logs(id),
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One-time application of an OTP consent to its business operation.
CREATE TABLE IF NOT EXISTS consent_uses (
    consent_log_id BIGINT PRIMARY KEY,
    subject_role VARCHAR(20) NOT NULL,
    subject_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- === Настройки приложения — ключ/значение, редактируются в /admin/settings (2026-09-05) ===
-- Раньше цена лида была захардкожена (COST_PER_NOTIFICATION_TETRI = 50 в order.service.js).
-- Значение читается сервисом settings.service.js с фолбэком на дефолт в коде, если строки
-- ещё нет (на случай, если миграция накатилась, а сид — нет, или ключ ещё не создан).
CREATE TABLE IF NOT EXISTS app_settings (
    key        VARCHAR(50) PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO app_settings (key, value) VALUES ('lead_price_tetri', '50') ON CONFLICT (key) DO NOTHING;
-- Цена за раскрытие номера в публичном каталоге (клиент, который не постит заявку, а сразу
-- звонит мастеру из каталога) — отдельный от рассылки канал монетизации, см. HANDOFF 2026-09-05.
INSERT INTO app_settings (key, value) VALUES ('catalog_call_price_tetri', '50') ON CONFLICT (key) DO NOTHING;
INSERT INTO app_settings (key, value) VALUES ('billing_rates_revision', 'initial') ON CONFLICT (key) DO NOTHING;

-- === Города, районы, типы услуг исполнителя — конфиг-движок (2026-09-06) ===
-- См. src/config/serviceTypes.js (структура типов + правила матчинга) и HANDOFF.md
-- (фазовый план). Фаза 1: только схема + миграция, ничего из этого пока не читается.

-- Города. Пока активен только Тбилиси; остальные заведены заранее, включаются флагом.
CREATE TABLE IF NOT EXISTS cities (
    id         SERIAL PRIMARY KEY,
    slug       VARCHAR(50) NOT NULL UNIQUE,
    name_ka    VARCHAR(100) NOT NULL,
    name_ru    VARCHAR(100) NOT NULL,
    name_en    VARCHAR(100) NOT NULL,
    is_active  BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 100
);
INSERT INTO cities (slug, name_ka, name_ru, name_en, is_active, sort_order) VALUES
    ('tbilisi', 'თბილისი', 'Тбилиси', 'Tbilisi', TRUE, 1),
    ('batumi',  'ბათუმი',  'Батуми',  'Batumi',  FALSE, 2),
    ('kutaisi', 'ქუთაისი', 'Кутаиси', 'Kutaisi', FALSE, 3),
    ('rustavi', 'რუსთავი', 'Рустави', 'Rustavi', FALSE, 4)
ON CONFLICT (slug) DO NOTHING;

-- Районы. Таблица districts уже была (id, name UNIQUE) — name трактуем как грузинский.
-- Привязка к городу + локализованные названия + slug для стабильных ссылок в фильтрах.
ALTER TABLE districts ADD COLUMN IF NOT EXISTS city_id    INTEGER;
ALTER TABLE districts ADD COLUMN IF NOT EXISTS name_ru    VARCHAR(255);
ALTER TABLE districts ADD COLUMN IF NOT EXISTS name_en    VARCHAR(255);
ALTER TABLE districts ADD COLUMN IF NOT EXISTS slug       VARCHAR(60);
ALTER TABLE districts ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100;
CREATE UNIQUE INDEX IF NOT EXISTS idx_districts_slug ON districts(slug);

-- 10 официальных районов Тбилиси. city_id проставляется отдельным UPDATE ниже (INSERT ...
-- SELECT с CROSS JOIN на pg-mem капризен) — сид идемпотентен по name (UNIQUE).
INSERT INTO districts (name, name_ru, name_en, slug, sort_order) VALUES
    ('ვაკე',        'Ваке',         'Vake',        'vake',        1),
    ('საბურთალო',   'Сабуртало',    'Saburtalo',   'saburtalo',   2),
    ('მთაწმინდა',   'Мтацминда',    'Mtatsminda',  'mtatsminda',  3),
    ('ძველი თბილისი','Старый город', 'Old Tbilisi', 'old-tbilisi', 4),
    ('ისანი',       'Исани',        'Isani',       'isani',       5),
    ('სამგორი',     'Самгори',      'Samgori',     'samgori',     6),
    ('ჩუღურეთი',    'Чугурети',     'Chughureti',  'chughureti',  7),
    ('დიდუბე',      'Дидубе',       'Didube',      'didube',      8),
    ('ნაძალადევი',  'Надзаладеви',  'Nadzaladevi', 'nadzaladevi', 9),
    ('გლდანი',      'Глдани',       'Gldani',      'gldani',      10)
ON CONFLICT (name) DO NOTHING;
UPDATE districts SET city_id = (SELECT id FROM cities WHERE slug = 'tbilisi') WHERE city_id IS NULL;

-- Услуги исполнителя. Один мастер = N услуг (у манипуляторщика часто ещё грузоперевозки).
-- attributes — специфичные для типа характеристики (размер/кузов/тоннаж/высота стрелы…),
-- ключи и правила матчинга описаны в src/config/serviceTypes.js. Фильтрация по attributes
-- делается в JS на маленькой выборке (pg-mem не тянет JSONB-операторы, см. HANDOFF).
CREATE TABLE IF NOT EXISTS master_services (
    id           SERIAL PRIMARY KEY,
    master_id    INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    service_type VARCHAR(40) NOT NULL,
    attributes   JSONB NOT NULL DEFAULT '{}',
    is_primary   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (master_id, service_type)
);
CREATE INDEX IF NOT EXISTS idx_master_services_master_id ON master_services(master_id);
CREATE INDEX IF NOT EXISTS idx_master_services_type      ON master_services(service_type);

-- Город исполнителя и заявки (Фаза 4 начнёт использовать в матчинге).
ALTER TABLE masters ADD COLUMN IF NOT EXISTS city_id INTEGER;
ALTER TABLE orders  ADD COLUMN IF NOT EXISTS city_id INTEGER;

-- Миграция существующих мастеров в master_services: transport/junk → 'van', movers → 'movers'.
-- vehicle_size / is_flatbed переезжают в attributes. junk принудительно flatbed (это и была
-- «вывоз мусора» = борт). JSON собирается конкатенацией строк — jsonb_build_object на pg-mem
-- нет. Идемпотентно через ON CONFLICT (master_id, service_type).
-- Этот файл выполняется при каждом старте. Без условия «ни одной строки услуг» каждая выкладка
-- заново добавляла «Перевозки» (основной услугой, is_primary по умолчанию TRUE) исполнителям
-- вывоза мусора, эвакуатора и автовышки: у них category = junk/tow/bucket_lift → ELSE 'van'.
-- Так было и после того, как админ снимал эту услугу (найдено 2026-09-30). Сначала убираем такие
-- строки: настоящая строка van бывает только при category = 'transport' (legacyColumnsFor делает
-- van основной, если она выбрана), значит van у мастера с другой category и другой услугой — след
-- этой миграции. Подзапросы без корреляции — их понимает pg-mem.
DELETE FROM master_services
WHERE service_type = 'van'
  AND master_id IN (SELECT id FROM masters WHERE category IS NOT NULL AND category <> 'transport')
  AND master_id IN (SELECT master_id FROM master_services WHERE service_type <> 'van');
INSERT INTO master_services (master_id, service_type, attributes)
SELECT id,
       CASE WHEN category = 'movers' THEN 'movers' ELSE 'van' END,
       (CASE
          WHEN category = 'movers' THEN '{}'
          ELSE '{"size":' || COALESCE('"' || vehicle_size || '"', 'null')
               || ',"body":"' || CASE WHEN is_flatbed OR category = 'junk' THEN 'flatbed' ELSE 'closed' END || '"}'
        END)::jsonb
FROM masters
WHERE category IS NOT NULL
  AND id NOT IN (SELECT master_id FROM master_services)
ON CONFLICT (master_id, service_type) DO NOTHING;
UPDATE masters SET city_id = (SELECT id FROM cities WHERE slug = 'tbilisi') WHERE city_id IS NULL;

-- Persistent receipt review, independent of balance crediting (Telegram/admin).
CREATE TABLE IF NOT EXISTS topup_receipts (
 id SERIAL PRIMARY KEY,
 master_id INTEGER NOT NULL REFERENCES masters(id),
 filename TEXT NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'received' CHECK (status IN ('received','reviewing','credited','rejected')),
 balance_transaction_id INTEGER UNIQUE REFERENCES balance_transactions(id),
 credited_tetri INTEGER,
 note TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 reviewed_at TIMESTAMPTZ,
 CHECK ((status = 'credited' AND balance_transaction_id IS NOT NULL AND credited_tetri > 0) OR (status <> 'credited' AND balance_transaction_id IS NULL AND credited_tetri IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_topup_receipts_master ON topup_receipts(master_id, created_at);

CREATE TABLE IF NOT EXISTS topup_requests (
 id SERIAL PRIMARY KEY,
 master_id INTEGER NOT NULL REFERENCES masters(id),
 amount_tetri INTEGER NOT NULL CHECK (amount_tetri >= 500 AND amount_tetri <= 100000),
 reference VARCHAR(20) NOT NULL UNIQUE,
 request_key VARCHAR(36) NOT NULL,
 recipient JSONB NOT NULL,
 payer_name TEXT NOT NULL,
 -- Named explicitly (see balance_transactions.reason above) so the later ALTER's DROP
 -- CONSTRAINT reliably finds this same check under pg-mem too, not just real Postgres.
 status VARCHAR(20) NOT NULL DEFAULT 'awaiting' CONSTRAINT topup_requests_status_check CHECK(status IN ('awaiting','received','reviewing','credited','rejected')),
 credited_tetri INTEGER,
 balance_transaction_id INTEGER UNIQUE REFERENCES balance_transactions(id),
 note TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(master_id,request_key)
);
CREATE INDEX IF NOT EXISTS idx_topup_requests_master ON topup_requests(master_id,created_at);
ALTER TABLE topup_receipts ADD COLUMN IF NOT EXISTS topup_id INTEGER REFERENCES topup_requests(id);
CREATE INDEX IF NOT EXISTS idx_topup_receipts_request ON topup_receipts(topup_id);

-- 'cancelled' (2026-09-16) — lets admins clear out abandoned/duplicate invoices (a
-- master can create several and only pay one) so /admin/receipts doesn't fill up with
-- ones that will never be paid.
ALTER TABLE topup_requests DROP CONSTRAINT IF EXISTS topup_requests_status_check;
ALTER TABLE topup_requests ADD CONSTRAINT topup_requests_status_check
    CHECK (status IN ('awaiting','received','reviewing','credited','rejected','cancelled'));

-- Remembers every bank-statement row an admin has already dealt with (matched,
-- manually assigned, or explicitly skipped), keyed by the bank's own document number.
-- Without this, re-uploading a statement that overlaps a previous one would show the
-- same unmatched payment again and let it be assigned to a second, different invoice —
-- the same money credited twice. topup_id is NULL for a row an admin chose to skip.
CREATE TABLE IF NOT EXISTS bank_statement_credits (
 id SERIAL PRIMARY KEY,
 doc_number VARCHAR(50) NOT NULL UNIQUE,
 statement_date TEXT,
 amount_tetri INTEGER NOT NULL,
 comment TEXT,
 topup_id INTEGER REFERENCES topup_requests(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bank_statement_credits_topup ON bank_statement_credits(topup_id);

-- Requests returned for clarification; additive and safe to reapply.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS revision_reason TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS revision_requested_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS revision_version INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at);
CREATE INDEX IF NOT EXISTS idx_balance_transactions_created ON balance_transactions(created_at);

-- Partner program: future cash topups only. Original referrer is separate from account manager.
ALTER TABLE managers ADD COLUMN IF NOT EXISTS commission_bps INTEGER NOT NULL DEFAULT 2500 CHECK (commission_bps BETWEEN 0 AND 10000);
ALTER TABLE managers ADD COLUMN IF NOT EXISTS referral_token VARCHAR(36);
CREATE UNIQUE INDEX IF NOT EXISTS idx_managers_referral_token ON managers(referral_token);
ALTER TABLE masters ADD COLUMN IF NOT EXISTS referral_manager_id INTEGER REFERENCES managers(id);
ALTER TABLE masters ADD COLUMN IF NOT EXISTS referral_bound_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_masters_referral_manager ON masters(referral_manager_id);
CREATE TABLE IF NOT EXISTS manager_commissions (
 id SERIAL PRIMARY KEY,
 manager_id INTEGER NOT NULL REFERENCES managers(id),
 master_id INTEGER NOT NULL REFERENCES masters(id),
 transaction_id INTEGER NOT NULL UNIQUE REFERENCES balance_transactions(id),
 base_tetri INTEGER NOT NULL CHECK (base_tetri > 0),
 rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
 amount_tetri INTEGER NOT NULL CHECK (amount_tetri >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_manager_commissions_month ON manager_commissions(manager_id,created_at);
CREATE TABLE IF NOT EXISTS manager_payouts (
 id SERIAL PRIMARY KEY,
 manager_id INTEGER NOT NULL REFERENCES managers(id),
 commission_month VARCHAR(7) NOT NULL,
 amount_tetri INTEGER NOT NULL CHECK (amount_tetri > 0),
 reference VARCHAR(300) NOT NULL,
 request_key VARCHAR(36) NOT NULL UNIQUE,
 paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 voided_at TIMESTAMPTZ,
 void_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_manager_payouts_month ON manager_payouts(manager_id,commission_month);
-- Separate, revocable manager web access. Existing accounts remain disabled.
ALTER TABLE managers ADD COLUMN IF NOT EXISTS web_login VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS idx_managers_web_login ON managers(web_login);
ALTER TABLE managers ADD COLUMN IF NOT EXISTS web_password_hash TEXT;
ALTER TABLE managers ADD COLUMN IF NOT EXISTS web_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE managers ADD COLUMN IF NOT EXISTS web_auth_version INTEGER NOT NULL DEFAULT 0;
-- Главный модератор: получает уведомление о КАЖДОЙ новой регистрации в дополнение к
-- обычной маршрутизации (реферальным заявкам — только владельцу ссылки, органическим —
-- всем активным модераторам), см. telegram.service.notifyModeratorNewMaster.
ALTER TABLE managers ADD COLUMN IF NOT EXISTS is_head_moderator BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS banned_by_manager_id INTEGER REFERENCES managers(id);
CREATE TABLE IF NOT EXISTS manager_portal_events (
 id SERIAL PRIMARY KEY,
 manager_id INTEGER NOT NULL REFERENCES managers(id),
 master_id INTEGER REFERENCES masters(id),
 action VARCHAR(40) NOT NULL,
 body TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_manager_portal_master ON manager_portal_events(master_id,created_at);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS origin VARCHAR(30) NOT NULL DEFAULT 'self';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS closed_by VARCHAR(20);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS closing_reason VARCHAR(40);
CREATE TABLE IF NOT EXISTS crm_invites (
 id SERIAL PRIMARY KEY,
 manager_id INTEGER NOT NULL REFERENCES managers(id),
 kind VARCHAR(20) NOT NULL CHECK(kind IN ('provider','client','operator')),
 phone VARCHAR(50) NOT NULL,
 token VARCHAR(32) NOT NULL UNIQUE,
 request_key VARCHAR(36) NOT NULL UNIQUE,
 created_by VARCHAR(20) NOT NULL DEFAULT 'manager',
 order_id INTEGER UNIQUE REFERENCES orders(id),
 master_id INTEGER REFERENCES masters(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 sent_at TIMESTAMPTZ,
 opened_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_crm_invites_manager ON crm_invites(manager_id,created_at);
CREATE TABLE IF NOT EXISTS crm_notes (
 id SERIAL PRIMARY KEY,
 invite_id INTEGER NOT NULL REFERENCES crm_invites(id),
 manager_id INTEGER NOT NULL REFERENCES managers(id),
 body TEXT NOT NULL,
 actor VARCHAR(20) NOT NULL DEFAULT 'manager',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS manager_plans (
 manager_id INTEGER NOT NULL REFERENCES managers(id),
 month VARCHAR(7) NOT NULL,
 registrations INTEGER NOT NULL DEFAULT 0 CHECK(registrations>=0),
 first_payers INTEGER NOT NULL DEFAULT 0 CHECK(first_payers>=0),
 payers INTEGER NOT NULL DEFAULT 0 CHECK(payers>=0),
 revenue_tetri INTEGER NOT NULL DEFAULT 0 CHECK(revenue_tetri>=0),
 client_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(client_confirmed>=0),
 client_contacted INTEGER NOT NULL DEFAULT 0 CHECK(client_contacted>=0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY(manager_id,month)
);
CREATE TABLE IF NOT EXISTS dispatch_runs (
 id SERIAL PRIMARY KEY,
 order_id INTEGER NOT NULL REFERENCES orders(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS dispatch_deliveries (
 id SERIAL PRIMARY KEY,
 run_id INTEGER NOT NULL REFERENCES dispatch_runs(id),
 order_id INTEGER NOT NULL REFERENCES orders(id),
 master_id INTEGER NOT NULL REFERENCES masters(id),
 manager_id INTEGER REFERENCES managers(id),
 status VARCHAR(20) NOT NULL DEFAULT 'pending',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 finished_at TIMESTAMPTZ,
 UNIQUE(run_id,master_id)
);
CREATE INDEX IF NOT EXISTS idx_dispatch_delivery_manager ON dispatch_deliveries(manager_id,created_at);
CREATE INDEX IF NOT EXISTS idx_masters_manager ON masters(manager_id);
CREATE TABLE IF NOT EXISTS partner_audit (
 id SERIAL PRIMARY KEY,
 manager_id INTEGER NOT NULL REFERENCES managers(id),
 action VARCHAR(50) NOT NULL,
 detail JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Provider work coverage; legacy city_id is retained for compatibility.
CREATE TABLE IF NOT EXISTS master_cities (
  master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
  city_id INTEGER NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  PRIMARY KEY (master_id, city_id)
);
INSERT INTO master_cities (master_id, city_id)
SELECT m.id, m.city_id FROM masters m JOIN cities c ON c.id = m.city_id
LEFT JOIN master_cities mc ON mc.master_id = m.id
WHERE mc.master_id IS NULL
ON CONFLICT DO NOTHING;

-- Shared service catalog. Stable keys preserve profile and dispatch history.
CREATE TABLE IF NOT EXISTS service_categories (
 slug VARCHAR(32) PRIMARY KEY,
 name_ka VARCHAR(80) NOT NULL, name_ru VARCHAR(80) NOT NULL, name_en VARCHAR(80) NOT NULL,
 icon VARCHAR(16) NOT NULL DEFAULT '', fields JSONB NOT NULL DEFAULT '[]'::jsonb,
 is_active BOOLEAN NOT NULL DEFAULT true, is_builtin BOOLEAN NOT NULL DEFAULT false,
 sort_order INTEGER NOT NULL DEFAULT 100, version INTEGER NOT NULL DEFAULT 1
);
INSERT INTO service_categories(slug,name_ka,name_ru,name_en,icon,fields,is_builtin,sort_order) VALUES('van','გადაზიდვა','Перевозки','Transport','🚚','[{"key":"size","input":"size","options":["S","M","L","XL","XXL"],"match":"gte","filter":true,"labels":{"ka":"ძარის ზომა","ru":"Размер кузова","en":"Cargo size"},"optionLabels":{"S":{"ka":"S","ru":"S","en":"S"},"M":{"ka":"M","ru":"M","en":"M"},"L":{"ka":"L","ru":"L","en":"L"},"XL":{"ka":"XL","ru":"XL","en":"XL"},"XXL":{"ka":"XXL","ru":"XXL","en":"XXL"}}},{"key":"body","input":"enum","options":["closed","flatbed"],"match":"exact","filter":true,"required":true,"optionIcons":{"closed":"fa-truck","flatbed":"fa-truck-pickup"},"labels":{"ka":"ძარის ტიპი","ru":"Тип кузова","en":"Body type"},"optionLabels":{"closed":{"ka":"დახურული","ru":"Закрытый","en":"Enclosed"},"flatbed":{"ka":"ბორტიანი (ღია)","ru":"Борт (открытый)","en":"Flatbed (open)"}}},{"key":"tail_lift","input":"bool","match":"flag","filter":true,"labels":{"ka":"ჰიდრობორტი (ამწე)","ru":"Гидроборт (подъёмник)","en":"Tail lift"},"optionLabels":{}},{"key":"with_helpers","input":"bool","match":"flag","filter":true,"labels":{"ka":"ჩამოვდივარ დამტვირთავებთან ერთად","ru":"Приезжаю с грузчиками","en":"I bring loaders"},"optionLabels":{}}]',true,1) ON CONFLICT(slug) DO NOTHING;
-- Характеристики «Перевозок» администратор правит в /admin/categories/van, как у любой услуги,
-- поэтому файл их не перезаписывает: он выполняется при каждом старте, и правка администратора
-- пропадала бы с каждой выкладкой. До 2026-10-05 здесь стоял безусловный UPDATE … WHERE slug='van',
-- который с 2026-09-16 добавлял класс M в уже существующие базы; он отработал и убран.
-- Свежая база получает поля из INSERT выше. Если встроенные поля «Перевозок» поменяются в коде,
-- добавляйте UPDATE с условием на прежнее значение fields (как у 'junk' ниже), а не безусловный.
INSERT INTO service_categories(slug,name_ka,name_ru,name_en,icon,fields,is_builtin,sort_order) VALUES('movers','მუშები','Грузчики','Movers','💪','[{"key":"crew_size","input":"number","unit":"чел.","min":1,"max":20,"match":"gte","required":true,"labels":{"ka":"ბრიგადა","ru":"Бригада","en":"Crew size"},"optionLabels":{}}]',true,2) ON CONFLICT(slug) DO NOTHING;
INSERT INTO service_categories(slug,name_ka,name_ru,name_en,icon,fields,is_builtin,sort_order) VALUES('tow','ევაკუატორი','Эвакуатор','Tow truck','🛻','[{"key":"tow_type","input":"enum","options":["platform","spider"],"match":"exact","filter":true,"required":true,"labels":{"ka":"დატვირთვის ტიპი","ru":"Тип погрузки","en":"Loading type"},"optionLabels":{"platform":{"ka":"გადამტეხი პლატფორმა (სრული დატვირთვა)","ru":"Ломаная платформа (полная погрузка)","en":"Slide-back flatbed (full load)"},"spider":{"ka":"ობობა (ნაწილობრივი დატვირთვა)","ru":"Паук (частичная погрузка)","en":"Wheel-lift / spider (partial load)"}}},{"key":"max_tonnage","input":"enum","options":["3.5","8","20"],"unit":"т","match":"gte","filter":true,"required":true,"labels":{"ka":"მაქს. ტონაჟი","ru":"Макс. тоннаж","en":"Max tonnage"},"optionLabels":{"8":{"ka":"8 ტ-მდე","ru":"до 8 т","en":"up to 8 t"},"20":{"ka":"20+ ტ","ru":"20+ т","en":"20+ t"},"3.5":{"ka":"3.5 ტ-მდე","ru":"до 3.5 т","en":"up to 3.5 t"}}}]',true,3) ON CONFLICT(slug) DO NOTHING;
INSERT INTO service_categories(slug,name_ka,name_ru,name_en,icon,fields,is_builtin,sort_order) VALUES('bucket_lift','ავტოამწე (ჟირაფი)','Автовышка (жираф)','Bucket lift','🏗️','[{"key":"work_height_m","input":"number","unit":"м","min":8,"max":60,"match":"gte","filter":true,"required":true,"labels":{"ka":"სამუშაო სიმაღლე","ru":"Рабочая высота","en":"Working height"},"optionLabels":{}},{"key":"boom_type","input":"enum","options":["telescopic","articulated"],"match":"exact","filter":true,"labels":{"ka":"ისრის ტიპი","ru":"Тип стрелы","en":"Boom type"},"optionLabels":{"telescopic":{"ka":"ტელესკოპური","ru":"Телескопическая","en":"Telescopic"},"articulated":{"ka":"მუხლისებრი","ru":"Коленчатая","en":"Articulated"}}}]',true,4) ON CONFLICT(slug) DO NOTHING;
INSERT INTO service_categories(slug,name_ka,name_ru,name_en,icon,fields,is_builtin,sort_order) VALUES('junk','ნარჩენების გატანა','Вывоз мусора','Waste removal','🧹','[{"key":"volume_m3","input":"enum","options":["2","4","8","15"],"unit":"м³","match":"gte","filter":true,"required":true,"labels":{"ka":"ძარის მოცულობა","ru":"Объём кузова","en":"Cargo volume"},"optionLabels":{"2":{"ka":"2 მ³-მდე","ru":"до 2 м³","en":"up to 2 m³"},"4":{"ka":"4 მ³-მდე","ru":"до 4 м³","en":"up to 4 m³"},"8":{"ka":"8 მ³-მდე","ru":"до 8 м³","en":"up to 8 m³"},"15":{"ka":"15+ მ³","ru":"15+ м³","en":"15+ m³"}}}]',true,5) ON CONFLICT(slug) DO NOTHING;
-- Раньше 'junk' покрывал и самосвалы, и вывоз вручную мешками — у них разная
-- вместимость (у второго её просто нет), поэтому завели объём кузова именно тут и
-- завели отдельную категорию ниже для ручного вывоза, а не смешивали оба варианта в
-- одних характеристиках. Гвардия по fields='[]' — чтобы не затереть, если админ уже
-- сам отредактировал эту (не залоченную, в отличие от 'van') категорию через форму.
UPDATE service_categories SET fields='[{"key":"volume_m3","input":"enum","options":["2","4","8","15"],"unit":"м³","match":"gte","filter":true,"required":true,"labels":{"ka":"ძარის მოცულობა","ru":"Объём кузова","en":"Cargo volume"},"optionLabels":{"2":{"ka":"2 მ³-მდე","ru":"до 2 м³","en":"up to 2 m³"},"4":{"ka":"4 მ³-მდე","ru":"до 4 м³","en":"up to 4 m³"},"8":{"ka":"8 მ³-მდე","ru":"до 8 м³","en":"up to 8 m³"},"15":{"ka":"15+ მ³","ru":"15+ м³","en":"15+ m³"}}}]'::jsonb,
  name_ka='ნარჩენების გატანა', name_ru='Вывоз мусора', name_en='Waste removal'
  WHERE slug='junk' AND fields='[]'::jsonb;
-- С 2026-10-01 категория — любой вывоз мусора машиной: самосвал, фургон или бортовая. Самосвальный
-- кузов — необязательная отметка dump_body (src/config/junkBody.js), слово «самосвал» из названия убрано.
-- Файл выполняется при каждом старте, поэтому меняем только прежние названия по умолчанию, каждое
-- отдельно: название, которое админ задал сам в /admin/categories/junk, не трогаем.
UPDATE service_categories SET name_ru='Вывоз мусора' WHERE slug='junk' AND name_ru='Вывоз мусора (самосвал)';
UPDATE service_categories SET name_ka='ნარჩენების გატანა' WHERE slug='junk' AND name_ka='ნარჩენების გატანა (თვითმცლელით)';
UPDATE service_categories SET name_en='Waste removal' WHERE slug='junk' AND name_en='Waste removal (dump truck)';
-- 'junk_manual' (вывоз мусора мешками, без техники) пересмотрели день в день: это та
-- же физическая работа без транспорта, что и 'movers' — отдельная категория только
-- путала выбор при регистрации, не добавляя ничего, чего не покрывают «Грузчики».
-- Больше не заводим; если один из прошлых деплоев успел её создать — чистим (та же
-- защита от «уже используют», что и в category.service.remove — не тронет, если кто-то
-- уже успел зарегистрироваться под ней).
DELETE FROM service_categories WHERE slug='junk_manual'
  AND NOT EXISTS (SELECT 1 FROM masters WHERE category='junk_manual')
  AND NOT EXISTS (SELECT 1 FROM master_services WHERE service_type='junk_manual');


-- Parallel technical requests. Existing orders and providers remain production.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_technical BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS is_technical BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS technical_client_phones (
 phone VARCHAR(20) PRIMARY KEY,
 note VARCHAR(200) NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Откуда заказчик пришёл на сайт, когда оставил заявку: метка utm_source или сайт-источник — те же
-- значения, что в site_visits.source. Пустая строка — прямой заход; NULL — не записано (заявки до
-- 2026-10-12 и оформленные менеджером). Раздел «Источники» в админке, trafficSource.service.js.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source VARCHAR(80);
-- Заявка с кнопки на странице компании (/company/<slug>, docs/company-pages.md): какую компанию выбрал клиент.
-- Модератор видит её в сообщении о заявке, в списке рассылки она стоит первой. NULL — заявка не со страницы компании.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS preferred_master_id INTEGER;
-- Платный режим исполнителя (2026-10-16). По умолчанию false — бесплатный период: заявки и показ номера
-- в каталоге не списывают баланс и не требуют подтверждённых тарифов и денег на балансе. Администратор
-- включает платный режим каждому отдельно в карточке исполнителя (providerBilling.isPaid). Колонка
-- объявлена до business_masters, чтобы представление получило её с первого запуска.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS paid_mode BOOLEAN NOT NULL DEFAULT false;
-- «Кто вы?» при регистрации на /join (2026-10-17): worker / vehicle / store, подсказка модератору
-- (src/config/providerKinds.js). Пустой массив — зарегистрировался раньше или не отметил.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS signup_kinds JSONB NOT NULL DEFAULT '[]'::jsonb;
-- Два независимых разрешения на SMS (2026-11-02): заявки — is_subscribed, предложения Xtender —
-- marketing_sms (по умолчанию нет: только отдельной отметкой с показанным текстом, не входом по коду).
-- lead_sms_paused_at — пауза SMS о заявках после двух неоткрытых подряд (leadPause.service), снимается
-- только новым кодом на номер. Сами факты согласий и отказов — в sms_consent_logs.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS marketing_sms BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS marketing_sms_at TIMESTAMPTZ;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS lead_sms_paused_at TIMESTAMPTZ;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS lead_sms_resumed_at TIMESTAMPTZ;
CREATE OR REPLACE VIEW business_orders AS SELECT * FROM orders WHERE is_technical = false;
CREATE OR REPLACE VIEW business_masters AS SELECT * FROM masters WHERE is_technical = false;
CREATE OR REPLACE VIEW business_balance_transactions AS
 SELECT b.* FROM balance_transactions b JOIN business_masters m ON m.id = b.master_id
 LEFT JOIN orders o ON o.id = b.order_id
 WHERE b.order_id IS NULL OR o.is_technical = false;
CREATE OR REPLACE VIEW business_dispatch_deliveries AS
 SELECT d.* FROM dispatch_deliveries d JOIN business_orders o ON o.id = d.order_id;
CREATE OR REPLACE VIEW business_dispatch_runs AS
 SELECT d.* FROM dispatch_runs d JOIN business_orders o ON o.id = d.order_id;

-- Card payments — structure only, no gateway wired up yet (BOG application pending,
-- see docs/current-state.md). Parallels topup_requests: same balance_transactions
-- crediting path, but for a real-time card flow instead of bank transfer + receipt.
-- external_id is the gateway's payment/order id — NULL until the create-payment call
-- returns one; Postgres UNIQUE allows multiple NULLs, so several pending rows can
-- coexist before that happens.
CREATE TABLE IF NOT EXISTS card_payments (
 id SERIAL PRIMARY KEY,
 master_id INTEGER NOT NULL REFERENCES masters(id),
 amount_tetri INTEGER NOT NULL CHECK (amount_tetri >= 500 AND amount_tetri <= 100000),
 external_id VARCHAR(100) UNIQUE,
 status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','cancelled')),
 balance_transaction_id INTEGER UNIQUE REFERENCES balance_transactions(id),
 credited_tetri INTEGER,
 raw_response JSONB,
 error_message TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CONSTRAINT card_payments_paid_requires_transaction CHECK (
   (status = 'paid' AND balance_transaction_id IS NOT NULL AND credited_tetri > 0) OR
   (status <> 'paid' AND balance_transaction_id IS NULL AND credited_tetri IS NULL)
 )
);
CREATE INDEX IF NOT EXISTS idx_card_payments_master ON card_payments(master_id, created_at);

-- Заявка может уйти нескольким категориям сразу (orders.target_categories,
-- заполняется по мере рассылки — см. dispatch.service.dispatch). Раньше закрыть
-- можно было только всю заявку целиком (orders.status). Один ряд здесь — одна
-- закрытая категория; когда закрыта последняя из target_categories, заявка
-- целиком переходит в status='closed' как и раньше (order.service.finalizeClose).
CREATE TABLE IF NOT EXISTS order_category_closures (
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL,
    closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_by VARCHAR(20) NOT NULL,
    reason VARCHAR(40) NOT NULL,
    PRIMARY KEY (order_id, category)
);
CREATE INDEX IF NOT EXISTS idx_order_category_closures_order ON order_category_closures(order_id);

-- A customer unlocks all channels of a provider once, without a cache expiry.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS contact_channels JSONB NOT NULL DEFAULT '{}';

-- RU/KA names are auto-transliterated to Latin for public display
-- (src/config/providerName.js). This lets an admin override a bad automatic
-- result by hand without editing the name the provider actually submitted.
-- NULL/empty means "use the automatic transliteration".
ALTER TABLE masters ADD COLUMN IF NOT EXISTS display_name_override VARCHAR(120);
CREATE TABLE IF NOT EXISTS catalog_contact_access (
  master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
  caller_phone TEXT NOT NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (master_id, caller_phone)
);

-- Каждое действие заказчика с контактами исполнителя в каталоге — только для статистики (деньги и
-- доступ — balance_transactions и catalog_contact_access). event_type: sms_gate (нажал, но телефон ещё
-- не подтверждён — показали окно SMS), reveal (номер открыт; charged — было ли списание, повтор без
-- списания = false), unavailable, rate_limited, contact (после открытия нажал канал). channel — кнопка:
-- show/call/whatsapp/viber/telegram; place — card/dialog; technical — тестовый телефон из
-- /admin/technical. caller_phone — подтверждённый телефон из сессии каталога (у sms_gate его нет).
-- Значения проверяет src/services/catalogStats.service.js. Ведётся с 2026-09-30.
CREATE TABLE IF NOT EXISTS catalog_contact_events (
  id SERIAL PRIMARY KEY,
  master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
  caller_phone TEXT,
  event_type VARCHAR(20) NOT NULL,
  channel VARCHAR(20),
  place VARCHAR(10),
  charged BOOLEAN NOT NULL DEFAULT FALSE,
  technical BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_catalog_contact_events_master ON catalog_contact_events(master_id, created_at);

-- Когда менеджер последний раз открывал карточку исполнителя в своём кабинете
-- (/manager/masters/:id и /manager/review/:id). Одна строка на пару менеджер+исполнитель,
-- показывается админу в списке /admin/masters. Пишется с 2026-09-30, раньше данных нет.
CREATE TABLE IF NOT EXISTS manager_master_views (
  manager_id INTEGER NOT NULL REFERENCES managers(id),
  master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
  last_viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  view_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (manager_id, master_id)
);

-- Журнал действий с профилем исполнителя вне кабинета менеджера: админка (одобрение,
-- возврат на модерацию, бан, правка) и одобрение кнопкой в Telegram. Действия менеджера
-- из его кабинета — в manager_portal_events. actor — подпись для людей («Администратор»,
-- имя менеджера, имя в Telegram); вход в админку общий, конкретного человека не знаем.
-- Пишется с 2026-09-30.
CREATE TABLE IF NOT EXISTS master_admin_events (
  id SERIAL PRIMARY KEY,
  master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
  actor VARCHAR(120) NOT NULL,
  manager_id INTEGER REFERENCES managers(id),
  action VARCHAR(40) NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_master_admin_events_master ON master_admin_events(master_id, created_at);

-- Специалисты, которых администратор отложил «на уточнение»: в /admin/masters они уходят из
-- рабочего списка на отдельную вкладку, пока по ним что-то выясняют. Только порядок в списке
-- админки — на заявки, каталог и баланс исполнителя отметка не влияет.
CREATE TABLE IF NOT EXISTS admin_master_followups (
  master_id INTEGER PRIMARY KEY REFERENCES masters(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Посещаемость сайта (вкладка «Посещаемость» в /admin) вместо Google Analytics. Без куки и
-- без IP: visitor — обрезанный sha256(соль дня + IP + браузер), соль меняется каждые сутки
-- и живёт только в Redis, поэтому человека нельзя ни узнать, ни связать между днями.
-- page — тип страницы, а не адрес: в адресах бывают секретные токены (/o/…, /master/…).
-- source — внешний источник только у входа на сайт (utm_source или домен реферера).
-- Строки старше 400 дней удаляются (siteAnalytics.service.start). Пишется с 2026-10-01.
CREATE TABLE IF NOT EXISTS site_visits (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  visitor CHAR(16) NOT NULL,
  page VARCHAR(40) NOT NULL,
  source VARCHAR(80),
  utm_medium VARCHAR(80),
  utm_campaign VARCHAR(120),
  device VARCHAR(10) NOT NULL,
  browser VARCHAR(20) NOT NULL,
  country CHAR(2),
  lang VARCHAR(5),
  is_staff BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_site_visits_created ON site_visits(created_at);

-- Личная ссылка исполнителя на заявку (leadLink.service.js): ключ из SMS/Telegram открывает заявку и
-- контакт заказчика без входа в кабинет, но только в первом браузере, где ссылкой воспользовались.
-- Здесь только хеши ключа и устройства; новая отправка тому же исполнителю заменяет ключ.
CREATE TABLE IF NOT EXISTS lead_links (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    key_hash VARCHAR(64) NOT NULL,
    device_hash VARCHAR(64),
    bound_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (order_id, master_id)
);
CREATE INDEX IF NOT EXISTS idx_lead_links_key ON lead_links(key_hash);
-- Проверяемая целостность журнала согласий (consentChain.service). Каждая запись sms_consent_logs по порядку
-- получает отпечаток: SHA-256 от отпечатка предыдущей и содержимого самой записи. Изменённая или удалённая запись
-- ломает цепочку. Раз в сутки отпечаток последнего звена уходит владельцу в Telegram (consent_log_anchors) —
-- копия вне базы. Обе таблицы только для добавления (schema.postgres.sql).
CREATE TABLE IF NOT EXISTS consent_log_chain (
    seq BIGSERIAL PRIMARY KEY,
    log_id BIGINT NOT NULL UNIQUE,
    prev_hash VARCHAR(64) NOT NULL UNIQUE,
    row_hash VARCHAR(64) NOT NULL,
    chained_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS consent_log_anchors (
    id SERIAL PRIMARY KEY,
    chain_seq BIGINT NOT NULL,
    log_id BIGINT NOT NULL,
    chain_head VARCHAR(64) NOT NULL,
    log_rows BIGINT NOT NULL,
    sent_to VARCHAR(30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Независимая метка времени (RFC 3161) на отпечаток звена: служба DigiCert или FreeTSA подписывает его своим ключом,
-- проверяется без нас командой openssl ts -verify. kind: daily — суточный отпечаток, export — при выгрузке архива.
ALTER TABLE consent_log_anchors ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'daily';
ALTER TABLE consent_log_anchors ADD COLUMN IF NOT EXISTS tsa_url TEXT;
ALTER TABLE consent_log_anchors ADD COLUMN IF NOT EXISTS tsa_time TIMESTAMPTZ;
ALTER TABLE consent_log_anchors ADD COLUMN IF NOT EXISTS tsa_response TEXT;
-- Короткая ссылка «Stop» в SMS о заявке (leadStop.service): отказ без входа, в том числе для нового
-- владельца номера («это не мой номер»). Код свой для пары «исполнитель и номер»: смена номера даёт новый.
CREATE TABLE IF NOT EXISTS lead_stop_codes (
    code VARCHAR(16) PRIMARY KEY,
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    phone VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (master_id, phone)
);

-- Страницы под рекламу и поиск: одна задача заказчика — одна страница /s/<slug> (landingPage.service.js,
-- /admin/landings). categories — группы рассылки, чьих получателей считает число на первом экране;
-- content — тексты по языкам (первый экран, заголовок вкладки и описание для поиска, статья).
-- Строк здесь не добавляем: файл выполняется при каждом старте, и вставка вернула бы страницу,
-- которую администратор удалил. Начальные три страницы один раз записывает сам сервис.
CREATE TABLE IF NOT EXISTS landing_pages (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(80) NOT NULL UNIQUE,
    admin_name VARCHAR(120) NOT NULL,
    categories JSONB NOT NULL DEFAULT '[]',
    content JSONB NOT NULL DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 100,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Источники заявок (trafficSource.service.js, /admin/sources): площадка, где размещена ссылка, —
-- пост в группе, сайт, листовка. Ссылка /go/<code> ведёт на страницу path на языке lang с меткой
-- utm_source=<code>; по коду сходятся визиты (site_visits.source) и заявки (orders.source).
CREATE TABLE IF NOT EXISTS traffic_sources (
    id SERIAL PRIMARY KEY,
    code VARCHAR(60) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    path VARCHAR(120) NOT NULL DEFAULT '/',
    lang VARCHAR(2) NOT NULL DEFAULT 'ka',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Рассылки исполнителям (/admin/outreach, docs/provider-outreach.md). Рассылка — черновик со своим текстом каждому
-- получателю; «Отправить» кладёт текст в чат поддержки кабинета, шлёт SMS-уведомление (и Telegram, если привязан) и
-- пишет итог в строку получателя. «Открыл» — seen_at сообщения поддержки: исполнитель увидел блок поддержки в кабинете.
-- «Ответил» — его первое сообщение в поддержке после отправки (считается при показе).
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS outreach_campaigns (
    id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    sms_text VARCHAR(160) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS outreach_messages (
    id SERIAL PRIMARY KEY,
    campaign_id INTEGER NOT NULL REFERENCES outreach_campaigns(id) ON DELETE CASCADE,
    master_id INTEGER NOT NULL REFERENCES masters(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'draft',
    support_message_id INTEGER REFERENCES support_messages(id) ON DELETE SET NULL,
    sms_status VARCHAR(10),
    sms_error TEXT,
    telegram_sent BOOLEAN NOT NULL DEFAULT false,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (campaign_id, master_id)
);
CREATE INDEX IF NOT EXISTS idx_outreach_messages_campaign ON outreach_messages(campaign_id);
-- Сообщение из «Сейчас на сайте» человеку, который и так на сайте, — без SMS (outreach.service.sendOne).
ALTER TABLE outreach_campaigns ADD COLUMN IF NOT EXISTS with_sms BOOLEAN NOT NULL DEFAULT true;

-- Черновики анкет исполнителей от SMS-бота владельца (docs/outreach-bot-drafts.md, providerDraft.service.js).
-- Бот создаёт черновик по API /api/outreach/*, сам шлёт исполнителю короткую ссылку /c/<token>; исполнитель
-- проверяет анкету, ставит галочки и подтверждает кодом из SMS сайта — дальше обычная регистрация и модерация.
-- Один номер — одна строка. data — поля анкеты до подтверждения; после подтверждения, отказа или истечения
-- срока стирается (остаются номер, статус и даты, чтобы бот не написал повторно). status: draft | confirmed |
-- declined | expired | opted_out. is_test — проба бота: не в счётчиках, профиль после подтверждения тестовый.
CREATE TABLE IF NOT EXISTS provider_drafts (
    id SERIAL PRIMARY KEY,
    public_id VARCHAR(16) NOT NULL UNIQUE,
    token VARCHAR(16) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL UNIQUE,
    status VARCHAR(12) NOT NULL DEFAULT 'draft',
    data JSONB NOT NULL DEFAULT '{}',
    lang VARCHAR(2) NOT NULL DEFAULT 'ka',
    source VARCHAR(80) NOT NULL DEFAULT '',
    external_id VARCHAR(80),
    is_test BOOLEAN NOT NULL DEFAULT false,
    master_id INTEGER REFERENCES masters(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    opened_at TIMESTAMPTZ,
    confirmed_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_provider_drafts_updated ON provider_drafts(updated_at);
-- Номера, которым бот больше не пишет: ответил «нет / STOP» (source=bot) или нажал «Не интересно» на странице
-- анкеты (source=page). Только номер и причина — без анкеты.
CREATE TABLE IF NOT EXISTS outreach_optouts (
    phone VARCHAR(20) PRIMARY KEY,
    reason VARCHAR(200) NOT NULL DEFAULT '',
    source VARCHAR(10) NOT NULL DEFAULT 'bot',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Компании для обзвона (docs/outreach-prospects.md): публичные контакты компаний из поиска, которым владелец
-- звонит сам. Только в админке: на сайте не показываются, сайт им ничего не отправляет. После «да» по телефону из
-- карточки создаётся обычный черновик анкеты (provider_drafts) и ссылка /c/<token>; согласие на SMS исполнитель даёт
-- сам галочками и кодом на этой странице. calls — журнал звонков владельца [{at, result, note}].
CREATE TABLE IF NOT EXISTS outreach_prospects (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) UNIQUE,
    phones_extra VARCHAR(200) NOT NULL DEFAULT '',
    website VARCHAR(300) UNIQUE,
    email VARCHAR(200) NOT NULL DEFAULT '',
    title VARCHAR(300) NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    services JSONB NOT NULL DEFAULT '[]',
    other_services JSONB NOT NULL DEFAULT '[]',
    found_where VARCHAR(500) NOT NULL DEFAULT '',
    note VARCHAR(1000) NOT NULL DEFAULT '',
    source VARCHAR(80) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'new',
    calls JSONB NOT NULL DEFAULT '[]',
    draft_public_id VARCHAR(16),
    agreed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Мини-страница компании (docs/company-pages.md): slug — будущий адрес /company/<slug>, preview_token — закрытая
-- ссылка на предпросмотр /company/preview/<token> (не индексируется), пока компания не подтвердила анкету.
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS slug VARCHAR(80);
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS preview_token VARCHAR(24);
CREATE UNIQUE INDEX IF NOT EXISTS idx_outreach_prospects_slug ON outreach_prospects(slug);
CREATE UNIQUE INDEX IF NOT EXISTS idx_outreach_prospects_preview ON outreach_prospects(preview_token);
-- free_until — обещанный в анкете бесплатный период (60 дней от подтверждения); пока только дата для админки,
-- платный режим по-прежнему включает администратор (paid_mode). signup_source — откуда пришёл профиль
-- (источник бота). signup_hint — что бот предложил модератору: услуги, другие направления, районы.
ALTER TABLE masters ADD COLUMN IF NOT EXISTS free_until TIMESTAMPTZ;
ALTER TABLE masters ADD COLUMN IF NOT EXISTS signup_source VARCHAR(80);
ALTER TABLE masters ADD COLUMN IF NOT EXISTS signup_hint JSONB NOT NULL DEFAULT '{}';
-- Публичная мини-страница исполнителя /company/<public_slug> (docs/company-pages.md). Есть только у тех, кто пришёл
-- из «Компаний для обзвона» и подтвердил анкету; показывается, когда профиль активен (прошёл модерацию).
ALTER TABLE masters ADD COLUMN IF NOT EXISTS public_slug VARCHAR(80);
CREATE UNIQUE INDEX IF NOT EXISTS idx_masters_public_slug ON masters(public_slug);

-- Отзывы со страниц компаний (docs/company-pages.md): номер подтверждён кодом и открывал контакт компании; один отзыв
-- с номера; публикует модератор. prospect_id — компания из списка обзвона с тем же адресом.
CREATE TABLE IF NOT EXISTS listing_reviews (
    id SERIAL PRIMARY KEY,
    prospect_id INTEGER NOT NULL,
    phone VARCHAR(20) NOT NULL,
    rating SMALLINT NOT NULL,
    service VARCHAR(20) NOT NULL DEFAULT '',
    price_paid INTEGER,
    price_match VARCHAR(10) NOT NULL DEFAULT '',
    on_time VARCHAR(10) NOT NULL DEFAULT '',
    comment VARCHAR(1000) NOT NULL DEFAULT '',
    lang VARCHAR(5) NOT NULL DEFAULT 'ka',
    status VARCHAR(10) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    moderated_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_listing_reviews_once ON listing_reviews(prospect_id, phone);
-- Владельцы карточек компаний в Telegram (services/ownerBot.service.js): подписчики, номер, хотят ли заявки.
CREATE TABLE IF NOT EXISTS listing_owners (
    id SERIAL PRIMARY KEY,
    prospect_id INTEGER NOT NULL,
    telegram_id VARCHAR(20) NOT NULL,
    chat_id VARCHAR(20) NOT NULL,
    person VARCHAR(80) NOT NULL DEFAULT '',
    phone VARCHAR(20),
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    wants_leads BOOLEAN NOT NULL DEFAULT FALSE,
    leads_at TIMESTAMPTZ,
    confirmed_at TIMESTAMPTZ,
    lang VARCHAR(5) NOT NULL DEFAULT 'ka',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_listing_owners_once ON listing_owners(prospect_id, telegram_id);
-- Язык бота: грузинский, пока человек не выбрал кнопкой другой (19.12; раньше брался из настроек Telegram).
ALTER TABLE listing_owners ADD COLUMN IF NOT EXISTS lang_chosen BOOLEAN NOT NULL DEFAULT false;
-- Правка страницы компании модератором (services/listingEdit.service.js, Артур 19.12): своё описание на трёх языках, отметка
-- «правили вручную» (автозаполнение такую карточку не трогает), фото и логотип в базе.
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS about JSONB NOT NULL DEFAULT '{}';
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS listing_media (
    id SERIAL PRIMARY KEY,
    prospect_id INTEGER NOT NULL,
    kind VARCHAR(8) NOT NULL,
    mime VARCHAR(20) NOT NULL,
    data BYTEA NOT NULL,
    key VARCHAR(16) NOT NULL,
    source VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listing_media_prospect ON listing_media(prospect_id);
-- Журнал шагов владельца после нашего SMS (владелец 2026-12-02, services/ownerEvents.service.js): открыл страницу по
-- своей ссылке, нажал «Подтвердить», бот, номер, подтвердил, модератор одобрил. Каждый шаг — один раз на компанию
-- (уникальный индекс: повторы не пишутся). Без личных данных: ни номеров, ни имён — шаг, канал ссылки, пометка.
CREATE TABLE IF NOT EXISTS owner_events (
    id SERIAL PRIMARY KEY,
    prospect_id INTEGER NOT NULL,
    step VARCHAR(20) NOT NULL,
    channel VARCHAR(8) NOT NULL DEFAULT '',
    detail VARCHAR(24) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_events_once ON owner_events(prospect_id, step, channel, detail);
CREATE INDEX IF NOT EXISTS idx_owner_events_time ON owner_events(created_at);
-- Что искали в каталоге и у ИИ и сколько нашли (владелец 2026-12-02): кого добирать. Без цифр и без данных о человеке.
CREATE TABLE IF NOT EXISTS catalog_searches (
    id SERIAL PRIMARY KEY,
    query VARCHAR(60) NOT NULL,
    found INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Каталог компаний (docs/company-catalog.md): компания из «Компаний для обзвона» видна на сайте до подтверждения —
-- карточка /company/<slug> с пометкой «данные из открытых источников, владелец не подтвердил». facts — факты с её
-- сайта, разложенные по кодам (цены «от», часы, машины, районы, доп. услуги; тексты на ka/ru/en даёт словарь
-- config/catalog-terms.js, а не перевод); facts_source/facts_checked — откуда и когда взяты (ответ владельцу на
-- «откуда мои данные»). listed_at — карточка открыта; removed_at — владелец попросил убрать: больше не показываем
-- и повторная загрузка её не вернёт.
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS display_name VARCHAR(120);
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS facts JSONB NOT NULL DEFAULT '{}';
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS facts_source VARCHAR(300) NOT NULL DEFAULT '';
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS facts_checked DATE;
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS listed_at TIMESTAMPTZ;
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
-- Страницу подтвердил модератор после переписки с компанией в боте (2026-12-19): пометка «не подтверждена» уходит.
ALTER TABLE outreach_prospects ADD COLUMN IF NOT EXISTS owner_confirmed_at TIMESTAMPTZ;
-- Нажатия «позвонить / WhatsApp / Viber» на карточках каталога: результат, с которым идём к компании.
CREATE TABLE IF NOT EXISTS listing_clicks (
    id SERIAL PRIMARY KEY,
    prospect_id INTEGER NOT NULL,
    channel VARCHAR(10) NOT NULL,
    page VARCHAR(20) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listing_clicks_prospect ON listing_clicks(prospect_id, created_at);
-- Просьбы владельцев: убрать карточку или подтвердить её. Менеджер проверяет звонком на номер компании.
CREATE TABLE IF NOT EXISTS listing_requests (
    id SERIAL PRIMARY KEY,
    prospect_id INTEGER NOT NULL,
    kind VARCHAR(10) NOT NULL,
    contact VARCHAR(40) NOT NULL DEFAULT '',
    note VARCHAR(500) NOT NULL DEFAULT '',
    status VARCHAR(10) NOT NULL DEFAULT 'new',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Открытые отзывы на карточке каталога (docs/company-catalog.md): оставляет только тот, кто связался с компанией
-- кнопкой на её карточке (visitor — кука браузера в listing_clicks) и подтвердил свой номер кодом; вопросы вместо
-- «пустой звезды»: что делали, совпала ли цена с названной, приехали ли вовремя. Публикуется после модератора.
ALTER TABLE listing_clicks ADD COLUMN IF NOT EXISTS visitor VARCHAR(32);

-- Частные мастера из открытых объявлений (services/khelosnebi.service.js): клиент открыл номер после кода из SMS
-- (contact), мастер просит удалить или исправить карточку (remove / fix), модератор убрал карточку (removed).
CREATE TABLE IF NOT EXISTS khelosani_events (
    id SERIAL PRIMARY KEY,
    master_id VARCHAR(16) NOT NULL,
    kind VARCHAR(10) NOT NULL,
    contact VARCHAR(40),
    note VARCHAR(500),
    visitor VARCHAR(32),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_khelosani_events_master ON khelosani_events(master_id, created_at);

-- Учёт плагина ИИ-ассистентов (services/assistantProviders.service.js, /admin/assistant): search — вызов инструмента (n — сколько
-- нашлось), shown — исполнитель показан, click — нажали «позвонить» / WhatsApp на ссылке /go/<код>. assistant_links — выданные ссылки.
CREATE TABLE IF NOT EXISTS assistant_events (
    id SERIAL PRIMARY KEY,
    kind VARCHAR(8) NOT NULL,
    ref VARCHAR(40),
    name VARCHAR(100),
    channel VARCHAR(10),
    lang VARCHAR(2),
    query VARCHAR(200),
    n INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assistant_events_time ON assistant_events(created_at);
CREATE TABLE IF NOT EXISTS assistant_links (
    code VARCHAR(24) PRIMARY KEY,
    ref VARCHAR(40) NOT NULL,
    name VARCHAR(100),
    channel VARCHAR(10) NOT NULL,
    visitor VARCHAR(32) NOT NULL,
    lang VARCHAR(2),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Сами карточки частных мастеров (сборка scripts/build-khelosnebi.js); data — имя, разделы, город, заголовки, цены, опыт.
CREATE TABLE IF NOT EXISTS khelosani_masters (
    id VARCHAR(16) PRIMARY KEY,
    phone VARCHAR(16) NOT NULL,
    data JSONB NOT NULL,
    removed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Отзывы о мастерах каталога (services/masterReview.service.js): ref — k<id> частник из объявлений, m<id> исполнитель
-- xtender. Оставляет только тот, кто открыл номер этого мастера; публикует модератор (kr:ok / kr:hide в Telegram).
CREATE TABLE IF NOT EXISTS khelosani_reviews (
    id SERIAL PRIMARY KEY,
    master_ref VARCHAR(20) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    rating INTEGER NOT NULL,
    comment VARCHAR(1000) NOT NULL DEFAULT '',
    lang VARCHAR(2) NOT NULL DEFAULT 'ka',
    status VARCHAR(10) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    moderated_at TIMESTAMPTZ,
    UNIQUE (master_ref, phone)
);
-- Переводы заголовков объявлений частных мастеров (services/titleTranslation.service.js): текст → { ka, ru, en }.
CREATE TABLE IF NOT EXISTS khelosani_title_tr (
    text VARCHAR(200) PRIMARY KEY,
    tr JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Фото мастера и примеры работ (services/masterMedia.service.js, 05.12): загружает сам мастер, подтвердивший страницу
-- кодом из SMS на номер с карточки; публикует модератор (mm:ok / mm:hide в Telegram). Картинки — в базе (диск
-- контейнера Railway при выкладке очищается). key — случайная часть адреса /media/<id>-<key>.jpg.
CREATE TABLE IF NOT EXISTS master_media (
    id SERIAL PRIMARY KEY,
    master_ref VARCHAR(20) NOT NULL,
    kind VARCHAR(8) NOT NULL,
    mime VARCHAR(20) NOT NULL,
    data BYTEA NOT NULL,
    key VARCHAR(16) NOT NULL,
    caption VARCHAR(200) NOT NULL DEFAULT '',
    price INTEGER,
    status VARCHAR(10) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    moderated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_master_media_ref ON master_media(master_ref, status);

-- Просьба об отзыве через 2 дня после обращения к компании (services/reviewRequest.service.js; выключатель в /admin/settings,
-- по умолчанию выключено). phone — номер, подтверждённый кодом при открытии контакта; token — личная ссылка из SMS;
-- одно SMS на пару компания+номер. status: waiting → sent / skipped / done (отзыв оставлен).
CREATE TABLE IF NOT EXISTS listing_review_requests (
    id SERIAL PRIMARY KEY,
    prospect_id INTEGER NOT NULL,
    phone VARCHAR(20) NOT NULL,
    visitor VARCHAR(32),
    lang VARCHAR(5) NOT NULL DEFAULT 'ka',
    token VARCHAR(40) NOT NULL,
    due_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'waiting',
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_listing_review_requests_once ON listing_review_requests(prospect_id, phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_listing_review_requests_token ON listing_review_requests(token);
CREATE INDEX IF NOT EXISTS idx_listing_review_requests_due ON listing_review_requests(status, due_at);

-- Multiple provider services and immutable dispatch context.
ALTER TABLE master_services ADD COLUMN IF NOT EXISTS requires_own_transport BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS requirements JSONB NOT NULL DEFAULT '{}';
-- Правка заявки менеджером после разговора с заказчиком (orderText.service). client_description —
-- текст, как его написал заказчик, если менеджер переписал заявку до первой рассылки. manager_note —
-- уточнение отдельным блоком: после рассылки текст не переписывается, только дополняется.
-- brief — карточка «Кратко», которую ИИ собирает из текста заявки (orderBrief.service); исполнители
-- видят её только после того, как менеджер разрешил показ (brief.shared).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_description TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS manager_note TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS manager_note_translations JSONB NOT NULL DEFAULT '{}';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS brief JSONB;
ALTER TABLE dispatch_runs ADD COLUMN IF NOT EXISTS category VARCHAR(80);
ALTER TABLE dispatch_runs ADD COLUMN IF NOT EXISTS vehicle_size VARCHAR(10) NOT NULL DEFAULT '';
ALTER TABLE dispatch_runs ADD COLUMN IF NOT EXISTS language VARCHAR(5) NOT NULL DEFAULT '';
ALTER TABLE dispatch_runs ADD COLUMN IF NOT EXISTS initiated_by VARCHAR(100);
ALTER TABLE dispatch_runs ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE dispatch_deliveries ADD COLUMN IF NOT EXISTS channel VARCHAR(20);
ALTER TABLE dispatch_deliveries ADD COLUMN IF NOT EXISTS reason VARCHAR(100);
ALTER TABLE dispatch_deliveries ADD COLUMN IF NOT EXISTS matched_categories JSONB NOT NULL DEFAULT '[]';
ALTER TABLE dispatch_deliveries ADD COLUMN IF NOT EXISTS service_snapshot JSONB NOT NULL DEFAULT '[]';
ALTER TABLE dispatch_runs ADD COLUMN IF NOT EXISTS retry_of INTEGER;
ALTER TABLE dispatch_deliveries ADD COLUMN IF NOT EXISTS retry_run_id INTEGER;
