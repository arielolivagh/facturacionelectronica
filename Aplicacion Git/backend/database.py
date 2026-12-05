from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Modifica con el usuario, contraseña, host y puerto de tu PostgreSQL
#DATABASE_URL = "postgresql://postgres:tu_contraseña@localhost:5432/facturapro_db"
DATABASE_URL = "postgresql://neondb_owner:npg_8NTyDJl3nrXH@ep-aged-lab-ayc9ycdj.c-5.us-east-2.aws.neon.tech/neondb?sslmode=require"

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()