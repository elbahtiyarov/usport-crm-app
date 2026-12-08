require('dotenv').config();
const { Pool } = require('pg');

// Некоторым облачным Postgres (в т.ч. иногда при подключении к Railway
// снаружи их внутренней сети) нужен SSL. Внутри одного Railway-проекта
// обычно не требуется — включайте через DATABASE_SSL=true при ошибках
// вида "self signed certificate" / "SSL required".
const useSsl = process.env.DATABASE_SSL === 'true' || /sslmode=require/.test(process.env.DATABASE_URL || '');

// Защита от «зависания» CRM. Раньше у пула не было ни одного таймаута:
// если соединение с базой молча обрывалось (перезапуск Postgres на
// Railway, сетевой сбой), запросы ждали ответа вечно, пул забивался
// мёртвыми соединениями, и сайт переставал отвечать — даже вход.
// Теперь мёртвые соединения обнаруживаются и выбрасываются, а запрос
// получает ошибку через несколько секунд вместо бесконечного ожидания.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: 10,
  keepAlive: true,                   // TCP keep-alive: обрыв связи замечается сам
  keepAliveInitialDelayMillis: 10000,
  idleTimeoutMillis: 30000,          // простаивающие соединения закрываем через 30 с
  connectionTimeoutMillis: 10000,    // не ждём новое соединение дольше 10 с
  query_timeout: 30000,              // ни один запрос не висит дольше 30 с
  statement_timeout: 30000           // то же на стороне Postgres
});

pool.on('error', (err) => {
  // Ошибка простаивающего соединения: pg сам выкинет его из пула,
  // процесс продолжает работать.
  console.error('Неожиданная ошибка пула PostgreSQL', err.message);
});

module.exports = pool;
