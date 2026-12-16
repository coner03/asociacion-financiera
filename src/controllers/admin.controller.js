import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';

export async function resumen(req, res) {
  try {
    const result = await pool.query(`
      SELECT
        (SELECT COALESCE(SUM(monto_total_recibido), 0) FROM pagos) AS total_recaudado,
        (SELECT COALESCE(SUM(monto), 0) FROM egresos) AS total_gastado,
        ((SELECT COALESCE(SUM(monto_total_recibido), 0) FROM pagos) -
         (SELECT COALESCE(SUM(monto), 0) FROM egresos)) AS saldo_disponible,
        (SELECT COALESCE(SUM(saldo_pendiente), 0) FROM cargos WHERE estatus <> 'LIQUIDADO') AS cartera_por_cobrar,
        (SELECT COUNT(*) FROM usuarios WHERE rol = 'MIEMBRO' AND activo = TRUE) AS socios_activos
    `);
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No fue posible calcular el resumen financiero.' });
  }
}

export async function listarMiembros(req, res) {
  try {
    const result = await pool.query(`
      SELECT u.id_usuario, u.numero_socio, u.nombre_completo, u.correo,
             u.cuota_mensual_base, u.activo, u.fecha_registro,
             COALESCE(SUM(CASE WHEN c.estatus <> 'LIQUIDADO' THEN c.saldo_pendiente ELSE 0 END), 0) AS adeudo_pendiente
      FROM usuarios u
      LEFT JOIN cargos c ON c.id_usuario = u.id_usuario
      WHERE u.rol = 'MIEMBRO'
      GROUP BY u.id_usuario
      ORDER BY u.nombre_completo
    `);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No fue posible listar los miembros.' });
  }
}

export async function crearMiembro(req, res) {
  const { numero_socio, nombre_completo, correo, cuota_mensual_base = 0, password } = req.body;
  if (!numero_socio || !nombre_completo || !correo) {
    return res.status(400).json({ error: 'Número de socio, nombre y correo son obligatorios.' });
  }
  try {
    const passwordHash = await bcrypt.hash(password || 'Socio123!', 10);
    const result = await pool.query(`
      INSERT INTO usuarios (numero_socio, nombre_completo, correo, password_hash, rol, cuota_mensual_base, activo)
      VALUES ($1, $2, $3, $4, 'MIEMBRO', $5, TRUE)
      RETURNING id_usuario, numero_socio, nombre_completo, correo, cuota_mensual_base, activo
    `, [String(numero_socio).trim(), String(nombre_completo).trim(), String(correo).trim().toLowerCase(), passwordHash, Number(cuota_mensual_base)]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'El número de socio o correo ya existe.' });
    console.error(error);
    res.status(500).json({ error: 'No fue posible registrar el miembro.' });
  }
}

