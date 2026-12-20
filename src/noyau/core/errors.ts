/** Erreurs métier du noyau. */

export class NoyauError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class NotFoundError extends NoyauError {
  constructor(message = "Introuvable.") {
    super("not_found", message);
  }
}

export class PermissionDeniedError extends NoyauError {
  constructor(message = "Accès refusé.") {
    super("permission_denied", message);
  }
}

export class ValidationError extends NoyauError {
  constructor(message: string) {
    super("validation_error", message);
  }
}

export class ConflictError extends NoyauError {
  constructor(message: string) {
    super("conflict", message);
  }
}
