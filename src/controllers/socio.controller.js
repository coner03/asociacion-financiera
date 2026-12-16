import { pool } from '../config/db.js';

async function obtenerEstadoCuenta(idUsuario) {
  const perfil = await pool.query(`
    SELECT id_usuario, numero_socio, nombre_completo, correo, cuota_mensual_base, activo
    FROM usuarios WHERE id_usuario = $1 AND rol = 'MIEMBRO'
  `, [idUsuario]);
  if (!perfil.rowCount) return null;

  const cargos = await pool.query(`
    SELECT id_cargo, tipo_cargo, concepto, periodo_mes, periodo_anio,
           monto_total, monto_pagado, saldo_pendiente, estatus,
           fecha_emision, fecha_vencimiento
    FROM cargos WHERE id_usuario = $1
    ORDER BY fecha_emision DESC, id_cargo DESC
  `, [idUsuario]);

  const resumen = await pool.query(`
    SELECT
      COALESCE(SUM(monto_total), 0) AS total_cargos,
      COALESCE(SUM(monto_pagado), 0) AS total_pagado,
      COALESCE(SUM(saldo_pendiente), 0) AS saldo_pendiente
    FROM cargos WHERE id_usuario = $1
  `, [idUsuario]);

  const abonos = await pool.query(`
    SELECT dp.id_detalle, p.id_pago AS folio, p.fecha_pago,
           c.concepto, p.metodo_pago, p.referencia, dp.monto_abonado
    FROM detalle_pagos dp
    JOIN pagos p ON p.id_pago = dp.id_pago
    JOIN cargos c ON c.id_cargo = dp.id_cargo
    WHERE p.id_usuario = $1
    ORDER BY p.fecha_pago DESC, dp.id_detalle DESC
  `, [idUsuario]);

  return {
    perfil: perfil.rows[0],
    resumen: resumen.rows[0],
    cargos: cargos.rows,
    abonos: abonos.rows
  };
}

export async function miEstadoCuenta(req, res) {
  try {
    const estado = await obtenerEstadoCuenta(req.usuario.id_usuario);
    if (!estado) return res.status(404).json({ error: 'Socio no encontrado.' });
    res.json(estado);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No fue posible obtener el estado de cuenta.' });
  }
}

export async function estadoCuentaPorId(req, res) {
  try {
    const estado = await obtenerEstadoCuenta(Number(req.params.id_usuario));
    if (!estado) return res.status(404).json({ error: 'Socio no encontrado.' });
    res.json(estado);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No fue posible obtener el estado de cuenta.' });
  }
}