export async function cambiarEstatusMiembro(req, res) {
  const id = Number(req.params.id);
  const { activo } = req.body;
  if (typeof activo !== 'boolean') return res.status(400).json({ error: 'El campo activo debe ser booleano.' });
  try {
    const result = await pool.query(
      `UPDATE usuarios SET activo = $1 WHERE id_usuario = $2 AND rol = 'MIEMBRO'
       RETURNING id_usuario, numero_socio, nombre_completo, activo`,
      [activo, id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Miembro no encontrado.' });
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No fue posible actualizar el estatus.' });
  }
}

export async function listarCargos(req, res) {
  const { id_usuario, estatus } = req.query;
  try {
    const result = await pool.query(`
      SELECT c.*, u.numero_socio, u.nombre_completo
      FROM cargos c JOIN usuarios u ON u.id_usuario = c.id_usuario
      WHERE ($1::integer IS NULL OR c.id_usuario = $1)
        AND ($2::text IS NULL OR c.estatus::text = $2)
      ORDER BY c.fecha_emision DESC, c.id_cargo DESC
    `, [id_usuario ? Number(id_usuario) : null, estatus || null]);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No fue posible listar los cargos.' });
  }
}

export async function generarMensuales(req, res) {
  const mes = Number(req.body.mes);
  const anio = Number(req.body.anio);
  const conceptoBase = String(req.body.concepto || '').trim();
  if (mes < 1 || mes > 12 || anio < 2000) {
    return res.status(400).json({ error: 'Mes o año inválido.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const socios = await client.query(
      `SELECT id_usuario, nombre_completo, cuota_mensual_base
       FROM usuarios WHERE rol = 'MIEMBRO' AND activo = TRUE AND cuota_mensual_base > 0`
    );
    let generados = 0;
    let omitidos = 0;
    for (const socio of socios.rows) {
      const existe = await client.query(
        `SELECT 1 FROM cargos WHERE id_usuario = $1 AND tipo_cargo = 'CUOTA_MENSUAL'
         AND periodo_mes = $2 AND periodo_anio = $3`,
        [socio.id_usuario, mes, anio]
      );
      if (existe.rowCount) {
        omitidos++;
        continue;
      }
      const concepto = conceptoBase || `Cuota Ordinaria ${mes.toString().padStart(2, '0')}/${anio}`;
      await client.query(`
        INSERT INTO cargos (id_usuario, tipo_cargo, concepto, periodo_mes, periodo_anio,
                            monto_total, monto_pagado, saldo_pendiente, estatus, fecha_emision)
        VALUES ($1, 'CUOTA_MENSUAL', $2, $3, $4, $5, 0, $5, 'PENDIENTE', CURRENT_DATE)
      `, [socio.id_usuario, concepto, mes, anio, socio.cuota_mensual_base]);
      generados++;
    }
    await client.query('COMMIT');
    res.status(201).json({ generados, omitidos });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);
    res.status(500).json({ error: 'No fue posible generar las cuotas mensuales.' });
  } finally {
    client.release();
  }
}

export async function generarExtraordinarios(req, res) {
  const { id_usuario, concepto, monto, fecha_vencimiento } = req.body;
  const montoNumero = Number(monto);
  if (!concepto || montoNumero <= 0) {
    return res.status(400).json({ error: 'Concepto y monto válido son obligatorios.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let socios;
    if (id_usuario) {
      socios = await client.query(
        `SELECT id_usuario FROM usuarios WHERE id_usuario = $1 AND rol = 'MIEMBRO' AND activo = TRUE`,
        [Number(id_usuario)]
      );
    } else {
      socios = await client.query(
        `SELECT id_usuario FROM usuarios WHERE rol = 'MIEMBRO' AND activo = TRUE`
      );
    }
    if (!socios.rowCount) throw new Error('Miembro no encontrado o inactivo.');

    for (const socio of socios.rows) {
      await client.query(`
        INSERT INTO cargos (id_usuario, tipo_cargo, concepto, monto_total, monto_pagado,
                            saldo_pendiente, estatus, fecha_emision, fecha_vencimiento)
        VALUES ($1, 'EXTRAORDINARIO', $2, $3, 0, $3, 'PENDIENTE', CURRENT_DATE, $4)
      `, [socio.id_usuario, String(concepto).trim(), montoNumero, fecha_vencimiento || null]);
    }
    await client.query('COMMIT');
    res.status(201).json({ generados: socios.rowCount });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);
    res.status(400).json({ error: error.message || 'No fue posible generar los cargos extraordinarios.' });
  } finally {
    client.release();
  }
}

export async function registrarAbono(req, res) {
  const { id_usuario, monto_total, metodo_pago, referencia, detalles } = req.body;
  if (!id_usuario || Number(monto_total) <= 0 || !Array.isArray(detalles) || !detalles.length) {
    return res.status(400).json({ error: 'Datos de abono incompletos.' });
  }
  try {
    await pool.query(
      `CALL sp_registrar_abono($1::integer, $2::integer, $3::numeric, $4::metodo_pago_enum,
                              $5::varchar, $6::jsonb, NULL)`,
      [Number(id_usuario), req.usuario.id_usuario, Number(monto_total), metodo_pago,
       referencia || null, JSON.stringify(detalles)]
    );
    const resumen = await pool.query(
      `SELECT COALESCE(SUM(saldo_pendiente), 0) AS saldo FROM cargos
       WHERE id_usuario = $1 AND estatus <> 'LIQUIDADO'`,
      [Number(id_usuario)]
    );
    res.status(201).json({ mensaje: 'Abono registrado correctamente.', saldo_pendiente: resumen.rows[0].saldo });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: error.message || 'No fue posible registrar el abono.' });
  }
}

export async function listarEgresos(req, res) {
  try {
    const result = await pool.query(`
      SELECT e.*, u.nombre_completo AS registrado_por_nombre
      FROM egresos e JOIN usuarios u ON u.id_usuario = e.registrado_por
      ORDER BY e.fecha_egreso DESC, e.id_egreso DESC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'No fue posible listar los egresos.' });
  }
}

export async function registrarEgreso(req, res) {
  const { concepto, categoria, monto, fecha_egreso, comprobante_ref } = req.body;
  if (!concepto || !categoria || Number(monto) <= 0) {
    return res.status(400).json({ error: 'Concepto, categoría y monto válido son obligatorios.' });
  }
  try {
    await pool.query(
      `CALL sp_registrar_egreso($1::integer, $2::varchar, $3::varchar, $4::numeric,
                                $5::timestamp, $6::varchar, NULL, NULL)`,
      [req.usuario.id_usuario, concepto, categoria, Number(monto),
       fecha_egreso || null, comprobante_ref || null]
    );
    res.status(201).json({ mensaje: 'Egreso registrado correctamente.' });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: error.message || 'No fue posible registrar el egreso.' });
  }
}

export async function corteCaja(req, res) {
  const { fecha_inicio, fecha_fin, guardar_auditoria } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha_inicio || '') ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha_fin || '')) {
    return res.status(400).json({ error: 'Debe proporcionar fechas válidas YYYY-MM-DD.' });
  }
  try {
    const resumen = await pool.query(
      `SELECT * FROM fn_calcular_corte_caja($1::date, $2::date)`,
      [fecha_inicio, fecha_fin]
    );
    const ingresos = await pool.query(`
      SELECT p.fecha_pago AS fecha, p.id_pago AS folio, u.nombre_completo AS socio,
             COALESCE(array_to_string(array_agg(DISTINCT c.concepto), ' | '), '') AS concepto,
             p.metodo_pago, p.referencia,
             COALESCE(SUM(dp.monto_abonado), 0) AS monto
      FROM pagos p
      JOIN usuarios u ON u.id_usuario = p.id_usuario
      JOIN detalle_pagos dp ON dp.id_pago = p.id_pago
      JOIN cargos c ON c.id_cargo = dp.id_cargo
      WHERE p.fecha_pago::date BETWEEN $1::date AND $2::date
      GROUP BY p.id_pago, u.nombre_completo
      ORDER BY p.fecha_pago, p.id_pago
    `, [fecha_inicio, fecha_fin]);
    const egresos = await pool.query(`
      SELECT id_egreso AS folio, fecha_egreso AS fecha, concepto, categoria,
             comprobante_ref AS comprobante, monto
      FROM egresos
      WHERE fecha_egreso::date BETWEEN $1::date AND $2::date
      ORDER BY fecha_egreso, id_egreso
    `, [fecha_inicio, fecha_fin]);

    if (guardar_auditoria === 'true') {
      const corte = resumen.rows[0];
      await pool.query(`
        INSERT INTO cortes_caja (generado_por, fecha_inicio, fecha_fin,
                                 saldo_inicial, total_ingresos, total_egresos, saldo_final)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [req.usuario.id_usuario, fecha_inicio, fecha_fin, corte.saldo_inicial,
          corte.total_ingresos, corte.total_egresos, corte.saldo_final]);
    }
    res.json({ resumen: resumen.rows[0], ingresos: ingresos.rows, egresos: egresos.rows });
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: error.message || 'No fue posible calcular el corte de caja.' });
  }
}
