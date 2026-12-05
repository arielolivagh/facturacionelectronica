import uuid
from sqlalchemy import Column, Integer, String, Boolean,Numeric, DateTime, ForeignKey, Text, func, Enum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base
from sqlalchemy import (
    CheckConstraint,
    text,
)

class Cliente(Base):
    __tablename__ = "clientes"
    id = Column(Integer, primary_key=True, index=True)
    tipo_persona = Column(String(10), nullable=False)
    rfc = Column(String(13), unique=True, nullable=False)
    nombre = Column(String(255), nullable=False)
    regimen_fiscal = Column(String(10), nullable=False)
    codigo_postal = Column(String(5), nullable=False)
    uso_cfdi = Column(String(10), nullable=False)
    correo = Column(String(150))
    telefono = Column(String(20))
    creado_en = Column(DateTime, default=datetime.utcnow)
    # Usuario que creó el cliente
    usuario_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )
    usuario = relationship("User")

class Factura(Base):
    __tablename__ = "facturas"
    id = Column(Integer, primary_key=True, index=True)
    serie = Column(String(10), default="A")
    folio = Column(String(20), nullable=False)
    fecha = Column(DateTime, nullable=False)
    lugar_expedicion = Column(String(5), nullable=False)
    forma_pago = Column(String(5), nullable=False)
    metodo_pago = Column(String(5), nullable=False)
    moneda = Column(String(5), default="MXN")
    exportacion = Column(String(5), default="01")
    subtotal = Column(Numeric(12, 2), nullable=False)
    total_iva = Column(Numeric(12, 2), nullable=False)
    total = Column(Numeric(12, 2), nullable=False)
    estado = Column(String(20), default="Pendiente")
    cliente_id = Column(Integer, ForeignKey("clientes.id"))
    cliente = relationship("Cliente")
    # Usuario que creó la factura
    usuario_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )
    usuario = relationship("User")

    conceptos = relationship("Concepto", back_populates="factura", cascade="all, delete-orphan")
    facturama_id = Column(
        String(100),
        nullable=True,
        index=True
    )
    uuid_fiscal = Column(String(36), unique=True, index=True)
    xml_timbrado = Column(Text, nullable=True)

class Concepto(Base):
    __tablename__ = "conceptos"
    id = Column(Integer, primary_key=True, index=True)
    factura_id = Column(Integer, ForeignKey("facturas.id"))
    clave_prod_serv = Column(String(10), nullable=False)
    clave_unidad = Column(String(10), nullable=False)
    cantidad = Column(Numeric(10, 4), nullable=False)
    descripcion = Column(Text, nullable=False)
    valor_unitario = Column(Numeric(12, 2), nullable=False)
    objeto_imp = Column(String(5), nullable=False)
    importe = Column(Numeric(12, 2), nullable=False)
    factura = relationship("Factura", back_populates="conceptos")

class User(Base):
    __tablename__ = "users"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    email = Column(
        String(255),
        unique=True,
        index=True,
        nullable=False
    )

    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(150), nullable=False)
    rfc = Column(String(13), index=True, nullable=False)
    business_name = Column(String(255), nullable=True)

    role = Column(
        Enum(
            'superadmin',
            'admin',
            'facturador',
            'contador',
            name='user_role'
        ),
        default='facturador'
    )

    is_active = Column(Boolean, default=True, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        onupdate=func.now(),
        server_default=func.now()
    )
    tipo_persona = Column(String(10), nullable=False)
    regimen_fiscal = Column(String(10), nullable=False)

class Nota(Base):
    __tablename__ = "notas"

    id = Column(Integer, primary_key=True, index=True)
    descripcion = Column(String(200), nullable=False)
    fecha_emision = Column(
        DateTime,
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )
    estado = Column(
        String(20),
        nullable=False,
        default="Disponible",
        server_default=text("'Disponible'"),
    )

    conceptos_nota = relationship(
        "ConceptoNota",
        back_populates="nota",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class ConceptoNota(Base):
    __tablename__ = "conceptos_nota"

    id = Column(Integer, primary_key=True, index=True)
    nota_id = Column(
        Integer,
        ForeignKey("notas.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    clave_prod_serv = Column(String(10), nullable=False)
    clave_unidad = Column(String(10), nullable=False)
    cantidad = Column(Numeric(10, 4), nullable=False)
    descripcion = Column(Text, nullable=False)
    valor_unitario = Column(Numeric(12, 2), nullable=False)
    objeto_imp = Column(String(5), nullable=False)
    importe = Column(Numeric(12, 2), nullable=False)

    __table_args__ = (
        CheckConstraint(
            "nota_id BETWEEN 1000 AND 9999",
            name="chk_conceptos_nota_id",
        ),
    )

    nota = relationship("Nota", back_populates="conceptos_nota")