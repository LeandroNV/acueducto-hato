"use client";
import { useEffect, useState } from "react";
import { consultarDocumento } from "./acciones-produccion";
import { normalizarDocumento } from "./dominio";
import type { CatalogoProduccion } from "./directorio-produccion";

export function useDocumento(texto: string, catalogo?: CatalogoProduccion) {
  const valor = normalizarDocumento(texto);
  const documento = /\d/.test(valor) && valor.length <= 32 ? valor : "";
  const [respuesta, guardar] = useState<{
    documento: string;
    catalogo?: CatalogoProduccion;
    ids: string[] | null;
  }>();
  useEffect(() => {
    if (!documento) return;
    let activa = true;
    const timer = setTimeout(async () => {
      const ids = await consultarDocumento(documento).catch(() => null);
      if (activa) guardar({ documento, catalogo, ids });
    }, 280);
    return () => {
      activa = false;
      clearTimeout(timer);
    };
  }, [documento, catalogo]);
  const ids =
    respuesta?.documento === documento && respuesta.catalogo === catalogo
      ? respuesta.ids
      : undefined;
  return {
    ids: ids ?? [],
    mensaje: !documento
      ? ""
      : ids === undefined
        ? "Buscando cédula…"
        : ids === null
          ? "No se pudo consultar la cédula. Revisa tu conexión y vuelve a buscar."
          : "",
  };
}
