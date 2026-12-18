"""Prepara una conciliación local; no conecta con Appwrite ni modifica el Excel."""

from __future__ import annotations

import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import tempfile
import unicodedata

from openpyxl import load_workbook


class ErrorConciliacion(ValueError):
    """Error de validación que puede comunicarse sin datos privados."""


def texto_normalizado(texto: str) -> str:
    return " ".join(
        "".join(
            c
            for c in unicodedata.normalize("NFD", texto.lower())
            if not unicodedata.combining(c)
        ).split()
    )


def entero(valor: object, minimo: int = 0) -> bool:
    return type(valor) is int and minimo <= valor <= 2_147_483_647


def leer_excel(archivo: Path, hoja: str, anios: list[int]) -> list[dict]:
    libro = load_workbook(archivo, read_only=True, data_only=False)
    try:
        tabla = libro[hoja]
        filas = tabla.iter_rows(min_row=3, values_only=True)
        encabezado = next(filas)
        if list(encabezado[:4]) != ["N°", "USUARIO", "PUNTOS", "CÉDULA"] or [
            str(v) for v in encabezado[4 : 4 + len(anios)]
        ] != list(map(str, anios)):
            raise ErrorConciliacion(
                "La estructura de las columnas no corresponde a las reglas de importación."
            )
        resultado = []
        ids = set()
        for fila, celdas in enumerate(filas, 4):
            numero, nombre, puntos, documento, *valores = celdas
            if (
                nombre is None
                and puntos is None
                and documento is None
                and all(v is None for v in valores)
            ):
                continue
            if (
                not entero(numero, 1)
                or numero in ids
                or not isinstance(nombre, str)
                or not nombre.strip()
                or not entero(puntos, 1)
            ):
                raise ErrorConciliacion(
                    f"Fila {fila}: identificador, nombre o puntos inválidos."
                )
            if documento is not None and not isinstance(documento, str):
                raise ErrorConciliacion(
                    f"Fila {fila}: el documento debe conservarse como texto."
                )
            if any(v is not None and not entero(v) for v in valores):
                raise ErrorConciliacion(
                    f"Fila {fila}: hay importes no enteros o fórmulas que requieren conciliación."
                )
            if any(v is not None for v in valores[len(anios) :]):
                raise ErrorConciliacion(
                    f"Fila {fila}: hay datos fuera del período declarado."
                )
            ids.add(numero)
            resultado.append(
                {
                    "numero": numero,
                    "nombre": nombre.strip(),
                    "puntos": puntos,
                    "documento": documento,
                    "pagos": dict(zip(anios, valores)),
                }
            )
        return resultado
    finally:
        libro.close()


def periodos_de(fila: dict, reglas: dict) -> list[dict]:
    periodos = reglas.get("periodos", {}).get(str(fila["numero"]))
    if periodos is None:
        periodos = [{"desde": reglas["primer_anio"]} for _ in range(fila["puntos"])]
    for periodo in periodos:
        desde, hasta = periodo.get("desde"), periodo.get("hasta")
        if (
            not entero(desde, reglas["primer_anio"])
            or desde > reglas["corte"] + 1
            or (
                hasta is not None
                and (not entero(hasta, desde) or hasta > reglas["corte"])
            )
        ):
            raise ErrorConciliacion(
                f"Registro {fila['numero']}: período de punto inválido."
            )
    if sum(p.get("hasta") is None for p in periodos) != fila["puntos"]:
        raise ErrorConciliacion(
            f"Registro {fila['numero']}: los puntos vigentes no coinciden con Excel."
        )
    return periodos


