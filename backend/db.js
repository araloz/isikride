import pg from 'pg';
import {config} from "./config.js";

export const pool = new pg.Pool({
    connectionString: config.databaseUrl,
})

pg.types.setTypeParser(1700, (value) => parseFloat(value)); // PostgreSQL NUMERIC (koordinat, puan) değerlerini yazı yerine sayı olarak getir.