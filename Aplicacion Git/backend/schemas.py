from uuid import UUID
from pydantic import BaseModel, EmailStr, field_validator
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field
from typing import Optional, Literal

from sqlalchemy import null
from pydantic import BaseModel
from typing import Union, Dict, Any

from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field, computed_field, ConfigDict

class LoginSchema(BaseModel):
    email: EmailStr
    password: str

class ClienteCreate(BaseModel):
    tipoPersona: str
    rfc: str
    nombre: str
    regimenFiscal: str
    codigoPostal: str
    usoCfdi: str
    correo: Optional[str] = None
    telefono: Optional[str] = None

class ClienteResponse(BaseModel):
    id: int
    tipo_persona: str
    rfc: str
    nombre: str
    regimen_fiscal: str
    codigo_postal: str
    uso_cfdi: str
    correo: Optional[EmailStr] = None
    telefono: Optional[str] = None
    creado_en: Optional[datetime] = None

    class Config:
        from_attributes = True

class ConceptoCreate(BaseModel):
    claveProdServ: str
    claveUnidad: str
    cantidad: float
    descripcion: str
    valorUnitario: float
    objetoImp: str
    importe: float

class FacturaCreate(BaseModel):
    serie: str
    folio: str = null
    fecha: datetime
    lugarExpedicion: str
    formaPago: str
    metodoPago: str
    moneda: str
    exportacion: str
    rfcReceptor: str
    nombreReceptor: str
    domicilioFiscalReceptor: str
    regimenFiscalReceptor: str
    usoCFDI: str
    conceptos: List[ConceptoCreate]
    nota_id: Optional[int] = None

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UsuarioCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=3, max_length=150)
    rfc: str = Field(min_length=12, max_length=13)
    business_name: Optional[str] = None

    tipo_persona: str
    regimen_fiscal: str

    role: Literal["admin", "facturador"] = "facturador"

    @field_validator("password")
    @classmethod
    def validar_password(cls, value):
        if len(value.encode("utf-8")) > 72:
            raise ValueError(
                "La contraseña no puede superar los 72 bytes."
            )
        return value

class User(BaseModel):
    id: str
    email: str
    hashed_password: str
    full_name: str
    rfc: str
    business_name: Optional[str] = None
    role: Literal["superadmin", "admin", "facturador", "contador"] = "facturador"
    is_active: bool = True
    created_at: datetime
    updated_at: datetime
    tipo_persona: str
    regimen_fiscal: str


class TimbradoUpdate(BaseModel):
    uuid_fiscal: str
    xml_timbrado: Union[str, Dict[str, Any]]  # Acepta XML en texto o JSON



class ConceptoNotaBase(BaseModel):
    clave_prod_serv: str = Field(..., max_length=10)
    clave_unidad: str = Field(..., max_length=10)
    cantidad: Decimal = Field(..., gt=0)
    descripcion: str
    valor_unitario: Decimal = Field(..., ge=0)
    objeto_imp: str = Field(..., max_length=5)
    importe: Optional[Decimal] = None


class ConceptoNotaCreate(ConceptoNotaBase):
    pass


class ConceptoNotaResponse(ConceptoNotaBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nota_id: int
    importe: Decimal


class NotaBase(BaseModel):
    descripcion: str = Field(..., max_length=200)
    estado: str = Field(default="Disponible", max_length=20)


class NotaCreate(NotaBase):
    fecha_emision: Optional[datetime] = None
    conceptos_nota: List[ConceptoNotaCreate] = Field(..., min_length=1)


class NotaResponse(NotaBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    fecha_emision: datetime
    conceptos_nota: List[ConceptoNotaResponse] = []

    @computed_field
    @property
    def total_importe(self) -> Decimal:
        return sum(
            (c.importe for c in self.conceptos_nota),
            Decimal("0.00"),
        )