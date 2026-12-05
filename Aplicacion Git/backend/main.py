from decimal import Decimal
import re
import uuid
import json
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session, selectinload
from typing import List, Optional
from core.security import ALGORITHM, SECRET_KEY, create_access_token, verify_password,get_password_hash
from core.pdf_service import generar_pdf_factura
import models, schemas
from database import engine, get_db
from jose import JWTError, jwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import text
from sqlalchemy import func, case
from datetime import date, datetime
from core.security import get_current_user
from uuid import UUID
from datetime import time, timedelta
from core.email_service import enviar_factura_correo
from passlib.context import CryptContext


router = APIRouter(prefix="/auth", tags=["Autenticación"])
security = HTTPBearer()

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="API Facturación Electrónica")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

#@app.post("/api/login")
#def login(credentials: schemas.LoginSchema):
#    if credentials.email == "usuario@empresa.com" and credentials.password == "123456":
#        return {"status": "ok", "token": "token-demo-123"}
#    raise HTTPException(status_code=400, detail="Credenciales incorrectas")

@app.post("/api/clientes")
def crear_cliente(data: schemas.ClienteCreate, db: Session = Depends(get_db),current_user: models.User = Depends(get_current_user)):
    nuevo = models.Cliente(
        tipo_persona=data.tipoPersona,
        rfc=data.rfc.upper(),
        nombre=data.nombre,
        regimen_fiscal=data.regimenFiscal,
        codigo_postal=data.codigoPostal,
        uso_cfdi=data.usoCfdi,
        correo=data.correo,
        telefono=data.telefono,
        usuario_id=current_user.id
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return {"message": "Cliente registrado", "id": nuevo.id}

@app.get("/api/clientes", response_model=List[schemas.ClienteResponse])
def get_clientes(
    db: Session = Depends(get_db), 
    current_user: models.User = Depends(get_current_user)
):
    """Obtiene el catálogo de clientes receptores."""
    # Si los clientes son globales:
    #clientes = db.query(models.Cliente).all()
    # Si los clientes pertenecieran a una empresa/usuario, deberías filtrar:
    clientes = db.query(models.Cliente).filter(models.Cliente.usuario_id == current_user.id).all()
    return clientes

@app.get("/api/facturas")
def consultar_facturas(
    estado: str = "Todos",
    fecha_inicio: date | None = None,
    fecha_fin: date | None = None,
    usuario_id: UUID | None = None,
    cliente: str | None = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    rol = current_user.role.lower()

    if rol not in ["admin", "facturador"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permisos para consultar facturas"
        )

    consulta = (
        db.query(models.Factura)
        .outerjoin(
            models.Cliente,
            models.Factura.cliente_id == models.Cliente.id
        )
    )

    # Facturador: exclusivamente sus propias facturas.
    if rol == "facturador":
        consulta = consulta.filter(
            models.Factura.usuario_id == current_user.id
        )

    # Administrador: puede filtrar por usuario.
    elif rol == "admin" and usuario_id:
        consulta = consulta.filter(
            models.Factura.usuario_id == usuario_id
        )

    # Filtro por fecha inicial.
    if fecha_inicio:
        consulta = consulta.filter(
            models.Factura.fecha >= datetime.combine(
                fecha_inicio, time.min
            )
        )

    # Filtro por fecha final, incluyendo todo el día.
    if fecha_fin:
        dia_siguiente = fecha_fin + timedelta(days=1)

        consulta = consulta.filter(
            models.Factura.fecha < datetime.combine(
                dia_siguiente, time.min
            )
        )

    # Filtro por estado.
    if estado and estado.lower() != "todos":
        consulta = consulta.filter(
            models.Factura.estado.ilike(estado)
        )

    # Filtro por nombre o RFC del cliente.
    if cliente and cliente.strip():
        termino = f"%{cliente.strip()}%"

        consulta = consulta.filter(
            models.Cliente.nombre.ilike(termino)
            | models.Cliente.rfc.ilike(termino)
        )

    facturas = consulta.order_by(
        models.Factura.fecha.desc()
    ).all()

    return [
        {
            "id": factura.id,
            "serie": factura.serie,
            "folio": factura.folio,
            "fecha": factura.fecha.isoformat(),
            "cliente": (
                factura.cliente.nombre
                if factura.cliente else ""
            ),
            "rfc_cliente": (
                factura.cliente.rfc
                if factura.cliente else ""
            ),
            "total": float(factura.total),
            "estado": factura.estado,
            "uuid_fiscal": factura.uuid_fiscal,
            "usuario_id": str(factura.usuario_id),
            "usuario": (
                factura.usuario.full_name
                if factura.usuario else ""
            )
        }
        for factura in facturas
    ]

@app.post("/api/facturas22")
def crear_factura22(data: schemas.FacturaCreate, db: Session = Depends(get_db),current_user: models.User = Depends(get_current_user)):
    cliente = db.query(models.Cliente).filter(models.Cliente.rfc == data.rfcReceptor.upper()).first()
    if not cliente:
        cliente = models.Cliente(
            tipo_persona="fisica" if len(data.rfcReceptor) == 13 else "moral",
            rfc=data.rfcReceptor.upper(),
            nombre=data.nombreReceptor,
            regimen_fiscal=data.regimenFiscalReceptor,
            codigo_postal=data.domicilioFiscalReceptor,
            uso_cfdi=data.usoCFDI
        )
        db.add(cliente)
        db.commit()
        db.refresh(cliente)

    subtotal = sum(c.importe for c in data.conceptos)
    total_iva = sum(c.importe * 0.16 for c in data.conceptos if c.objetoImp == "02")
    total = subtotal + total_iva

    factura = models.Factura(
        serie=data.serie,
        folio=data.folio,
        fecha=data.fecha,
        lugar_expedicion=data.lugarExpedicion,
        forma_pago=data.formaPago,
        metodo_pago=data.metodoPago,
        moneda=data.moneda,
        exportacion=data.exportacion,
        subtotal=subtotal,
        total_iva=total_iva,
        total=total,
        estado="Pendiente",
        cliente_id=cliente.id,
        usuario_id=current_user.id
    )
    db.add(factura)
    db.commit()
    db.refresh(factura)

    for c in data.conceptos:
        db.add(models.Concepto(
            factura_id=factura.id,
            clave_prod_serv=c.claveProdServ,
            clave_unidad=c.claveUnidad,
            cantidad=c.cantidad,
            descripcion=c.descripcion,
            valor_unitario=c.valorUnitario,
            objeto_imp=c.objetoImp,
            importe=c.importe
        ))
    db.commit()

    return {"status": "ok", "message": "Factura timbrada exitosamente", "id": factura.id}

@app.post("/api/facturas")
def crear_factura(
    data: schemas.FacturaCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    try:
        # 1. Validar la nota seleccionada
        print("NOTA ID RECIBIDO:", data.nota_id)
        nota = None

        if data.nota_id:
            nota = (
                db.query(models.Nota)
                .filter(
                    models.Nota.id == data.nota_id
                )
                .with_for_update()
                .first()
            )

            if not nota:
                raise HTTPException(
                    status_code=404,
                    detail="La nota seleccionada no existe"
                )

            if nota.estado != "Disponible":
                raise HTTPException(
                    status_code=400,
                    detail="La nota ya fue procesada o no está disponible"
                )

        # 2. Buscar o crear cliente
        cliente = db.query(models.Cliente).filter(
            models.Cliente.rfc == data.rfcReceptor.upper()
        ).first()

        if not cliente:
            cliente = models.Cliente(
                tipo_persona=(
                    "fisica" if len(data.rfcReceptor) == 13 else "moral"
                ),
                rfc=data.rfcReceptor.upper(),
                nombre=data.nombreReceptor,
                regimen_fiscal=data.regimenFiscalReceptor,
                codigo_postal=data.domicilioFiscalReceptor,
                uso_cfdi=data.usoCFDI,
                usuario_id=current_user.id
            )

            db.add(cliente)
            db.flush()

        # 3. Calcular importes
        subtotal = sum(c.importe for c in data.conceptos)

        total_iva = sum(
            c.importe * 0.16
            for c in data.conceptos
            if c.objetoImp == "02"
        )

        total = subtotal + total_iva

        # 4. Crear factura
        factura = models.Factura(
            serie=data.serie,
            folio=data.folio,
            fecha=data.fecha,
            lugar_expedicion=data.lugarExpedicion,
            forma_pago=data.formaPago,
            metodo_pago=data.metodoPago,
            moneda=data.moneda,
            exportacion=data.exportacion,
            subtotal=subtotal,
            total_iva=total_iva,
            total=total,
            estado="Pendiente",
            cliente_id=cliente.id,
            usuario_id=current_user.id
        )

        db.add(factura)
        db.flush()

        # 5. Guardar conceptos
        for c in data.conceptos:
            db.add(models.Concepto(
                factura_id=factura.id,
                clave_prod_serv=c.claveProdServ,
                clave_unidad=c.claveUnidad,
                cantidad=c.cantidad,
                descripcion=c.descripcion,
                valor_unitario=c.valorUnitario,
                objeto_imp=c.objetoImp,
                importe=c.importe
            ))

        # 6. Cambiar estado de la nota
        print("Cambiar estado de la nota:")
        print(f"nota: {nota}")

        if nota:
            nota.estado = "Procesado"

        # 7. Confirmar todas las operaciones
        db.commit()
        db.refresh(factura)

        return {
            "status": "ok",
            "message": "Factura guardada correctamente",
            "id": factura.id,
            "folio": factura.folio,
            "estado": factura.estado,
            "nota_estado": nota.estado if nota else None
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Error al guardar factura: {str(e)}"
        )

@app.post("/api/login")
def login(credentials: schemas.LoginRequest, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(
        models.User.email == credentials.email
    ).first()

    if not user or not verify_password(
        credentials.password, user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Correo o contraseña incorrectos"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="El usuario se encuentra inactivo en el sistema"
        )

    access_token = create_access_token(
        data={
            "sub": str(user.id),
            "role": user.role
        }
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "usuario": {
            "id": user.id,
            "nombre": user.full_name,
            "correo": user.email,
            "rol": user.role
        }
    }




@app.get("/api/regimenes-fiscales")
def obtener_regimenes_fiscales(
    tipo_persona: str,
    db: Session = Depends(get_db)
):
    tipo_persona = tipo_persona.lower()

    if tipo_persona not in ("fisica", "moral"):
        raise HTTPException(
            status_code=400,
            detail="El tipo de persona debe ser fisica o moral"
        )

    columna = (
        "persona_fisica"
        if tipo_persona == "fisica"
        else "persona_moral"
    )

    consulta = text(f"""
        SELECT clave, descripcion
        FROM regimen_fiscal
        WHERE {columna} = TRUE
          AND activo = TRUE
        ORDER BY clave
    """)

    return db.execute(consulta).mappings().all()


@app.get("/api/usos-cfdi")
def obtener_usos_cfdi(
    regimen_fiscal: str,
    db: Session = Depends(get_db)
):
    consulta = text("""
        SELECT
            u.clave,
            u.descripcion
        FROM uso_cfdi u
        INNER JOIN regimen_uso_cfdi ru
            ON ru.uso_cfdi_clave = u.clave
        WHERE ru.regimen_clave = :regimen
          AND ru.activo = TRUE
          AND u.activo = TRUE
        ORDER BY u.clave
    """)

    return db.execute(
        consulta,
        {"regimen": regimen_fiscal}
    ).mappings().all()


@app.get("/api/dashboard/resumen")
def obtener_resumen_dashboard(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    rol = current_user.role.lower()

    if rol not in ["admin", "facturador"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permisos para consultar el dashboard"
        )

    hoy = date.today()
    inicio_mes = datetime(hoy.year, hoy.month, 1)

    if hoy.month == 12:
        inicio_siguiente_mes = datetime(hoy.year + 1, 1, 1)
    else:
        inicio_siguiente_mes = datetime(hoy.year, hoy.month + 1, 1)

    consulta = db.query(models.Factura).filter(
        models.Factura.fecha >= inicio_mes,
        models.Factura.fecha < inicio_siguiente_mes
    )

    # El facturador solamente consulta sus propias facturas
    if rol == "facturador":
        consulta = consulta.filter(
            models.Factura.usuario_id == current_user.id
        )

    estado = func.lower(models.Factura.estado)

    resultado = consulta.with_entities(
        func.count(models.Factura.id).label("emitidas"),

        func.coalesce(
            func.sum(
                case(
                    (estado == "timbrada", 1),
                    else_=0
                )
            ), 0
        ).label("vigentes"),

        func.coalesce(
            func.sum(
                case(
                    (estado == "cancelada", 1),
                    else_=0
                )
            ), 0
        ).label("canceladas"),

        func.coalesce(
            func.sum(models.Factura.total).filter(
                estado == "timbrada"
            ), 0
        ).label("total_facturado"),

        func.coalesce(
                    func.sum(
                        case(
                            (estado == "pendiente", 1),
                            else_=0
                        )
                    ), 0
                ).label("pendientes"),
    ).first()

    respuesta = {
        "rol": rol,
        "alcance": "global" if rol == "admin" else "personal",
        "periodo": f"{hoy.year}-{hoy.month:02d}",
        "total_facturado": float(resultado.total_facturado or 0),
        "facturas_emitidas": resultado.emitidas or 0,
        "facturas_vigentes": resultado.vigentes or 0,
        "facturas_canceladas": resultado.canceladas or 0,
        "facturas_pendientes": resultado.pendientes or 0
    }

    # Los clientes registrados globales solamente los consulta admin
    if rol == "admin":
        respuesta["clientes_registrados"] = (
            db.query(func.count(models.Cliente.id)).scalar() or 0
        )

    if rol == "admin":
        respuesta["usuarios_registrados"] = (
            db.query(func.count(models.User.id)).scalar() or 0
        )

    return respuesta



@app.get("/api/usuarios")
def consultar_usuarios(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    if current_user.role.lower() != "admin":
        raise HTTPException(
            status_code=403,
            detail="No tienes permisos para consultar usuarios"
        )

    usuarios = db.query(models.User).filter(
        models.User.is_active == True
    ).order_by(models.User.full_name).all()

    return [
        {
            "id": str(usuario.id),
            "nombre": usuario.full_name,
            "correo": usuario.email,
            "rol": usuario.role
        }
        for usuario in usuarios
    ]


from fastapi import Depends, HTTPException
from fastapi.responses import Response

@app.get("/api/facturas/{factura_id}/xml")
def descargar_xml(
    factura_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    factura = db.query(models.Factura).filter(
        models.Factura.id == factura_id
    ).first()

    if not factura:
        raise HTTPException(404, "Factura no encontrada")

    if current_user.role.lower() != "admin":
        if factura.usuario_id != current_user.id:
            raise HTTPException(403, "No tienes permiso para consultar esta factura")

    if not factura.xml_timbrado:
        raise HTTPException(404, "No existe el XML timbrado")

    nombre = f"CFDI_{factura.uuid_fiscal or factura.id}.xml"

    return Response(
        content=factura.xml_timbrado,
        media_type="application/xml",
        headers={
            "Content-Disposition": f'attachment; filename="{nombre}"'
        }
    )


@app.get("/api/facturas/{factura_id}/pdf1")
def descargar_pdf(
    factura_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    factura = db.query(models.Factura).filter(
        models.Factura.id == factura_id
    ).first()

    if not factura:
        raise HTTPException(404, "Factura no encontrada")

    if current_user.role.lower() != "admin":
        if factura.usuario_id != current_user.id:
            raise HTTPException(403, "No tienes permiso para consultar esta factura")

    # Aquí se debe generar el PDF con los datos fiscales,
    # conceptos, impuestos, UUID y datos del timbre fiscal.

    pdf_bytes = generar_pdf_factura(factura)

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition":
                f'attachment; filename="Factura_{factura.id}.pdf"'
        }
    )

@app.get("/api/facturas/{factura_id}/pdf")
def descargar_pdf_factura(
    factura_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    factura = db.query(models.Factura).filter(
        models.Factura.id == factura_id
    ).first()

    if not factura:
        raise HTTPException(
            status_code=404,
            detail="Factura no encontrada"
        )

    # Validar permisos
    if (
        current_user.role.lower() == "facturador"
        and factura.usuario_id != current_user.id
    ):
        raise HTTPException(
            status_code=403,
            detail="No tienes permiso para descargar esta factura"
        )

    if factura.estado != "Timbrada":
        raise HTTPException(
            status_code=400,
            detail="La factura todavía no está timbrada"
        )

    if not factura.facturama_id:
        raise HTTPException(
            status_code=400,
            detail="La factura no tiene identificador de Facturama"
        )

    try:
        pdf_bytes = FacturamaService().descargar_pdf(
            factura.facturama_id
        )

        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="factura_{factura.folio}.pdf"'
                )
            }
        )

    except Exception as e:
        logger.exception("Error descargando PDF de Facturama")
        raise HTTPException(
            status_code=502,
            detail="No fue posible descargar el PDF de Facturama"
        )

import logging

logger = logging.getLogger(__name__)

@app.post("/api/facturas/{factura_id}/enviar-correo")
def enviar_factura(
    factura_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    try:
        factura = db.query(models.Factura).filter(
            models.Factura.id == factura_id
        ).first()

        if not factura:
            raise HTTPException(404, "Factura no encontrada")

        if current_user.role.lower() != "admin":
            if factura.usuario_id != current_user.id:
                raise HTTPException(403, "Sin permisos")

        if not factura.xml_timbrado:
            raise HTTPException(400, "No existe XML timbrado")

        correo = factura.cliente.correo if factura.cliente else None

        if not correo:
            raise HTTPException(
                400,
                "El cliente no tiene correo registrado"
            )

        pdf_bytes = generar_pdf_factura(factura)

        resultado = enviar_factura_correo(
            destinatario=correo,
            factura=factura,
            pdf_bytes=pdf_bytes,
            xml=factura.xml_timbrado
        )

        return resultado

    except HTTPException:
        raise

    except Exception as error:
        logger.exception(
            "Error enviando factura ID=%s",
            factura_id
        )

        raise HTTPException(
            status_code=500,
            detail=f"Error al enviar factura: {str(error)}"
        )

from core.facturama_service import FacturamaService

@app.post("/api/facturas/{factura_id}/timbrar")
def timbrar_factura(
    factura_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    factura = (
        db.query(models.Factura)
        .filter(models.Factura.id == factura_id)
        .with_for_update()
        .first()
    )

    if not factura:
        raise HTTPException(
            status_code=404,
            detail="Factura no encontrada."
        )

    if (
        current_user.role not in ["admin", "superadmin"]
        and factura.usuario_id != current_user.id
    ):
        raise HTTPException(
            status_code=403,
            detail="No tienes permiso para timbrar esta factura."
        )

    if factura.estado == "Timbrada":
        raise HTTPException(
            status_code=400,
            detail="La factura ya fue timbrada."
        )

    if factura.estado == "En proceso":
        raise HTTPException(
            status_code=409,
            detail="La factura está en proceso de timbrado."
        )

    factura.estado = "En proceso"
    db.commit()

    try:
        servicio = FacturamaService()

        resultado = servicio.timbrar(factura)

        facturama_id = resultado.get("Id")

        uuid_fiscal = (
            resultado.get("Complement", {})
            .get("TaxStamp", {})
            .get("Uuid")
        )

        if not facturama_id or not uuid_fiscal:
            raise RuntimeError(
                "Facturama no devolvió el identificador o UUID fiscal."
            )

        factura.facturama_id = facturama_id
        factura.uuid_fiscal = uuid_fiscal
        factura.estado = "Timbrada"

        db.commit()

        xml_guardado = False

        try:
            xml = servicio.descargar_xml(facturama_id)
            factura.xml_timbrado = xml
            db.commit()
            xml_guardado = True

        except Exception:
            logger.exception(
                "La factura fue timbrada, pero no se pudo descargar el XML."
            )

        return {
            "message": "Factura timbrada exitosamente.",
            "factura_id": factura.id,
            "facturama_id": facturama_id,
            "uuid_fiscal": uuid_fiscal,
            "estado": factura.estado,
            "xml_guardado": xml_guardado
        }

    except Exception as error:
        db.rollback()

        logger.exception(
            "Error durante el timbrado de la factura %s",
            factura_id
        )

        raise HTTPException(
            status_code=502,
            detail=(
                "No se pudo confirmar el resultado del timbrado. "
                "Verifica el estado de la factura en Facturama "
                "antes de intentar nuevamente."
            )
        )


@app.post("/api/usuarios", status_code=201)
def crear_usuario(
    data: schemas.UsuarioCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    print("ENTRA A CREAR USUARIO:")
    if current_user.role not in ["admin", "superadmin"]:
        raise HTTPException(
            status_code=403,
            detail="No tienes permisos para crear usuarios"
        )

    if db.query(models.User).filter(
        models.User.email == data.email.lower()
    ).first():
        raise HTTPException(
            status_code=400,
            detail="El correo ya está registrado"
        )

    if db.query(models.User).filter(
        models.User.rfc == data.rfc.upper()
    ).first():
        raise HTTPException(
            status_code=400,
            detail="El RFC ya está registrado"
        )

    if len(data.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="La contraseña supera los 72 bytes"
        )
    
    nuevo_usuario = models.User(
        email=data.email.lower(),
        hashed_password=get_password_hash(data.password),
        full_name=data.full_name.strip() if data.full_name else "",
        rfc=data.rfc.upper(),
        business_name=data.business_name.strip(),
        tipo_persona=data.tipo_persona,
        regimen_fiscal=data.regimen_fiscal,
        role=data.role,
        is_active=True
    )
    print("Creando nuevo usuario:", nuevo_usuario.id)
    print("Email del nuevo usuario:", nuevo_usuario.email)
    print("RFC del nuevo usuario:", nuevo_usuario.rfc)
    print("Nombre completo del nuevo usuario:", nuevo_usuario.full_name)
    print("Nombre de negocio del nuevo usuario:", nuevo_usuario.business_name)
    print("Rol del nuevo usuario:", nuevo_usuario.role)
    print("Activo:", nuevo_usuario.is_active)
    print("Contraseña hasheada del nuevo usuario:", nuevo_usuario.hashed_password)

    try:
        db.add(nuevo_usuario)
        db.commit()
        db.refresh(nuevo_usuario)

        return {
            "status": "ok",
            "message": "Usuario creado exitosamente",
            "usuario": {
                "id": str(nuevo_usuario.id),
                "email": nuevo_usuario.email,
                "full_name": nuevo_usuario.full_name,
                "rfc": nuevo_usuario.rfc,
                "business_name": nuevo_usuario.business_name,
                "tipo_persona": nuevo_usuario.tipo_persona,
                "regimen_fiscal": nuevo_usuario.regimen_fiscal,
                "role": nuevo_usuario.role,
                "is_active": nuevo_usuario.is_active
            }
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Error al registrar el usuario"
        )


@app.get("/api/useractual")
def get_empresas(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    empresas = db.query(models.User).filter(models.User.id == current_user.id).all()
    
    # Si la tabla está vacía, retornar los datos fiscales del usuario como emisor por defecto
    if not empresas:
        return [{
            "id": 1,
            "rfc": current_user.rfc,
            "razon_social": current_user.business_name or current_user.full_name,
            "regimen_fiscal": "601",
            "codigo_postal": "06000"
        }]
        
    return empresas

@app.get("/api/facturas/siguiente-folio")
def get_siguiente_folio(serie: str = "A", db: Session = Depends(get_db)):
    """Obtiene el último folio registrado para la serie y suma 1."""
    ultimo_folio = (
        db.query(models.Factura.folio)
        .filter(models.Factura.serie == serie)
        .order_by(models.Factura.folio.desc())
        .first()
    )
    siguiente = (int(ultimo_folio[0]) + 1) if ultimo_folio and int(ultimo_folio[0]) else 1
    return {"serie": serie, "siguiente_folio": siguiente}

@app.patch("/api/facturas/{factura_id}/timbrar", status_code=status.HTTP_200_OK)
def actualizar_timbrado(
    factura_id: int, 
    data: schemas.TimbradoUpdate, 
    db: Session = Depends(get_db)
):
    # Convertir a string si el frontend mandó el JSON como objeto
    contenido_timbrado = (
        json.dumps(data.xml_timbrado, ensure_ascii=False)
        if isinstance(data.xml_timbrado, dict)
        else data.xml_timbrado
    )

    update_query = text("""
        UPDATE public.facturas
        SET 
            uuid_fiscal = :uuid_fiscal,
            xml_timbrado = :xml_timbrado,
            estado = 'timbrada'
        WHERE id = :factura_id
        RETURNING id, serie, folio, uuid_fiscal, estado;
    """)

    result = db.execute(update_query, {
        "factura_id": factura_id,
        "uuid_fiscal": data.uuid_fiscal,
        "xml_timbrado": contenido_timbrado
    })
    db.commit()

    factura_actualizada = result.mappings().first()
    if not factura_actualizada:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail=f"Factura con ID {factura_id} no encontrada."
        )

    return dict(factura_actualizada)




@app.get("/api/notas", response_model=List[schemas.NotaResponse])
def listar_notas(
    estado: str = Query("Todos"),
    fecha_inicio: Optional[date] = Query(None),
    fecha_fin: Optional[date] = Query(None),
    q: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    # current_user: models.User = Depends(get_current_user),
):
    if fecha_inicio and fecha_fin and fecha_inicio > fecha_fin:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La fecha inicial no puede ser mayor que la fecha final.",
        )

    query = db.query(models.Nota).options(selectinload(models.Nota.conceptos_nota))

    if fecha_inicio:
        inicio_dt = datetime.combine(fecha_inicio, time.min)
        query = query.filter(models.Nota.fecha_emision >= inicio_dt)

    if fecha_fin:
        fin_dt = datetime.combine(fecha_fin, time.max)
        query = query.filter(models.Nota.fecha_emision <= fin_dt)

    if estado and estado.lower() != "todos":
        query = query.filter(models.Nota.estado.ilike(estado.strip()))

    if q and q.strip():
        query = query.filter(models.Nota.descripcion.ilike(f"%{q.strip()}%"))

    return query.order_by(models.Nota.fecha_emision.desc(), models.Nota.id.desc()).all()


@app.get("/api/notas/{nota_id}", response_model=schemas.NotaResponse)
def obtener_nota(
    nota_id: int,
    db: Session = Depends(get_db),
    # current_user: models.User = Depends(get_current_user),
):
    nota = (
        db.query(models.Nota)
        .options(selectinload(models.Nota.conceptos_nota))
        .filter(models.Nota.id == nota_id)
        .first()
    )
    if not nota:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Nota {nota_id} no encontrada.",
        )
    return nota


@app.post("/api/notas", response_model=schemas.NotaResponse, status_code=status.HTTP_201_CREATED)
def crear_nota(
    payload: schemas.NotaCreate,
    db: Session = Depends(get_db),
    # current_user: models.User = Depends(get_current_user),
):
    nueva_nota = models.Nota(
        descripcion=payload.descripcion,
        estado=payload.estado,
        **({"fecha_emision": payload.fecha_emision} if payload.fecha_emision else {}),
    )

    for item in payload.conceptos_nota:
        importe_calculado = (
            item.importe
            if item.importe is not None
            else (item.cantidad * item.valor_unitario).quantize(Decimal("0.01"))
        )
        nueva_nota.conceptos_nota.append(
            models.ConceptoNota(
                clave_prod_serv=item.clave_prod_serv,
                clave_unidad=item.clave_unidad,
                cantidad=item.cantidad,
                descripcion=item.descripcion,
                valor_unitario=item.valor_unitario,
                objeto_imp=item.objeto_imp,
                importe=importe_calculado,
            )
        )

    try:
        db.add(nueva_nota)
        db.commit()
        db.refresh(nueva_nota)
        return nueva_nota
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No fue posible guardar la nota: {str(e)}",
        )


    