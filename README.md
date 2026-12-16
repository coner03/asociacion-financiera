# Sistema Web de Control Financiero y Cuotas de Asociación

Aplicación full-stack en Node.js, Express y PostgreSQL para administración financiera de una asociación.

## Requisitos

- Node.js 18 o superior
- PostgreSQL 18.6
- Base de datos `asociacion_financiera_db` ya creada y poblada
- Contraseña válida del usuario PostgreSQL

## Configuración

1. Instale dependencias:

```powershell
npm install
```

2. Copie `.env.example` como `.env` y ajuste la configuración local. En particular, cambie `DB_PASSWORD` por la contraseña real del usuario `postgres` y sustituya `JWT_SECRET` por un secreto privado.

```text
# PowerShell
Copy-Item .env.example .env
```

Edite después `.env` para que sus valores queden así:

```text
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=asociacion_financiera_db
DB_USER=postgres
DB_PASSWORD=SU_PASSWORD
JWT_SECRET=SU_SECRETO_LONGO
JWT_EXPIRES_IN=8h
```

3. Actualice las contraseñas de los usuarios semilla:

```powershell
npm run seed:passwords
```

Contraseñas configuradas:

- Administrador: `Admin123!`
- Miembros: `Socio123!`

4. Ejecute el servidor:

```powershell
npm run dev
```

Abra `http://localhost:3000`.

## Usuarios de ejemplo

| Rol | Correo | Contraseña |
|---|---|---|
| ADMIN | admin@asociacion.org | Admin123! |
| MIEMBRO | carlos.ruiz@correo.com | Socio123! |
| MIEMBRO | sofia.navarro@correo.com | Socio123! |
| MIEMBRO | miguel.torres@correo.com | Socio123! |

## Endpoints principales

- `POST /api/auth/login`
- `GET /api/auth/perfil`
- `GET /api/admin/resumen`
- `GET|POST /api/admin/miembros`
- `PATCH /api/admin/miembros/:id/estatus`
- `GET|POST /api/admin/cargos`
- `POST /api/admin/cargos/mensuales`
- `POST /api/admin/cargos/extraordinarios`
- `POST /api/admin/abonos`
- `GET|POST /api/admin/egresos`
- `GET /api/admin/corte-caja`
- `GET /api/socio/mi-estado-cuenta`
- `GET /api/socio/estado-cuenta/:id_usuario`

## Matriz de pruebas

### 1. Bloqueo Anti-IDOR

1. Inicie sesión como miembro.
2. Consulte `GET /api/socio/estado-cuenta/<su-id>`.
3. Repita con el identificador de otro miembro.
4. Resultado esperado: el segundo intento devuelve HTTP `403` con `Acceso denegado Anti-IDOR`.
5. Confirme que `GET /api/socio/mi-estado-cuenta` siempre toma el identificador del JWT.

### 2. Liquidación por parcialidades

1. Inicie sesión como administrador.
2. Seleccione un miembro y un cargo con saldo pendiente.
3. Registre dos abonos parciales cuya suma sea menor o igual al cargo.
4. Resultado esperado: el primer abono deja el cargo `PARCIAL`.
5. Liquidación final deja el cargo `LIQUIDADO`.
6. Un abono superior al saldo debe ser rechazado sin modificar la base de datos.

### 3. Descuento de egresos

1. Consulte `GET /api/admin/resumen`.
2. Registre un egreso válido.
3. Resultado esperado: el saldo disponible disminuye inmediatamente por el monto registrado.
4. Intente registrar un egreso mayor al fondo disponible.
5. Resultado esperado: el procedimiento devuelve un error y no crea el egreso.

### 4. Cuadre exacto del corte de caja

1. Abra el módulo de Corte de Caja.
2. Seleccione fecha inicial y fecha final.
3. Verifique:
   `Saldo Inicial + Total Ingresos - Total Egresos = Saldo Final`
4. Verifique que el contenido de los detalles coincida con pagos y egresos del rango.
5. Exportar CSV y PDF y comparar ambos resultados con la pantalla.
