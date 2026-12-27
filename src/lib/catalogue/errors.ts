export class CatalogueRepositoryError extends Error {
  readonly operation: string;

  constructor(operation: string) {
    super("The catalogue data could not be loaded.");
    this.name = "CatalogueRepositoryError";
    this.operation = operation;
  }
}