def distribuir_pago(
    numero: int, anio: int, cantidad: int, recibido: int, reglas: dict
) -> list[tuple[int, bool]]:
    if cantidad == 0:
        if recibido:
            raise ErrorConciliacion(
                f"Registro {numero}, {anio}: hay pago sin obligación."
            )
        return []
    if recibido == 0:
        return [(0, False)] * cantidad
    clave = f"{numero}:{anio}"
    parcial = reglas.get("abonos_parciales", {}).get(clave)
    if parcial is not None:
        if (
            len(parcial) != cantidad
            or any(not entero(v) or v >= reglas["tarifa_vigente"] for v in parcial)
            or sum(parcial) != recibido
        ):
            raise ErrorConciliacion(
                f"Registro {numero}, {anio}: asignación parcial inválida."
            )
        return [(v, False) for v in parcial]
    tarifas = reglas["tarifas_liquidacion"][str(anio)]
    excepcion = reglas.get("cierres_confirmados", {}).get(clave)
    if excepcion is not None:
        tarifas = [excepcion]
    por_punto, resto = divmod(recibido, cantidad)
    if resto or por_punto not in tarifas:
        raise ErrorConciliacion(
            f"Registro {numero}, {anio}: pago sin distribución confirmada."
        )
    return [(por_punto, True)] * cantidad


def conciliar(filas: list[dict], reglas: dict) -> dict:
    primer, corte, tarifa = (
        reglas["primer_anio"],
        reglas["corte"],
        reglas["tarifa_vigente"],
    )
    titulares, puntos, cuotas, pagos = [], [], [], []
    deuda_anual = Counter({anio: 0 for anio in range(primer, corte + 1)})
    deudores = set()
    ids = {str(f["numero"]) for f in filas}
    for clave in ("periodos", "nombres_corregidos"):
        if set(reglas.get(clave, {})) - ids:
            raise ErrorConciliacion(
                "Hay reglas de conciliación para registros inexistentes."
            )
    for clave in ("abonos_parciales", "cierres_confirmados"):
        for entrada in reglas.get(clave, {}):
            numero, anio = entrada.split(":")
            if numero not in ids or not primer <= int(anio) <= corte:
                raise ErrorConciliacion(
                    "Hay reglas de pago fuera del padrón o período conciliado."
                )
    for fila in filas:
        numero = fila["numero"]
        titular_id = f"hato-{numero:04d}"
        nombre = reglas.get("nombres_corregidos", {}).get(str(numero), fila["nombre"])
        if (
            not isinstance(nombre, str)
            or not nombre.strip()
            or len(nombre) > 160
            or len(texto_normalizado(nombre)) > 160
        ):
            raise ErrorConciliacion(
                f"Registro {numero}: nombre inválido para el padrón."
            )
        documento = fila["documento"]
        if documento is not None and len(documento) > 32:
            raise ErrorConciliacion(f"Registro {numero}: documento demasiado largo.")
        titular = {
            "id": titular_id,
            "nombre": nombre,
            "nombre_normalizado": texto_normalizado(nombre),
            "estado": "activo",
        }
        if documento is not None:
            titular["documento"] = documento
        titulares.append(titular)
        propios = []
        for indice, periodo in enumerate(periodos_de(fila, reglas), 1):
            punto_id = f"{titular_id}-p{indice}"
            punto = {
                "id": punto_id,
                "codigo": punto_id,
                "titular_id": titular_id,
                "primer_anio": periodo["desde"],
                "ultimo_anio": periodo.get("hasta"),
            }
            propios.append(punto)
            puntos.append(punto)
        for anio, recibido in fila["pagos"].items():
            if anio > corte:
                if recibido is not None:
                    raise ErrorConciliacion(
                        f"Registro {numero}, {anio}: hay información después del corte."
                    )
                continue
            exigibles = [
                p
                for p in propios
                if p["primer_anio"] <= anio
                and (p["ultimo_anio"] is None or anio <= p["ultimo_anio"])
            ]
            asignaciones = distribuir_pago(
                numero, anio, len(exigibles), recibido or 0, reglas
            )
            detalle = []
            for punto, (abonado, liquidado) in zip(exigibles, asignaciones):
                saldo = 0 if liquidado else tarifa - abonado
                deuda_anual[anio] += saldo
                if saldo:
                    deudores.add(titular_id)
                cuota_id = f"{punto['id']}-{anio}"
                cuotas.append(
                    {
                        "id": cuota_id,
                        "punto_id": punto["id"],
                        "anio": anio,
                        "estado": "Pagado" if liquidado else "Pendiente",
                        "abono_historico": abonado,
                        "valor_liquidado": abonado if liquidado else None,
                    }
                )
                if abonado:
                    detalle.append({"cuota_id": cuota_id, "valor": abonado})
            if recibido is not None and recibido > 0:
                if sum(d["valor"] for d in detalle) != recibido:
                    raise ErrorConciliacion(
                        "El desglose histórico no concilia con el Excel."
                    )
                pagos.append(
                    {
                        "id": f"{titular_id}-{anio}",
                        "titular_id": titular_id,
                        "anio_obligacion": anio,
                        "valor": recibido,
                        "aplicaciones": detalle,
                    }
                )
    resumen = {
        "titulares": len(titulares),
        "puntos_vigentes": sum(p["ultimo_anio"] is None for p in puntos),
        "puntos_historicos": len(puntos),
        "cuotas": len(cuotas),
        "cuotas_liquidadas": sum(c["estado"] == "Pagado" for c in cuotas),
        "titulares_con_saldo": len(deudores),
        "titulares_al_dia": len(titulares) - len(deudores),
        "pagos_historicos": sum(p["valor"] for p in pagos),
        "saldo_pendiente": sum(deuda_anual.values()),
        "saldo_por_anio": dict(sorted(deuda_anual.items())),
    }
    for campo, esperado in reglas.get("control", {}).items():
        if resumen.get(campo) != esperado:
            raise ErrorConciliacion(
                f"El control agregado {campo} difiere del importe o conteo confirmado."
            )
    if sum(c["abono_historico"] for c in cuotas) != resumen["pagos_historicos"]:
        raise ErrorConciliacion("La suma de cuotas y pagos históricos no coincide.")
    return {
        "version": 1,
        "corte": corte,
        "tarifa_vigente": tarifa,
        "resumen": resumen,
        "titulares": titulares,
        "puntos": puntos,
        "cuotas": cuotas,
        "pagos_historicos": pagos,
    }


