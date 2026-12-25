import { useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Paisaje } from "@/components/paisaje";
export function TotalReporte({ children }: { children: ReactNode }) {
  return (
    <div className="reporte-neto">
      <Paisaje />
      {children}
    </div>
  );
}
export function fechaCorta(iso: string) {
  return iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}
export function periodo({ desde, hasta }: { desde: string; hasta: string }) {
  return fechaCorta(desde) + " al " + fechaCorta(hasta);
}
export function FiltrosReporte({
  children,
  criterios,
  cambios,
  exportacion,
  habilitado,
  aplicar,
}: {
  children: ReactNode;
  criterios: string[];
  cambios: boolean;
  exportacion?: ReactNode;
  habilitado: boolean;
  aplicar: () => void;
}) {
  const id = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const [abierto, abrir] = useState(false);
  const resumen =
    criterios.filter((c) => c && c !== "Todos" && c !== "Todas").join(" · ") ||
    "Toda la cartera";
  return (
    <div className="consulta-reporte">
      <div className="reporte-acciones">
        <Button
          ref={boton}
          type="button"
          variant="outline"
          aria-expanded={abierto}
          aria-controls={id}
          onClick={() => abrir(!abierto)}
        >
          <SlidersHorizontal size={18} aria-hidden />
          Filtros
          <ChevronDown size={18} aria-hidden />
        </Button>
        {exportacion}
      </div>
      <p className="criterios-reporte">
        {resumen}
        {cambios && <b>Hay cambios sin aplicar</b>}
      </p>
      <div id={id} hidden={!abierto}>
        <form
          className="caja reporte-filtros"
          onSubmit={(e) => {
            e.preventDefault();
            if (!habilitado) return;
            aplicar();
            abrir(false);
            boton.current?.focus();
          }}
        >
          {children}
        </form>
      </div>
    </div>
  );
}
