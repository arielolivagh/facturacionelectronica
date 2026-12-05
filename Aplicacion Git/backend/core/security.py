from datetime import datetime, timedelta, timezone
import bcrypt
from jose import jwt,JWTError
import uuid
from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session
from database import get_db
import models
from fastapi.security import OAuth2PasswordBearer

SECRET_KEY = "CAMBIAR_ESTA_LLAVE_POR_UNA_VARIABLE_DE_ENTORNO_SEGURA"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 480

def verify_password(plain_password: str, hashed_password: str) -> bool:
    # Trunca a 72 bytes en UTF-8 según la especificación formal de Bcrypt
    password_bytes = plain_password.encode("utf-8")[:72]
    hashed_bytes = hashed_password.encode("utf-8")
    return bcrypt.checkpw(password_bytes, hashed_bytes)

def get_password_hash(password: str) -> str:
    password_bytes = password.encode("utf-8")[:72]
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password_bytes, salt).decode("utf-8")

def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/login")

def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    print("Validando token JWT...")

    print("========== AUTH DEBUG ==========")
    print("Token recibido:", bool(token))

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        print("JWT válido")
        print("Payload:", payload)

        user_id = payload.get("sub")
        print("SUB:", user_id)

        user_uuid = uuid.UUID(str(user_id))

    except Exception as e:
        print("ERROR JWT:", repr(e))
        raise HTTPException(
            status_code=401,
            detail="Token inválido o expirado"
        )

    user = db.query(models.User).filter(
        models.User.id == user_uuid
    ).first()

    print("Usuario encontrado:", bool(user))

    if not user or not user.is_active:
        raise HTTPException(
            status_code=401,
            detail="Usuario no autorizado"
        )

    print("EMAIL:", user.email)
    print("ROLE:", user.role)
    print("========== FIN AUTH DEBUG ==========")

    return user