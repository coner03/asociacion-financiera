import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const { Pool } = pg;
const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD
});

try {
  const adminHash = await bcrypt.hash('Admin123!', 10);
  const socioHash = await bcrypt.hash('Socio123!', 10);

  await pool.query(
    `UPDATE usuarios SET password_hash = $1 WHERE rol = 'ADMIN'`,
    [adminHash]
  );
  await pool.query(
    `UPDATE usuarios SET password_hash = $1 WHERE rol = 'MIEMBRO'`,
    [socioHash]
  );
  console.log('Contraseñas actualizadas: ADMIN=Admin123!, MIEMBRO=Socio123!');
} catch (error) {
  console.error('No fue posible actualizar las contraseñas:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
