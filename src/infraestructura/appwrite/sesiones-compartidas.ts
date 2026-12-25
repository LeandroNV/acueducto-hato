import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { z } from "zod";
import { LimiteAcceso } from "@/features/acceso/control";
import { modificar, type AlmacenAcceso } from "./control-acceso";

const plazo = 30 * 60_000;
const registro = z.record(
  z.string(),
  z.object({
    referencia: z.uuid(),
    limite: z.number().int(),
    vence: z.number().int(),
    cifrado: z.string(),
  }),
);
type Sesion = z.infer<typeof registro>[string];
const leer = (estado?: string) => registro.parse(JSON.parse(estado ?? "{}"));
const indice = (token: string) =>
  createHash("sha256").update(token).digest("hex");

// Cada cookie aporta una clave aleatoria independiente. El registro compartido
// y sus copias de seguridad no contienen la clave ni la sesión en claro.
function cifrar(token: string, secreto: string) {
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", Buffer.from(token, "hex"), iv);
  const datos = Buffer.concat([
    cifrador.update(secreto, "utf8"),
    cifrador.final(),
  ]);
  return Buffer.concat([iv, cifrador.getAuthTag(), datos]).toString("base64");
}
function descifrar(token: string, sesion: Sesion) {
  const datos = Buffer.from(sesion.cifrado, "base64");
  const lector = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(token, "hex"),
    datos.subarray(0, 12),
  );
  lector.setAuthTag(datos.subarray(12, 28));
  return Buffer.concat([
    lector.update(datos.subarray(28)),
    lector.final(),
  ]).toString("utf8");
}

export function accesoCompartido(
  db: AlmacenAcceso,
  clave: string,
  revocar: (secret: string) => Promise<void>,
) {
  return {
    intentos: {
      async reservar(email: string) {
        const cuenta = createHmac("sha256", clave)
          .update(email.toLowerCase())
          .digest("hex");
        const id = randomUUID();
        const admitido = await modificar(db, "intentos", (estado) => {
          const limite = new LimiteAcceso(estado);
          return limite.reservar(cuenta, Date.now(), id)
            ? { resultado: true, estado: limite.serializar() }
            : { resultado: false };
        });
        if (!admitido) return null;
        return async () => {
          await modificar(db, "intentos", (estado) => {
            const limite = new LimiteAcceso(estado);
            return {
              resultado: undefined,
              estado: limite.confirmar(cuenta, id)
                ? limite.serializar()
                : undefined,
            };
          });
        };
      },
    },
    sesiones: {
      async abrir(secreto: string, limite: number) {
        const token = randomBytes(32).toString("hex");
        const cifrado = cifrar(token, secreto);
        return modificar(db, "sesiones", (estado) => {
          const ahora = Date.now();
          if (!Number.isSafeInteger(limite) || limite <= ahora)
            throw Error("Sesión vencida");
          const lista = leer(estado);
          for (const [id, s] of Object.entries(lista))
            if (s.vence <= ahora) delete lista[id];
          lista[indice(token)] = {
            referencia: randomUUID(),
            limite,
            vence: Math.min(ahora + plazo, limite),
            cifrado,
          };
          return { resultado: token, estado: JSON.stringify(lista) };
        });
      },
      async consultar(token?: string, renovar = false, referencia?: string) {
        if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
        const resultado = await modificar<
          | { revocar: string }
          | { secreto: string; referencia: string; vence: number }
          | undefined
        >(db, "sesiones", (estado) => {
          const lista = leer(estado);
          const s = lista[indice(token)];
          const ahora = Date.now();
          if (!s || (referencia !== undefined && referencia !== s.referencia))
            return { resultado: undefined };
          const secreto = descifrar(token, s);
          if (s.vence <= ahora || s.limite <= ahora) {
            delete lista[indice(token)];
            return {
              resultado: { revocar: secreto },
              estado: JSON.stringify(lista),
            };
          }
          if (renovar) s.vence = Math.min(ahora + plazo, s.limite);
          return {
            resultado: { secreto, referencia: s.referencia, vence: s.vence },
            estado: renovar ? JSON.stringify(lista) : undefined,
          };
        });
        if (resultado && "revocar" in resultado) {
          await revocar(resultado.revocar).catch(() => undefined);
          return;
        }
        return resultado;
      },
      async cerrar(token: string) {
        if (!/^[a-f0-9]{64}$/.test(token)) return;
        const secreto = await modificar(db, "sesiones", (estado) => {
          const lista = leer(estado);
          const id = indice(token);
          if (!lista[id]) return { resultado: undefined };
          const resultado = descifrar(token, lista[id]);
          delete lista[id];
          return { resultado, estado: JSON.stringify(lista) };
        });
        if (secreto) await revocar(secreto);
      },
    },
  };
}
