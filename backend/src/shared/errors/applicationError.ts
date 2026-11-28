export class ApplicationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApplicationError";
  }
}

export class ToolInputError extends ApplicationError {
  constructor(toolName: string, details?: unknown) {
    super("INVALID_TOOL_INPUT", `The input for ${toolName} is invalid.`, 400, details);
  }
}

export class ToolNotFoundError extends ApplicationError {
  constructor(toolName: string) {
    super("TOOL_NOT_FOUND", `The tool ${toolName} is not available.`, 404);
  }
}

export class ResourceNotFoundError extends ApplicationError {
  constructor(resource: string) {
    super("RESOURCE_NOT_FOUND", `${resource} was not found.`, 404);
  }
}
