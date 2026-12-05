from core.facturama_service import FacturamaService


def main():

    try:
        facturama = FacturamaService()

        resultado = facturama.probar_conexion()

        print("Conexión exitosa con Facturama")

        print("Perfil fiscal:")

        print(resultado)

    except Exception as error:

        print("Error al conectar con Facturama:")
        print(error)


if __name__ == "__main__":
    main()