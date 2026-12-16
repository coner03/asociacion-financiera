import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';

export async function login(req, res) {
  try {
    const correo = String(req.body.correo || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!correo || !password) {
      return res.status(400).json({ error: 'Correo y contraseña son obligatorios.' });
    }

    const result = await pool.query(
      `SELECT id_usuario, numero_socio, nombre_completo, correo, password_hash, rol
       FROM usuarios WHERE LOWER(correo) = $1`,
      [correo]
    );
    if (result.rowCount !== 1) return res.status(401).json({ error: 'Credenciales inválidas.' });

    const usuario = result.rows[0];
    const activo = await pool.query('SELECT activo FROM usuarios WHERE id_usuario = $1', [usuario.id_usuario]);
    if (!activo.rows[0]?.activo) return res.status(403).json({ error: 'Usuario inactivo.' });
    if (!await bcrypt.compare(password, usuario.password_hash)) {
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

    const payload = {
      id_usuario: usuario.id_usuario,
      numero_socio: usuario.numero_socio,
      nombre_completo: usuario.nombre_completo,
      correo: usuario.correo,
      rol: usuario.rol
    };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });
    return res.json({ token, usuario: payload });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error interno al iniciar sesión.' });
  }
}

export function perfil(req, res) {
  res.json({ usuario: req.usuario });
}
