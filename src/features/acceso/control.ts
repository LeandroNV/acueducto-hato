import { randomUUID } from "node:crypto";

const minuto = 60_000;
type Intento = { cantidad: number; hasta: number; olvidar: number; id: string };

export class LimiteAcceso {
  private intentos = new Map<string, Intento>();
  private recientes: number[] = [];

  constructor(estado?: string) {
    if (estado) {
      const datos = JSON.parse(estado);
      this.intentos = new Map(datos.intentos);
      this.recientes = datos.recientes;
    }
  }

  serializar() {
    return JSON.stringify({
      intentos: [...this.intentos],
      recientes: this.recientes,
    });
  }

  confirmar(cuenta: string, id: string) {
    if (this.intentos.get(cuenta)?.id !== id) return false;
    return this.intentos.delete(cuenta);
  }

  // Reservar antes de llamar a Appwrite incluye peticiones simultáneas.
  reservar(cuenta: string, ahora = Date.now(), id = randomUUID()) {
    this.recientes = this.recientes.filter((t) => t > ahora - minuto);
    if (this.recientes.length >= 40) return null;
    for (const [id, registro] of this.intentos)
      if (registro.olvidar <= ahora) this.intentos.delete(id);
    const anterior = this.intentos.get(cuenta);
    if (anterior && ahora < anterior.hasta) return null;
    const cantidad = (anterior?.cantidad ?? 0) + 1;
    const pausa = cantidad < 5 ? 0 : Math.min(15, 2 ** (cantidad - 5));
    const registro = {
      id,
      cantidad,
      hasta: ahora + pausa * minuto,
      olvidar: ahora + 30 * minuto,
    };
    this.recientes.push(ahora);
    this.intentos.set(cuenta, registro);
    return () => {
      this.confirmar(cuenta, id);
    };
  }
}

type Sesion = {
  secreto: string;
  referencia: string;
  limite: number;
  vence: number;
  temporizador: NodeJS.Timeout;
};

export class Sesiones {
  private activas = new Map<string, Sesion>();
  constructor(private revocar: (secreto: string) => Promise<void>) {}

  abrir(secreto: string, limite: number) {
    if (!Number.isFinite(limite) || limite <= Date.now())
      throw Error("Sesión vencida");
    const token = randomUUID();
    const vence = Math.min(limite, Date.now() + 30 * minuto);
    this.activas.set(token, {
      secreto,
      limite,
      vence,
      referencia: randomUUID(),
      temporizador: this.programar(token, vence),
    });
    return token;
  }

  private programar(token: string, vence: number) {
    return setTimeout(
      () => {
        this.consultar(token);
      },
      Math.max(1, vence - Date.now()),
    ).unref();
  }

  consultar(token?: string, renovar = false, referencia?: string) {
    if (!token) return;
    const sesion = this.activas.get(token);
    if (
      !sesion ||
      (referencia !== undefined && referencia !== sesion.referencia)
    )
      return;
    const ahora = Date.now();
    if (ahora >= sesion.vence) {
      void this.cerrar(token).catch(() => undefined);
      return;
    }
    if (renovar) sesion.vence = Math.min(sesion.limite, ahora + 30 * minuto);
    clearTimeout(sesion.temporizador);
    sesion.temporizador = this.programar(token, sesion.vence);
    return sesion;
  }

  async cerrar(token: string) {
    const sesion = this.activas.get(token);
    if (!sesion) return;
    this.activas.delete(token);
    clearTimeout(sesion.temporizador);
    await this.revocar(sesion.secreto);
  }
}
