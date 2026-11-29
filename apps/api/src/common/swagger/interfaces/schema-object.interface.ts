import type { ApiOkResponse } from '@nestjs/swagger';

/** OpenAPI schema type (not exported by @nestjs/swagger, so taken from its decorator). */
export type SchemaObject = NonNullable<
  Extract<Parameters<typeof ApiOkResponse>[0], { schema?: unknown }>['schema']
>;
