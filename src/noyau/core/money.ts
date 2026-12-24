import { ValidationError } from "./errors.js";

const DEVISES_ZERO_DECIMALES = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "ISK",
  "JPY",
  "KMF",
  "KRW",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);

const DEVISES_TROIS_DECIMALES = new Set([
  "BHD",
  "IQD",
  "JOD",
  "KWD",
  "LYD",
  "OMR",
  "TND",
]);

export function normaliserDevise(devise: string): string {
  if (typeof devise !== "string") {
    throw new ValidationError("Code devise ISO 4217 invalide.");
  }
  const code = devise.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) {
    throw new ValidationError(`Code devise ISO 4217 invalide : "${devise}".`);
  }
  return code;
}

export function deviseDecimales(devise: string): number {
  const code = normaliserDevise(devise);
  if (DEVISES_ZERO_DECIMALES.has(code)) {
    return 0;
  }
  if (DEVISES_TROIS_DECIMALES.has(code)) {
    return 3;
  }
  return 2;
}

function pow10(exp: number): bigint {
  return 10n ** BigInt(exp);
}

function parseMontantVersMinorUnits(
  montant: unknown,
  decimales: number,
  devise: string,
): bigint {
  if (typeof montant === "boolean" || montant === null || montant === undefined) {
    throw new ValidationError("Montant invalide : booléen ou valeur vide refusée.");
  }

  if (typeof montant === "number") {
    if (!Number.isFinite(montant)) {
      throw new ValidationError("Montant invalide : NaN et Infinity sont refusés.");
    }
    if (!Number.isSafeInteger(montant)) {
      throw new ValidationError(
        "Montant float refusé : utilisez une chaîne décimale exacte ou un entier sûr.",
      );
    }
    return BigInt(montant) * pow10(decimales);
  }

  if (typeof montant === "bigint") {
    return montant * pow10(decimales);
  }

  if (typeof montant === "string") {
    const trimmed = montant.trim();
    const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(trimmed);
    if (!match) {
      throw new ValidationError(`Format de montant invalide : "${montant}".`);
    }
    const signe = match[1] === "-" ? -1n : 1n;
    const partieEntiere = match[2];
    const partieDecimale = match[3] ?? "";

    if (partieDecimale.length > decimales) {
      throw new ValidationError(
        `Précision excessive pour ${devise} (${decimales} décimale(s) max) : "${montant}".`,
      );
    }

    const fracPadded = partieDecimale.padEnd(decimales, "0");
    const magnitude = BigInt(partieEntiere) * pow10(decimales) + (fracPadded ? BigInt(fracPadded) : 0n);
    return magnitude === 0n ? 0n : signe * magnitude;
  }

  throw new ValidationError("Type de montant non supporté.");
}

/**
 * Montant monétaire exact et immuable, représenté en unités mineures (`bigint`)
 * avec sa devise ISO 4217. Aucun `float` n'est utilisé.
 */
export class Money {
  readonly devise: string;
  readonly decimales: number;
  readonly minorUnits: bigint;

  private constructor(minorUnits: bigint, devise: string, decimales: number) {
    this.minorUnits = minorUnits === 0n ? 0n : minorUnits;
    this.devise = devise;
    this.decimales = decimales;
    Object.freeze(this);
  }

  static from(montant: string | bigint | number, devise: string): Money {
    const code = normaliserDevise(devise);
    const decimales = deviseDecimales(code);
    const minorUnits = parseMontantVersMinorUnits(montant, decimales, code);
    return new Money(minorUnits, code, decimales);
  }

  static fromMinorUnits(minorUnits: bigint, devise: string): Money {
    if (typeof minorUnits !== "bigint") {
      throw new ValidationError("minorUnits doit être un bigint.");
    }
    const code = normaliserDevise(devise);
    const decimales = deviseDecimales(code);
    return new Money(minorUnits, code, decimales);
  }

  static zero(devise: string): Money {
    const code = normaliserDevise(devise);
    return new Money(0n, code, deviseDecimales(code));
  }

  private verifierMemeDevise(autre: Money): void {
    if (!(autre instanceof Money)) {
      throw new ValidationError("Opérande Money attendu.");
    }
    if (this.devise !== autre.devise) {
      throw new ValidationError(
        `Opération impossible entre devises différentes : ${this.devise} et ${autre.devise}.`,
      );
    }
  }

  estZero(): boolean {
    return this.minorUnits === 0n;
  }

  estPositif(): boolean {
    return this.minorUnits > 0n;
  }

  estNegatif(): boolean {
    return this.minorUnits < 0n;
  }

  oppose(): Money {
    return new Money(-this.minorUnits, this.devise, this.decimales);
  }

  abs(): Money {
    return this.minorUnits < 0n ? this.oppose() : this;
  }

  plus(autre: Money): Money {
    this.verifierMemeDevise(autre);
    return new Money(this.minorUnits + autre.minorUnits, this.devise, this.decimales);
  }

  moins(autre: Money): Money {
    this.verifierMemeDevise(autre);
    return new Money(this.minorUnits - autre.minorUnits, this.devise, this.decimales);
  }

  comparer(autre: Money): -1 | 0 | 1 {
    this.verifierMemeDevise(autre);
    if (this.minorUnits < autre.minorUnits) {
      return -1;
    }
    if (this.minorUnits > autre.minorUnits) {
      return 1;
    }
    return 0;
  }

  equals(autre: Money): boolean {
    return this.comparer(autre) === 0;
  }

  /**
   * Répartit exactement le montant selon un nombre de parts égales ou des poids entiers positifs.
   * La somme des parts retournées égale toujours exactement `this`.
   */
  repartir(parts: number | readonly number[]): Money[] {
    let poids: bigint[];
    if (typeof parts === "number") {
      if (!Number.isSafeInteger(parts) || parts <= 0) {
        throw new ValidationError("Le nombre de parts doit être un entier positif.");
      }
      poids = Array.from({ length: parts }, () => 1n);
    } else if (Array.isArray(parts) && parts.length > 0) {
      poids = parts.map((p) => {
        if (!Number.isSafeInteger(p) || p <= 0) {
          throw new ValidationError("Chaque poids de répartition doit être un entier positif.");
        }
        return BigInt(p);
      });
    } else {
      throw new ValidationError("La répartition exige au moins une part.");
    }

    const totalPoids = poids.reduce((acc, p) => acc + p, 0n);
    const signe = this.minorUnits < 0n ? -1n : 1n;
    const absUnits = this.minorUnits < 0n ? -this.minorUnits : this.minorUnits;

    const bases = poids.map((p) => (absUnits * p) / totalPoids);
    let reste = absUnits - bases.reduce((acc, b) => acc + b, 0n);

    const resultats = bases.map((b) => {
      const bonus = reste > 0n ? 1n : 0n;
      if (reste > 0n) {
        reste -= 1n;
      }
      return new Money(signe * (b + bonus), this.devise, this.decimales);
    });

    return resultats;
  }

  montantString(): string {
    const signe = this.minorUnits < 0n ? "-" : "";
    const absUnits = this.minorUnits < 0n ? -this.minorUnits : this.minorUnits;
    if (this.decimales === 0) {
      return `${signe}${absUnits.toString()}`;
    }
    const facteur = pow10(this.decimales);
    const entiere = absUnits / facteur;
    const frac = (absUnits % facteur).toString().padStart(this.decimales, "0");
    return `${signe}${entiere.toString()}.${frac}`;
  }

  toString(): string {
    return `${this.montantString()} ${this.devise}`;
  }
}