def guardar_privado(salida: Path, contenido: str):
    salida = salida.resolve()
    repo = Path(__file__).resolve().parents[1]
    if salida.is_relative_to(repo):
        raise ErrorConciliacion(
            "El paquete contiene datos del padrón y debe guardarse fuera del repositorio."
        )
    if salida.exists():
        if salida.read_text(encoding="utf-8") == contenido:
            return
        raise ErrorConciliacion(
            "Ya existe un paquete distinto en esa ruta. Utiliza otro nombre para conservar la evidencia previa."
        )
    salida.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=salida.parent, delete=False
    ) as temporal:
        temporal.write(contenido)
        origen = Path(temporal.name)
    try:
        origen.rename(salida)
    finally:
        origen.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivo", required=True, type=Path)
    parser.add_argument("--reglas", required=True, type=Path)
    parser.add_argument(
        "--salida",
        type=Path,
        help="Paquete privado fuera del repositorio; omitir para verificar sin guardar.",
    )
    args = parser.parse_args()
    try:
        reglas_bytes = args.reglas.read_bytes()
        reglas = json.loads(reglas_bytes.decode("utf-8-sig"))
        huella_excel = sha256(args.archivo.read_bytes()).hexdigest()
        anios = list(range(reglas["primer_anio"], reglas["ultimo_anio_excel"] + 1))
        filas = leer_excel(args.archivo, reglas["hoja"], anios)
        paquete = conciliar(filas, reglas)
        if sha256(args.archivo.read_bytes()).hexdigest() != huella_excel:
            raise ErrorConciliacion(
                "El Excel cambió durante la lectura. Repite la conciliación."
            )
        paquete["sha256_excel"] = huella_excel
        paquete["sha256_reglas"] = sha256(reglas_bytes).hexdigest()
        if args.salida:
            guardar_privado(
                args.salida, json.dumps(paquete, ensure_ascii=False, indent=2) + "\n"
            )
        print(json.dumps(paquete["resumen"], ensure_ascii=False, indent=2))
    except ErrorConciliacion as error:
        # Los mensajes de validación no incluyen nombres, documentos ni importes individuales.
        parser.exit(1, f"Conciliación detenida: {error}\n")
    except (ValueError, KeyError, OSError, TypeError):
        parser.exit(
            1, "Conciliación detenida: revisa el archivo y las reglas privadas.\n"
        )


if __name__ == "__main__":
    main()
